/**
 * Firebase Multi-Tenant Sync Service
 * Each school's data is fully isolated under /schools/{schoolId}/
 * No school can ever access another school's data.
 */

import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import { firestore } from './firebase';
import { db, getSetting } from './db';

// ─── Tables that sync to Firestore ────────────────────────────────────────────
const SYNC_TABLES = [
  'students', 'fee_structures', 'payments',
  'staff', 'salary_payments', 'expenses', 'incomes',
  'terms', 'student_term_fees'
];

// ─── Get this school's unique ID ──────────────────────────────────────────────
export async function getSchoolId() {
  const profile = await getSetting('school_profile');
  return profile?.schoolId || null;
}

// ─── Build a Firestore collection reference scoped to this school ─────────────
function schoolCol(schoolId, tableName) {
  return collection(firestore, 'schools', schoolId, tableName);
}
function schoolDoc(schoolId, tableName, docId) {
  return doc(firestore, 'schools', schoolId, tableName, String(docId));
}

function isOnline() {
  return navigator.onLine;
}

// ─── Push a single record ─────────────────────────────────────────────────────
export async function pushToFirestore(tableName, record) {
  if (!isOnline()) return;
  const schoolId = await getSchoolId();
  if (!schoolId) return;
  try {
    const ref = schoolDoc(schoolId, tableName, record.id);
    await setDoc(ref, { ...record, _synced: true, _updatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn(`[Sync] Push failed ${tableName}/${record.id}:`, err.message);
  }
}

// ─── Delete a single record ───────────────────────────────────────────────────
export async function deleteFromFirestore(tableName, id) {
  if (!isOnline()) return;
  const schoolId = await getSchoolId();
  if (!schoolId) return;
  try {
    await deleteDoc(schoolDoc(schoolId, tableName, id));
  } catch (err) {
    console.warn(`[Sync] Delete failed ${tableName}/${id}:`, err.message);
  }
}

// ─── Pull all cloud data into local DB ───────────────────────────────────────
export async function pullFromFirestore() {
  if (!isOnline()) return { success: false, reason: 'offline' };
  const schoolId = await getSchoolId();
  if (!schoolId) return { success: false, reason: 'School not registered yet' };

  let totalPulled = 0;
  try {
    for (const tableName of SYNC_TABLES) {
      const snap = await getDocs(schoolCol(schoolId, tableName));
      if (snap.empty) continue;
      const table = db.table(tableName);
      for (const docSnap of snap.docs) {
        const { _synced, _updatedAt, ...clean } = docSnap.data();
        clean.id = isNaN(Number(docSnap.id)) ? docSnap.id : Number(docSnap.id);
        try { await table.put(clean); totalPulled++; } catch (_) {}
      }
    }
    return { success: true, totalPulled };
  } catch (err) {
    console.error('[Sync] Pull failed:', err);
    return { success: false, reason: err.message };
  }
}

// ─── Push ALL local data to Firestore ────────────────────────────────────────
export async function pushAllToFirestore(onProgress) {
  if (!isOnline()) return { success: false, reason: 'offline' };
  const schoolId = await getSchoolId();
  if (!schoolId) return { success: false, reason: 'School not registered yet' };

  let totalPushed = 0;
  try {
    for (const tableName of SYNC_TABLES) {
      const records = await db.table(tableName).toArray();
      if (records.length === 0) continue;
      const chunks = [];
      for (let i = 0; i < records.length; i += 400) chunks.push(records.slice(i, i + 400));
      for (const chunk of chunks) {
        const batch = writeBatch(firestore);
        for (const record of chunk) {
          const ref = schoolDoc(schoolId, tableName, record.id);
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

// ─── Save school profile to Firestore ────────────────────────────────────────
export async function syncSchoolProfile(profile) {
  if (!isOnline() || !profile?.schoolId) return;
  try {
    await setDoc(
      doc(firestore, 'schools', profile.schoolId, 'meta', 'profile'),
      { ...profile, _updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Sync] Profile sync failed:', err.message);
  }
}

// ─── Pull school profile from Firestore (for new devices) ────────────────────
export async function pullSchoolProfile(schoolId) {
  if (!isOnline() || !schoolId) return null;
  try {
    const snap = await getDoc(doc(firestore, 'schools', schoolId, 'meta', 'profile'));
    return snap.exists() ? snap.data() : null;
  } catch (_) { return null; }
}

// ─── Generate a unique school ID ─────────────────────────────────────────────
export function generateSchoolId(schoolName) {
  const slug = schoolName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${slug}_${rand}`;
}
