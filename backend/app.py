import os
import json
import urllib.request
import urllib.error
import firebase_admin

from datetime import date, datetime
from zoneinfo import ZoneInfo
from helpers.auth_middleware import token_required
from firebase_admin import credentials, firestore, auth
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv
# Load environment variables
load_dotenv()

# Create Flask application
app = Flask(__name__)

# Enable frontend communication
CORS(app, resources={
    r"/api/*": {
        "origins": ["http://localhost:5500"]
    }
})

# Initialize Firebase
if not firebase_admin._apps:

    firebase_credentials_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")

    if not firebase_credentials_path:
        raise ValueError("Firebase credentials path is missing in .env file")

    cred = credentials.Certificate(firebase_credentials_path)
    firebase_admin.initialize_app(cred)

# Connect to Firestore
db = firestore.client()


# Home API
@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "DementiaCare Backend is running!",
        "status": "success"
    })


# Health API
@app.route("/api/health", methods=["GET"])

def health():
    return jsonify({
        "status": "healthy",
        "module": "Backend and Database"
    })


@app.route("/api/firebase-test", methods=["GET"])
@token_required
def firebase_test():
    try:
        db.collection("connection_test").limit(1).get()

        return jsonify({
            "status": "success",
            "message": "Firebase Firestore connected successfully!"
        })

    except Exception:
        app.logger.exception("Firebase connection test failed")

        return jsonify({
            "status": "error",
            "message": "Firebase connection failed. Check backend logs."
        }), 500

# Patient Registration API
@app.route("/api/patients", methods=["POST"])
@token_required
def register_patient():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        full_name = data.get("full_name")
        age = data.get("age")
        gender = data.get("gender")
        caregiver_id = request.caregiver_id

        # Validate required fields
        if not all([full_name, gender]) or age is None:
            return jsonify({
                "status": "error",
                "message": "Full name, age, gender are required"
            }), 400

        if not all(
            isinstance(value, str) and value.strip()
            for value in [full_name, gender]
        ):
            return jsonify({
                "status": "error",
                "message": "Name and gender must be valid text"
            }), 400

        if isinstance(age, bool) or not isinstance(age, int) or not 0 <= age <= 120:
            return jsonify({
                "status": "error",
                "message": "Age must be a valid number between 0 and 120"
            }), 400

        # Validate optional patient fields
        phone_number = data.get("phone_number")
        address = data.get("address")

        if phone_number is not None and not isinstance(phone_number, str):
            return jsonify({
                "status": "error",
                "message": "Phone number must be text"
            }), 400

        if address is not None and not isinstance(address, str):
            return jsonify({
                "status": "error",
                "message": "Address must be text"
            }), 400

        phone_number = phone_number.strip() if phone_number else ""
        address = address.strip() if address else ""

        # Prepare patient information
        patient_data = {
            "full_name": full_name.strip(),
            "age": age,
            "gender": gender.strip(),
            "caregiver_id": caregiver_id,
            "phone_number": phone_number,
            "address": address,
            "created_at": firestore.SERVER_TIMESTAMP
        }

        # Create a new patient document in Firestore
        patient_ref = db.collection("patients").document()

        patient_data["patient_id"] = patient_ref.id

        patient_ref.set(patient_data)

        return jsonify({
            "status": "success",
            "message": "Patient registered successfully!",
            "patient_id": patient_ref.id
        }), 201

    except Exception:
        app.logger.exception("Patient registration failed")

        return jsonify({
            "status": "error",
            "message": "Unable to register patient"
        }), 500

        # Get All Patients API

@app.route("/api/patients", methods=["GET"])
@token_required
def get_all_patients():
    try:
        caregiver_id = request.caregiver_id

        patients = db.collection("patients").where(
            "caregiver_id", "==", caregiver_id
        ).stream()

        patient_list = []

        for patient in patients:
            patient_data = patient.to_dict()

            if patient_data.get("created_at"):
                patient_data["created_at"] = (
                    patient_data["created_at"].isoformat()
                )

            patient_list.append(patient_data)

        return jsonify({
            "status": "success",
            "total_patients": len(patient_list),
            "patients": patient_list
        }), 200

    except Exception:
        app.logger.exception("Fetching patients failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve patients"
        }), 500


    # Get Patient by ID API
@app.route("/api/patients/<patient_id>", methods=["GET"])
@token_required
def get_patient(patient_id):
    try:
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({"error": "Patient not found"}), 404

        if patient_data.get("created_at"):
            patient_data["created_at"] = patient_data["created_at"].isoformat()

        return jsonify({
            "status": "success",
            "patient": patient_data
        }), 200

    except Exception:
        app.logger.exception("Fetching patient failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve patient"
        }), 500

    # Update Patient API
@app.route("/api/patients/<patient_id>", methods=["PUT"])
@token_required
def update_patient(patient_id):
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict) or not data:
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON data"
            }), 400

        # Check whether patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404
        
        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
             }), 404

        # Fields allowed to be updated
        allowed_fields = [
            "full_name",
            "age",
            "gender",
            "phone_number",
            "address"
        ]

        updated_data = {}

        for field in allowed_fields:
            if field in data:
                updated_data[field] = data[field]

        if not updated_data:
            return jsonify({
                "status": "error",
                "message": "No valid fields provided for update"
            }), 400

        # Validate text fields
        for field in ["full_name", "gender", "phone_number", "address"]:
            if field in updated_data:
                value = updated_data[field]

                if not isinstance(value, str):
                    return jsonify({
                        "status": "error",
                        "message": field + " must be valid text"
                    }), 400

                if field in ["full_name", "gender"] and not value.strip():
                    return jsonify({
                        "status": "error",
                        "message": field + " cannot be empty"
                    }), 400

                updated_data[field] = value.strip()

        # Validate age
        if "age" in updated_data:
            age = updated_data["age"]

            if isinstance(age, bool) or not isinstance(age, int) or not 0 <= age <= 120:
                return jsonify({
                    "status": "error",
                    "message": "Age must be a valid number between 0 and 120"
                }), 400

        # Update Firestore document
        patient_ref.update(updated_data)

        return jsonify({
            "status": "success",
            "message": "Patient details updated successfully!"
        }), 200

    except Exception:
        app.logger.exception("Patient update failed")

        return jsonify({
            "status": "error",
            "message": "Unable to update patient details"
        }), 500

    # Delete Patient API
@app.route("/api/patients/<patient_id>", methods=["DELETE"])
@token_required
def delete_patient(patient_id):
    try:
        patient_ref = db.collection("patients").document(patient_id)

        # Check whether patient exists
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Delete patient from Firestore
        patient_ref.delete()

        return jsonify({
            "status": "success",
            "message": "Patient deleted successfully!"
        }), 200

    except Exception:
        app.logger.exception("Patient deletion failed")

        return jsonify({
            "status": "error",
            "message": "Unable to delete patient"
        }), 500

        # Add Medicine API
@app.route("/api/medicines", methods=["POST"])
@token_required
def add_medicine():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        patient_id = data.get("patient_id")
        medicine_name = data.get("medicine_name")
        dosage = data.get("dosage")
        frequency = data.get("frequency")
        reminder_time = data.get("reminder_time")
        reminder_date = data.get("reminder_date")

        # Validate required fields
        required_fields = {
            "patient_id": patient_id,
            "medicine_name": medicine_name,
            "dosage": dosage,
            "frequency": frequency,
            "reminder_time": reminder_time,
            "reminder_date": reminder_date
        }

        for field, value in required_fields.items():
            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " must be valid text"
                }), 400
            required_fields[field] = value.strip()

        patient_id = required_fields["patient_id"]
        medicine_name = required_fields["medicine_name"]
        dosage = required_fields["dosage"]
        frequency = required_fields["frequency"]
        reminder_time = required_fields["reminder_time"]
        reminder_date = required_fields["reminder_date"]

        instructions = data.get("instructions", "")
        if not isinstance(instructions, str):
            return jsonify({
                "status": "error",
                "message": "instructions must be text"
            }), 400
        instructions = instructions.strip()

        try:
            datetime.strptime(reminder_date, "%Y-%m-%d")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "reminder_date must be in YYYY-MM-DD format"
            }), 400

        try:
            datetime.strptime(reminder_time, "%I:%M %p")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "reminder_time must be in HH:MM AM/PM format"
            }), 400

        # Check whether patient exists and belongs to caregiver
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Prepare medicine information
        medicine_data = {
            "patient_id": patient_id,
            "medicine_name": medicine_name,
            "dosage": dosage,
            "frequency": frequency,
            "reminder_time": reminder_time,
            "reminder_date": reminder_date,
            "status": "Pending",
            "instructions": instructions,
            "created_at": firestore.SERVER_TIMESTAMP
        }

        # Save medicine in Firestore
        medicine_ref = db.collection("medicines").document()

        medicine_data["medicine_id"] = medicine_ref.id

        medicine_ref.set(medicine_data)

        return jsonify({
            "status": "success",
            "message": "Medicine added successfully!",
            "medicine_id": medicine_ref.id
        }), 201

    except Exception:
        app.logger.exception("Adding medicine failed")

        return jsonify({
            "status": "error",
            "message": "Unable to add medicine"
        }), 500

    # Get Medicines by Patient ID API
@app.route("/api/patients/<patient_id>/medicines", methods=["GET"])
@token_required
def get_patient_medicines(patient_id):
    try:
        # Check whether patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404
        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
             return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve medicines belonging to this patient
        medicines_ref = db.collection("medicines")
        medicines = medicines_ref.where(
            "patient_id", "==", patient_id
        ).stream()

        medicine_list = []

        for medicine in medicines:
            medicine_data = medicine.to_dict()

            # Convert Firestore timestamp into readable text
            if medicine_data.get("created_at"):
                medicine_data["created_at"] = (
                    medicine_data["created_at"].isoformat()
                )

            medicine_list.append(medicine_data)

        return jsonify({
            "status": "success",
            "patient_id": patient_id,
            "total_medicines": len(medicine_list),
            "medicines": medicine_list
        }), 200

    except Exception:
        app.logger.exception("Fetching patient medicines failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve medicines"
        }), 500
# Mark Medicine as Taken API
@app.route("/api/medicine-reminders/<medicine_id>/status", methods=["PUT"])
@token_required
def update_medicine_reminder_status(medicine_id):
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        new_status = data.get("status")

        if new_status not in ["Taken", "Pending"]:
            return jsonify({
                "status": "error",
                "message": "Status must be Taken or Pending"
            }), 400

        # Find medicine
        medicine_ref = db.collection("medicines").document(medicine_id)
        medicine = medicine_ref.get()

        if not medicine.exists:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        medicine_data = medicine.to_dict()

        # Check patient ownership
        patient_id = medicine_data.get("patient_id")
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        if patient.to_dict().get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        # Update medicine status
        medicine_ref.update({
            "status": new_status
        })

        return jsonify({
            "status": "success",
            "message": "Medicine reminder status updated successfully!",
            "medicine_id": medicine_id,
            "medicine_status": new_status
        }), 200

    except Exception:
        app.logger.exception("Updating medicine reminder status failed")

        return jsonify({
            "status": "error",
            "message": "Unable to update medicine reminder status"
        }), 500   
# Get Upcoming Medicine Reminders API
@app.route("/api/patients/<patient_id>/medicine-reminders", methods=["GET"])
@token_required
def get_medicine_reminders(patient_id):
    try:
        from datetime import datetime
        from zoneinfo import ZoneInfo

        # Get current Indian time
        current_time = datetime.now(ZoneInfo("Asia/Kolkata"))

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve medicines
        medicines = db.collection("medicines").where(
            "patient_id", "==", patient_id
        ).stream()

        reminder_list = []

        for medicine in medicines:
            medicine_data = medicine.to_dict()

            reminder_date = medicine_data.get("reminder_date")
            reminder_time = medicine_data.get("reminder_time")

            if not reminder_date or not reminder_time:
                continue

            # Convert reminder date and time into datetime
            try:
                scheduled_time = datetime.strptime(
                    f"{reminder_date} {reminder_time}",
                    "%Y-%m-%d %I:%M %p"
                ).replace(tzinfo=ZoneInfo("Asia/Kolkata"))
            except (TypeError, ValueError):
                app.logger.warning(
                    "Skipping medicine reminder with invalid date/time format"
                )
                continue

            # Automatically mark as Missed
            if scheduled_time < current_time and medicine_data.get("status") == "Pending":
                db.collection("medicines").document(medicine.id).update({
                    "status": "Missed"
                })
                medicine_data["status"] = "Missed"

            # Include today's and future reminders
            if scheduled_time.date() >= current_time.date():
                if medicine_data.get("created_at"):
                    medicine_data["created_at"] = (
                        medicine_data["created_at"].isoformat()
                    )

                reminder_list.append(medicine_data)

        return jsonify({
            "status": "success",
            "patient_id": patient_id,
            "total_reminders": len(reminder_list),
            "reminders": reminder_list
        }), 200

    except Exception:
        app.logger.exception("Fetching medicine reminders failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve medicine reminders"
        }), 500
    # Update Medicine API

        if not patient.exists:
            return jsonify({
                 "status": "error",
                 "message": "Patient not found"
        }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
          return jsonify({
              "status": "error",
              "message": "Medicine not found"
          }), 404
# Update Medicine API
@app.route("/api/medicines/<medicine_id>", methods=["PUT"])
@token_required
def update_medicine(medicine_id):
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict) or not data:
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON data"
            }), 400

        medicine_ref = db.collection("medicines").document(medicine_id)
        medicine = medicine_ref.get()

        if not medicine.exists:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        medicine_data = medicine.to_dict()
        patient_id = medicine_data.get("patient_id")

        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        allowed_fields = [
            "medicine_name",
            "dosage",
            "frequency",
            "reminder_time",
            "instructions"
        ]

        updated_data = {}

        for field in allowed_fields:
            if field in data:
                updated_data[field] = data[field]

        if not updated_data:
            return jsonify({
                "status": "error",
                "message": "No valid fields provided for update"
            }), 400

        for field, value in updated_data.items():
            if not isinstance(value, str):
                return jsonify({
                    "status": "error",
                    "message": field + " must contain valid text"
                }), 400

            if field != "instructions" and not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " cannot be empty"
                }), 400

            updated_data[field] = value.strip()

        if "reminder_time" in updated_data:
            try:
                datetime.strptime(updated_data["reminder_time"], "%I:%M %p")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "reminder_time must be in HH:MM AM/PM format"
                }), 400

        medicine_ref.update(updated_data)

        return jsonify({
            "status": "success",
            "message": "Medicine details updated successfully!"
        }), 200

    except Exception:
        app.logger.exception("Medicine update failed")
        return jsonify({
            "status": "error",
            "message": "Unable to update medicine"
        }), 500
        
# Delete Medicine API
@app.route("/api/medicines/<medicine_id>", methods=["DELETE"])
@token_required
def delete_medicine(medicine_id):
    try:
        medicine_ref = db.collection("medicines").document(medicine_id)
        medicine = medicine_ref.get()

        if not medicine.exists:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        medicine_data = medicine.to_dict()
        patient_id = medicine_data.get("patient_id")

        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Medicine not found"
            }), 404

        medicine_ref.delete()

        return jsonify({
            "status": "success",
            "message": "Medicine deleted successfully!"
        }), 200

    except Exception:
        app.logger.exception("Medicine deletion failed")

        return jsonify({
            "status": "error",
            "message": "Unable to delete medicine"
        }), 500


# Add Daily Activity API
@app.route("/api/daily-activities", methods=["POST"])
@token_required
def add_daily_activity():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        patient_id = data.get("patient_id")
        activity_name = data.get("activity_name")
        description = data.get("description")
        activity_date = data.get("activity_date")
        activity_time = data.get("activity_time")
        status = data.get("status", "Pending")

        required_fields = {
            "patient_id": patient_id,
            "activity_name": activity_name,
            "description": description,
            "activity_date": activity_date,
            "activity_time": activity_time
        }

        for field, value in required_fields.items():
            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " must be valid text"
                }), 400
            required_fields[field] = value.strip()

        patient_id = required_fields["patient_id"]
        activity_name = required_fields["activity_name"]
        description = required_fields["description"]
        activity_date = required_fields["activity_date"]
        activity_time = required_fields["activity_time"]

        try:
            datetime.strptime(activity_date, "%Y-%m-%d")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "activity_date must be in YYYY-MM-DD format"
            }), 400

        try:
            datetime.strptime(activity_time, "%I:%M %p")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "activity_time must be in HH:MM AM/PM format"
            }), 400

        if not isinstance(status, str) or status not in ["Pending", "Completed"]:
            return jsonify({
                "status": "error",
                "message": "Status must be Pending or Completed"
            }), 400

        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        if status not in ["Pending", "Completed"]:
            return jsonify({
                "status": "error",
                "message": "Status must be Pending or Completed"
            }), 400

        activity_ref = db.collection("daily_activities").document()

        activity_data = {
            "activity_id": activity_ref.id,
            "patient_id": patient_id,
            "activity_name": activity_name.strip(),
            "description": description.strip(),
            "activity_date": activity_date,
            "activity_time": activity_time,
            "status": status,
            "created_at": firestore.SERVER_TIMESTAMP
        }

        activity_ref.set(activity_data)

        return jsonify({
            "status": "success",
            "message": "Daily activity added successfully!",
            "activity_id": activity_ref.id
        }), 201

    except Exception:
        app.logger.exception("Adding daily activity failed")

        return jsonify({
            "status": "error",
            "message": "Unable to add daily activity"
        }), 500

# Update Daily Activity API
@app.route("/api/daily-activities/<activity_id>", methods=["PUT"])
@token_required
def update_daily_activity(activity_id):
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict) or not data:
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON data"
            }), 400

        # Check whether activity exists
        activity_ref = db.collection("daily_activities").document(activity_id)
        activity = activity_ref.get()

        if not activity.exists:
            return jsonify({
                "status": "error",
                "message": "Activity not found"
            }), 404

        activity_data = activity.to_dict()
        patient_id = activity_data.get("patient_id")

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Activity not found"
            }), 404

        # Fields allowed to be updated
        allowed_fields = [
            "activity_name",
            "description",
            "activity_date",
            "activity_time",
            "status"
        ]

        updated_data = {}

        for field in allowed_fields:
            if field in data:
                updated_data[field] = data[field]

        if not updated_data:
            return jsonify({
                "status": "error",
                "message": "No valid fields provided for update"
            }), 400

        # Validate updated fields
        for field, value in updated_data.items():
            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " must contain valid text"
                }), 400

            updated_data[field] = value.strip()

        if "status" in updated_data:
            if updated_data["status"] not in ["Pending", "Completed"]:
                return jsonify({
                    "status": "error",
                    "message": "Status must be Pending or Completed"
                }), 400

        if "activity_date" in updated_data:
            try:
                datetime.strptime(updated_data["activity_date"], "%Y-%m-%d")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "activity_date must be in YYYY-MM-DD format"
                }), 400

        if "activity_time" in updated_data:
            try:
                datetime.strptime(updated_data["activity_time"], "%I:%M %p")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "activity_time must be in HH:MM AM/PM format"
                }), 400

        activity_ref.update(updated_data)

        return jsonify({
            "status": "success",
            "message": "Daily activity updated successfully!"
        }), 200

    except Exception:
        app.logger.exception("Daily activity update failed")

        return jsonify({
            "status": "error",
            "message": "Unable to update daily activity"
        }), 500


# Delete Daily Activity API
@app.route("/api/daily-activities/<activity_id>", methods=["DELETE"])
@token_required
def delete_daily_activity(activity_id):
    try:
        # Check whether activity exists
        activity_ref = db.collection("daily_activities").document(activity_id)
        activity = activity_ref.get()

        if not activity.exists:
            return jsonify({
                "status": "error",
                "message": "Activity not found"
            }), 404

        activity_data = activity.to_dict()
        patient_id = activity_data.get("patient_id")

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Activity not found"
            }), 404

        # Delete activity
        activity_ref.delete()

        return jsonify({
            "status": "success",
            "message": "Daily activity deleted successfully!"
        }), 200

    except Exception:
        app.logger.exception("Daily activity deletion failed")

        return jsonify({
            "status": "error",
            "message": "Unable to delete daily activity"
        }), 500
    # Add Appointment API
@app.route("/api/appointments", methods=["POST"])
@token_required
def add_appointment():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        patient_id = data.get("patient_id")
        doctor_name = data.get("doctor_name")
        appointment_date = data.get("appointment_date")
        appointment_time = data.get("appointment_time")
        hospital_name = data.get("hospital_name")
        reason = data.get("reason")

        # Validate required fields
        required_fields = {
            "patient_id": patient_id,
            "doctor_name": doctor_name,
            "appointment_date": appointment_date,
            "appointment_time": appointment_time
        }

        for field, value in required_fields.items():
            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " must be valid text"
                }), 400
            required_fields[field] = value.strip()

        patient_id = required_fields["patient_id"]
        doctor_name = required_fields["doctor_name"]
        appointment_date = required_fields["appointment_date"]
        appointment_time = required_fields["appointment_time"]

        for field, value in [("hospital_name", hospital_name), ("reason", reason)]:
            if value is not None and not isinstance(value, str):
                return jsonify({
                    "status": "error",
                    "message": field + " must be text"
                }), 400

        hospital_name = hospital_name.strip() if hospital_name else ""
        reason = reason.strip() if reason else ""

        try:
            datetime.strptime(appointment_date, "%Y-%m-%d")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "appointment_date must be in YYYY-MM-DD format"
            }), 400

        try:
            datetime.strptime(appointment_time, "%I:%M %p")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "appointment_time must be in HH:MM AM/PM format"
            }), 400

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Prepare appointment information
        appointment_data = {
            "patient_id": patient_id,
            "doctor_name": doctor_name,
            "appointment_date": appointment_date,
            "appointment_time": appointment_time,
            "hospital_name": hospital_name,
            "reason": reason,
            "status": "Scheduled",
            "created_at": firestore.SERVER_TIMESTAMP
        }

        # Save appointment
        appointment_ref = db.collection("appointments").document()
        appointment_data["appointment_id"] = appointment_ref.id
        appointment_ref.set(appointment_data)

        return jsonify({
            "status": "success",
            "message": "Appointment scheduled successfully!",
            "appointment_id": appointment_ref.id
        }), 201

    except Exception:
        app.logger.exception("Adding appointment failed")

        return jsonify({
            "status": "error",
            "message": "Unable to schedule appointment"
        }), 500
# Get Appointments by Patient ID API
@app.route("/api/patients/<patient_id>/appointments", methods=["GET"])
@token_required
def get_patient_appointments(patient_id):
    try:
        # Check patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Check caregiver ownership
        patient_data = patient.to_dict()
        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve appointments
        appointments = db.collection("appointments").where(
            "patient_id", "==", patient_id
        ).stream()

        appointment_list = []

        for appointment in appointments:
            appointment_data = appointment.to_dict()

            if appointment_data.get("created_at"):
                appointment_data["created_at"] = (
                    appointment_data["created_at"].isoformat()
                )

            appointment_list.append(appointment_data)

        return jsonify({
            "status": "success",
            "patient_id": patient_id,
            "total_appointments": len(appointment_list),
            "appointments": appointment_list
        }), 200

    except Exception:
        app.logger.exception("Fetching appointments failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve appointments"
        }), 500
# Update Appointment API
@app.route("/api/appointments/<appointment_id>", methods=["PUT"])
@token_required
def update_appointment(appointment_id):
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        # Find appointment
        appointment_ref = db.collection("appointments").document(appointment_id)
        appointment = appointment_ref.get()

        if not appointment.exists:
            return jsonify({
                "status": "error",
                "message": "Appointment not found"
            }), 404

        appointment_data = appointment.to_dict()

        # Check patient ownership
        patient_id = appointment_data.get("patient_id")
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists or patient.to_dict().get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Appointment not found"
            }), 404

        # Allow only these fields to be updated
        allowed_fields = [
            "doctor_name",
            "appointment_date",
            "appointment_time",
            "hospital_name",
            "reason",
            "status"
        ]

        update_data = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        if not update_data:
            return jsonify({
                "status": "error",
                "message": "No valid fields provided for update"
            }), 400

        # Validate appointment fields
        for field, value in update_data.items():
            if field == "status":
                if not isinstance(value, str) or value not in [
                    "Scheduled", "Completed", "Cancelled"
                ]:
                    return jsonify({
                        "status": "error",
                        "message": "Invalid appointment status"
                    }), 400
                continue

            if not isinstance(value, str):
                return jsonify({
                    "status": "error",
                    "message": field + " must be text"
                }), 400

            if field in ["doctor_name", "appointment_date", "appointment_time"] and not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " cannot be empty"
                }), 400

            update_data[field] = value.strip()

        if "appointment_date" in update_data:
            try:
                datetime.strptime(update_data["appointment_date"], "%Y-%m-%d")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "appointment_date must be in YYYY-MM-DD format"
                }), 400

        if "appointment_time" in update_data:
            try:
                datetime.strptime(update_data["appointment_time"], "%I:%M %p")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "appointment_time must be in HH:MM AM/PM format"
                }), 400

        appointment_ref.update(update_data)

        return jsonify({
            "status": "success",
            "message": "Appointment updated successfully!",
            "appointment_id": appointment_id
        }), 200

    except Exception:
        app.logger.exception("Updating appointment failed")

        return jsonify({
            "status": "error",
            "message": "Unable to update appointment"
        }), 500
# Delete Appointment API
@app.route("/api/appointments/<appointment_id>", methods=["DELETE"])
@token_required
def delete_appointment(appointment_id):
    try:
        # Find appointment
        appointment_ref = db.collection("appointments").document(appointment_id)
        appointment = appointment_ref.get()

        if not appointment.exists:
            return jsonify({
                "status": "error",
                "message": "Appointment not found"
            }), 404

        appointment_data = appointment.to_dict()

        # Check patient ownership
        patient_id = appointment_data.get("patient_id")
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists or patient.to_dict().get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Appointment not found"
            }), 404

        # Delete appointment
        appointment_ref.delete()

        return jsonify({
            "status": "success",
            "message": "Appointment deleted successfully!",
            "appointment_id": appointment_id
        }), 200

    except Exception:
        app.logger.exception("Deleting appointment failed")

        return jsonify({
            "status": "error",
            "message": "Unable to delete appointment"
        }), 500

# Add Memory Journal API
@app.route("/api/memories", methods=["POST"])
@token_required
def add_memory():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        patient_id = data.get("patient_id")
        title = data.get("title")
        description = data.get("description")
        memory_date = data.get("memory_date")

        # Validate required fields
        required_fields = {
            "patient_id": patient_id,
            "title": title,
            "description": description,
            "memory_date": memory_date
        }

        for field, value in required_fields.items():
            if not isinstance(value, str) or not value.strip():
                return jsonify({
                    "status": "error",
                    "message": field + " must be valid text"
                }), 400
            required_fields[field] = value.strip()

        patient_id = required_fields["patient_id"]
        title = required_fields["title"]
        description = required_fields["description"]
        memory_date = required_fields["memory_date"]

        try:
            datetime.strptime(memory_date, "%Y-%m-%d")
        except ValueError:
            return jsonify({
                "status": "error",
                "message": "memory_date must be in YYYY-MM-DD format"
            }), 400

        # Check patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Check caregiver ownership
        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Prepare memory information
        memory_data = {
            "patient_id": patient_id,
            "title": title,
            "description": description,
            "memory_date": memory_date,
            "created_at": firestore.SERVER_TIMESTAMP
        }

        # Save memory in Firestore
        memory_ref = db.collection("memories").document()
        memory_data["memory_id"] = memory_ref.id
        memory_ref.set(memory_data)

        return jsonify({
            "status": "success",
            "message": "Memory added successfully!",
            "memory_id": memory_ref.id
        }), 201

    except Exception:
        app.logger.exception("Adding memory failed")

        return jsonify({
            "status": "error",
            "message": "Unable to add memory"
        }), 500

# Get Memories by Patient ID API
@app.route("/api/patients/<patient_id>/memories", methods=["GET"])
@token_required
def get_patient_memories(patient_id):
    try:
        # Check whether patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Check caregiver ownership
        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve memories
        memories_ref = db.collection("memories")
        memories = memories_ref.where(
            "patient_id", "==", patient_id
        ).stream()

        memory_list = []

        for memory in memories:
            memory_data = memory.to_dict()

            if memory_data.get("created_at"):
                memory_data["created_at"] = str(
                    memory_data["created_at"]
                )

            memory_list.append(memory_data)

        return jsonify({
            "status": "success",
            "patient_id": patient_id,
            "total_memories": len(memory_list),
            "memories": memory_list
        }), 200

    except Exception:
        app.logger.exception("Fetching memories failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve memories"
        }), 500

# Update Memory API
@app.route("/api/memories/<memory_id>", methods=["PUT"])
@token_required
def update_memory(memory_id):
    try:
        data = request.get_json()

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Request must contain valid JSON"
            }), 400

        # Check whether memory exists
        memory_ref = db.collection("memories").document(memory_id)
        memory = memory_ref.get()

        if not memory.exists:
            return jsonify({
                "status": "error",
                "message": "Memory not found"
            }), 404

        memory_data = memory.to_dict()
        patient_id = memory_data.get("patient_id")

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Memory not found"
            }), 404

        # Fields allowed to be updated
        allowed_fields = [
            "title",
            "description",
            "memory_date"
        ]

        updated_data = {}

        for field in allowed_fields:
            if field in data:
                value = data[field]

                if not isinstance(value, str) or not value.strip():
                    return jsonify({
                        "status": "error",
                        "message": field + " must contain valid text"
                    }), 400

                updated_data[field] = value.strip()

        if not updated_data:
            return jsonify({
                "status": "error",
                "message": "No valid fields provided for update"
            }), 400

        # Validate memory date
        if "memory_date" in updated_data:
            try:
                datetime.strptime(updated_data["memory_date"], "%Y-%m-%d")
            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "memory_date must be in YYYY-MM-DD format"
                }), 400

        # Update memory in Firestore
        memory_ref.update(updated_data)

        return jsonify({
            "status": "success",
            "message": "Memory updated successfully!"
        }), 200

    except Exception:
        app.logger.exception("Updating memory failed")

        return jsonify({
            "status": "error",
            "message": "Unable to update memory"
        }), 500


# Delete Memory API
@app.route("/api/memories/<memory_id>", methods=["DELETE"])
@token_required
def delete_memory(memory_id):
    try:
        # Check whether memory exists
        memory_ref = db.collection("memories").document(memory_id)
        memory = memory_ref.get()

        if not memory.exists:
            return jsonify({
                "status": "error",
                "message": "Memory not found"
            }), 404

        memory_data = memory.to_dict()
        patient_id = memory_data.get("patient_id")

        # Check patient ownership
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Memory not found"
            }), 404

        # Delete memory from Firestore
        memory_ref.delete()

        return jsonify({
            "status": "success",
            "message": "Memory deleted successfully!"
        }), 200

    except Exception:
        app.logger.exception("Deleting memory failed")

        return jsonify({
            "status": "error",
            "message": "Unable to delete memory"
        }), 500


# Patient Dashboard API
@app.route("/api/dashboard/<patient_id>", methods=["GET"])
@token_required
def get_patient_dashboard(patient_id):
    try:
        # Check whether patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()
        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Check caregiver ownership
        patient_data = patient.to_dict()
        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve medicines
        medicines = list(
            db.collection("medicines")
            .where("patient_id", "==", patient_id)
            .stream()
        )

        # Retrieve daily activities
        activities = list(
            db.collection("daily_activities")
            .where("patient_id", "==", patient_id)
            .stream()
        )

        # Retrieve appointments
        appointments = list(
            db.collection("appointments")
            .where("patient_id", "==", patient_id)
            .stream()
        )

        # Retrieve memories
        memories = list(
            db.collection("memories")
            .where("patient_id", "==", patient_id)
            .stream()
        )

        # Calculate dashboard counts
        pending_medicines = sum(
            1 for medicine in medicines
            if medicine.to_dict().get("status") == "Pending"
        )

        pending_activities = sum(
            1 for activity in activities
            if activity.to_dict().get("status") == "Pending"
        )

        upcoming_appointments = sum(
            1 for appointment in appointments
            if appointment.to_dict().get("status") == "Scheduled"
        )

        return jsonify({
            "status": "success",
            "message": "Dashboard data retrieved successfully",

           "patient": {
    "patient_id": patient_id,
    "name": patient_data.get("full_name", ""),
    "age": patient_data.get("age", ""),
    "gender": patient_data.get("gender", ""),
    "address": patient_data.get("address", "")
},

            "dashboard": {
                "total_medicines": len(medicines),
                "pending_medicines": pending_medicines,

                "total_activities": len(activities),
                "pending_activities": pending_activities,

                "total_appointments": len(appointments),
                "upcoming_appointments": upcoming_appointments,

                "total_memories": len(memories)
            }

        }), 200

    except Exception:
        app.logger.exception("Fetching dashboard data failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve dashboard data"
        }), 500


# Get Daily Activities by Patient ID API
@app.route("/api/patients/<patient_id>/daily-activities", methods=["GET"])
@token_required
def get_patient_daily_activities(patient_id):
    try:
        # Check whether patient exists
        patient_ref = db.collection("patients").document(patient_id)
        patient = patient_ref.get()

        if not patient.exists:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Check caregiver ownership
        patient_data = patient.to_dict()

        if patient_data.get("caregiver_id") != request.caregiver_id:
            return jsonify({
                "status": "error",
                "message": "Patient not found"
            }), 404

        # Retrieve activities belonging to this patient
        activities_ref = db.collection("daily_activities")
        activities = activities_ref.where(
            "patient_id", "==", patient_id
        ).stream()

        activity_list = []

        for activity in activities:
            activity_data = activity.to_dict()

            if activity_data.get("created_at"):
                activity_data["created_at"] = (
                    activity_data["created_at"].isoformat()
                )

            activity_list.append(activity_data)

        return jsonify({
            "status": "success",
            "patient_id": patient_id,
            "total_activities": len(activity_list),
            "activities": activity_list
        }), 200

    except Exception:
        app.logger.exception("Fetching daily activities failed")

        return jsonify({
            "status": "error",
            "message": "Unable to retrieve daily activities"
        }), 500


# Caregiver Registration API
@app.route("/api/auth/register", methods=["POST"])
def register_caregiver():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "status": "error",
                "message": "Valid JSON data is required"
            }), 400

        # Get registration details
        full_name = data.get("full_name")
        email = data.get("email")
        phone_number = data.get("phone_number")
        password = data.get("password")
        confirm_password = data.get("confirm_password")
        terms_accepted = data.get("terms_accepted")

        # Validate required fields
        if not all([
            full_name,
            email,
            phone_number,
            password,
            confirm_password
        ]):
            return jsonify({
                "status": "error",
                "message": "All registration fields are required"
            }), 400

        # Validate text fields
        if not all(
            isinstance(value, str) and value.strip()
            for value in [
                full_name, email, phone_number,
                password, confirm_password
            ]
        ):
            return jsonify({
                "status": "error",
                "message": "Registration fields must contain valid text"
            }), 400

        full_name = full_name.strip()
        email = email.strip().lower()
        phone_number = phone_number.strip()

        # Validate email
        if "@" not in email or "." not in email:
            return jsonify({
                "status": "error",
                "message": "Invalid email address"
            }), 400

        # Validate password
        if len(password) < 6:
            return jsonify({
                "status": "error",
                "message": "Password must contain at least 6 characters"
            }), 400

        if password != confirm_password:
            return jsonify({
                "status": "error",
                "message": "Passwords do not match"
            }), 400

        # Validate terms and conditions
        if terms_accepted is not True:
            return jsonify({
                "status": "error",
                "message": "Please accept the terms and conditions"
            }), 400

        # Create caregiver account in Firebase Authentication
        user = auth.create_user(
            email=email,
            password=password,
            display_name=full_name
        )

        try:
            # Prepare caregiver profile
            caregiver_data = {
                "caregiver_id": user.uid,
                "full_name": full_name,
                "email": email,
                "phone_number": phone_number,
                "role": "caregiver",
                "terms_accepted": True,
                "created_at": firestore.SERVER_TIMESTAMP
            }

            # Save caregiver profile in Firestore
            db.collection("caregivers").document(user.uid).set(
                caregiver_data
            )

        except Exception:
            # Remove Auth account if profile creation fails
            auth.delete_user(user.uid)
            raise

        return jsonify({
            "status": "success",
            "message": "Caregiver registered successfully!",
            "caregiver_id": user.uid
        }), 201

    except auth.EmailAlreadyExistsError:
        return jsonify({
            "status": "error",
            "message": "This email is already registered"
        }), 409

    except Exception:
        app.logger.exception("Caregiver registration failed")

        return jsonify({
            "status": "error",
            "message": "Unable to register caregiver"
        }), 500
    

   

@app.route("/api/auth/login", methods=["POST"])
def login_caregiver():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Valid JSON data is required"
        }), 400

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not email.strip() or not isinstance(password, str) or not password:
        return jsonify({
            "error": "Email and password are required"
        }), 400

    email = email.strip().lower()

    api_key = os.getenv("FIREBASE_WEB_API_KEY")

    if not api_key:
        app.logger.error("Firebase Web API Key is not configured")
        return jsonify({
            "error": "Login service is temporarily unavailable."
        }), 500

    url = (
        "https://identitytoolkit.googleapis.com/v1/"
        "accounts:signInWithPassword?key=" + api_key
    )

    payload = {
        "email": email,
        "password": password,
        "returnSecureToken": True
    }

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        with urllib.request.urlopen(req) as response:
            result = json.loads(response.read().decode("utf-8"))

        uid = result["localId"]

        caregiver_doc = db.collection("caregivers").document(uid).get()

        if not caregiver_doc.exists:
            return jsonify({
                "error": "Caregiver profile not found"
            }), 404

        caregiver = caregiver_doc.to_dict()

        return jsonify({
            "message": "Login successful",
            "caregiver": {
                "caregiver_id": uid,
                "full_name": caregiver.get("full_name"),
                "email": caregiver.get("email"),
                "phone_number": caregiver.get("phone_number")
            },
            "id_token": result["idToken"],
            "refresh_token": result["refreshToken"],
            "expires_in": result["expiresIn"]
        }), 200

    except urllib.error.HTTPError as e:
        try:
            error_data = json.loads(e.read().decode("utf-8"))
            firebase_error = error_data.get("error", {}).get(
                "message", ""
            )
        except Exception:
            firebase_error = ""

        if firebase_error in [
            "EMAIL_NOT_FOUND",
            "INVALID_PASSWORD",
            "INVALID_LOGIN_CREDENTIALS"
        ]:
            message = "Invalid email or password."

        elif firebase_error == "USER_DISABLED":
            message = "This account has been disabled."

        else:
            message = "Unable to log in. Please try again."

        return jsonify({
            "error": message
        }), 401

    except Exception:
        app.logger.exception("Caregiver login failed")

        return jsonify({
            "error": "Login failed due to a server error. Please try again."
        }), 500


# FORGOT PASSWORD API
@app.route("/api/auth/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "Valid JSON data is required"
        }), 400

    email = data.get("email")

    if not isinstance(email, str) or not email.strip():
         return jsonify({
             "message": "Email address is required"
         }), 400

    email = email.strip().lower()

    if "@" not in email or "." not in email:
        return jsonify({
            "message": "Invalid email address"
    }), 400

    api_key = os.getenv("FIREBASE_WEB_API_KEY")

    if not api_key:
        app.logger.error("Firebase Web API Key is not configured")
        return jsonify({
            "message": "Password reset service is temporarily unavailable."
    }), 500

    url = (
        "https://identitytoolkit.googleapis.com/v1/"
        "accounts:sendOobCode?key=" + api_key
    )

    payload = {
        "requestType": "PASSWORD_RESET",
        "email": email
    }

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        with urllib.request.urlopen(req) as response:
            result = json.loads(response.read().decode("utf-8"))

        return jsonify({
            "message": "If an account exists with this email, a password reset link will be sent."
        }), 200

    except urllib.error.HTTPError as e:
        try:
            error_data = json.loads(e.read().decode("utf-8"))
            error_message = error_data.get("error", {}).get("message", "")
        except Exception:
            error_message = ""

        if error_message in ["EMAIL_NOT_FOUND", "INVALID_EMAIL"]:
            return jsonify({
                "message": "If an account exists with this email, a password reset link will be sent."
        }), 200

        app.logger.error("Firebase password reset request failed")

        return jsonify({
            "message": "Unable to process password reset request"
        }), 500
    except Exception:
        app.logger.exception("Forgot password API failed")

        return jsonify({
            "message": "Unable to process password reset request"
        }), 500

if __name__ == "__main__":
    debug_mode = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    app.run(debug=debug_mode, port=5000)
