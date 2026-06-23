import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  Coins, 
  CreditCard, 
  Wallet, 
  Receipt, 
  FileText, 
  MessageSquare, 
  History, 
  Settings as SettingsIcon,
  LogOut,
  Sun,
  Moon,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../App';

export default function Sidebar({ theme, toggleTheme }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Admin sees everything. Secretary/Accountant see only student-facing finance — NO payroll/staff.
  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor'] },
    { to: '/students', label: 'Students', icon: Users, roles: ['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor'] },
    { to: '/fees', label: 'Fee Structures', icon: Coins, roles: ['Super Admin', 'Finance Officer', 'Accountant', 'Secretary'] },
    { to: '/payments', label: 'Fee Payments', icon: CreditCard, roles: ['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor'] },
    { to: '/payroll', label: 'Staff & Payroll', icon: Wallet, roles: ['Super Admin', 'Finance Officer'] },
    { to: '/ledger', label: 'Income & Expense', icon: Receipt, roles: ['Super Admin', 'Finance Officer', 'Read-Only Auditor'] },
    { to: '/reports', label: 'Reports', icon: FileText, roles: ['Super Admin', 'Finance Officer', 'Accountant', 'Secretary', 'Read-Only Auditor'] },
    { to: '/communication', label: 'Messaging', icon: MessageSquare, roles: ['Super Admin', 'Finance Officer', 'Secretary'] },
    { to: '/audit', label: 'Audit Logs', icon: History, roles: ['Super Admin', 'Read-Only Auditor'] },
    { to: '/settings', label: 'Settings', icon: SettingsIcon, roles: ['Super Admin'] }
  ];

  const allowedItems = navItems.filter(item => item.roles.includes(user?.role));

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'Super Admin': return 'badge-danger';
      case 'Finance Officer': return 'badge-info';
      case 'Accountant': return 'badge-success';
      case 'Secretary': return 'badge-warning';
      default: return 'badge-warning';
    }
  };

  return (
    <aside className="glass-panel" style={{
      width: 'var(--sidebar-width)',
      height: '100vh',
      background: 'var(--bg-sidebar)',
      borderRight: '1px solid var(--border-color)',
      borderRadius: '0',
      display: 'flex',
      flexDirection: 'column',
      padding: '1.1rem 0.85rem',
      position: 'sticky',
      top: 0
    }}>
      {/* Brand Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        marginBottom: '1.5rem',
        padding: '0 0.4rem'
      }}>
        <div style={{
          width: '34px',
          height: '34px',
          borderRadius: '8px',
          background: 'var(--color-primary-gradient)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontWeight: 'bold',
          fontSize: '1rem',
          flexShrink: 0
        }}>
          S
        </div>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>SchoolFin</h2>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Finance System</span>
        </div>
      </div>

      {/* Nav Links */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 1, overflowY: 'auto' }}>
        {allowedItems.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                padding: '0.55rem 0.85rem',
                borderRadius: '7px',
                color: isActive ? '#fff' : 'var(--text-secondary)',
                background: isActive ? 'var(--color-primary-gradient)' : 'transparent',
                fontWeight: isActive ? '600' : '500',
                textDecoration: 'none',
                fontSize: '0.8rem',
                transition: 'all 0.2s ease',
                boxShadow: isActive ? '0 3px 10px rgba(99,102,241,0.2)' : 'none',
                whiteSpace: 'nowrap',
                overflow: 'hidden'
              })}
              className="sidebar-link"
            >
              <Icon size={15} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* User Status, Theme & Logout */}
      <div style={{
        marginTop: 'auto',
        borderTop: '1px solid var(--border-color)',
        paddingTop: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}>
        {/* User Card */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem' }}>
          <div style={{
            width: '30px', height: '30px', borderRadius: '50%',
            background: 'var(--border-color)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', flexShrink: 0
          }}>
            <ShieldCheck size={15} className="gradient-text" />
          </div>
          <div style={{ overflow: 'hidden', minWidth: 0 }}>
            <p style={{ fontSize: '0.8rem', fontWeight: '600', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {user?.username}
            </p>
            <span className={`badge ${getRoleBadgeClass(user?.role)}`} style={{ fontSize: '0.6rem', padding: '0.08rem 0.35rem', marginTop: '0.15rem' }}>
              {user?.role}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button 
            onClick={toggleTheme} 
            className="btn btn-secondary" 
            style={{ flex: 1, padding: '0.4rem', borderRadius: '7px', fontSize: '0.78rem' }}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button 
            onClick={handleLogout} 
            className="btn btn-danger" 
            style={{ flex: 1, padding: '0.4rem', borderRadius: '7px', fontSize: '0.78rem' }}
            title="Log Out"
          >
            <LogOut size={14} />
            <span style={{ fontSize: '0.78rem' }}>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
