import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, hashPassword, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import { FIREBASE_CONFIGURED, syncRecordToCloud, pullCollectionFromCloud, pushSchoolProfileToCloud } from '../firebase';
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
  CloudUpload
} from 'lucide-react';

export default function Settings() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  // Database Queries
  const usersList = useLiveQuery(() => db.users.toArray()) || [];
  const [storageStats, setStorageStats] = useState({ used: 0, total: 0, percentage: 0 });

  // Local navigation tab: 'users' | 'backup' | 'updates' | 'sms' | 'storage' | 'firebase'
  const [activeSubTab, setActiveSubTab] = useState('users');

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
  const APP_VERSION = '1.0.0';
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
    setUpdateStatus('checking');
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`);
      if (!response.ok) throw new Error('Failed to query update registry');
      const data = await response.json();
      
      setOnlineVersion(data);
      if (data.version !== APP_VERSION) {
        setUpdateStatus('available');
      } else {
        setUpdateStatus('up-to-date');
      }
    } catch (err) {
      console.error(err);
      setUpdateStatus('error');
      showNotification('Could not reach the update server', 'danger');
    }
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
        <button className={`tab-btn ${activeSubTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveSubTab('backup')}><Database size={16} /> Data</button>
        <button className={`tab-btn ${activeSubTab === 'updates' ? 'active' : ''}`} onClick={() => setActiveSubTab('updates')}><RefreshCw size={16} /> Updates</button>
        <button className={`tab-btn ${activeSubTab === 'sms' ? 'active' : ''}`} onClick={() => setActiveSubTab('sms')}><Smartphone size={16} /> SMS</button>
        <button className={`tab-btn ${activeSubTab === 'firebase' ? 'active' : ''}`} onClick={() => setActiveSubTab('firebase')} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          {FIREBASE_CONFIGURED ? <Cloud size={16} style={{ color: 'var(--color-success)' }} /> : <CloudOff size={16} style={{ color: 'var(--color-danger)' }} />} Firebase
        </button>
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

      {activeSubTab === 'updates' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h3>System Version {APP_VERSION}</h3>
          <button className="btn btn-primary" onClick={handleCheckForUpdates}>Check Online</button>
          {updateStatus === 'available' && <button className="btn btn-success" onClick={handleInstallUpdate}>Update Now</button>}
        </div>
      )}

      {/* ── Firebase Panel ─────────────────────────────────────────────────── */}
      {activeSubTab === 'firebase' && (
        <div style={{ display: 'grid', gap: '1.25rem', maxWidth: '640px' }}>

          {/* Status Card */}
          <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', border: `1px solid ${FIREBASE_CONFIGURED ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.2)'}` }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: FIREBASE_CONFIGURED ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {FIREBASE_CONFIGURED ? <Cloud size={20} style={{ color: 'var(--color-success)' }} /> : <CloudOff size={20} style={{ color: 'var(--color-danger)' }} />}
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.15rem' }}>
                {FIREBASE_CONFIGURED ? '🟢 Firebase Connected' : '🔴 Firebase Not Configured'}
              </p>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {FIREBASE_CONFIGURED
                  ? 'Cloud sync is active. Data will sync across all devices using this Firebase project.'
                  : 'Add your Firebase keys to enable cloud sync and multi-device access.'}
              </p>
            </div>
          </div>

          {/* Setup Instructions */}
          {!FIREBASE_CONFIGURED && (
            <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Key size={16} className="gradient-text" /> How to Connect Firebase
              </h3>
              <ol style={{ paddingLeft: '1.2rem', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.8, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <li>Go to <strong style={{ color: 'var(--color-primary)' }}>console.firebase.google.com</strong> and create a free project</li>
                <li>Enable <strong>Authentication</strong> → Email/Password sign-in</li>
                <li>Enable <strong>Firestore Database</strong> (start in Test Mode)</li>
                <li>Go to Project Settings → Your Apps → Add a Web App</li>
                <li>Copy the config keys shown below</li>
              </ol>

              <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '8px', padding: '0.75rem', fontSize: '0.72rem', fontFamily: 'monospace', color: '#a5b4fc', lineHeight: 2 }}>
                <div style={{ color: 'var(--text-muted)', marginBottom: '0.3rem', fontSize: '0.68rem' }}># File: .env.local (in the project folder)</div>
                VITE_FIREBASE_API_KEY=<span style={{ color: '#f0abfc' }}>paste_here</span><br />
                VITE_FIREBASE_AUTH_DOMAIN=<span style={{ color: '#f0abfc' }}>paste_here</span><br />
                VITE_FIREBASE_PROJECT_ID=<span style={{ color: '#f0abfc' }}>paste_here</span><br />
                VITE_FIREBASE_STORAGE_BUCKET=<span style={{ color: '#f0abfc' }}>paste_here</span><br />
                VITE_FIREBASE_MESSAGING_SENDER_ID=<span style={{ color: '#f0abfc' }}>paste_here</span><br />
                VITE_FIREBASE_APP_ID=<span style={{ color: '#f0abfc' }}>paste_here</span>
              </div>

              <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)', background: 'rgba(99,102,241,0.07)', borderRadius: '6px', padding: '0.5rem 0.75rem', border: '1px solid rgba(99,102,241,0.15)' }}>
                💡 Once you paste the keys into <code>.env.local</code> and rebuild, Firebase will be active. For the live Netlify site, add the same keys in <strong>Netlify → Site Settings → Environment Variables</strong>.
              </p>
            </div>
          )}

          {/* Sync Controls (visible only when configured) */}
          {FIREBASE_CONFIGURED && (
            <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CloudUpload size={16} className="gradient-text" /> Cloud Sync
              </h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Push all local data to Firebase, or pull data from the cloud to this device.
              </p>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary"
                  style={{ fontSize: '0.82rem' }}
                  onClick={async () => {
                    try {
                      const tables = ['students','payments','fee_structures','expenses','staff','message_queue'];
                      for (const t of tables) {
                        const records = await db.table(t).toArray();
                        for (const r of records) await syncRecordToCloud(t, r);
                      }
                      showNotification('✅ All data pushed to Firebase cloud!', 'success');
                    } catch(e) { showNotification('Push failed: ' + e.message, 'danger'); }
                  }}
                >
                  <CloudUpload size={14} /> Push All to Cloud
                </button>
                <button
                  className="btn btn-secondary"
                  style={{ fontSize: '0.82rem' }}
                  onClick={async () => {
                    try {
                      const profile = await pullCollectionFromCloud('settings');
                      showNotification(`✅ Pulled cloud data successfully.`, 'success');
                    } catch(e) { showNotification('Pull failed: ' + e.message, 'danger'); }
                  }}
                >
                  <Cloud size={14} /> Pull from Cloud
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showAddUserModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <form onSubmit={handleCreateUser}>
              <h3>Add User</h3>
              <input value={newUsername} onChange={e => setNewUsername(e.target.value)} placeholder="Username" required />
              <input type="password" value={newUserPass} onChange={e => setNewUserPass(e.target.value)} placeholder="Password" required />
              <select value={newUserRole} onChange={e => setNewUserRole(e.target.value)}>
                <option value="Super Admin">Super Admin</option>
                <option value="Accountant">Accountant</option>
                <option value="Secretary">Secretary</option>
              </select>
              <button type="submit">Save</button>
              <button type="button" onClick={() => setShowAddUserModal(false)}>Close</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
