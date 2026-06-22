import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import { 
  Plus, 
  Search, 
  ArrowDownLeft, 
  ArrowUpRight, 
  X, 
  Calendar, 
  DollarSign, 
  Folder 
} from 'lucide-react';

export default function Ledger() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  // Database Queries
  const expenses = useLiveQuery(() => db.expenses.toArray()) || [];
  const incomes = useLiveQuery(() => db.incomes.toArray()) || [];

  // View Layout State
  const [activeTab, setActiveTab] = useState('expenses'); // 'expenses' | 'income'
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modals
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddIncome, setShowAddIncome] = useState(false);

  // Form States - Expense
  const [expCategory, setExpCategory] = useState('Utilities');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0]);
  const [expDesc, setExpDesc] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [expApproval, setExpApproval] = useState('Approved');

  // Form States - Income
  const [incSource, setIncSource] = useState('Donation');
  const [incCategory, setIncCategory] = useState('Donations');
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState(new Date().toISOString().split('T')[0]);
  const [incDesc, setIncDesc] = useState('');
  const [incRef, setIncRef] = useState('');

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Filter lists
  const filteredExpenses = expenses.filter(exp => {
    return exp.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
           exp.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
           (exp.notes && exp.notes.toLowerCase().includes(searchTerm.toLowerCase()));
  }).reverse();

  const filteredIncomes = incomes.filter(inc => {
    return inc.source.toLowerCase().includes(searchTerm.toLowerCase()) ||
           inc.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
           inc.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
           (inc.reference && inc.reference.toLowerCase().includes(searchTerm.toLowerCase()));
  }).reverse();

  // Record Expense Submission
  const handleRecordExpense = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!expAmount || !expDate || !expDesc) {
      showNotification('Please fill in all required fields', 'warning');
      return;
    }

    const amountNum = Number(expAmount);
    if (amountNum <= 0) {
      showNotification('Amount must be greater than zero', 'warning');
      return;
    }

    try {
      const expenseObj = {
        category: expCategory,
        amount: amountNum,
        date: expDate,
        description: expDesc.trim(),
        notes: expNotes.trim(),
        approvalStatus: expApproval,
        createdAt: new Date().toISOString()
      };

      const newId = await db.expenses.add(expenseObj);
      await logAuditEvent(user.id, user.username, 'Record Expense', 'Expense', newId, { category: expCategory, amount: amountNum });

      showNotification('Expense recorded successfully', 'success');
      setShowAddExpense(false);

      // Reset
      setExpAmount('');
      setExpDesc('');
      setExpNotes('');
      setExpApproval('Approved');
    } catch (err) {
      console.error(err);
      showNotification('Failed to record expense', 'danger');
    }
  };

  // Record Income Submission
  const handleRecordIncome = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!incAmount || !incDate || !incDesc) {
      showNotification('Please fill in all required fields', 'warning');
      return;
    }

    const amountNum = Number(incAmount);
    if (amountNum <= 0) {
      showNotification('Amount must be greater than zero', 'warning');
      return;
    }

    try {
      const incomeObj = {
        source: incSource,
        category: incCategory,
        amount: amountNum,
        date: incDate,
        description: incDesc.trim(),
        reference: incRef.trim(),
        createdAt: new Date().toISOString()
      };

      const newId = await db.incomes.add(incomeObj);
      await logAuditEvent(user.id, user.username, 'Record Miscellaneous Income', 'Income', newId, { source: incSource, amount: amountNum });

      showNotification('Miscellaneous income recorded', 'success');
      setShowAddIncome(false);

      // Reset
      setIncAmount('');
      setIncDesc('');
      setIncRef('');
    } catch (err) {
      console.error(err);
      showNotification('Failed to record income', 'danger');
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="page-wrapper">
      {/* Head */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Income & Expense Ledger</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Maintain non-fee income and track operational school expenses.</p>
        </div>
        {!isReadOnly && (
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-secondary" onClick={() => setShowAddIncome(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <ArrowDownLeft size={16} style={{ color: 'var(--color-success)' }} /> Record Income
            </button>
            <button className="btn btn-primary" onClick={() => setShowAddExpense(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <ArrowUpRight size={16} style={{ color: '#fff' }} /> Record Expense
            </button>
          </div>
        )}
      </div>

      {/* Tabs Layout */}
      <div className="tabs-container">
        <button 
          className={`tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
          onClick={() => { setActiveTab('expenses'); setSearchTerm(''); }}
        >
          School Expenses ({expenses.length})
        </button>
        <button 
          className={`tab-btn ${activeTab === 'income' ? 'active' : ''}`}
          onClick={() => { setActiveTab('income'); setSearchTerm(''); }}
        >
          Other Income ({incomes.length})
        </button>
      </div>

      {/* Search Filter Bar */}
      <div className="glass-panel" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="search-filter-bar">
          <div className="search-input-wrapper">
            <Search size={18} className="search-icon" />
            <input 
              type="text" 
              placeholder={`Search ${activeTab}...`} 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Tables layout depending on Active Tab */}
      {activeTab === 'expenses' ? (
        <div className="glass-panel table-container">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Approvals</th>
                <th>Notes</th>
                <th style={{ textAlign: 'right' }}>Amount Spent</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                    No expense records found.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map(exp => (
                  <tr key={exp.id}>
                    <td>{exp.date}</td>
                    <td style={{ fontWeight: 600 }}>{exp.category}</td>
                    <td>{exp.description}</td>
                    <td>
                      <span className={`badge ${exp.approvalStatus === 'Approved' ? 'badge-success' : 'badge-warning'}`}>
                        {exp.approvalStatus}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{exp.notes || 'None'}</td>
                    <td style={{ textAlign: 'right', color: 'var(--color-danger)', fontWeight: 600 }}>
                      -{formatCurrency(exp.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="glass-panel table-container">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Source</th>
                <th>Category</th>
                <th>Description</th>
                <th>Reference</th>
                <th style={{ textAlign: 'right' }}>Amount Received</th>
              </tr>
            </thead>
            <tbody>
              {filteredIncomes.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                    No income records found.
                  </td>
                </tr>
              ) : (
                filteredIncomes.map(inc => (
                  <tr key={inc.id}>
                    <td>{inc.date}</td>
                    <td style={{ fontWeight: 600 }}>{inc.source}</td>
                    <td>{inc.category}</td>
                    <td>{inc.description}</td>
                    <td><code>{inc.reference || 'N/A'}</code></td>
                    <td style={{ textAlign: 'right', color: 'var(--color-success)', fontWeight: 600 }}>
                      +{formatCurrency(inc.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Expense Modal */}
      {showAddExpense && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ArrowUpRight size={18} className="gradient-text" /> Record School Expense
              </h3>
              <button onClick={() => setShowAddExpense(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleRecordExpense}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                <div className="form-group">
                  <label htmlFor="expCat">Expense Category</label>
                  <select id="expCat" value={expCategory} onChange={(e) => setExpCategory(e.target.value)} required>
                    <option value="Utilities">Utilities (Water, Power, etc.)</option>
                    <option value="Stationery">Stationery & Office Printing</option>
                    <option value="Repairs & Maintenance">Repairs & Maintenance</option>
                    <option value="Food Supplies">Food Supplies (Kitchen)</option>
                    <option value="Transport">Transport / School Van</option>
                    <option value="Staff Allowances">Staff Allowances</option>
                    <option value="Miscellaneous">Miscellaneous Expenses</option>
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="expAmt">Amount (KES)</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="expAmt"
                        type="number" 
                        value={expAmount} 
                        onChange={(e) => setExpAmount(e.target.value)} 
                        placeholder="Amount spent"
                        min="1"
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <DollarSign size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="expDate">Expense Date</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="expDate"
                        type="date" 
                        value={expDate} 
                        onChange={(e) => setExpDate(e.target.value)} 
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <Calendar size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="expDesc">Description</label>
                  <input 
                    id="expDesc"
                    type="text" 
                    value={expDesc} 
                    onChange={(e) => setExpDesc(e.target.value)} 
                    placeholder="e.g. Purchase of May textbooks"
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="expNotes">Supporting Notes / Memo</label>
                    <input 
                      id="expNotes"
                      type="text" 
                      value={expNotes} 
                      onChange={(e) => setExpNotes(e.target.value)} 
                      placeholder="e.g. Receipt No: 8874, Supplier Savanis"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="expApprove">Approval Status</label>
                    <select id="expApprove" value={expApproval} onChange={(e) => setExpApproval(e.target.value)}>
                      <option value="Approved">Approved</option>
                      <option value="Pending">Pending Approval</option>
                    </select>
                  </div>
                </div>

              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddExpense(false)}>Cancel</button>
                <button type="submit" className="btn btn-danger">Record Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Income Modal */}
      {showAddIncome && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ArrowDownLeft size={18} className="gradient-text" /> Record School Income
              </h3>
              <button onClick={() => setShowAddIncome(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleRecordIncome}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="incSrc">Income Source</label>
                    <select id="incSrc" value={incSource} onChange={(e) => setIncSource(e.target.value)} required>
                      <option value="Donation">Donation</option>
                      <option value="Fundraising">Fundraising</option>
                      <option value="Facility Rental">Facility Rental</option>
                      <option value="Grant">Grant / Subsidy</option>
                      <option value="Sponsorship">Sponsorship</option>
                      <option value="Miscellaneous">Miscellaneous Revenue</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="incCategory">Accounting Category</label>
                    <input 
                      id="incCategory"
                      type="text" 
                      value={incCategory} 
                      onChange={(e) => setIncCategory(e.target.value)} 
                      placeholder="e.g. Donations, Sports Harambee"
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="incAmt">Amount Received (KES)</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="incAmt"
                        type="number" 
                        value={incAmount} 
                        onChange={(e) => setIncAmount(e.target.value)} 
                        placeholder="Amount"
                        min="1"
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <DollarSign size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="incDate">Date Received</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="incDate"
                        type="date" 
                        value={incDate} 
                        onChange={(e) => setIncDate(e.target.value)} 
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <Calendar size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="incDesc">Description</label>
                    <input 
                      id="incDesc"
                      type="text" 
                      value={incDesc} 
                      onChange={(e) => setIncDesc(e.target.value)} 
                      placeholder="e.g. Community fundraising contributions"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="incRef">Reference Code</label>
                    <input 
                      id="incRef"
                      type="text" 
                      value={incRef} 
                      onChange={(e) => setIncRef(e.target.value)} 
                      placeholder="e.g. MPESA-REF-23"
                    />
                  </div>
                </div>

              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddIncome(false)}>Cancel</button>
                <button type="submit" className="btn btn-success">Record Income</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
