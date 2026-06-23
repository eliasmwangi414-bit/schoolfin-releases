/**
 * Firebase Sync Service
 * Handles bidirectional sync between local Dexie (IndexedDB) and Firestore.
 * Strategy: offline-first — local DB is always the source of truth.
 * When online: writes go to both local + Firestore.
 * On login: pulls latest from Firestore and merges into local.
 */

import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { firestore } from './firebase';
import { db } from './db';

// ─── Syncable tables ───────────────────────────────────────────────────────
// These are the collections that sync to Firestore.
// audit_logs and message_queue are local-only for privacy & performance.
const SYNC_TABLES = ['students', 'fee_structures', 'payments', 'staff', 'salary_payments', 'expenses', 'incomes'];

// ─── Helpers ───────────────────────────────────────────────────────────────
function isOnline() {
  return navigator.onLine;
}

/**
 * Push a single record to Firestore.
 * Uses the local Dexie id as the Firestore doc ID.
 */
export async function pushToFirestore(tableName, record) {
  if (!isOnline()) return;
  try {
    const docId = String(record.id);
    const ref = doc(firestore, tableName, docId);
    await setDoc(ref, { ...record, _synced: true, _updatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn(`[Sync] Failed to push ${tableName}/${record.id}:`, err.message);
  }
}

/**
 * Delete a record from Firestore.
 */
export async function deleteFromFirestore(tableName, id) {
  if (!isOnline()) return;
  try {
    await deleteDoc(doc(firestore, tableName, String(id)));
  } catch (err) {
    console.warn(`[Sync] Failed to delete ${tableName}/${id}:`, err.message);
  }
}

/**
 * Pull all data from Firestore and merge into local Dexie.
 * Called once after login when online.
 */
export async function pullFromFirestore() {
  if (!isOnline()) return { success: false, reason: 'offline' };
  let totalPulled = 0;
  try {
    for (const tableName of SYNC_TABLES) {
      const snap = await getDocs(collection(firestore, tableName));
      if (snap.empty) continue;

      const table = db.table(tableName);
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        // Remove Firestore-only fields before saving locally
        const { _synced, _updatedAt, ...clean } = data;
        // Use numeric ID if it was originally a number
        const localId = isNaN(Number(docSnap.id)) ? docSnap.id : Number(docSnap.id);
        clean.id = localId;
        try {
          await table.put(clean);
          totalPulled++;
        } catch (_) {}
      }
    }
    return { success: true, totalPulled };
  } catch (err) {
    console.error('[Sync] Pull failed:', err);
    return { success: false, reason: err.message };
  }
}

/**
 * Push ALL local data to Firestore (full sync upload).
 * Used when first connecting to Firebase or after offline edits.
 */
export async function pushAllToFirestore(onProgress) {
  if (!isOnline()) return { success: false, reason: 'offline' };
  let totalPushed = 0;
  try {
    for (const tableName of SYNC_TABLES) {
      const records = await db.table(tableName).toArray();
      if (records.length === 0) continue;

      // Use batched writes for efficiency (max 500 per batch)
      const chunks = [];
      for (let i = 0; i < records.length; i += 400) {
        chunks.push(records.slice(i, i + 400));
      }
      for (const chunk of chunks) {
        const batch = writeBatch(firestore);
        for (const record of chunk) {
          const ref = doc(firestore, tableName, String(record.id));
          batch.set(ref, { ...record, _synced: true, _updatedAt: serverTimestamp() }, { merge: true });
        }
        await batch.commit();
        totalPushed += chunk.length;
        if (onProgress) onProgress(tableName, totalPushed);
      }
    }
    return { success: true, totalPushed };
  } catch (err) {
    console.error('[Sync] Push all failed:', err);
    return { success: false, reason: err.message };
  }
}

/**
 * Save/update school profile to Firestore settings collection.
 */
export async function syncSchoolProfile(profile) {
  if (!isOnline()) return;
  try {
    await setDoc(doc(firestore, 'settings', 'school_profile'), { ...profile, _updatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn('[Sync] Failed to sync school profile:', err.message);
  }
}

/**
 * Pull school profile from Firestore (for devices that haven't done setup yet).
 */
export async function pullSchoolProfile() {
  if (!isOnline()) return null;
  try {
    const snap = await getDoc(doc(firestore, 'settings', 'school_profile'));
    return snap.exists() ? snap.data() : null;
  } catch (_) {
    return null;
  }
}
