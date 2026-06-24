import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, hashPassword, logAuditEvent, getSetting, setSetting } from '../db';
import { useAuth, useNotification } from '../App';
import { auth } from '../firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { pushAllToFirestore, pullFromFirestore, pullSchoolProfile } from '../firebaseSync';
import { 
  Download, 
  Upload, 
  UserPlus, 
  ShieldAlert, 
  Users, 
  Database,
  X,
  RefreshCw,
  Check,
  Trash2,
  Smartphone,
  Wifi,
  WifiOff,
  Key,
  Eye,
  EyeOff,
  HardDrive,
  Cloud,
  CloudOff,
  CloudUpload,
  CloudDownload,
  Copy,
  Link,
  Calendar
} from 'lucide-react';

// ── Inline helper: shows this school's unique cloud ID ─────────────────────
function SchoolIdDisplay() {
  const [schoolId, setSchoolId] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    getSetting('school_profile').then(p => setSchoolId(p?.schoolId || null));
  }, []);
  if (!schoolId) return null;
  const handleCopy = () => {
    navigator.clipboard.writeText(schoolId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>School ID:</span>
      <code style={{ fontSize: '0.72rem', background: 'rgba(99,102,241,0.12)', padding: '0.1rem 0.5rem', borderRadius: '5px', color: '#818cf8', border: '1px solid rgba(99,102,241,0.2)' }}>{schoolId}</code>
      <button onClick={handleCopy} style={{ background: 'none', border: 'none', cursor: 'pointer', color: copied ? 'var(--color-success)' : 'var(--text-muted)', padding: 0, display: 'flex', alignItems: 'center' }} title="Copy School ID">
        {copied ? <Check size={12} /> : <Copy size={12} />}
      </button>
      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>Share this ID with other staff devices</span>
    </div>
  );
}

// ── Inline helper: link a new device to an existing school ─────────────────
function JoinSchoolPanel({ showNotification }) {
  const [schoolCode, setSchoolCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [currentSchoolId, setCurrentSchoolId] = useState(null);

  useEffect(() => {
    getSetting('school_profile').then(p => setCurrentSchoolId(p?.schoolId || null));
  }, []);

  const handleJoin = async (e) => {
    e.preventDefault();
    const code = schoolCode.trim();
    if (!code) return;
    setJoining(true);
    try {
      // Pull profile from Firestore using the entered school ID
      const cloudProfile = await pullSchoolProfile(code);
      if (!cloudProfile) {
        showNotification('School ID not found. Please check and try again.', 'danger');
        setJoining(false);
        return;
      }
      // Overwrite local school profile with cloud profile
      await setSetting('school_profile', { ...cloudProfile, schoolId: code });
      showNotification(`✅ Linked to "${cloudProfile.schoolName}" successfully! Reloading...`, 'success');
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      showNotification('Failed to join school. Check your connection and ID.', 'danger');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', border: '1px solid rgba(99,102,241,0.2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Link size={16} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
        <div>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Link a New Device to an Existing School</h3>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Use this on a new device to connect it to your school's cloud data.</p>
        </div>
      </div>
      {currentSchoolId && (
        <div style={{ padding: '0.4rem 0.75rem', background: 'rgba(16,185,129,0.08)', borderRadius: '6px', border: '1px solid rgba(16,185,129,0.2)', fontSize: '0.72rem', color: 'var(--color-success)' }}>
          ✅ This device is already linked to school: <code>{currentSchoolId}</code>
        </div>
      )}
      <form onSubmit={handleJoin} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          value={schoolCode}
          onChange={e => setSchoolCode(e.target.value)}
          placeholder="Enter School ID (e.g. greenhill_abc123)"
          style={{ flex: 1, minWidth: '200px', fontSize: '0.82rem' }}
          disabled={joining}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={joining || !schoolCode.trim()} style={{ whiteSpace: 'nowrap' }}>
          {joining ? <><RefreshCw size={12} /> Linking...</> : <><Link size={12} /> Link Device</>}
        </button>
      </form>
      <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
        ⚠ Linking will replace this device's school profile with the one from the cloud. Only do this on a new/blank device.
      </p>
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  // Database Queries
  const usersList = useLiveQuery(() => db.users.toArray()) || [];
  const termsList = useLiveQuery(() => db.terms.toArray()) || [];
  const [activeTermId, setActiveTermId] = useState(null);
  useEffect(() => {
    const fetchActiveTerm = async () => {
      const id = await getSetting('activeTermId');
      setActiveTermId(id);
    };
    fetchActiveTerm();
  }, []);
  const [storageStats, setStorageStats] = useState({ used: 0, total: 0, percentage: 0 });

  // Local navigation tab: 'users' | 'backup' | 'updates' | 'sms' | 'storage' | 'firebase'
  const [activeSubTab, setActiveSubTab] = useState('users');

  // Firebase Sync State
  const [fbSyncing, setFbSyncing] = useState(false);
  const [fbSyncResult, setFbSyncResult] = useState(null);
  const [newUserEmail, setNewUserEmail] = useState('');

  // SMS Gateway state
  const [atUsername, setAtUsername] = useState(() => localStorage.getItem('at_username') || '');
  const [atApiKey,   setAtApiKey]   = useState(() => localStorage.getItem('at_apikey')  || '');
  const [atSandbox,  setAtSandbox]  = useState(() => localStorage.getItem('at_sandbox') !== 'false');
  const [showApiKey, setShowApiKey] = useState(false);
  const [atTestStatus, setAtTestStatus] = useState('idle'); // idle | testing | ok | fail
  
  // Create User Form State
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserRole, setNewUserRole] = useState('Accountant');
  const [newUserPass, setNewUserPass] = useState('');

  // Term Creation State
  const [newTermName, setNewTermName] = useState('');

  // Handle deleting a user account
  const handleDeleteUser = async (targetUser) => {
    if (targetUser.id === user.id) {
      showNotification('You cannot delete your own account while logged in', 'warning');
      return;
    }

    const superAdmins = usersList.filter(u => u.role === 'Super Admin');
    if (targetUser.role === 'Super Admin' && superAdmins.length <= 1) {
      showNotification('Cannot delete the last Super Admin account', 'danger');
      return;
    }

    if (!window.confirm(`Delete account "${targetUser.username}"? This cannot be undone.`)) return;

    try {
      await db.users.delete(targetUser.id);
      await logAuditEvent(user.id, user.username, 'Delete User Account', 'User', targetUser.id, { username: targetUser.username });
      showNotification(`Account "${targetUser.username}" deleted`, 'success');
    } catch (err) {
      console.error(err);
      showNotification('Failed to delete account', 'danger');
    }
  };

  // Update system states
  const [appVersion, setAppVersion] = useState('1.0.0');
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.getVersion().then(v => setAppVersion(v)).catch(() => {});
    }
  }, []);
  const APP_RELEASE_DATE = '2026-06-08';
  const [updateStatus, setUpdateStatus] = useState('idle');
  const [onlineVersion, setOnlineVersion] = useState(null);

  // Submit User profile creation
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUsername || !newUserPass || !newUserRole) {
      showNotification('Please fill in all user profile details', 'warning');
      return;
    }

    try {
      const existing = await db.users.where('username').equalsIgnoreCase(newUsername.trim()).first();
      if (existing) {
        showNotification('Username already exists', 'danger');
        return;
      }

      const pHash = await hashPassword(newUserPass);
      const newUserId = await db.users.add({
        username: newUsername.trim(),
        passwordHash: pHash,
        role: newUserRole,
        createdAt: new Date().toISOString()
      });

      await logAuditEvent(user.id, user.username, 'Create User Profile', 'User', newUserId, { username: newUsername, role: newUserRole });
      showNotification(`Account for ${newUsername} created successfully`, 'success');
      setShowAddUserModal(false);
      setNewUsername('');
      setNewUserPass('');
    } catch(err) {
      console.error(err);
      showNotification('Failed to create user account', 'danger');
    }
  };

  // Create a new Academic Term
  const handleCreateTerm = async (e) => {
    e.preventDefault();
    if (!newTermName.trim()) return;
    try {
      await db.terms.add({
        name: newTermName.trim(),
        isLegacy: false,
        createdAt: new Date().toISOString()
      });
      showNotification('Academic term created', 'success');
      setNewTermName('');
    } catch (err) {
      console.error(err);
      showNotification('Failed to create term', 'danger');
    }
  };

  // Set an Academic Term as Active (generates fee bills)
  const handleSetActiveTerm = async (termId) => {
    if (!window.confirm("Setting a new active term will bill the current fee pricing to all enrolled students. Proceed?")) return;
    
    try {
      const allStudents = await db.students.toArray();
      const allFeeStructures = await db.fee_structures.toArray();
      const existingFees = await db.student_term_fees.where('termId').equals(termId).toArray();
      const existingStudentIds = new Set(existingFees.map(f => f.studentId));

      let addedCount = 0;
      for (const student of allStudents) {
        if (!student.feeStructureId || existingStudentIds.has(student.id)) continue;
        
        const fs = allFeeStructures.find(f => f.id === student.feeStructureId);
        if (!fs) continue;
        
        const baseDue = fs.totalAmount;
        const adjustments = student.feeAdjustments || 0;
        const amountDue = Math.max(0, baseDue - adjustments);
        
        await db.student_term_fees.add({
          studentId: student.id,
          termId: termId,
          feeStructureId: fs.id,
          originalAmount: baseDue,
          feeAdjustments: adjustments,
          amountDue: amountDue,
          createdAt: new Date().toISOString()
        });
        addedCount++;
      }
      
      await setSetting('activeTermId', termId);
      setActiveTermId(termId);
      showNotification(`Active term set. Billed ${addedCount} students for this term.`, 'success');
    } catch (err) {
      console.error(err);
      showNotification('Failed to set active term', 'danger');
    }
  };

  // Perform Local JSON Backup export
  const handleExportBackup = async () => {
    try {
      const backupData = {
        version: 1,
        exportedAt: new Date().toISOString(),
        tables: {
          users: await db.users.toArray(),
          students: await db.students.toArray(),
          fee_structures: await db.fee_structures.toArray(),
          payments: await db.payments.toArray(),
          staff: await db.staff.toArray(),
          salary_payments: await db.salary_payments.toArray(),
          expenses: await db.expenses.toArray(),
          incomes: await db.incomes.toArray(),
          audit_logs: await db.audit_logs.toArray(),
          message_queue: await db.message_queue.toArray()
        }
      };

      const jsonString = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', `SchoolFin_LocalBackup_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      await logAuditEvent(user.id, user.username, 'Database Backup Export', 'System', 1);
      showNotification('Database backup file downloaded', 'success');
    } catch(err) {
      console.error(err);
      showNotification('Failed to create backup export', 'danger');
    }
  };

  // Perform Local JSON Backup restore
  const handleImportBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!window.confirm('WARNING: Restoring from a backup will overwrite all current system records. Ensure you have backed up the current database first. Proceed?')) {
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const backupData = JSON.parse(event.target.result);
        if (!backupData.version || !backupData.tables || !backupData.tables.users) {
          showNotification('Invalid backup file layout format', 'danger');
          return;
        }

        await db.transaction('rw', [
          db.users, db.students, db.fee_structures, db.payments, 
          db.staff, db.salary_payments, db.expenses, db.incomes, 
          db.audit_logs, db.message_queue
        ], async () => {
          await db.users.clear();
          await db.students.clear();
          await db.fee_structures.clear();
          await db.payments.clear();
          await db.staff.clear();
          await db.salary_payments.clear();
          await db.expenses.clear();
          await db.incomes.clear();
          await db.audit_logs.clear();
          await db.message_queue.clear();

          await db.users.bulkAdd(backupData.tables.users);
          if (backupData.tables.students?.length) await db.students.bulkAdd(backupData.tables.students);
          if (backupData.tables.fee_structures?.length) await db.fee_structures.bulkAdd(backupData.tables.fee_structures);
          if (backupData.tables.payments?.length) await db.payments.bulkAdd(backupData.tables.payments);
          if (backupData.tables.staff?.length) await db.staff.bulkAdd(backupData.tables.staff);
          if (backupData.tables.salary_payments?.length) await db.salary_payments.bulkAdd(backupData.tables.salary_payments);
          if (backupData.tables.expenses?.length) await db.expenses.bulkAdd(backupData.tables.expenses);
          if (backupData.tables.incomes?.length) await db.incomes.bulkAdd(backupData.tables.incomes);
          if (backupData.tables.audit_logs?.length) await db.audit_logs.bulkAdd(backupData.tables.audit_logs);
          if (backupData.tables.message_queue?.length) await db.message_queue.bulkAdd(backupData.tables.message_queue);
        });

        await logAuditEvent(user.id, user.username, 'Database Restore Import', 'System', 1, { date: backupData.exportedAt });
        showNotification('Database successfully restored from backup file!', 'success');
        
        setTimeout(() => {
          window.location.reload();
        }, 1500);

      } catch (err) {
        console.error(err);
        showNotification('Failed to read or parse backup file data', 'danger');
      }
    };
    reader.readAsText(file);
  };

  const handleCheckForUpdates = async () => {
    if (!window.electronAPI) {
      showNotification('Auto-update is only available in the desktop app.', 'warning');
      return;
    }
    setUpdateStatus('checking');
    window.electronAPI.checkForUpdates();
  };

  const handleInstallUpdate = async () => {
    showNotification('Installing update, resetting cached static assets...', 'info');
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) await reg.unregister();
      }
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        for (const name of cacheNames) await caches.delete(name);
      }
      showNotification('Cache reset complete. Reloading app...', 'success');
      setTimeout(() => {
        window.location.reload(true);
      }, 1000);
    } catch (err) {
      console.error(err);
      showNotification('Failed to reset app cache automatically.', 'danger');
    }
  };

  const clearStorage = async () => {
    if (!window.confirm('Delete all app data? This will factory reset the application.')) return;
    try {
      await db.delete();
      localStorage.clear();
      window.location.reload();
    } catch (err) {
      showNotification('Failed to clear storage', 'danger');
    }
  };

  return (
    <div className="page-wrapper">
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.15rem' }}>System Settings</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Manage users, database persistence, and system updates.</p>
      </div>

      <div className="tabs-container">
        <button className={`tab-btn ${activeSubTab === 'users' ? 'active' : ''}`} onClick={() => setActiveSubTab('users')}><Users size={16} /> Users</button>
        <button className={`tab-btn ${activeSubTab === 'terms' ? 'active' : ''}`} onClick={() => setActiveSubTab('terms')}><Calendar size={16} /> Terms</button>
        <button className={`tab-btn ${activeSubTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveSubTab('backup')}><Database size={16} /> Data</button>
        <button className={`tab-btn ${activeSubTab === 'firebase' ? 'active' : ''}`} onClick={() => setActiveSubTab('firebase')} style={{ color: activeSubTab === 'firebase' ? undefined : 'var(--color-warning)' }}><Cloud size={16} /> Firebase</button>
        <button className={`tab-btn ${activeSubTab === 'updates' ? 'active' : ''}`} onClick={() => setActiveSubTab('updates')}><RefreshCw size={16} /> Updates</button>
        <button className={`tab-btn ${activeSubTab === 'sms' ? 'active' : ''}`} onClick={() => setActiveSubTab('sms')}><Smartphone size={16} /> SMS</button>
      </div>

      {activeSubTab === 'sms' && (
        <div className="glass-panel" style={{ padding: '1.5rem', maxWidth: '560px' }}>
          <h3>SMS Gateway</h3>
          <input value={atUsername} onChange={e => setAtUsername(e.target.value)} placeholder="Username" />
          <input type="password" value={atApiKey} onChange={e => setAtApiKey(e.target.value)} placeholder="API Key" />
          <button className="btn btn-primary" onClick={() => {
            localStorage.setItem('at_username', atUsername);
            localStorage.setItem('at_apikey', atApiKey);
            window.location.reload();
          }}>Save Config</button>
        </div>
      )}

      {activeSubTab === 'users' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
           <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3>Staff Accounts</h3>
            <button className="btn btn-primary" onClick={() => setShowAddUserModal(true)}><UserPlus size={14} /> Add Account</button>
           </div>
           <table>
             <thead><tr><th>Username</th><th>Role</th><th>Actions</th></tr></thead>
             <tbody>
                {usersList.map(u => (
                  <tr key={u.id}><td>{u.username}</td><td>{u.role}</td><td><button className="btn btn-danger btn-sm" onClick={() => handleDeleteUser(u)}><Trash2 size={12} /></button></td></tr>
                ))}
             </tbody>
           </table>
        </div>
      )}

      {activeSubTab === 'terms' && (
        <div className="glass-panel" style={{ padding: '1.5rem', maxWidth: '600px' }}>
          <div style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ marginBottom: '0.5rem' }}>Academic Terms</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Manage school terms and progress the system forward. Setting an Active Term locks in fees for all students.</p>
          </div>
          <form onSubmit={handleCreateTerm} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <input value={newTermName} onChange={e => setNewTermName(e.target.value)} placeholder="e.g. Term 2 - 2026" required style={{ flex: 1 }} />
            <button type="submit" className="btn btn-primary">Create Term</button>
          </form>
          <table>
            <thead><tr><th>Term Name</th><th>Created</th><th>Status / Actions</th></tr></thead>
            <tbody>
              {termsList.map(term => (
                <tr key={term.id}>
                  <td style={{ fontWeight: 600 }}>{term.name} {term.isLegacy && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Legacy)</span>}</td>
                  <td style={{ fontSize: '0.8rem' }}>{new Date(term.createdAt).toLocaleDateString()}</td>
                  <td>
                    {activeTermId === term.id ? (
                      <span className="badge badge-success" style={{ padding: '0.4rem 0.8rem' }}>Active Term</span>
                    ) : (
                      <button className="btn btn-secondary btn-sm" onClick={() => handleSetActiveTerm(term.id)}>Set as Active</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeSubTab === 'backup' && (
        <div style={{ display: 'grid', gap: '1.5rem' }}>
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h3>Database Management</h3>
            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button className="btn btn-primary" onClick={handleExportBackup}><Download size={14} /> Export Backup</button>
              <label className="btn btn-secondary" htmlFor="restore">Import Backup</label>
              <input id="restore" type="file" onChange={handleImportBackup} style={{ display: 'none' }} />
              <button className="btn btn-danger" onClick={clearStorage}><Trash2 size={14} /> Factory Reset</button>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'firebase' && (
        <div style={{ display: 'grid', gap: '1rem' }}>

          {/* School ID card */}
          <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #f5a623, #f0731a)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Cloud size={22} color="#fff" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Firebase Cloud Sync</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Project: <strong>schoolfin254</strong> — data is isolated per school.</p>
              <SchoolIdDisplay />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.3rem 0.75rem', borderRadius: '999px', background: navigator.onLine ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', border: `1px solid ${navigator.onLine ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}` }}>
              {navigator.onLine ? <Wifi size={13} style={{ color: 'var(--color-success)' }} /> : <WifiOff size={13} style={{ color: 'var(--color-danger)' }} />}
              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: navigator.onLine ? 'var(--color-success)' : 'var(--color-danger)' }}>
                {navigator.onLine ? 'Connected' : 'Offline'}
              </span>
            </div>
          </div>

          {/* Sync actions */}
          <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Database size={16} className="gradient-text" /> Data Sync Actions
            </h3>

            {fbSyncResult && (
              <div style={{ padding: '0.6rem 0.9rem', borderRadius: '8px', background: fbSyncResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', border: `1px solid ${fbSyncResult.success ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`, fontSize: '0.78rem', color: fbSyncResult.success ? 'var(--color-success)' : 'var(--color-danger)' }}>
                {fbSyncResult.success
                  ? `✅ ${fbSyncResult.type === 'push' ? `Uploaded ${fbSyncResult.totalPushed} records to Firebase` : `Downloaded ${fbSyncResult.totalPulled} records from Firebase`}`
                  : `❌ Sync failed: ${fbSyncResult.reason}`
                }
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              {/* Upload */}
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.25rem' }}>
                  <CloudUpload size={16} style={{ color: 'var(--color-primary)' }} />
                  <strong style={{ fontSize: '0.85rem' }}>Upload to Cloud</strong>
                </div>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Push all local data (students, fees, payments) to Firebase so other devices can access it.</p>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={fbSyncing || !navigator.onLine}
                  onClick={async () => {
                    setFbSyncing(true); setFbSyncResult(null);
                    const r = await pushAllToFirestore();
                    setFbSyncResult({ ...r, type: 'push' });
                    setFbSyncing(false);
                    if (r.success) showNotification(`✅ Uploaded ${r.totalPushed} records to Firebase`, 'success');
                    else showNotification('Upload failed — check your connection', 'danger');
                  }}
                  style={{ marginTop: 'auto' }}
                >
                  {fbSyncing ? <><RefreshCw size={12} /> Uploading...</> : <><CloudUpload size={12} /> Upload Now</>}
                </button>
              </div>

              {/* Download */}
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.25rem' }}>
                  <CloudDownload size={16} style={{ color: 'var(--color-success)' }} />
                  <strong style={{ fontSize: '0.85rem' }}>Download from Cloud</strong>
                </div>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Pull latest data from Firebase into this device. Useful when setting up a new device.</p>
                <button
                  className="btn btn-success btn-sm"
                  disabled={fbSyncing || !navigator.onLine}
                  onClick={async () => {
                    setFbSyncing(true); setFbSyncResult(null);
                    const r = await pullFromFirestore();
                    setFbSyncResult({ ...r, type: 'pull' });
                    setFbSyncing(false);
                    if (r.success) showNotification(`✅ Downloaded ${r.totalPulled} records from Firebase`, 'success');
                    else showNotification('Download failed — check your connection', 'danger');
                  }}
                  style={{ marginTop: 'auto' }}
                >
                  {fbSyncing ? <><RefreshCw size={12} /> Downloading...</> : <><CloudDownload size={12} /> Download Now</>}
                </button>
              </div>
            </div>

            {!navigator.onLine && (
              <div style={{ padding: '0.5rem 0.9rem', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: '8px', fontSize: '0.75rem', color: 'var(--color-warning)' }}>
                ⚠ You are offline. Connect to the internet to sync with Firebase.
              </div>
            )}
          </div>

          {/* How it works */}
          <div className="glass-panel" style={{ padding: '1.25rem' }}>
            <h3 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.75rem' }}>How Firebase Sync Works</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {[
                { icon: '🟢', text: 'When online, login automatically pulls the latest data from Firebase.' },
                { icon: '☁️', text: 'Use "Upload Now" after entering data on one device to push it to the cloud.' },
                { icon: '📲', text: 'On a new device, click "Download Now" after login to get all data.' },
                { icon: '🔒', text: 'All data is secured under your Firebase project (schoolfin254) — only you have access.' },
              ].map((item, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <span>{item.icon}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Join Existing School panel */}
          <JoinSchoolPanel showNotification={showNotification} />
        </div>
      )}

      {activeSubTab === 'updates' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h3>System Version {appVersion}</h3>
          <button className="btn btn-primary" onClick={handleCheckForUpdates}>Check Online</button>
          {updateStatus === 'available' && <button className="btn btn-success" onClick={handleInstallUpdate}>Update Now</button>}
        </div>
      )}

      {showAddUserModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1rem' }}>Add Staff Account</h3>
              <button onClick={() => setShowAddUserModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateUser}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div className="form-group">
                  <label>Username / Display Name</label>
                  <input value={newUsername} onChange={e => setNewUsername(e.target.value)} placeholder="e.g. Mary Secretary" required />
                </div>
                <div className="form-group">
                  <label>Work Email <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(for Firebase login)</span></label>
                  <input type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} placeholder="mary@yourschool.com" />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Required for cloud login. Leave blank for local-only access.</span>
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input type="password" value={newUserPass} onChange={e => setNewUserPass(e.target.value)} placeholder="Minimum 6 characters" required />
                </div>
                <div className="form-group">
                  <label>Role</label>
                  <select value={newUserRole} onChange={e => setNewUserRole(e.target.value)}>
                    <option value="Super Admin">Super Admin (full access)</option>
                    <option value="Finance Officer">Finance Officer</option>
                    <option value="Accountant">Accountant</option>
                    <option value="Secretary">Secretary (students & fees only)</option>
                    <option value="Read-Only Auditor">Read-Only Auditor</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddUserModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary"><UserPlus size={13} /> Create Account</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
