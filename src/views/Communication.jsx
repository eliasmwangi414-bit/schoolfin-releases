import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import * as XLSX from 'xlsx';
import { 
  Send, 
  Trash, 
  MessageSquare, 
  FileSpreadsheet, 
  RefreshCw, 
  Check, 
  AlertCircle,
  Search,
  Users,
  UserCheck,
  Smartphone,
  Wifi,
  WifiOff,
  ExternalLink
} from 'lucide-react';

export default function Communication() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  const messageQueue  = useLiveQuery(() => db.message_queue.toArray()) || [];
  const students      = useLiveQuery(() => db.students.toArray()) || [];
  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const payments      = useLiveQuery(() => db.payments.toArray()) || [];
  const settings      = useLiveQuery(() => db.settings ? db.settings.toArray() : Promise.resolve([])) || [];

  const [recipientMode, setRecipientMode] = useState('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [manualNumber, setManualNumber] = useState('');
  const [messageText, setMessageText] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [isSendingAT, setIsSendingAT] = useState(false);
  const [sendMode, setSendMode] = useState('queue'); // 'queue' | 'whatsapp'

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Pull Africa's Talking credentials from localStorage
  const atUsername = localStorage.getItem('at_username') || '';
  const atApiKey   = localStorage.getItem('at_apikey') || '';
  const hasATCreds = atUsername.trim() !== '' && atApiKey.trim() !== '';

  const pendingCount = messageQueue.filter(m => m.status === 'Pending').length;
  const sentCount    = messageQueue.filter(m => m.status === 'Sent').length;

  const filteredStudents = students.filter(s => {
    const term = studentSearch.toLowerCase();
    return s.fullName.toLowerCase().includes(term) ||
           s.admissionNumber.toLowerCase().includes(term) ||
           s.parentContact.toLowerCase().includes(term) ||
           s.classGrade.toLowerCase().includes(term);
  });

  const isAllFilteredSelected = filteredStudents.length > 0 &&
    filteredStudents.every(s => selectedStudentIds.includes(s.id));

  const handleToggleSelectAll = () => {
    const filteredIds = filteredStudents.map(s => s.id);
    if (isAllFilteredSelected) {
      setSelectedStudentIds(prev => prev.filter(id => !filteredIds.includes(id)));
    } else {
      setSelectedStudentIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleToggleStudent = (id) => {
    setSelectedStudentIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleApplyTemplate = (type) => {
    if (type === 'arrears')  setMessageText('Dear Parent, this is a reminder that {{name}} (Adm: {{admNo}}) has an outstanding fee balance of KES {{balance}}. Please settle the fees as soon as possible. Thank you.');
    if (type === 'closing')  setMessageText('Dear Parent, please note that school will close on [Date]. Report cards will be issued on that day. Normal resumption is on [Date]. Thank you.');
    if (type === 'meeting')  setMessageText('Dear Parent, you are invited to the Parent-Teacher meeting on [Date] at 9:00 AM. Your attendance is highly appreciated.');
  };

  const handleQueueMessages = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!messageText.trim()) { showNotification('Please enter message content', 'warning'); return; }

    let targets = [];
    if (recipientMode === 'all') targets = students;
    else if (recipientMode === 'selected') targets = students.filter(s => selectedStudentIds.includes(s.id));
    else if (recipientMode === 'manual') {
      if (!manualNumber.trim()) { showNotification('Please enter a recipient phone number', 'warning'); return; }
      targets = [{ id: 0, fullName: 'Manual Entry', admissionNumber: 'N/A', parentContact: manualNumber.trim() }];
    }

    if (targets.length === 0) { showNotification('No recipients selected', 'warning'); return; }

    try {
      const dbInserts = [];
      for (const target of targets) {
        let content = messageText;
        if (target.id !== 0) {
          const fs = feeStructures.find(f => f.id === target.feeStructureId);
          const totalDue  = fs ? fs.totalAmount : 0;
          const totalPaid = payments.filter(p => p.studentId === target.id).reduce((s, p) => s + p.amount, 0);
          const balance   = Math.max(0, totalDue - totalPaid);
          content = content
            .replace(/\{\{name\}\}/g, target.fullName)
            .replace(/\{\{admNo\}\}/g, target.admissionNumber)
            .replace(/\{\{balance\}\}/g, new Intl.NumberFormat('en-KE').format(balance));
        }
        dbInserts.push({ type: 'SMS', recipient: target.parentContact, content: content.trim(), status: 'Pending', createdAt: new Date().toISOString() });
      }

      await db.message_queue.bulkAdd(dbInserts);
      await logAuditEvent(user.id, user.username, 'Queue SMS Alert', 'MessageQueue', 0, { count: dbInserts.length, mode: recipientMode });
      showNotification(`Queued ${dbInserts.length} message(s) successfully`, 'success');
      setMessageText(''); setManualNumber(''); setSelectedStudentIds([]);
    } catch (err) {
      console.error(err);
      showNotification('Failed to queue messages', 'danger');
    }
  };

  // ── Africa's Talking bulk send ──────────────────────────────────────────────
  const handleSendViaAT = async () => {
    if (!hasATCreds) { showNotification('Configure Africa\'s Talking credentials in Settings → SMS Gateway first', 'warning'); return; }
    const pending = messageQueue.filter(m => m.status === 'Pending');
    if (pending.length === 0) { showNotification('No pending messages to send', 'warning'); return; }

    setIsSendingAT(true);
    let successCount = 0;

    try {
      for (const msg of pending) {
        try {
          const resp = await fetch('https://api.africastalking.com/version1/messaging', {
            method: 'POST',
            headers: {
              'apiKey': atApiKey,
              'Content-Type': 'application/x-www-form-urlencoded',
              'Accept': 'application/json'
            },
            body: new URLSearchParams({
              username: atUsername,
              to: msg.recipient,
              message: msg.content
            })
          });

          if (resp.ok) {
            await db.message_queue.update(msg.id, { status: 'Sent' });
            successCount++;
          }
        } catch (e) {
          console.warn('AT send failed for', msg.recipient, e);
        }
      }

      await logAuditEvent(user.id, user.username, 'Send via Africa\'s Talking', 'MessageQueue', 0, { count: successCount });
      showNotification(`Sent ${successCount} of ${pending.length} messages via Africa's Talking`, successCount > 0 ? 'success' : 'danger');
    } catch (err) {
      console.error(err);
      showNotification('Africa\'s Talking send failed — check your credentials', 'danger');
    } finally {
      setIsSendingAT(false);
    }
  };

  // ── Bulk WhatsApp send ─────────────────────────────────────────────────────
  const handleSendAllWhatsApp = async () => {
    const pending = messageQueue.filter(m => m.status === 'Pending');
    if (pending.length === 0) { showNotification('No pending messages to send', 'warning'); return; }
    if (pending.length > 10) {
      if (!window.confirm(`This will try to open ${pending.length} WhatsApp tabs. Your browser may block pop-ups — please allow pop-ups when prompted. Continue?`)) return;
    }
    let opened = 0;
    for (const msg of pending) {
      let p = msg.recipient.replace(/\D/g, '');
      if (p.startsWith('0')) p = '254' + p.slice(1);
      if (!p.startsWith('254')) p = '254' + p;
      const url = `https://wa.me/${p}?text=${encodeURIComponent(msg.content)}`;
      const tab = window.open(url, '_blank');
      if (tab) opened++;
      // Small delay so browser doesn't block as spam
      await new Promise(r => setTimeout(r, 600));
    }
    showNotification(
      opened === pending.length
        ? `✅ Opened ${opened} WhatsApp chat(s). Send each message manually.`
        : `⚠ Opened ${opened} of ${pending.length} tabs. Allow pop-ups in your browser for the rest.`,
      opened > 0 ? 'success' : 'warning'
    );
  };

  // ── Direct WhatsApp compose (no queue) ────────────────────────────────────
  const handleDirectWhatsApp = (e) => {
    e.preventDefault();
    if (!messageText.trim()) { showNotification('Please enter a message', 'warning'); return; }

    let targets = [];
    if (recipientMode === 'all') targets = students;
    else if (recipientMode === 'selected') targets = students.filter(s => selectedStudentIds.includes(s.id));
    else if (recipientMode === 'manual') {
      if (!manualNumber.trim()) { showNotification('Please enter a phone number', 'warning'); return; }
      targets = [{ id: 0, fullName: 'Manual Entry', admissionNumber: 'N/A', parentContact: manualNumber.trim() }];
    }
    if (targets.length === 0) { showNotification('No recipients selected', 'warning'); return; }

    targets.forEach((target, idx) => {
      let content = messageText;
      if (target.id !== 0) {
        const fs = feeStructures.find(f => f.id === target.feeStructureId);
        const totalDue  = fs ? fs.totalAmount : 0;
        const totalPaid = payments.filter(p => p.studentId === target.id).reduce((s, p) => s + p.amount, 0);
        const balance   = Math.max(0, totalDue - totalPaid);
        content = content
          .replace(/\{\{name\}\}/g, target.fullName)
          .replace(/\{\{admNo\}\}/g, target.admissionNumber)
          .replace(/\{\{balance\}\}/g, new Intl.NumberFormat('en-KE').format(balance));
      }
      let p = target.parentContact.replace(/\D/g, '');
      if (p.startsWith('0')) p = '254' + p.slice(1);
      if (!p.startsWith('254')) p = '254' + p;
      setTimeout(() => window.open(`https://wa.me/${p}?text=${encodeURIComponent(content)}`, '_blank'), idx * 600);
    });

    showNotification(`Opening ${targets.length} WhatsApp chat(s)...`, 'success');
    setMessageText(''); setManualNumber(''); setSelectedStudentIds([]);
  };

  // ── CSV export ──────────────────────────────────────────────────────────────
  const handleExportSMS = () => {
    const pending = messageQueue.filter(m => m.status === 'Pending');
    if (pending.length === 0) { showNotification('No pending messages to export', 'warning'); return; }
    const exportData = pending.map(m => ({ Phone: m.recipient, Message: m.content }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BulkSMS');
    XLSX.writeFile(wb, `Bulk_SMS_Export_${new Date().toISOString().split('T')[0]}.csv`);
    showNotification('CSV exported — upload to Africa\'s Talking or any bulk SMS platform', 'success');
  };

  // ── Mark all as sent ────────────────────────────────────────────────────────
  const handleMarkAllSent = async () => {
    const pending = messageQueue.filter(m => m.status === 'Pending');
    if (pending.length === 0) { showNotification('No pending messages', 'warning'); return; }
    await db.transaction('rw', db.message_queue, async () => {
      for (const m of pending) await db.message_queue.update(m.id, { status: 'Sent' });
    });
    showNotification(`Marked ${pending.length} messages as sent`, 'success');
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Clear all outbox queue logs?')) return;
    await db.message_queue.clear();
    showNotification('Queue cleared', 'success');
  };

  // ── Per-message send helpers ────────────────────────────────────────────────
  const openNativeSMS = (phone, body) => {
    // Normalize phone: ensure starts with +254
    let p = phone.replace(/\D/g, '');
    if (p.startsWith('0')) p = '254' + p.slice(1);
    if (!p.startsWith('254')) p = '254' + p;
    window.location.href = `sms:+${p}?body=${encodeURIComponent(body)}`;
  };

  const openWhatsApp = (phone, body) => {
    let p = phone.replace(/\D/g, '');
    if (p.startsWith('0')) p = '254' + p.slice(1);
    if (!p.startsWith('254')) p = '254' + p;
    window.open(`https://wa.me/${p}?text=${encodeURIComponent(body)}`, '_blank');
  };

  const sendSingleViaAT = async (msg) => {
    if (!hasATCreds) { showNotification('Configure AT credentials in Settings → SMS Gateway', 'warning'); return; }
    try {
      const resp = await fetch('https://api.africastalking.com/version1/messaging', {
        method: 'POST',
        headers: { 'apiKey': atApiKey, 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
        body: new URLSearchParams({ username: atUsername, to: msg.recipient, message: msg.content })
      });
      if (resp.ok) {
        await db.message_queue.update(msg.id, { status: 'Sent' });
        showNotification('Message sent via Africa\'s Talking', 'success');
      } else {
        showNotification('AT send failed — check credentials', 'danger');
      }
    } catch (e) {
      showNotification('Network error — are you online?', 'danger');
    }
  };

  return (
    <div className="page-wrapper">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Communication Hub</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            Compose messages for parents. Send via SMS, WhatsApp, Africa's Talking, or export CSV.
          </p>
        </div>
      </div>

      {/* HOW MESSAGING WORKS banner */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', marginBottom: '1.5rem' }}>
        {[
          { icon: '📱', label: 'Native SMS', desc: 'Opens phone SMS app', offline: true },
          { icon: '💬', label: 'WhatsApp', desc: 'Opens WhatsApp chat', offline: false },
          { icon: '📡', label: "Africa's Talking", desc: 'Bulk SMS via AT account', offline: false },
          { icon: '📄', label: 'CSV Export', desc: 'Upload to any provider', offline: true },
        ].map((ch, i) => (
          <div key={i} className="glass-panel" style={{ padding: '0.6rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '1.1rem' }}>{ch.icon}</span>
            <div style={{ flex: 1 }}>
              <span style={{ fontWeight: 600, fontSize: '0.78rem' }}>{ch.label}</span>
              <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{ch.desc}</p>
            </div>
            {ch.offline
              ? <span style={{ fontSize: '0.6rem', background: 'rgba(16,185,129,0.15)', color: '#34d399', padding: '0.1rem 0.35rem', borderRadius: '999px', border: '1px solid rgba(16,185,129,0.2)', whiteSpace: 'nowrap' }}>Works Offline</span>
              : <span style={{ fontSize: '0.6rem', background: 'rgba(99,102,241,0.12)', color: '#818cf8', padding: '0.1rem 0.35rem', borderRadius: '999px', border: '1px solid rgba(99,102,241,0.2)', whiteSpace: 'nowrap' }}>Needs Internet</span>
            }
          </div>
        ))}
      </div>

      {!hasATCreds && (
        <div style={{ padding: '0.6rem 0.9rem', background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.78rem', color: 'var(--color-warning)' }}>
          ⚡ <strong>Tip:</strong> To send bulk SMS directly, add your Africa's Talking API key in <strong>Settings → SMS Gateway</strong>.
        </div>
      )}

      <div className="dashboard-grid">

        {/* Composing Panel */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Composing Panel</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Compose and send messages to parents.</p>
            </div>
            {/* Send Mode Toggle */}
            <div style={{ display: 'flex', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '3px', border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                onClick={() => setSendMode('queue')}
                style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600, background: sendMode === 'queue' ? 'var(--color-primary-gradient)' : 'transparent', color: sendMode === 'queue' ? '#fff' : 'var(--text-secondary)', transition: 'all 0.2s' }}
              >
                📋 Queue
              </button>
              <button
                type="button"
                onClick={() => setSendMode('whatsapp')}
                style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600, background: sendMode === 'whatsapp' ? 'linear-gradient(135deg, #25d366, #128c7e)' : 'transparent', color: sendMode === 'whatsapp' ? '#fff' : 'var(--text-secondary)', transition: 'all 0.2s' }}
              >
                💬 WhatsApp Direct
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'flex', gap: '0.35rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
            <button className={`btn ${recipientMode === 'all' ? 'btn-primary' : 'btn-secondary'} btn-sm`} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }} onClick={() => { setRecipientMode('all'); setSelectedStudentIds([]); }}>
              <Users size={12} /> All ({students.length})
            </button>
            <button className={`btn ${recipientMode === 'selected' ? 'btn-primary' : 'btn-secondary'} btn-sm`} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }} onClick={() => setRecipientMode('selected')}>
              <UserCheck size={12} /> Select ({selectedStudentIds.length})
            </button>
            <button className={`btn ${recipientMode === 'manual' ? 'btn-primary' : 'btn-secondary'} btn-sm`} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }} onClick={() => { setRecipientMode('manual'); setSelectedStudentIds([]); }}>
              <Smartphone size={12} /> Manual
            </button>
          </div>

          <form onSubmit={handleQueueMessages} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {/* Templates */}
            <div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem', fontWeight: 600 }}>Quick Templates:</span>
              <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                {[['arrears', 'Arrears Reminder'], ['closing', 'School Closing'], ['meeting', 'Parent Meeting']].map(([k, l]) => (
                  <button key={k} type="button" className="btn btn-secondary btn-sm" style={{ fontSize: '0.7rem', padding: '0.2rem 0.45rem' }} onClick={() => handleApplyTemplate(k)}>{l}</button>
                ))}
              </div>
            </div>

            {/* Manual phone */}
            {recipientMode === 'manual' && (
              <div className="form-group">
                <label style={{ fontSize: '0.8rem' }}>Recipient Contact Number</label>
                <input type="tel" value={manualNumber} onChange={e => setManualNumber(e.target.value)} placeholder="e.g. 0712345678" style={{ padding: '0.4rem', fontSize: '0.85rem' }} required />
              </div>
            )}

            {/* Checklist */}
            {recipientMode === 'selected' && (
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>Select Recipients</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{selectedStudentIds.length} selected</span>
                </div>
                <div className="search-input-wrapper" style={{ margin: '0.25rem 0' }}>
                  <Search size={14} className="search-icon" style={{ top: '50%', transform: 'translateY(-50%)' }} />
                  <input type="text" placeholder="Filter students..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} style={{ padding: '0.3rem 0.3rem 0.3rem 1.8rem', fontSize: '0.8rem' }} />
                </div>
                <div style={{ maxHeight: '140px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '0.25rem', fontWeight: 600 }}>
                    <input type="checkbox" checked={isAllFilteredSelected} onChange={handleToggleSelectAll} style={{ cursor: 'pointer' }} />
                    Select all ({filteredStudents.length})
                  </label>
                  {filteredStudents.map(s => (
                    <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                      <input type="checkbox" checked={selectedStudentIds.includes(s.id)} onChange={() => handleToggleStudent(s.id)} style={{ cursor: 'pointer' }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.fullName} ({s.classGrade}) — {s.parentContact}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Message body */}
            <div className="form-group">
              <label style={{ fontSize: '0.8rem' }}>Message Content</label>
              <textarea rows="5" value={messageText} onChange={e => setMessageText(e.target.value)} placeholder="Type your message here..." style={{ padding: '0.4rem', fontSize: '0.85rem' }} required />
              {messageText.includes('{{') && (
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.2rem' }}>
                  Placeholders <code>{'{{name}}'}</code>, <code>{'{{admNo}}'}</code>, <code>{'{{balance}}'}</code> will auto-fill per recipient.
                </span>
              )}
            </div>

            {sendMode === 'queue' ? (
              <button type="submit" className="btn btn-primary btn-sm" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                <Send size={12} /> Add to Queue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDirectWhatsApp}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', padding: '0.5rem 1rem', background: 'linear-gradient(135deg, #25d366, #128c7e)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem', boxShadow: '0 3px 10px rgba(37,211,102,0.3)', transition: 'all 0.2s' }}
              >
                <ExternalLink size={13} /> Send via WhatsApp Now
              </button>
            )}
          </form>
        </div>

        {/* Outbox Queue */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <MessageSquare size={16} className="gradient-text" /> Outbox Queue
              </h3>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Send each message via SMS, WhatsApp, or AT.</p>
            </div>

            {/* Bulk action row */}
            <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
              {/* WhatsApp Bulk Send */}
              <button
                onClick={handleSendAllWhatsApp}
                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.55rem', background: 'linear-gradient(135deg, #25d366, #128c7e)', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '0.72rem', boxShadow: '0 2px 6px rgba(37,211,102,0.25)', whiteSpace: 'nowrap' }}
                title="Open WhatsApp for each pending message"
              >
                💬 WhatsApp All
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleExportSMS} title="Download CSV for bulk SMS upload" style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                <FileSpreadsheet size={12} /> CSV
              </button>
              {hasATCreds ? (
                <button className="btn btn-primary btn-sm" onClick={handleSendViaAT} disabled={isSendingAT} style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                  {isSendingAT ? <RefreshCw size={12} className="animate-spin" /> : <Wifi size={12} />}
                  {isSendingAT ? 'Sending...' : 'Send via AT'}
                </button>
              ) : (
                <button className="btn btn-secondary btn-sm" onClick={handleMarkAllSent} title="Mark all as manually sent" style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                  <Check size={12} /> Mark Sent
                </button>
              )}
              <button className="btn btn-danger btn-sm" onClick={handleClearHistory} style={{ padding: '0.25rem 0.5rem' }}>
                <Trash size={12} />
              </button>
            </div>
          </div>

          {/* KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', background: 'rgba(255,255,255,0.01)', padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Pending</span>
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: pendingCount > 0 ? 'var(--color-warning)' : 'var(--text-secondary)' }}>{pendingCount}</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Sent</span>
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-success)' }}>{sentCount}</p>
            </div>
          </div>

          {/* Message list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '360px', overflowY: 'auto' }}>
            {messageQueue.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', textAlign: 'center', padding: '2rem 0' }}>
                Queue is empty. Add messages above to get started.
              </p>
            ) : (
              [...messageQueue].reverse().map(m => (
                <div key={m.id} style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.6rem', fontSize: '0.78rem' }}>
                  {/* Header row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <div style={{
                        width: '18px', height: '18px', borderRadius: '50%', flexShrink: 0,
                        background: m.status === 'Sent' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                        color: m.status === 'Sent' ? 'var(--color-success)' : 'var(--color-warning)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        {m.status === 'Sent' ? <Check size={10} /> : <AlertCircle size={10} />}
                      </div>
                      <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                        {m.recipient}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : ''}
                    </span>
                  </div>

                  {/* Message body */}
                  <p style={{ color: 'var(--text-secondary)', lineHeight: '1.3', marginBottom: '0.4rem', fontSize: '0.75rem' }}>
                    {m.content}
                  </p>

                  {/* Per-message send buttons — only shown for pending */}
                  {m.status === 'Pending' && (
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        title="Send via device SMS app (works offline)"
                        onClick={() => openNativeSMS(m.recipient, m.content)}
                        style={{ fontSize: '0.68rem', padding: '0.2rem 0.45rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        <WifiOff size={10} /> SMS
                      </button>
                      <button
                        title="Send via WhatsApp"
                        onClick={() => openWhatsApp(m.recipient, m.content)}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', padding: '0.2rem 0.45rem', background: 'linear-gradient(135deg, #25d366, #128c7e)', color: '#fff', border: 'none', borderRadius: '5px', cursor: 'pointer', fontWeight: 600, fontSize: '0.68rem' }}
                      >
                        💬 WhatsApp
                      </button>
                      {hasATCreds && (
                        <button
                          className="btn btn-primary btn-sm"
                          title="Send via Africa's Talking"
                          onClick={() => sendSingleViaAT(m)}
                          style={{ fontSize: '0.68rem', padding: '0.2rem 0.45rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                        >
                          <Wifi size={10} /> AT Send
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
