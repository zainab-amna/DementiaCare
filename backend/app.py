import os
from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

from firebase_config import initialize_firebase
from routes.auth_routes import auth_bp
from routes.caregiver_routes import caregiver_bp
from routes.patient_routes import patient_bp
from routes.resource_routes import resource_bp
from routes.ai_routes import ai_bp

load_dotenv()

app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.getenv("FLASK_SECRET_KEY", "development-only-change-me"),
    MAX_CONTENT_LENGTH=10 * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.getenv("COOKIE_SECURE", "false").lower() == "true",
)

origin = os.getenv("FRONTEND_ORIGIN", "http://127.0.0.1:5500")
CORS(app, supports_credentials=True, origins=[origin])
initialize_firebase()

app.register_blueprint(auth_bp, url_prefix="/api/auth")
app.register_blueprint(caregiver_bp, url_prefix="/api")
app.register_blueprint(patient_bp, url_prefix="/api")
app.register_blueprint(resource_bp, url_prefix="/api")
app.register_blueprint(ai_bp, url_prefix="/api/ai")


@app.get("/")
def home():
    return jsonify({"message": "DementiaCare API", "status": "running"})


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "Endpoint not found"}), 404


@app.errorhandler(413)
def too_large(_):
    return jsonify({"error": "Request too large"}), 413


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true"
    )
