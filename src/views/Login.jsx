import React, { useState, useEffect } from 'react';
import { useAuth, useNotification } from '../App';
import { db, hashPassword, logAuditEvent, getSetting } from '../db';
import { auth } from '../firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { pullFromFirestore } from '../firebaseSync';
import { Lock, Eye, EyeOff, School, Mail, Wifi, WifiOff } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [schoolName, setSchoolName] = useState('SchoolFin');
  const [schoolInitial, setSchoolInitial] = useState('S');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState('');
  const { login } = useAuth();
  const { showNotification } = useNotification();

  // Load school name from local settings
  useEffect(() => {
    getSetting('school_profile').then(profile => {
      if (profile?.schoolName) {
        setSchoolName(profile.schoolName);
        setSchoolInitial(profile.schoolName.charAt(0).toUpperCase());
      }
    });
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) { showNotification('Please enter your password', 'warning'); return; }
    setLoading(true);
    setSyncStatus('');

    try {
      let matchedUser = null;

      // ── Online: try Firebase Auth first ──────────────────────────────────
      if (isOnline && email) {
        try {
          const credential = await signInWithEmailAndPassword(auth, email, password);
          const uid = credential.user.uid;

          // Get role from local DB matched by firebase uid or email
          const allUsers = await db.users.toArray();
          matchedUser = allUsers.find(u => u.firebaseUid === uid || u.email?.toLowerCase() === email.toLowerCase());

          if (!matchedUser) {
            // Firebase auth succeeded but no matching local user found.
            // Check if there's an existing admin account to link to.
            const adminUser = allUsers.find(u => u.role === 'Super Admin');

            if (adminUser) {
              // Link the Firebase credential to the existing admin account
              await db.users.update(adminUser.id, {
                firebaseUid: uid,
                email: credential.user.email
              });
              matchedUser = { ...adminUser, firebaseUid: uid, email: credential.user.email };
            } else {
              // No admin exists yet — create a Super Admin account for this Firebase user
              const newUser = {
                username: credential.user.displayName || email.split('@')[0],
                email: credential.user.email,
                firebaseUid: uid,
                role: 'Super Admin',
                createdAt: new Date().toISOString()
              };
              const newId = await db.users.add({ ...newUser, passwordHash: '' });
              matchedUser = { ...newUser, id: newId };
            }
          }

          // Pull latest data from Firestore
          setSyncStatus('Syncing data from cloud...');
          const syncResult = await pullFromFirestore();
          if (syncResult.success) {
            setSyncStatus(`✅ Synced ${syncResult.totalPulled} records`);
          }
        } catch (fbErr) {
          // Firebase auth failed — fall back to local password auth
          console.warn('Firebase auth failed, trying local:', fbErr.code);
          matchedUser = null;
        }
      }

      // ── Offline or Firebase failed: local password auth ──────────────────
      if (!matchedUser) {
        const inputHash = await hashPassword(password);
        const allUsers = await db.users.toArray();
        matchedUser = allUsers.find(u => u.passwordHash === inputHash);
        if (!matchedUser) {
          showNotification('Incorrect password. Please try again.', 'danger');
          setLoading(false);
          setSyncStatus('');
          return;
        }
      }

      login({ id: matchedUser.id, username: matchedUser.username || matchedUser.email, role: matchedUser.role });
      await logAuditEvent(matchedUser.id, matchedUser.username || matchedUser.email, 'Login', 'User', matchedUser.id, {
        method: isOnline && email ? 'Firebase' : 'Local',
        message: 'Logged in successfully'
      });

    } catch (error) {
      console.error('Login error:', error);
      showNotification('An error occurred during login. Try again.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', background: 'radial-gradient(circle at 50% 50%, #151826 0%, #090a10 100%)',
      padding: '1.5rem'
    }}>
      <div className="glass-panel" style={{
        width: '100%', maxWidth: '420px', padding: '2.5rem 2rem',
        background: 'rgba(15, 17, 26, 0.75)',
        border: '1px solid rgba(255, 255, 255, 0.05)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
      }}>
        {/* School Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '18px',
            background: 'var(--color-primary-gradient)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 'bold', fontSize: '1.85rem',
            marginBottom: '1.1rem', boxShadow: '0 8px 24px rgba(99, 102, 241, 0.35)'
          }}>
            {schoolInitial}
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.3rem', lineHeight: 1.2 }}>
            {schoolName}
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem' }}>
            <School size={13} /> Finance Management System
          </p>

          {/* Online/Offline badge */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.75rem', padding: '0.2rem 0.65rem', borderRadius: '999px', border: `1px solid ${isOnline ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`, background: isOnline ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)' }}>
            {isOnline ? <Wifi size={11} style={{ color: 'var(--color-success)' }} /> : <WifiOff size={11} style={{ color: 'var(--color-danger)' }} />}
            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: isOnline ? 'var(--color-success)' : 'var(--color-danger)' }}>
              {isOnline ? 'Online — cloud sync enabled' : 'Offline — local login only'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Email (shown when online) */}
          {isOnline && (
            <div className="form-group">
              <label htmlFor="email"><Mail size={13} /> Work Email <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(for cloud sync)</span></label>
              <div style={{ position: 'relative' }}>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@school.com"
                  style={{ paddingLeft: '2.75rem' }}
                  autoFocus
                  disabled={loading}
                />
                <Mail size={16} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Leave blank to use local password only</span>
            </div>
          )}

          {/* Password */}
          <div className="form-group" style={{ marginBottom: '0.5rem' }}>
            <label htmlFor="login-password"><Lock size={13} /> Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                style={{ paddingLeft: '2.75rem', paddingRight: '2.75rem' }}
                autoFocus={!isOnline}
                disabled={loading}
              />
              <Lock size={16} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{ position: 'absolute', right: '0.9rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: 0 }}
                disabled={loading}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Sync status */}
          {syncStatus && (
            <div style={{ fontSize: '0.75rem', color: 'var(--color-success)', textAlign: 'center', padding: '0.35rem', background: 'rgba(16,185,129,0.08)', borderRadius: '6px', border: '1px solid rgba(16,185,129,0.2)' }}>
              {syncStatus}
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.85rem', marginTop: '0.25rem' }} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In →'}
          </button>
        </form>

        <div style={{ marginTop: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Contact your system administrator if you need access.
          </p>
          <button
            onClick={async () => {
              const { restoreAdminAccount } = await import('../db');
              await restoreAdminAccount();
              showNotification('Admin account restored. Login with blank email and QWEasd!@#', 'success');
            }}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.7rem', cursor: 'pointer', textDecoration: 'underline', opacity: 0.7 }}
          >
            Emergency: Restore Admin Access
          </button>
        </div>
      </div>
    </div>
  );
}
