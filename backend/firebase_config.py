import os
import firebase_admin
from firebase_admin import credentials, firestore, auth

_db = None

def initialize_firebase():
    global _db
    if firebase_admin._apps:
        _db = firestore.client()
        return _db
    path = os.getenv("FIREBASE_SERVICE_ACCOUNT", "./serviceAccountKey.json")
    if not os.path.exists(path):
        print("WARNING: Firebase service account not found. API starts, but database routes need Firebase configuration.")
        return None
    cred = credentials.Certificate(path)
    options = {}
    project_id = os.getenv("FIREBASE_PROJECT_ID")
    if project_id:
        options["projectId"] = project_id
    firebase_admin.initialize_app(cred, options or None)
    _db = firestore.client()
    return _db

def db():
    global _db
    if _db is None and firebase_admin._apps:
        _db = firestore.client()
    return _db

def firebase_auth():
    return auth
