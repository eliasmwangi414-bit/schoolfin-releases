import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useAuth } from '../App';
import { Search, History, Filter } from 'lucide-react';

export default function AuditLogs() {
  const { user } = useAuth();

  // Database Queries
  const logs = useLiveQuery(() => db.audit_logs.toArray()) || [];

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');

  // Fetch unique users and actions for filters
  const uniqueUsers = Array.from(new Set(logs.map(l => l.username)));
  const uniqueActions = Array.from(new Set(logs.map(l => l.action)));

  // Compile and filter log lists
  const filteredLogs = logs.filter(log => {
    const matchesSearch = log.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          log.entity.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (log.details && log.details.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesAction = actionFilter === '' || log.action === actionFilter;
    const matchesUser = userFilter === '' || log.username === userFilter;

    return matchesSearch && matchesAction && matchesUser;
  }).reverse(); // Latest activity at the top

  const formatDate = (isoString) => {
    const dateObj = new Date(isoString);
    return dateObj.toLocaleDateString() + ' ' + dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="page-wrapper">
      {/* Head */}
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Audit Trail & Logs</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Trace all modifications, collections, expenditures, and sessions. Accountability ledger.</p>
      </div>

      {/* Filter Options */}
      <div className="glass-panel" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="search-filter-bar">
          <div className="search-input-wrapper">
            <Search size={18} className="search-icon" />
            <input 
              type="text" 
              placeholder="Search audit descriptions, metadata..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Filter size={16} style={{ color: 'var(--text-muted)' }} />
              <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} style={{ width: 'auto', minWidth: '130px' }}>
                <option value="">All Users</option>
                {uniqueUsers.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} style={{ width: 'auto', minWidth: '160px' }}>
              <option value="">All Action Types</option>
              {uniqueActions.map(a => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Logs Table / Timeline List */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <History size={18} className="gradient-text" />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Activity Timeline</h3>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '500px', overflowY: 'auto' }}>
          {filteredLogs.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
              No audit logs recorded matching the filter criteria.
            </p>
          ) : (
            filteredLogs.map(log => {
              let detailsMessage = '';
              try {
                const parsed = JSON.parse(log.details);
                detailsMessage = Object.entries(parsed).map(([key, val]) => `${key}: ${val}`).join(' | ');
              } catch(e) {
                detailsMessage = log.details;
              }

              return (
                <div 
                  key={log.id} 
                  className="glass-panel" 
                  style={{ 
                    padding: '1rem', 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    background: 'rgba(255, 255, 255, 0.01)', 
                    borderLeft: '4px solid var(--color-primary)',
                    borderRadius: '8px'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{log.username}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>performed</span>
                      <span className="badge badge-info" style={{ fontSize: '0.65rem' }}>{log.action}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>on</span>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{log.entity} #{log.entityId}</span>
                    </div>
                    {detailsMessage && (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        {detailsMessage}
                      </p>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.75rem', color: 'var(--text-muted)', minWidth: '150px' }}>
                    {formatDate(log.timestamp)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
