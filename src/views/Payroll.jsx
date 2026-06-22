import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import { 
  UserPlus, 
  Wallet, 
  Coins, 
  Search, 
  X, 
  History, 
  CheckCircle 
} from 'lucide-react';

export default function Payroll() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  // Database Queries
  const staff = useLiveQuery(() => db.staff.toArray()) || [];
  const salaryPayments = useLiveQuery(() => db.salary_payments.toArray()) || [];

  // View States
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  
  // Pay Modal State
  const [showPayModal, setShowPayModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState(null);

  // Form States - Staff
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState('');
  const [formSalary, setFormSalary] = useState('');
  const [formAllowances, setFormAllowances] = useState('0');
  const [formDeductions, setFormDeductions] = useState('0');
  const [formSchedule, setFormSchedule] = useState('Monthly');

  // Form States - Payment
  const [payMonth, setPayMonth] = useState('');
  const [payYear, setPayYear] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payMethod, setPayMethod] = useState('M-Pesa');
  const [payReference, setPayReference] = useState('');
  const [payAmount, setPayAmount] = useState('');

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Helper to get current month & year dynamically
  const currentMonthName = new Date().toLocaleString('default', { month: 'long' });
  const currentYearString = String(new Date().getFullYear());

  // Filter View Month and Year State
  const [viewMonth, setViewMonth] = useState(currentMonthName);
  const [viewYear, setViewYear] = useState(currentYearString);

  // Compute staff list with payment states for the selected view month and year
  const staffWithPayments = staff.map(st => {
    const netSalary = st.salaryAmount + (st.allowances || 0) - (st.deductions || 0);
    
    // Find all payments for this staff in selected view month/year
    const periodPayments = salaryPayments.filter(p => p.staffId === st.id && p.month === viewMonth && p.year === viewYear);
    const totalPaidInPeriod = periodPayments.reduce((sum, p) => sum + p.amount, 0);
    
    return {
      ...st,
      netSalary,
      totalPaidInPeriod,
      isFullyPaid: totalPaidInPeriod >= netSalary,
      isPartiallyPaid: totalPaidInPeriod > 0 && totalPaidInPeriod < netSalary,
      periodPayments
    };
  });

  // Filter staff list based on search term
  const filteredStaff = staffWithPayments.filter(st => {
    return st.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
           st.role.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const handleOpenAdd = () => {
    if (isReadOnly) return;
    setEditingStaff(null);
    setFormName('');
    setFormRole('');
    setFormSalary('');
    setFormAllowances('0');
    setFormDeductions('0');
    setFormSchedule('Monthly');
    setShowAddEditModal(true);
  };

  const handleOpenEdit = (st, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    setEditingStaff(st);
    setFormName(st.fullName);
    setFormRole(st.role);
    setFormSalary(String(st.salaryAmount));
    setFormAllowances(String(st.allowances || 0));
    setFormDeductions(String(st.deductions || 0));
    setFormSchedule(st.paymentSchedule || 'Monthly');
    setShowAddEditModal(true);
  };

  const handleOpenPay = (st, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    setSelectedStaff(st);

    // Calculate remaining balance for this staff in selected viewMonth/viewYear
    const periodPayments = salaryPayments.filter(p => p.staffId === st.id && p.month === viewMonth && p.year === viewYear);
    const totalPaidInPeriod = periodPayments.reduce((sum, p) => sum + p.amount, 0);
    const remainingBalance = Math.max(0, st.netSalary - totalPaidInPeriod);

    setPayMonth(viewMonth);
    setPayYear(viewYear);
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayMethod('M-Pesa');
    setPayReference('');
    setPayAmount(String(remainingBalance));
    setShowPayModal(true);
  };

  // Save Staff details
  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!formName || !formRole || !formSalary) {
      showNotification('Please fill in required fields', 'warning');
      return;
    }

    try {
      const staffData = {
        fullName: formName.trim(),
        role: formRole.trim(),
        salaryAmount: Number(formSalary),
        allowances: Number(formAllowances) || 0,
        deductions: Number(formDeductions) || 0,
        paymentSchedule: formSchedule
      };

      if (editingStaff) {
        await db.staff.update(editingStaff.id, staffData);
        await logAuditEvent(user.id, user.username, 'Update Staff Profile', 'Staff', editingStaff.id, { name: formName });
        showNotification('Staff profile updated', 'success');
      } else {
        const newId = await db.staff.add({
          ...staffData,
          createdAt: new Date().toISOString()
        });
        await logAuditEvent(user.id, user.username, 'Register Staff', 'Staff', newId, { name: formName });
        showNotification('Staff registered successfully', 'success');
      }

      setShowAddEditModal(false);
    } catch (err) {
      console.error(err);
      showNotification('Failed to save staff record', 'danger');
    }
  };

  // Submit recorded payment
  const handleProcessPayment = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;

    const parsedAmount = Number(payAmount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showNotification('Please enter a valid payment amount', 'warning');
      return;
    }

    if (payMethod !== 'Cash' && !payReference.trim()) {
      showNotification(`Please enter a payment reference for ${payMethod}`, 'warning');
      return;
    }

    try {
      const referenceVal = payMethod === 'Cash' && !payReference.trim() ? 'Cash Payment' : payReference.trim();
      const salaryRecord = {
        staffId: selectedStaff.id,
        amount: parsedAmount,
        date: payDate,
        month: payMonth,
        year: payYear,
        method: payMethod,
        reference: referenceVal,
        createdAt: new Date().toISOString()
      };

      const newId = await db.salary_payments.add(salaryRecord);
      await logAuditEvent(user.id, user.username, 'Record Payroll Payment', 'SalaryPayment', newId, { 
        staff: selectedStaff.fullName, 
        amount: parsedAmount, 
        method: payMethod,
        reference: referenceVal,
        period: `${payMonth} ${payYear}` 
      });

      showNotification(`Salary payment recorded for ${selectedStaff.fullName}`, 'success');
      setShowPayModal(false);
    } catch (err) {
      console.error(err);
      showNotification('Failed to record salary payment', 'danger');
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val);
  };

  // Calculate remaining balance helper in modal
  const getModalRemainingBalance = () => {
    if (!selectedStaff) return 0;
    const periodPayments = salaryPayments.filter(p => p.staffId === selectedStaff.id && p.month === payMonth && p.year === payYear);
    const totalPaid = periodPayments.reduce((sum, p) => sum + p.amount, 0);
    return Math.max(0, selectedStaff.netSalary - totalPaid);
  };

  return (
    <div className="page-wrapper">
      {/* Head */}
      <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Staff & Payroll</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Manage employees details, contract salaries, allowances, and record payroll payments.</p>
        </div>
        {!isReadOnly && (
          <button className="btn btn-primary btn-sm" onClick={handleOpenAdd}>
            <UserPlus size={16} /> Register Staff Member
          </button>
        )}
      </div>

      {/* Stats Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 500 }}>Staff Members Count</span>
          <p style={{ fontSize: '1.25rem', fontWeight: 700 }}>{staff.length} Active</p>
        </div>
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 500 }}>Monthly Payroll Budget</span>
          <p style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-primary)' }}>
            {formatCurrency(staff.reduce((s, st) => s + (st.salaryAmount + (st.allowances || 0) - (st.deductions || 0)), 0))}
          </p>
        </div>
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 500 }}>Recorded Payments ({viewMonth} {viewYear})</span>
          <p style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-success)' }}>
            {formatCurrency(salaryPayments.filter(p => p.month === viewMonth && p.year === viewYear).reduce((s, p) => s + p.amount, 0))}
          </p>
        </div>
      </div>

      {/* Main UI layout columns */}
      <div className="dashboard-grid">
        
        {/* Staff Directory */}
        <div className="glass-panel" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Employee Roster</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Viewing payroll status for {viewMonth} {viewYear}</p>
            </div>
            
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <select value={viewMonth} onChange={(e) => setViewMonth(e.target.value)} style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.8rem', borderRadius: '6px' }}>
                <option value="January">January</option>
                <option value="February">February</option>
                <option value="March">March</option>
                <option value="April">April</option>
                <option value="May">May</option>
                <option value="June">June</option>
                <option value="July">July</option>
                <option value="August">August</option>
                <option value="September">September</option>
                <option value="October">October</option>
                <option value="November">November</option>
                <option value="December">December</option>
              </select>

              <select value={viewYear} onChange={(e) => setViewYear(e.target.value)} style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.8rem', borderRadius: '6px' }}>
                <option value="2026">2026</option>
                <option value="2027">2027</option>
                <option value="2028">2028</option>
              </select>

              <div className="search-input-wrapper" style={{ maxWidth: '180px', minWidth: '130px' }}>
                <Search size={14} className="search-icon" style={{ top: '50%', transform: 'translateY(-50%)' }} />
                <input 
                  type="text" 
                  placeholder="Search staff..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ padding: '0.3rem 0.3rem 0.3rem 1.8rem', fontSize: '0.8rem' }}
                />
              </div>
            </div>
          </div>

          <div className="table-container" style={{ margin: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Salary Profile</th>
                  <th>Net Salary</th>
                  <th>Status ({viewMonth})</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No staff records found.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map(st => (
                    <tr key={st.id}>
                      <td style={{ fontWeight: 600 }}>{st.fullName}</td>
                      <td>{st.role}</td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Base: {formatCurrency(st.salaryAmount)}<br/>
                        Allow: +{formatCurrency(st.allowances || 0)} | Deduct: -{formatCurrency(st.deductions || 0)}
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(st.netSalary)}</td>
                      <td>
                        {st.isFullyPaid ? (
                          <span className="badge badge-success" style={{ display: 'flex', width: 'fit-content', gap: '0.2rem', alignItems: 'center' }}>
                            <CheckCircle size={10} /> Paid ({formatCurrency(st.totalPaidInPeriod)})
                          </span>
                        ) : st.isPartiallyPaid ? (
                          <span className="badge badge-warning" style={{ display: 'flex', width: 'fit-content', gap: '0.2rem', alignItems: 'center' }}>
                            Partial ({formatCurrency(st.totalPaidInPeriod)} / {formatCurrency(st.netSalary)})
                          </span>
                        ) : (
                          <span className="badge badge-danger" style={{ display: 'flex', width: 'fit-content', gap: '0.2rem', alignItems: 'center' }}>
                            Unpaid
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          {!isReadOnly && (
                            <>
                              <button 
                                className="btn btn-secondary btn-sm" 
                                onClick={(e) => handleOpenEdit(st, e)}
                                title="Edit Contract"
                              >
                                Edit
                              </button>
                              {!st.isFullyPaid && (
                                <button 
                                  className="btn btn-success btn-sm" 
                                  onClick={(e) => handleOpenPay(st, e)}
                                >
                                  Record Payment
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Historical Payroll Logs */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History size={14} className="gradient-text" /> Payment Logs
            </h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Latest salary payments recorded.</p>
          </div>

          <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '350px', overflowY: 'auto' }}>
            {salaryPayments.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', margin: 'auto', padding: '2rem 0' }}>
                No salary payments recorded.
              </p>
            ) : (
              [...salaryPayments].reverse().map(p => {
                const staffObj = staff.find(st => st.id === p.staffId);
                return (
                  <div key={p.id} className="glass-panel" style={{ padding: '0.6rem', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)' }}>
                    <div>
                      <p style={{ fontWeight: 600 }}>{staffObj ? staffObj.fullName : 'Unknown Employee'}</p>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Period: {p.month} {p.year} | {p.date}</span>
                      <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>Method: {p.method || 'Cash'}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontWeight: 700, color: 'var(--color-success)' }}>{formatCurrency(p.amount)}</p>
                      <code style={{ fontSize: '0.68rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.04)', padding: '0.1rem 0.25rem', borderRadius: '4px' }}>{p.reference}</code>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* Add / Edit Staff Modal */}
      {showAddEditModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem' }}>{editingStaff ? 'Edit Staff Profile' : 'Register New Staff'}</h3>
              <button onClick={() => setShowAddEditModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveStaff}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label htmlFor="stName" style={{ fontSize: '0.8rem' }}>Full Name</label>
                  <input 
                    id="stName"
                    type="text" 
                    value={formName} 
                    onChange={(e) => setFormName(e.target.value)} 
                    placeholder="e.g. David Kiprop"
                    style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="stRole" style={{ fontSize: '0.8rem' }}>Role / Designation</label>
                  <input 
                    id="stRole"
                    type="text" 
                    value={formRole} 
                    onChange={(e) => setFormRole(e.target.value)} 
                    placeholder="e.g. Mathematics Teacher"
                    style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                    required
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="stBase" style={{ fontSize: '0.8rem' }}>Base Monthly Salary (KES)</label>
                    <input 
                      id="stBase"
                      type="number" 
                      value={formSalary} 
                      onChange={(e) => setFormSalary(e.target.value)} 
                      placeholder="Salary"
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      min="0"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="stAllow" style={{ fontSize: '0.8rem' }}>Allowances (KES)</label>
                    <input 
                      id="stAllow"
                      type="number" 
                      value={formAllowances} 
                      onChange={(e) => setFormAllowances(e.target.value)} 
                      placeholder="Allowances"
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      min="0"
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="stDeduct" style={{ fontSize: '0.8rem' }}>Deductions (KES)</label>
                    <input 
                      id="stDeduct"
                      type="number" 
                      value={formDeductions} 
                      onChange={(e) => setFormDeductions(e.target.value)} 
                      placeholder="Deductions"
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      min="0"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="stSched" style={{ fontSize: '0.8rem' }}>Payment Schedule</label>
                    <select id="stSched" value={formSchedule} onChange={(e) => setFormSchedule(e.target.value)} style={{ padding: '0.4rem', fontSize: '0.85rem' }}>
                      <option value="Monthly">Monthly</option>
                      <option value="Weekly">Weekly</option>
                      <option value="Contractor">Contractor</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer" style={{ marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddEditModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm">Save Profile</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Salary Payment Modal */}
      {showPayModal && selectedStaff && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Wallet size={16} className="gradient-text" /> Record Salary Payment
              </h3>
              <button onClick={() => setShowPayModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleProcessPayment}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Staff Employee</span>
                    <p style={{ fontWeight: 600, fontSize: '0.95rem' }}>{selectedStaff.fullName}</p>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{selectedStaff.role}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Net Salary</span>
                    <p style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-primary)' }}>{formatCurrency(selectedStaff.netSalary)}</p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: 'rgba(255,255,255,0.01)', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Already Paid ({payMonth})</span>
                    <p style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-success)' }}>
                      {formatCurrency(selectedStaff.netSalary - getModalRemainingBalance())}
                    </p>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Remaining Balance</span>
                    <p style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-warning)' }}>
                      {formatCurrency(getModalRemainingBalance())}
                    </p>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="pMonth" style={{ fontSize: '0.8rem' }}>Pay Month</label>
                    <select id="pMonth" value={payMonth} onChange={(e) => setPayMonth(e.target.value)} style={{ padding: '0.4rem', fontSize: '0.85rem' }}>
                      <option value="January">January</option>
                      <option value="February">February</option>
                      <option value="March">March</option>
                      <option value="April">April</option>
                      <option value="May">May</option>
                      <option value="June">June</option>
                      <option value="July">July</option>
                      <option value="August">August</option>
                      <option value="September">September</option>
                      <option value="October">October</option>
                      <option value="November">November</option>
                      <option value="December">December</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="pYear" style={{ fontSize: '0.8rem' }}>Pay Year</label>
                    <select id="pYear" value={payYear} onChange={(e) => setPayYear(e.target.value)} style={{ padding: '0.4rem', fontSize: '0.85rem' }}>
                      <option value="2026">2026</option>
                      <option value="2027">2027</option>
                      <option value="2028">2028</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="pMethod" style={{ fontSize: '0.8rem' }}>Payment Method</label>
                    <select id="pMethod" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} style={{ padding: '0.4rem', fontSize: '0.85rem' }}>
                      <option value="M-Pesa">M-Pesa</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="pAmount" style={{ fontSize: '0.8rem' }}>Amount Paid (KES)</label>
                    <input 
                      id="pAmount"
                      type="number"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="e.g. 15000"
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      min="1"
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="pDate" style={{ fontSize: '0.8rem' }}>Payment Date</label>
                    <input 
                      id="pDate"
                      type="date" 
                      value={payDate} 
                      onChange={(e) => setPayDate(e.target.value)} 
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="pRef" style={{ fontSize: '0.8rem' }}>
                      {payMethod === 'Cash' ? 'Reference Code (Optional)' : 'Payment Reference Code'}
                    </label>
                    <input 
                      id="pRef"
                      type="text" 
                      value={payReference} 
                      onChange={(e) => setPayReference(e.target.value)} 
                      placeholder={payMethod === 'Cash' ? 'e.g. Cash Receipt #' : 'e.g. M-Pesa / Bank code'}
                      style={{ padding: '0.4rem', fontSize: '0.85rem' }}
                      required={payMethod !== 'Cash'}
                    />
                  </div>
                </div>

              </div>
              <div className="modal-footer" style={{ marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPayModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-success btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
