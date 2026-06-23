import React, { useState, useEffect } from 'react';
import { useAuth, useNotification } from '../App';
import { db, hashPassword, logAuditEvent, getSetting } from '../db';
import { Lock, Eye, EyeOff, School } from 'lucide-react';

export default function Login() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [schoolName, setSchoolName] = useState('SchoolFin');
  const [schoolInitial, setSchoolInitial] = useState('S');
  const { login } = useAuth();
  const { showNotification } = useNotification();

  // Load the school name registered on this device
  useEffect(() => {
    getSetting('school_profile').then(profile => {
      if (profile?.schoolName) {
        setSchoolName(profile.schoolName);
        setSchoolInitial(profile.schoolName.charAt(0).toUpperCase());
      }
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      showNotification('Please enter your password', 'warning');
      return;
    }

    setLoading(true);
    try {
      // Get all users, try each one's password hash
      const allUsers = await db.users.toArray();
      const inputHash = await hashPassword(password);
      const matchedUser = allUsers.find(u => u.passwordHash === inputHash);

      if (!matchedUser) {
        showNotification('Incorrect password. Please try again.', 'danger');
        setLoading(false);
        return;
      }

      login({
        id: matchedUser.id,
        username: matchedUser.username,
        role: matchedUser.role
      });

      await logAuditEvent(matchedUser.id, matchedUser.username, 'Login', 'User', matchedUser.id, { message: 'Logged in successfully' });
    } catch (error) {
      console.error('Login error:', error);
      showNotification('An error occurred during login', 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'radial-gradient(circle at 50% 50%, #151826 0%, #090a10 100%)',
      padding: '1.5rem'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '420px',
        padding: '2.5rem 2rem',
        background: 'rgba(15, 17, 26, 0.75)',
        border: '1px solid rgba(255, 255, 255, 0.05)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
      }}>
        {/* School Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '18px',
            background: 'var(--color-primary-gradient)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontWeight: 'bold',
            fontSize: '1.85rem',
            marginBottom: '1.1rem',
            boxShadow: '0 8px 24px rgba(99, 102, 241, 0.35)'
          }}>
            {schoolInitial}
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.3rem', lineHeight: 1.2 }}>
            {schoolName}
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem' }}>
            <School size={13} /> Finance Management System
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Password only */}
          <div className="form-group" style={{ marginBottom: '0.5rem' }}>
            <label htmlFor="password"><Lock size={14} /> Staff Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                style={{ paddingLeft: '2.75rem', paddingRight: '2.75rem' }}
                autoFocus
                disabled={loading}
              />
              <Lock size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute', right: '1rem', top: '50%',
                  transform: 'translateY(-50%)', background: 'none', border: 'none',
                  cursor: 'pointer', color: 'var(--text-muted)', display: 'flex',
                  alignItems: 'center', padding: 0
                }}
                disabled={loading}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.85rem' }} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In →'}
          </button>
        </form>

        <p style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          Contact your system administrator if you need access.
        </p>
      </div>
    </div>
  );
}
