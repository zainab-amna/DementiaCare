from flask import Blueprint, request, jsonify, g
from firebase_config import db
from middleware.auth_middleware import require_auth
from google.cloud import firestore

patient_bp = Blueprint("patient", __name__)
PATIENT_ID = "primary_patient"

@patient_bp.get("/patient")
@require_auth("admin", "caregiver")
def get_patient():
    database = db()
    user = g.user
    if user["role"] == "caregiver":
        caregiver = database.collection("caregivers").document(user["uid"]).get()
        assigned = caregiver.to_dict().get("assigned_patient_id") if caregiver.exists else None
        if assigned != PATIENT_ID:
            return jsonify({"error": "No patient is assigned to this caregiver"}), 404
    doc = database.collection("patients").document(PATIENT_ID).get()
    return (jsonify(doc.to_dict()), 200) if doc.exists else (jsonify({"error": "Patient has not been created"}), 404)

@patient_bp.put("/patient")
@require_auth("admin")
def upsert_patient():
    data = request.get_json(silent=True) or {}
    allowed = {"full_name", "age", "gender", "medical_information", "emergency_contact"}
    clean = {k: data[k] for k in allowed if k in data}
    if not clean:
        return jsonify({"error": "No valid patient fields supplied"}), 400
    if "full_name" in clean and not str(clean["full_name"]).strip():
        return jsonify({"error": "Patient name cannot be empty"}), 400
    database = db()
    clean["updated_at"] = firestore.SERVER_TIMESTAMP
    database.collection("patients").document(PATIENT_ID).set(clean, merge=True)
    return jsonify({"message": "Patient saved", "patient_id": PATIENT_ID})

@patient_bp.post("/patient/assign")
@require_auth("admin")
def assign_caregiver():
    data = request.get_json(silent=True) or {}
    uid = str(data.get("caregiver_uid", "")).strip()
    if not uid:
        return jsonify({"error": "caregiver_uid is required"}), 400
    database = db()
    patient_ref = database.collection("patients").document(PATIENT_ID)
    caregiver_ref = database.collection("caregivers").document(uid)
    transaction = database.transaction()

    @firestore.transactional
    def apply(tx):
        patient = patient_ref.get(transaction=tx)
        caregiver = caregiver_ref.get(transaction=tx)
        if not caregiver.exists:
            raise ValueError("Caregiver not found")
        previous = patient.to_dict().get("caregiver_id") if patient.exists else None
        if previous and previous != uid:
            tx.update(database.collection("caregivers").document(previous), {"assigned_patient_id": None})
        tx.set(patient_ref, {"caregiver_id": uid, "updated_at": firestore.SERVER_TIMESTAMP}, merge=True)
        tx.update(caregiver_ref, {"assigned_patient_id": PATIENT_ID})
    try:
        apply(transaction)
        return jsonify({"message": "Caregiver assigned"})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400

@patient_bp.delete("/patient/assign")
@require_auth("admin")
def unassign_caregiver():
    database = db()
    patient_ref = database.collection("patients").document(PATIENT_ID)
    patient = patient_ref.get()
    if patient.exists:
        old = patient.to_dict().get("caregiver_id")
        if old:
            database.collection("caregivers").document(old).update({"assigned_patient_id": None})
        patient_ref.update({"caregiver_id": None})
    return jsonify({"message": "Caregiver unassigned"})
