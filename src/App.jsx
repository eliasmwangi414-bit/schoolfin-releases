import React, { createContext, useContext, useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';

// Views
import Login from './views/Login';
import SetupWizard from './views/SetupWizard';
import Dashboard from './views/Dashboard';
import Students from './views/Students';
import Fees from './views/Fees';
import Payments from './views/Payments';
import Payroll from './views/Payroll';
import Ledger from './views/Ledger';
import Reports from './views/Reports';
import Communication from './views/Communication';
import AuditLogs from './views/AuditLogs';
import Settings from './views/Settings';

// Context Declarations
export const AuthContext = createContext(null);
export const NotificationContext = createContext(null);

export const useAuth = () => useContext(AuthContext);
export const useNotification = () => useContext(NotificationContext);

// Protected Route wrapper component
function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', width: '100vw', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-app)' }}>
        <p style={{ fontSize: '1.25rem', fontWeight: 600 }}>Loading Session...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [toasts, setToasts] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // School Profile logic
  const [schoolProfile, setSchoolProfile] = useState(null);
  const [checkingSetup, setCheckingSetup] = useState(true);

  // Auto-update state (Electron only)
  const [updateInfo, setUpdateInfo] = useState(null); // null | { version, status: 'downloading'|'ready' }

  // Theme Sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Online / Offline Detection
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Session & Setup Restoration
  useEffect(() => {
    const initApp = async () => {
      try {
        const { getSetting } = await import('./db');
        const profile = await getSetting('school_profile');
        setSchoolProfile(profile);
      } catch (err) {
        console.error('Error fetching school profile', err);
      } finally {
        setCheckingSetup(false);
      }

      const savedUser = sessionStorage.getItem('currentUser');
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      }
      setLoading(false);
    };

    initApp();
  }, []);

  // Auto-update IPC listeners (only available in Electron)
  useEffect(() => {
    if (!window.electronAPI) return;
    
    window.electronAPI.onUpdateDownloading(info =>
      setUpdateInfo({ version: info.version, status: 'downloading' })
    );
    window.electronAPI.onUpdateReady(info =>
      setUpdateInfo({ version: info.version, status: 'ready' })
    );
    window.electronAPI.onUpdateNotAvailable(() => {
      setUpdateInfo(null);
      const id = Date.now();
      setToasts(prev => [...prev, { id, message: 'You are on the latest version.', type: 'success' }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
    });
    window.electronAPI.onUpdateError(err => {
      setUpdateInfo(null);
      const id = Date.now();
      setToasts(prev => [...prev, { id, message: `Update check failed.`, type: 'danger' }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
    });
  }, []);

  const login = (userData) => {
    setUser(userData);
    sessionStorage.setItem('currentUser', JSON.stringify(userData));
    showNotification(`Welcome back, ${userData.username}!`, 'success');
  };

  const logout = () => {
    setUser(null);
    sessionStorage.removeItem('currentUser');
    showNotification('Logged out successfully', 'info');
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const showNotification = (message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const authValue = { user, loading, login, logout };
  const notificationValue = { showNotification };

  // Intercept before full app load if still checking database
  if (checkingSetup) {
    return (
      <div style={{ display: 'flex', height: '100vh', width: '100vw', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-app)' }}>
        <p style={{ fontSize: '1.25rem', fontWeight: 600 }}>Loading Application Data...</p>
      </div>
    );
  }

  // Intercept for First-Run Setup
  if (!schoolProfile) {
    return <SetupWizard onComplete={(profile) => setSchoolProfile(profile)} />;
  }

  return (
    <AuthContext.Provider value={authValue}>
      <NotificationContext.Provider value={notificationValue}>
        <HashRouter>
          <div className={`app-container ${user ? 'logged-in' : ''}`}>
            {user && <Sidebar theme={theme} toggleTheme={toggleTheme} />}
            
            <main className="main-content">
              {/* Global Header Bar */}
              {user && (
                <header style={{
                  height: 'var(--header-height)',
                  background: 'var(--bg-sidebar)',
                  borderBottom: '1px solid var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0 1.5rem',
                  position: 'sticky',
                  top: 0,
                  zIndex: 100,
                  flexShrink: 0
                }}>
                  <h1 style={{ fontSize: '1rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{schoolProfile?.schoolName || 'School Finance Management System'}</h1>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.03)', padding: '0.3rem 0.65rem', borderRadius: '20px', border: `1px solid ${isOnline ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`, transition: 'all 0.4s ease' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isOnline ? 'var(--color-success)' : 'var(--color-danger)', flexShrink: 0, boxShadow: isOnline ? '0 0 6px rgba(16,185,129,0.6)' : '0 0 6px rgba(239,68,68,0.6)', transition: 'all 0.4s ease' }}></span>
                    <span style={{ fontSize: '0.68rem', fontWeight: 600, color: isOnline ? 'var(--color-success)' : 'var(--color-danger)', whiteSpace: 'nowrap', transition: 'all 0.4s ease' }}>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                  </div>
                  </div>
                </header>
              )}

              {/* Auto-Update Banner */}
              {updateInfo && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0.5rem 1.5rem', gap: '1rem', flexWrap: 'wrap',
                  background: updateInfo.status === 'ready'
                    ? 'linear-gradient(90deg, rgba(16,185,129,0.15), rgba(16,185,129,0.08))'
                    : 'linear-gradient(90deg, rgba(99,102,241,0.15), rgba(99,102,241,0.08))',
                  borderBottom: `1px solid ${updateInfo.status === 'ready' ? 'rgba(16,185,129,0.25)' : 'rgba(99,102,241,0.25)'}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
                    <span>{updateInfo.status === 'ready' ? '✅' : '⬇️'}</span>
                    <span style={{ fontWeight: 600 }}>
                      {updateInfo.status === 'ready'
                        ? `Update v${updateInfo.version} ready to install`
                        : `Downloading update v${updateInfo.version}...`}
                    </span>
                    {updateInfo.status === 'downloading' && (
                      <span style={{ color: 'var(--text-muted)' }}>The app will update automatically when you close it.</span>
                    )}
                  </div>
                  {updateInfo.status === 'ready' && (
                    <button
                      onClick={() => window.electronAPI?.installUpdate()}
                      style={{ padding: '0.3rem 0.85rem', background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                    >
                      🔄 Restart to Update
                    </button>
                  )}
                </div>
              )}

              <Routes>
                <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
                
                <Route path="/" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Accountant', 'Read-Only Auditor']}>
                    <Dashboard />
                  </ProtectedRoute>
                } />
                
                <Route path="/students" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor']}>
                    <Students />
                  </ProtectedRoute>
                } />

                <Route path="/fees" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Accountant', 'Secretary']}>
                    <Fees />
                  </ProtectedRoute>
                } />

                <Route path="/payments" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor']}>
                    <Payments />
                  </ProtectedRoute>
                } />

                <Route path="/payroll" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer']}>
                    <Payroll />
                  </ProtectedRoute>
                } />

                <Route path="/ledger" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Read-Only Auditor']}>
                    <Ledger />
                  </ProtectedRoute>
                } />

                <Route path="/reports" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Accountant', 'Read-Only Auditor']}>
                    <Reports />
                  </ProtectedRoute>
                } />

                <Route path="/communication" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Finance Officer', 'Secretary']}>
                    <Communication />
                  </ProtectedRoute>
                } />

                <Route path="/audit" element={
                  <ProtectedRoute allowedRoles={['Super Admin', 'Read-Only Auditor']}>
                    <AuditLogs />
                  </ProtectedRoute>
                } />

                <Route path="/settings" element={
                  <ProtectedRoute allowedRoles={['Super Admin']}>
                    <Settings />
                  </ProtectedRoute>
                } />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>

          {/* Toast Notification Container */}
          <div style={{
            position: 'fixed',
            bottom: '2rem',
            right: '2rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            zIndex: 9999,
            pointerEvents: 'none'
          }}>
            {toasts.map(toast => (
              <div
                key={toast.id}
                className="glass-panel"
                style={{
                  padding: '1rem 1.5rem',
                  borderRadius: '10px',
                  background: toast.type === 'success' ? 'rgba(16, 185, 129, 0.95)' 
                             : toast.type === 'danger' ? 'rgba(239, 68, 68, 0.95)' 
                             : toast.type === 'warning' ? 'rgba(245, 158, 11, 0.95)' 
                             : 'rgba(99, 102, 241, 0.95)',
                  color: '#ffffff',
                  boxShadow: 'var(--shadow-md)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  minWidth: '280px',
                  transform: 'translateY(0)',
                  transition: 'all 0.3s ease',
                  pointerEvents: 'auto',
                  border: 'none'
                }}
              >
                {toast.message}
              </div>
            ))}
          </div>
        </HashRouter>
      </NotificationContext.Provider>
    </AuthContext.Provider>
  );
}
