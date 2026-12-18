from datetime import datetime, timedelta, timezone

from flask import Blueprint, request, jsonify, g
from firebase_config import db
from middleware.auth_middleware import require_auth
from google.cloud import firestore

resource_bp = Blueprint("resources", __name__)

IST = timezone(timedelta(hours=5, minutes=30))

COLLECTIONS = {
    "medicines", "activities", "appointments", "care_updates",
    "notifications", "progress", "medical_reports", "game_records"
}

STATUS_VALUES = {
    "medicines": ["Pending", "Taken", "Missed", "Skipped"],
    "activities": ["Planned", "In Progress", "Completed", "Skipped"],
    "appointments": ["Scheduled", "Completed", "Cancelled"],
    "notifications": ["Unread", "Read"]
}

PROTECTED_FIELDS = {
    "id", "patient_id", "created_by",
    "created_at", "updated_at"
}


def patient_scope():
    database = db()
    if database is None:
        return None, (jsonify({"error": "Firebase is not configured"}), 503)

    if g.user["role"] == "caregiver":
        caregiver = (
            database.collection("caregivers")
            .document(g.user["uid"])
            .get()
        )
        caregiver_data = caregiver.to_dict() if caregiver.exists else {}
        if caregiver_data.get("assigned_patient_id") != "primary_patient":
            return None, (jsonify({"error": "No assigned patient"}), 403)

    return database, None


def caregiver_only():
    if g.user["role"] != "caregiver":
        return jsonify({
            "error": "Only assigned caregivers can modify care records"
        }), 403
    return None


def parse_medicine_schedule(medicine, now):
    """
    Validate the active date range and once-daily schedule.
    Returns (scheduled_datetime, error_message).
    """
    start_date = medicine.get("start_date")
    end_date = medicine.get("end_date")
    frequency = " ".join(
        str(medicine.get("frequency", "")).strip().lower().split()
    )
    reminder_time = str(medicine.get("reminder_time", "")).strip()

    if not start_date or not end_date:
        return None, "Medicine start_date and end_date are required for reminders."

    try:
        start_day = datetime.strptime(str(start_date), "%Y-%m-%d").date()
        end_day = datetime.strptime(str(end_date), "%Y-%m-%d").date()
    except ValueError:
        return None, "Medicine dates must use YYYY-MM-DD format."

    if end_day < start_day:
        return None, "Medicine end_date cannot be before start_date."

    today = now.date()
    if not (start_day <= today <= end_day):
        return None, "Medicine is outside its active start/end date range."

    # This reminder implementation supports once-daily schedules only.
    once_daily_values = {
        "once daily", "once a day", "daily", "1 time daily",
        "1 time a day", "once/day"
    }
    if frequency not in once_daily_values:
        return None, (
            "Automatic late-dose alerts currently support Once daily only. "
            "Multiple daily doses need separate reminder times."
        )

    try:
        hour_text, minute_text = reminder_time.split(":")
        hour, minute = int(hour_text), int(minute_text)
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            raise ValueError
    except (ValueError, TypeError):
        return None, "Medicine reminder_time must use HH:MM format."

    scheduled_at = datetime(
        today.year, today.month, today.day,
        hour, minute, tzinfo=IST
    )
    return scheduled_at, None


def create_late_medicine_notification(
    database, medicine_id, medicine, caregiver_uid, now
):
    scheduled_at, schedule_error = parse_medicine_schedule(medicine, now)
    if schedule_error:
        return False, None, schedule_error

    if now <= scheduled_at:
        return False, None, "The scheduled reminder time has not passed."

    late_by_minutes = int((now - scheduled_at).total_seconds() // 60)
    medicine_name = medicine.get("medicine_name", "Medicine")
    dose_date = now.strftime("%Y-%m-%d")

    # One alert per medicine per scheduled calendar day.
    notification_id = f"late_medicine_{medicine_id}_{dose_date}"
    notification_ref = (
        database.collection("notifications").document(notification_id)
    )

    if notification_ref.get().exists:
        return False, notification_id, None

    reminder_time = scheduled_at.strftime("%H:%M")
    taken_time = now.strftime("%H:%M")

    notification_ref.set({
        "patient_id": "primary_patient",
        "title": "Medicine given late",
        "message": (
            f"{medicine_name} was marked as skipped and later recorded as taken. "
            f"Scheduled time: {reminder_time}. "
            f"Recorded taken time: {now.strftime('%I:%M %p')} IST. "
            f"Delay: {late_by_minutes} minutes."
        ),
        "type": "late_medicine",
        "status": "Unread",
        "medicine_id": medicine_id,
        "medicine_name": medicine_name,
        "scheduled_time": reminder_time,
        "taken_time": taken_time,
        "dose_date": dose_date,
        "late_by_minutes": late_by_minutes,
        "recipient_roles": ["admin", "caregiver"],
        "created_by": caregiver_uid,
        "created_at": firestore.SERVER_TIMESTAMP,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    return True, notification_id, None


@resource_bp.get("/<collection>")
@require_auth("admin", "caregiver")
def list_records(collection):
    if collection not in COLLECTIONS:
        return jsonify({"error": "Unknown resource"}), 404

    database, error = patient_scope()
    if error:
        return error

    docs = (
        database.collection(collection)
        .where("patient_id", "==", "primary_patient")
        .stream()
    )
    records = [{"id": doc.id, **doc.to_dict()} for doc in docs]
    return jsonify(records), 200


@resource_bp.post("/<collection>")
@require_auth("admin", "caregiver")
def create_record(collection):
    if collection not in COLLECTIONS:
        return jsonify({"error": "Unknown resource"}), 404

    permission_error = caregiver_only()
    if permission_error:
        return permission_error

    database, error = patient_scope()
    if error:
        return error

    data = request.get_json(silent=True) or {}
    data = {key: value for key, value in data.items()
            if key not in PROTECTED_FIELDS}

    if not data:
        return jsonify({"error": "Enter record details"}), 400

    if collection == "medicines":
        for field in ("start_date", "end_date", "reminder_time", "frequency"):
            if not str(data.get(field, "")).strip():
                return jsonify({"error": f"{field} is required for medicine scheduling"}), 400

    if collection == "notifications":
        # Caregivers can create notifications, but their initial status is always Unread.
        data["status"] = "Unread"

    if collection in STATUS_VALUES:
        status = data.get("status")
        if status and status not in STATUS_VALUES[collection]:
            return jsonify({
                "error": "Invalid status",
                "allowed": STATUS_VALUES[collection]
            }), 400

        defaults = {
            "medicines": "Pending",
            "activities": "Planned",
            "appointments": "Scheduled",
            "notifications": "Unread"
        }
        data.setdefault("status", defaults[collection])

    data.update({
        "patient_id": "primary_patient",
        "created_by": g.user["uid"],
        "created_at": firestore.SERVER_TIMESTAMP,
        "updated_at": firestore.SERVER_TIMESTAMP
    })

    ref = database.collection(collection).document()
    ref.set(data)
    return jsonify({
        "message": "Record created successfully",
        "id": ref.id
    }), 201


@resource_bp.put("/<collection>/<record_id>")
@require_auth("admin", "caregiver")
def update_record(collection, record_id):
    if collection not in COLLECTIONS:
        return jsonify({"error": "Unknown resource"}), 404

    # Admins may only change a notification's Read/Unread status.
    # Caregivers may update care records, but cannot change notification status.
    data = request.get_json(silent=True) or {}
    if g.user["role"] == "admin":
        if collection != "notifications" or set(data.keys()) != {"status"}:
            return jsonify({
                "error": "Administrators may only update notification Read/Unread status"
            }), 403
    elif collection == "notifications" and "status" in data:
        return jsonify({
            "error": "Only administrators can change notification Read/Unread status"
        }), 403
    elif g.user["role"] != "caregiver":
        return jsonify({"error": "Forbidden"}), 403

    database, error = patient_scope()
    if error:
        return error

    ref = database.collection(collection).document(record_id)
    doc = ref.get()
    if not doc.exists or doc.to_dict().get("patient_id") != "primary_patient":
        return jsonify({"error": "Record not found"}), 404

    existing_data = doc.to_dict()
    data = {key: value for key, value in data.items()
            if key not in PROTECTED_FIELDS}

    if not data:
        return jsonify({"error": "No editable fields supplied"}), 400

    if collection in STATUS_VALUES and "status" in data:
        if data["status"] not in STATUS_VALUES[collection]:
            return jsonify({
                "error": "Invalid status",
                "allowed": STATUS_VALUES[collection]
            }), 400

    now = datetime.now(IST)
    late_alert_created = False
    schedule_note = None

    # Alert only for a same-day Skipped -> Taken transition.
    if (
        collection == "medicines"
        and existing_data.get("status") == "Skipped"
        and data.get("status") == "Taken"
    ):
        medicine_for_schedule = {**existing_data, **data}
        created, notification_id, schedule_note = (
            create_late_medicine_notification(
                database=database,
                medicine_id=record_id,
                medicine=medicine_for_schedule,
                caregiver_uid=g.user["uid"],
                now=now
            )
        )
        data["taken_at"] = now.isoformat()
        if created:
            data["late_dose_alerted"] = True
            data["late_dose_notification_id"] = notification_id
            late_alert_created = True

    data["updated_at"] = firestore.SERVER_TIMESTAMP
    ref.update(data)

    response = {"message": "Record updated successfully"}
    if collection == "medicines" and data.get("status") == "Taken":
        response["late_medicine_notification_created"] = late_alert_created
        if schedule_note:
            response["notification_note"] = schedule_note

    return jsonify(response), 200


@resource_bp.delete("/<collection>/<record_id>")
@require_auth("admin", "caregiver")
def delete_record(collection, record_id):
    if collection not in COLLECTIONS:
        return jsonify({"error": "Unknown resource"}), 404

    permission_error = caregiver_only()
    if permission_error:
        return permission_error

    database, error = patient_scope()
    if error:
        return error

    ref = database.collection(collection).document(record_id)
    doc = ref.get()
    if not doc.exists or doc.to_dict().get("patient_id") != "primary_patient":
        return jsonify({"error": "Record not found"}), 404

    ref.delete()
    return jsonify({"message": "Record deleted successfully"}), 200
