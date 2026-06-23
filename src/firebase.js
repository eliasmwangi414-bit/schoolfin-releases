// Firebase Configuration & Initialization
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: "AIzaSyC5dWiHQIwf7wds6dTWB5L5D28WlaUxo_4",
  authDomain: "schoolfin254.firebaseapp.com",
  projectId: "schoolfin254",
  storageBucket: "schoolfin254.firebasestorage.app",
  messagingSenderId: "472226447659",
  appId: "1:472226447659:web:2116e0dde84d58bd9fc56e",
  measurementId: "G-YKFX9T518B"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const firestore = getFirestore(app);

// Analytics (only in browser, not in Electron/Node environments)
let analytics = null;
try {
  if (typeof window !== 'undefined' && window.location?.hostname !== 'localhost') {
    analytics = getAnalytics(app);
  }
} catch (_) {}
export { analytics };

export default app;
