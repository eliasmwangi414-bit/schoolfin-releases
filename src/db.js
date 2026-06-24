import Dexie from 'dexie';

// Web Crypto SHA-256 helper for offline password security
export async function hashPassword(password) {
  const msgUint8 = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export const db = new Dexie('SchoolFinanceDB');

// Version 1 — original schema
db.version(1).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, grade, totalAmount, createdAt',
  payments: '++id, studentId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt'
});

// Version 2 — unique grade index + full data wipe (removes all demo data)
db.version(2).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, &grade, totalAmount, createdAt',
  payments: '++id, studentId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt'
}).upgrade(async tx => {
  // Wipe ALL existing data — clear all tables
  await tx.table('students').clear();
  await tx.table('fee_structures').clear();
  await tx.table('payments').clear();
  await tx.table('staff').clear();
  await tx.table('salary_payments').clear();
  await tx.table('expenses').clear();
  await tx.table('incomes').clear();
  await tx.table('audit_logs').clear();
  await tx.table('message_queue').clear();

  // Keep only ONE admin user — delete all others
  const allUsers = await tx.table('users').toArray();
  const adminHash = await hashPassword('QWEasd!@#');

  // Delete every user
  for (const u of allUsers) {
    await tx.table('users').delete(u.id);
  }

  // Re-create only the single admin account
  await tx.table('users').add({
    username: 'admin',
    passwordHash: adminHash,
    role: 'Super Admin',
    createdAt: new Date().toISOString()
  });

  console.log('v2 upgrade: all data wiped, single admin account restored.');
});

// Version 3 — force a fresh clean-slate for any existing v2 installs that still have data
db.version(3).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, &grade, totalAmount, createdAt',
  payments: '++id, studentId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt'
}).upgrade(async tx => {
  // Wipe ALL data tables
  await tx.table('students').clear();
  await tx.table('fee_structures').clear();
  await tx.table('payments').clear();
  await tx.table('staff').clear();
  await tx.table('salary_payments').clear();
  await tx.table('expenses').clear();
  await tx.table('incomes').clear();
  await tx.table('audit_logs').clear();
  await tx.table('message_queue').clear();

  // Keep only one admin user
  const allUsers = await tx.table('users').toArray();
  const adminHash = await hashPassword('QWEasd!@#');

  for (const u of allUsers) {
    await tx.table('users').delete(u.id);
  }

  await tx.table('users').add({
    username: 'admin',
    passwordHash: adminHash,
    role: 'Super Admin',
    createdAt: new Date().toISOString()
  });

  console.log('v3 upgrade: clean slate applied — only admin account remains.');
});

// Version 4 — Add settings table for school profile and configuration
db.version(4).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, &grade, totalAmount, createdAt',
  payments: '++id, studentId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt',
  settings: 'key'
});

// Version 5 — Ensure admin account always exists (fixes Firebase-first-login issue)
db.version(5).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, &grade, totalAmount, createdAt',
  payments: '++id, studentId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt',
  settings: 'key'
}).upgrade(async tx => {
  // Ensure the admin account always exists regardless of how the DB was set up
  // We use a pre-computed hash for 'QWEasd!@#' because crypto.subtle.digest cannot run inside a Dexie upgrade transaction
  const existing = await tx.table('users').where('username').equals('admin').first();
  if (!existing) {
    const adminHash = '5f2c53b708e9aceb1d2161a7b9feeeb4af7cde4cb4b0eea9f9929cf149e78885';
    await tx.table('users').add({
      username: 'admin',
      passwordHash: adminHash,
      role: 'Super Admin',
      createdAt: new Date().toISOString()
    });
    console.log('v5 upgrade: admin account created.');
  }
});

// Version 6 — Term-based ledger system
db.version(6).stores({
  users: '++id, &username, role, createdAt',
  students: '++id, &admissionNumber, fullName, parentContact, classGrade, feeStructureId, createdAt',
  fee_structures: '++id, name, &grade, totalAmount, createdAt',
  payments: '++id, studentId, termId, amount, date, method, receiptNumber, createdAt',
  staff: '++id, fullName, role, salaryAmount, createdAt',
  salary_payments: '++id, staffId, amount, date, month, year, createdAt',
  expenses: '++id, category, amount, date, approvalStatus, createdAt',
  incomes: '++id, source, category, amount, date, createdAt',
  audit_logs: '++id, userId, username, action, entity, entityId, timestamp',
  message_queue: '++id, type, recipient, status, createdAt',
  settings: 'key',
  terms: '++id, name, isLegacy, createdAt',
  student_term_fees: '++id, studentId, termId, feeStructureId, originalAmount, feeAdjustments, amountDue, createdAt'
}).upgrade(async tx => {
  // 1. Create a Legacy Term
  const legacyTermId = await tx.table('terms').add({
    name: 'Term 1 (Legacy)',
    isLegacy: true,
    createdAt: new Date().toISOString()
  });

  // 2. Map existing students to the legacy term
  const allStudents = await tx.table('students').toArray();
  const allFeeStructures = await tx.table('fee_structures').toArray();
  
  for (const student of allStudents) {
    if (!student.feeStructureId) continue;
    const fs = allFeeStructures.find(f => f.id === student.feeStructureId);
    if (!fs) continue;
    
    const baseDue = fs.totalAmount;
    const adjustments = student.feeAdjustments || 0;
    const amountDue = Math.max(0, baseDue - adjustments);
    
    await tx.table('student_term_fees').add({
      studentId: student.id,
      termId: legacyTermId,
      feeStructureId: fs.id,
      originalAmount: baseDue,
      feeAdjustments: adjustments,
      amountDue: amountDue,
      createdAt: student.createdAt || new Date().toISOString()
    });
  }

  // 3. Map existing payments to the legacy term
  const allPayments = await tx.table('payments').toArray();
  for (const p of allPayments) {
    await tx.table('payments').update(p.id, { termId: legacyTermId });
  }

  // 4. Set the legacy term as the active term in settings
  await tx.table('settings').put({ key: 'activeTermId', value: legacyTermId });
  
  console.log('v6 upgrade: Term-based ledger migration completed.');
});

// Settings Helpers
export async function setSetting(key, value) {
  await db.settings.put({ key, value });
}

export async function getSetting(key) {
  const record = await db.settings.get(key);
  return record ? record.value : null;
}

// Helper: log user actions to the audit trail
export async function logAuditEvent(userId, username, action, entity, entityId, details = {}) {
  try {
    await db.audit_logs.add({
      userId,
      username,
      action,
      entity,
      entityId,
      timestamp: new Date().toISOString(),
      details: JSON.stringify(details)
    });
  } catch (error) {
    console.error('Failed to log audit event:', error);
  }
}

// Seed: only runs on a brand-new database (no users at all)
export async function seedDatabase() {
  // Always ensure admin account exists
  const existing = await db.users.where('username').equals('admin').first();
  if (!existing) {
    console.log('Admin account missing — creating...');
    const adminHash = await hashPassword('QWEasd!@#');
    await db.users.add({
      username: 'admin',
      passwordHash: adminHash,
      role: 'Super Admin',
      createdAt: new Date().toISOString()
    });
    console.log('Ready. Login: admin / QWEasd!@#');
  }
}

// Recovery: force-restore admin account with default password
export async function restoreAdminAccount() {
  const adminHash = await hashPassword('QWEasd!@#');
  const existing = await db.users.where('username').equals('admin').first();
  if (existing) {
    await db.users.update(existing.id, { passwordHash: adminHash, role: 'Super Admin' });
  } else {
    await db.users.add({
      username: 'admin',
      passwordHash: adminHash,
      role: 'Super Admin',
      createdAt: new Date().toISOString()
    });
  }
  return 'admin';
}
