// ─────────────────────────────────────────────────────────────────────────────
// Firebase Configuration
// ─────────────────────────────────────────────────────────────────────────────
// HOW TO FILL THIS IN:
// 1. Go to https://console.firebase.google.com
// 2. Open your project → Project Settings (gear icon)
// 3. Under "Your apps" click the Web app (</>)
// 4. Copy the firebaseConfig values below
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, onSnapshot, serverTimestamp, query, orderBy, deleteDoc } from 'firebase/firestore';

// ── PASTE YOUR FIREBASE CONFIG HERE ──────────────────────────────────────────
const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY            || '',
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN        || '',
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID         || '',
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET     || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId:             import.meta.env.VITE_FIREBASE_APP_ID             || '',
};

// Check if Firebase has been configured
export const FIREBASE_CONFIGURED = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app, auth, db_firebase;

if (FIREBASE_CONFIGURED) {
  app         = initializeApp(firebaseConfig);
  auth        = getAuth(app);
  db_firebase = getFirestore(app);
}

export { auth, db_firebase };

// ─────────────────────────────────────────────────────────────────────────────
// Auth Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Sign in with email + password */
export const firebaseSignIn = async (email, password) => {
  if (!FIREBASE_CONFIGURED) throw new Error('Firebase not configured');
  return signInWithEmailAndPassword(auth, email, password);
};

/** Create a new staff account */
export const firebaseCreateUser = async (email, password) => {
  if (!FIREBASE_CONFIGURED) throw new Error('Firebase not configured');
  return createUserWithEmailAndPassword(auth, email, password);
};

/** Sign out current user */
export const firebaseSignOut = async () => {
  if (!FIREBASE_CONFIGURED) return;
  return signOut(auth);
};

/** Listen to auth state changes */
export const onFirebaseAuthChange = (callback) => {
  if (!FIREBASE_CONFIGURED) return () => {};
  return onAuthStateChanged(auth, callback);
};

// ─────────────────────────────────────────────────────────────────────────────
// Firestore Sync Helpers
// ─────────────────────────────────────────────────────────────────────────────

const COLLECTIONS = ['students', 'payments', 'fee_structures', 'expenses', 'staff', 'message_queue'];

/** Push a single record to Firestore */
export const syncRecordToCloud = async (collectionName, record) => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return;
  try {
    const ref = doc(db_firebase, collectionName, String(record.id));
    await setDoc(ref, { ...record, _syncedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn('[Firebase] Sync failed for', collectionName, err.message);
  }
};

/** Delete a record from Firestore */
export const deleteRecordFromCloud = async (collectionName, id) => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return;
  try {
    await deleteDoc(doc(db_firebase, collectionName, String(id)));
  } catch (err) {
    console.warn('[Firebase] Delete failed for', collectionName, id, err.message);
  }
};

/** Pull all records from Firestore for a collection */
export const pullCollectionFromCloud = async (collectionName) => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return [];
  try {
    const snap = await getDocs(collection(db_firebase, collectionName));
    return snap.docs.map(d => d.data());
  } catch (err) {
    console.warn('[Firebase] Pull failed for', collectionName, err.message);
    return [];
  }
};

/** Listen to real-time changes from Firestore for a collection */
export const subscribeToCollection = (collectionName, callback) => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return () => {};
  const q = query(collection(db_firebase, collectionName));
  return onSnapshot(q, (snap) => {
    const data = snap.docs.map(d => d.data());
    callback(data);
  });
};

/** Push entire school setup/profile to cloud */
export const pushSchoolProfileToCloud = async (profile) => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return;
  try {
    await setDoc(doc(db_firebase, 'settings', 'school_profile'), { ...profile, _syncedAt: serverTimestamp() });
  } catch (err) {
    console.warn('[Firebase] Profile sync failed:', err.message);
  }
};

/** Pull school profile from cloud (for new device setup) */
export const pullSchoolProfileFromCloud = async () => {
  if (!FIREBASE_CONFIGURED || !db_firebase) return null;
  try {
    const snap = await getDoc(doc(db_firebase, 'settings', 'school_profile'));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    console.warn('[Firebase] Profile pull failed:', err.message);
    return null;
  }
};
