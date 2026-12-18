from dotenv import load_dotenv
load_dotenv()

from firebase_config import initialize_firebase, db

print("Initializing Firebase...")

try:
    initialize_firebase()

    database = db()

    if database is None:
        print("Firebase initialization failed.")
    else:
        print("Firebase initialized successfully!")

        ref = database.collection("connection_test").document("test")

        ref.set({
            "status": "connected",
            "project": "dementiacare-5cf27"
        })

        print("Firestore WRITE successful!")

        result = ref.get()

        print("Firestore READ successful!")
        print("Data:", result.to_dict())

except Exception as e:
    print("FIREBASE ERROR:", repr(e))