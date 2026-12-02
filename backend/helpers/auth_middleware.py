
import firebase_admin
from firebase_admin import auth
from functools import wraps
from flask import request, jsonify


def token_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):

        auth_header = request.headers.get("Authorization", "")

        if not auth_header.startswith("Bearer "):
            return jsonify({
                "status": "error",
                "message": "Valid Bearer token is required"
            }), 401

        token = auth_header.split(" ", 1)[1].strip()

        if not token:
            return jsonify({
                "status": "error",
                "message": "Authorization token is missing"
            }), 401

        try:
            decoded_token = auth.verify_id_token(token)

            request.caregiver_id = decoded_token["uid"]

        except Exception:
            return jsonify({
                "status": "error",
                "message": "Invalid or expired token"
            }), 401

        return function(*args, **kwargs)

    return decorated
