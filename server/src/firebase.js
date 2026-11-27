// Firebase Admin initialisation. Credentials come only from server/.env and never leave the server.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
const { initializeApp, cert } = require("firebase-admin/app");
const { getStorage } = require("firebase-admin/storage");

const { FIREBASE_STORAGE_BUCKET, GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } =
  process.env;

if (!FIREBASE_STORAGE_BUCKET) throw new Error("FIREBASE_STORAGE_BUCKET is missing from server/.env");

let credential;
if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
  credential = cert({
    projectId: FIREBASE_PROJECT_ID,
    clientEmail: FIREBASE_CLIENT_EMAIL,
    // Tolerate keys pasted with surrounding quotes (docker --env-file and some host dashboards keep them).
    privateKey: FIREBASE_PRIVATE_KEY.trim().replace(/^(["'])([\s\S]*)\1$/, "$2").replace(/\\n/g, "\n"),
  });
} else if (GOOGLE_APPLICATION_CREDENTIALS) {
  credential = cert(path.resolve(__dirname, "..", GOOGLE_APPLICATION_CREDENTIALS));
} else {
  throw new Error("Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY in server/.env");
}

initializeApp({ credential, storageBucket: FIREBASE_STORAGE_BUCKET });

module.exports = { bucket: getStorage().bucket() };
