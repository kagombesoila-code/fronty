import { initializeApp, getApps, getApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { initializeFirestore, getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: "AIzaSyDfBAVw4Gr4FA6RsvlnWnDk7lI8Tub88og",
  authDomain: "bonga-fad5d.firebaseapp.com",
  projectId: "bonga-fad5d",
  storageBucket: "bonga-fad5d.firebasestorage.app",
  messagingSenderId: "391583665942",
  appId: "1:391583665942:web:d08b88efcfbf2e456dca37",
  measurementId: "G-HFD3LDST1N",
};

// Initialize Firebase (prevent re-initialization during Next.js hot reloads)
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with ignoreUndefinedProperties to prevent fatal crashes
// when optional fields like notes are omitted.
let firestoreDb;
try {
  firestoreDb = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
  });
} catch {
  firestoreDb = getFirestore(app);
}

// Core Firebase services ready for use across the app
export const db = firestoreDb;
export const storage = getStorage(app);
export const auth = getAuth(app);

// Initialize Analytics only in browser environments where it is supported
export const analytics =
  typeof window !== "undefined"
    ? isSupported().then((yes) => (yes ? getAnalytics(app) : null))
    : null;
