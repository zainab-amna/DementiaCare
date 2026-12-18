from functools import wraps
from flask import request, jsonify, g
from firebase_config import firebase_auth, db

def require_auth(*roles):
    def decorator(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            header = request.headers.get("Authorization", "")
            token = header[7:] if header.startswith("Bearer ") else request.cookies.get("access_token")
            if not token:
                return jsonify({"error": "Authentication required"}), 401
            try:
                decoded = firebase_auth().verify_id_token(token, check_revoked=True)
                uid = decoded["uid"]
                database = db()
                if database is None:
                    return jsonify({"error": "Firebase is not configured"}), 503
                admin_doc = database.collection("admins").document(uid).get()
                caregiver_doc = database.collection("caregivers").document(uid).get()
                role = "admin" if admin_doc.exists else ("caregiver" if caregiver_doc.exists else None)
                if role is None or (roles and role not in roles):
                    return jsonify({"error": "Forbidden"}), 403
                g.user = {"uid": uid, "role": role}
                return fn(*args, **kwargs)
            except Exception:
                return jsonify({"error": "Invalid or expired access token"}), 401
        return wrapped
    return decorator
