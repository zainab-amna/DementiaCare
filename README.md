# DementiaCare — rebuilt starter application

This is a fresh rebuild based on the supplied requirements. It uses a Flask API, Firebase Authentication/Firestore, and a responsive HTML/CSS/JavaScript dashboard.

## Important status and configuration

The code is implemented as a working foundation, but a real end-to-end deployment cannot be verified without your Firebase project credentials and a configured Firebase Web App. Do not add service-account keys to source control.

### Configure Firebase
1. Create/choose a Firebase project.
2. Enable **Authentication → Email/Password** and create the first admin account using your existing trusted admin bootstrap process.
3. Create a Firestore database.
4. Download a service-account JSON and place it at `backend/serviceAccountKey.json` (or set `FIREBASE_SERVICE_ACCOUNT`).
5. In Firebase Console → Project settings → General, copy the Web App config into `frontend/js/app.js`.
6. Copy `backend/.env.example` to `backend/.env` and set the values.

The admin bootstrap should create a document at `admins/{uid}`. Public registration only creates caregivers; the current registration endpoint is backend-only and should be exposed to an admin UI only after adding an admin-only registration invitation flow.

## Run locally

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
python app.py
```

Serve `frontend/` using VS Code Live Server / Five Server at the configured `FRONTEND_ORIGIN` (default `http://127.0.0.1:5500`).

## API outline

- `GET /api/health`
- `POST /api/auth/register` caregiver account creation (protect this endpoint before production use)
- `POST /api/auth/session`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/patient`, `PUT /api/patient` (admin), `POST /api/patient/assign` (admin), `DELETE /api/patient/assign` (admin)
- `GET/POST /api/{medicines|activities|appointments|care_updates|notifications|progress|medical_reports|game_records}`
- `PUT/DELETE /api/{collection}/{id}`

The single patient is always `patients/primary_patient`. Caregiver access is checked against the assignment stored in Firestore.

## External configuration still required

- Firebase project, Firestore, Authentication, service account and Web App configuration.
- Anthropic API key for AI assistant.
- Firebase Storage for medical document uploads (not falsely enabled here).
- Teammate's cognitive-games frontend/module for actual game integration.

## Security notes before production

This is a local demonstration baseline, not a production security certification. Configure HTTPS, secure cookies, strict Firebase/Firestore rules, CSRF protection for cookie-authenticated mutations, admin-only caregiver creation, rate limiting, audit logging, and server-side token/session revocation. The frontend currently sends Firebase ID tokens as bearer tokens from memory; do not persist them in localStorage. Review the auth/session flow before internet deployment.
