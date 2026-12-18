from flask import Blueprint, request, jsonify, make_response
from firebase_config import firebase_auth
from middleware.auth_middleware import require_auth

auth_bp = Blueprint("auth", __name__)


@auth_bp.post("/register")
@require_auth("admin")
def register():
    # Registration is admin-only. Prefer the /api/caregivers endpoint
    # for creating accounts and storing caregiver profile details.
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not name or not email or len(password) < 8:
        return jsonify({
            "error": "Name, valid email and password (8+ characters) are required"
        }), 400

    try:
        user = firebase_auth().create_user(
            email=email,
            password=password,
            display_name=name
        )
        return jsonify({
            "message": "Authentication account created",
            "uid": user.uid
        }), 201
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@auth_bp.post("/session")
def session():
    data = request.get_json(silent=True) or {}
    id_token = data.get("idToken")
    if not id_token:
        return jsonify({"error": "Firebase ID token is required"}), 400
    try:
        decoded = firebase_auth().verify_id_token(id_token, check_revoked=True)
        response = make_response(jsonify({
            "message": "Session verified",
            "uid": decoded["uid"]
        }))
        response.set_cookie(
            "access_token", id_token, httponly=True,
            secure=False, samesite="Lax", max_age=3600
        )
        return response
    except Exception:
        return jsonify({"error": "Invalid Firebase ID token"}), 401


@auth_bp.post("/logout")
def logout():
    response = make_response(jsonify({"message": "Logged out"}))
    response.delete_cookie("access_token")
    return response


@auth_bp.get("/me")
@require_auth()
def me():
    from flask import g
    return jsonify(g.user)
