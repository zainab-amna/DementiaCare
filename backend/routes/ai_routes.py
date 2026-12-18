import os, requests
from flask import Blueprint, request, jsonify
from middleware.auth_middleware import require_auth

ai_bp = Blueprint("ai", __name__)

@ai_bp.post("/chat")
@require_auth("admin", "caregiver")
def chat():
    key = os.getenv("ANTHROPIC_API_KEY")
    if not key:
        return jsonify({"error": "AI assistant is not configured. Add ANTHROPIC_API_KEY to backend/.env."}), 503
    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()
    if not message or len(message) > 5000:
        return jsonify({"error": "Enter a message of up to 5000 characters"}), 400
    system = ("You are a general dementia-care information assistant. Give practical, compassionate, "
              "non-diagnostic information. Never diagnose or prescribe/change medicines. For urgent "
              "or dangerous symptoms, advise contacting local emergency services or the treating clinician.")
    try:
        response = requests.post("https://api.anthropic.com/v1/messages", headers={
            "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"
        }, json={"model": os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-latest"),
                 "max_tokens": 700, "system": system,
                 "messages": [{"role": "user", "content": message}]}, timeout=30)
        response.raise_for_status()
        result = response.json()
        answer = "".join(x.get("text", "") for x in result.get("content", []) if x.get("type") == "text")
        return jsonify({"answer": answer})
    except requests.RequestException:
        return jsonify({"error": "AI service is temporarily unavailable"}), 502
