from flask import Blueprint, request, jsonify
from firebase_config import db, firebase_auth
from middleware.auth_middleware import require_auth

caregiver_bp = Blueprint("caregiver", __name__)


@caregiver_bp.route("/caregivers", methods=["GET"])
@require_auth("admin")
def get_caregivers():
    database = db()
    if database is None:
        return jsonify({"error": "Firebase is not configured"}), 503

    caregivers = []
    for doc in database.collection("caregivers").stream():
        item = doc.to_dict() or {}
        item["uid"] = doc.id
        caregivers.append(item)

    return jsonify({"caregivers": caregivers}), 200


@caregiver_bp.route("/caregivers", methods=["POST"])
@require_auth("admin")
def create_caregiver():
    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
   
    if not name or not email or not password:
        return jsonify({
            "error": "Name, email and password are required"
        }), 400

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400

    database = db()
    auth = firebase_auth()
    if database is None or auth is None:
        return jsonify({"error": "Firebase is not configured"}), 503

    try:
        # Confirm that the requested patient exists.


        user = auth.create_user(
            email=email,
            password=password,
            display_name=name,
            disabled=False
        )

        database.collection("caregivers").document(user.uid).set({
            "name": name,
            "email": email,
            "assigned_patient_id": None,
            "active": True,
            "role": "caregiver"
        })

        return jsonify({
            "message": "Caregiver created successfully",
            "uid": user.uid
        }), 201

    except Exception as exc:
        # If the Auth account was created but the profile write failed,
        # remove the Auth account to avoid leaving an incomplete caregiver.
        try:
            if "user" in locals():
                auth.delete_user(user.uid)
        except Exception:
            pass
        return jsonify({"error": str(exc)}), 400


@caregiver_bp.route("/caregivers/<caregiver_id>", methods=["PATCH"])
@require_auth("admin")
def update_caregiver(caregiver_id):
    data = request.get_json(silent=True) or {}

    database = db()
    auth = firebase_auth()
    if database is None or auth is None:
        return jsonify({"error": "Firebase is not configured"}), 503

    caregiver_ref = database.collection("caregivers").document(caregiver_id)
    caregiver_doc = caregiver_ref.get()

    if not caregiver_doc.exists:
        return jsonify({"error": "Caregiver not found"}), 404

    updates = {}

    if "assigned_patient_id" in data:
        patient_id = str(data.get("assigned_patient_id", "")).strip()
        if not patient_id:
            return jsonify({"error": "assigned_patient_id cannot be empty"}), 400

        patient = database.collection("patients").document(patient_id).get()
        if not patient.exists:
            return jsonify({"error": "Assigned patient was not found"}), 404

        updates["assigned_patient_id"] = patient_id

    if "active" in data:
        if not isinstance(data["active"], bool):
            return jsonify({"error": "active must be true or false"}), 400

        updates["active"] = data["active"]

    if not updates:
        return jsonify({"error": "No valid fields provided"}), 400

    try:
        caregiver_ref.update(updates)

        if "active" in updates:
            auth.update_user(caregiver_id, disabled=not updates["active"])

        return jsonify({
            "message": "Caregiver updated successfully",
            "updated_fields": updates
        }), 200

    except Exception as exc:
        return jsonify({"error": str(exc)}), 400
