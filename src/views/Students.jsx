import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import * as XLSX from 'xlsx';
import { db, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import { SCHOOL_GRADES } from './Fees';
import {
  Search,
  UserPlus,
  Filter,
  Eye,
  Edit2,
  Trash2,
  X,
  Phone,
  BookOpen,
  GraduationCap,
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle
} from 'lucide-react';

export default function Students() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  const students = useLiveQuery(() => db.students.toArray()) || [];
  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const payments = useLiveQuery(() => db.payments.toArray()) || [];

  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Excel Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importErrors, setImportErrors] = useState([]);
  const [importing, setImporting] = useState(false);

  const [formAdmNo, setFormAdmNo] = useState('');
  const [formName, setFormName] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formClass, setFormClass] = useState('');
  const [formAdjustments, setFormAdjustments] = useState(0);

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Find fee structure for a given grade
  const getFeeStructureForGrade = (grade) => feeStructures.find(fs => fs.grade === grade) || null;

  const studentsWithFinance = students.map(student => {
    const fs = getFeeStructureForGrade(student.classGrade);
    const baseDue = fs ? fs.totalAmount : 0;
    const adjustments = student.feeAdjustments || 0;
    const totalDue = Math.max(0, baseDue - adjustments);
    const studentPayments = payments.filter(p => p.studentId === student.id);
    const totalPaid = studentPayments.reduce((sum, p) => sum + p.amount, 0);
    const balance = Math.max(0, totalDue - totalPaid);
    let status = 'Unpaid';
    if (totalPaid > 0) status = balance === 0 ? 'Fully Paid' : 'Partially Paid';
    return {
      ...student,
      baseDue,
      adjustments,
      totalDue,
      totalPaid,
      balance,
      status,
      paymentsList: studentPayments,
      feeStructureName: fs ? fs.name : 'No Pricing Set',
      feeStructureId: fs ? fs.id : null
    };
  });

  const filteredStudents = studentsWithFinance.filter(student => {
    const matchesSearch =
      student.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.admissionNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesClass = classFilter === '' || student.classGrade === classFilter;
    let matchesStatus = true;
    if (statusFilter === 'Outstanding') matchesStatus = student.balance > 0;
    else if (statusFilter !== '') matchesStatus = student.status === statusFilter;
    return matchesSearch && matchesClass && matchesStatus;
  });

  const handleOpenAdd = () => {
    if (isReadOnly) return;
    setEditingStudent(null);
    setFormAdmNo(`ADM-${new Date().getFullYear()}-${String(students.length + 1).padStart(3, '0')}`);
    setFormName('');
    setFormContact('');
    setFormClass('');
    setFormAdjustments(0);
    setShowAddEditModal(true);
  };

  const handleOpenEdit = (student, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    setEditingStudent(student);
    setFormAdmNo(student.admissionNumber);
    setFormName(student.fullName);
    setFormContact(student.parentContact);
    setFormClass(student.classGrade);
    setFormAdjustments(student.feeAdjustments || 0);
    setShowAddEditModal(true);
  };

  const handleViewDetails = (student) => {
    setSelectedStudent(student);
    setShowDetailModal(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!formAdmNo || !formName || !formContact || !formClass) {
      showNotification('Please fill in all fields', 'warning');
      return;
    }
    // Look up the fee structure for this grade
    const fs = getFeeStructureForGrade(formClass);
    try {
      const studentData = {
        admissionNumber: formAdmNo.trim(),
        fullName: formName.trim(),
        parentContact: formContact.trim(),
        classGrade: formClass,
        feeStructureId: fs ? fs.id : null,
        feeAdjustments: Number(formAdjustments) || 0
      };

      if (editingStudent) {
        await db.students.update(editingStudent.id, studentData);
        await logAuditEvent(user.id, user.username, 'Update Student', 'Student', editingStudent.id, { admissionNumber: formAdmNo });
        showNotification('Student details updated', 'success');
      } else {
        const existing = await db.students.where('admissionNumber').equalsIgnoreCase(formAdmNo.trim()).first();
        if (existing) { showNotification('Admission number already exists', 'danger'); return; }
        const newId = await db.students.add({ ...studentData, createdAt: new Date().toISOString() });
        await logAuditEvent(user.id, user.username, 'Register Student', 'Student', newId, { admissionNumber: formAdmNo });
        showNotification('Student registered successfully', 'success');
      }
      setShowAddEditModal(false);
    } catch (err) {
      console.error(err);
      showNotification('Failed to save student record', 'danger');
    }
  };

  const handleDeleteStudent = async (id, admNo, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    if (window.confirm(`Delete student ${admNo}? Payment history will not be removed.`)) {
      try {
        await db.students.delete(id);
        await logAuditEvent(user.id, user.username, 'Delete Student', 'Student', id, { admissionNumber: admNo });
        showNotification('Student deleted', 'success');
      } catch (err) {
        showNotification('Failed to delete student', 'danger');
      }
    }
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val || 0);

  const getStatusBadge = (status) => {
    if (status === 'Fully Paid') return <span className="badge badge-success">Paid</span>;
    if (status === 'Partially Paid') return <span className="badge badge-warning">Partial</span>;
    return <span className="badge badge-danger">Unpaid</span>;
  };

  // Check selected grade has fee structure set
  const selectedGradeHasFees = formClass ? !!getFeeStructureForGrade(formClass) : null;

  // ── Excel / CSV Import ──────────────────────────────────────────────────────
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });

        // Normalize headers (case/space insensitive)
        const normalize = (k) => k.toLowerCase().replace(/[^a-z]/g, '');
        const FIELD_MAP = {
          admissionno: 'admissionNumber',
          admno: 'admissionNumber',
          admissionnumber: 'admissionNumber',
          fullname: 'fullName',
          name: 'fullName',
          studentname: 'fullName',
          class: 'classGrade',
          grade: 'classGrade',
          classgrade: 'classGrade',
          parentcontact: 'parentContact',
          contact: 'parentContact',
          phone: 'parentContact',
          mobile: 'parentContact',
        };

        const parsed = raw.map((row, i) => {
          const mapped = {};
          for (const [k, v] of Object.entries(row)) {
            const canonical = FIELD_MAP[normalize(k)];
            if (canonical) mapped[canonical] = String(v).trim();
          }
          const errors = [];
          if (!mapped.admissionNumber) errors.push('Missing Admission No');
          if (!mapped.fullName) errors.push('Missing Full Name');
          if (!mapped.classGrade) errors.push('Missing Class');
          if (!mapped.parentContact) errors.push('Missing Contact');
          if (mapped.classGrade && !SCHOOL_GRADES.includes(mapped.classGrade)) errors.push(`Unknown class "${mapped.classGrade}"`);
          return { ...mapped, _row: i + 2, _errors: errors, _valid: errors.length === 0 };
        });

        const valid = parsed.filter(r => r._valid);
        const invalid = parsed.filter(r => !r._valid);
        setImportRows(parsed);
        setImportErrors(invalid);
        setShowImportModal(true);
      } catch (err) {
        showNotification('Could not read file. Make sure it is a valid .xlsx or .csv file.', 'danger');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmImport = async () => {
    const validRows = importRows.filter(r => r._valid);
    if (validRows.length === 0) return;
    setImporting(true);
    let saved = 0;
    let skipped = 0;
    for (const row of validRows) {
      try {
        const existing = await db.students.where('admissionNumber').equalsIgnoreCase(row.admissionNumber).first();
        if (existing) { skipped++; continue; }
        const fs = getFeeStructureForGrade(row.classGrade);
        await db.students.add({
          admissionNumber: row.admissionNumber,
          fullName: row.fullName,
          parentContact: row.parentContact,
          classGrade: row.classGrade,
          feeStructureId: fs ? fs.id : null,
          feeAdjustments: 0,
          createdAt: new Date().toISOString()
        });
        saved++;
      } catch { skipped++; }
    }
    await logAuditEvent(user.id, user.username, 'Bulk Student Import', 'Student', 0, { saved, skipped });
    setImporting(false);
    setShowImportModal(false);
    setImportRows([]);
    showNotification(`✅ Imported ${saved} student(s). ${skipped > 0 ? `${skipped} skipped (duplicates).` : ''}`, 'success');
  };

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.15rem' }}>Student Management</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Register students, assign to a class, and track fee balances.</p>
        </div>
        {!isReadOnly && (
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <label
              htmlFor="excel-import-input"
              className="btn btn-secondary"
              style={{ fontSize: '0.82rem', padding: '0.55rem 1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <FileSpreadsheet size={15} /> Import Excel
            </label>
            <input
              id="excel-import-input"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            <button className="btn btn-primary" onClick={handleOpenAdd} style={{ fontSize: '0.82rem', padding: '0.55rem 1rem' }}>
              <UserPlus size={15} /> Register Student
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="glass-panel" style={{ padding: '0.85rem 1.25rem', marginBottom: '1.25rem' }}>
        <div className="search-filter-bar" style={{ marginBottom: 0 }}>
          <div className="search-input-wrapper">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              placeholder="Search name or admission no..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Filter size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} style={{ width: 'auto', minWidth: '120px', fontSize: '0.82rem' }}>
                <option value="">All Classes</option>
                {SCHOOL_GRADES.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: 'auto', minWidth: '130px', fontSize: '0.82rem' }}>
              <option value="">All Statuses</option>
              <option value="Outstanding">Has Balance</option>
              <option value="Fully Paid">Fully Paid</option>
              <option value="Partially Paid">Partial</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="glass-panel table-container" style={{ marginTop: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Adm No</th>
              <th>Full Name</th>
              <th>Class</th>
              <th>Fees Due</th>
              <th>Total Paid</th>
              <th>Balance</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  No students found.
                </td>
              </tr>
            ) : (
              filteredStudents.map(student => (
                <tr key={student.id} onClick={() => handleViewDetails(student)} style={{ cursor: 'pointer' }}>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{student.admissionNumber}</td>
                  <td style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }}>{student.fullName}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{student.classGrade}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatCurrency(student.totalDue)}</td>
                  <td style={{ color: 'var(--color-success)', fontWeight: 600, whiteSpace: 'nowrap' }}>{formatCurrency(student.totalPaid)}</td>
                  <td style={{ color: student.balance > 0 ? 'var(--color-danger)' : 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {formatCurrency(student.balance)}
                  </td>
                  <td>{getStatusBadge(student.status)}</td>
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleViewDetails(student)} title="View">
                        <Eye size={13} />
                      </button>
                      {!isReadOnly && (
                        <>
                          <button className="btn btn-secondary btn-sm" onClick={(e) => handleOpenEdit(student, e)} title="Edit">
                            <Edit2 size={13} />
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={(e) => handleDeleteStudent(student.id, student.admissionNumber, e)} title="Delete">
                            <Trash2 size={13} />
                          </button>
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

      {/* Add/Edit Modal */}
      {showAddEditModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem' }}>{editingStudent ? 'Edit Student Details' : 'Register New Student'}</h3>
              <button onClick={() => setShowAddEditModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveStudent}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="admNo">Admission Number</label>
                  <input id="admNo" type="text" value={formAdmNo} onChange={(e) => setFormAdmNo(e.target.value)} placeholder="e.g. ADM-2026-001" required />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="fullName">Student Full Name</label>
                  <input id="fullName" type="text" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g. Jane Wanjiku" required />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="contact">Parent / Guardian Contact</label>
                  <input id="contact" type="text" value={formContact} onChange={(e) => setFormContact(e.target.value)} placeholder="e.g. 0712345678" required />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="grade">Class / Grade</label>
                  <select id="grade" value={formClass} onChange={(e) => setFormClass(e.target.value)} required>
                    <option value="">Select a class</option>
                    {SCHOOL_GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  {formClass && (
                    <span style={{ fontSize: '0.75rem', marginTop: '0.2rem', color: selectedGradeHasFees ? 'var(--color-success)' : 'var(--color-warning)' }}>
                      {selectedGradeHasFees
                        ? `✓ Fee pricing set for ${formClass} — ${formatCurrency(getFeeStructureForGrade(formClass)?.totalAmount)}`
                        : `⚠ No fee pricing set for ${formClass} yet. Go to "Fee Structures" to define it.`}
                    </span>
                  )}
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="adjustments">Fee Exemptions (KES) - e.g. Transport/Lunch</label>
                  <input id="adjustments" type="number" min="0" value={formAdjustments} onChange={(e) => setFormAdjustments(e.target.value)} placeholder="0" />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddEditModal(false)} style={{ fontSize: '0.82rem' }}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ fontSize: '0.82rem' }}>Save Student</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedStudent && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <GraduationCap size={17} className="gradient-text" /> Student Financial Ledger
              </h3>
              <button onClick={() => setShowDetailModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

              {/* Profile */}
              <div className="glass-panel" style={{ padding: '1rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: 'rgba(255,255,255,0.01)' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Student Name</span>
                  <p style={{ fontWeight: 600, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedStudent.fullName}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Admission No</span>
                  <p style={{ fontWeight: 600, fontSize: '0.875rem' }}>{selectedStudent.admissionNumber}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Class</span>
                  <p style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.875rem' }}><BookOpen size={13} /> {selectedStudent.classGrade}</p>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Parent Contact</span>
                  <p style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.875rem' }}><Phone size={13} /> {selectedStudent.parentContact}</p>
                </div>
              </div>

              {/* Finance Summary */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.75rem' }}>
                {[
                  { label: 'Base Fee', value: selectedStudent.baseDue, color: 'var(--text-primary)' },
                  { label: 'Exemptions', value: selectedStudent.adjustments, color: 'var(--color-warning)' },
                  { label: 'Fees Due', value: selectedStudent.totalDue, color: 'var(--text-primary)' },
                  { label: 'Total Paid', value: selectedStudent.totalPaid, color: 'var(--color-success)' },
                  { label: 'Balance', value: selectedStudent.balance, color: selectedStudent.balance > 0 ? 'var(--color-danger)' : 'var(--text-secondary)' }
                ].map(({ label, value, color }) => (
                  <div key={label} className="glass-panel" style={{ padding: '0.85rem', textAlign: 'center' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{label}</span>
                    <p style={{ fontSize: '0.9rem', fontWeight: 700, color, marginTop: '0.2rem', whiteSpace: 'nowrap' }}>{formatCurrency(value)}</p>
                  </div>
                ))}
              </div>

              {/* Payment Log */}
              <div>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 600, borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem', marginBottom: '0.6rem' }}>
                  Payment History
                </h4>
                {selectedStudent.paymentsList.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No payments recorded yet.</p>
                ) : (
                  <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                    <table style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Receipt No</th>
                          <th>Date</th>
                          <th>Method</th>
                          <th style={{ textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedStudent.paymentsList.map(pay => (
                          <tr key={pay.id}>
                            <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{pay.receiptNumber}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{pay.date}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{pay.method}</td>
                            <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--color-success)', whiteSpace: 'nowrap' }}>{formatCurrency(pay.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowDetailModal(false)} style={{ fontSize: '0.82rem' }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Preview Modal */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '780px', width: '95vw' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <FileSpreadsheet size={17} className="gradient-text" /> Excel Import Preview
              </h3>
              <button onClick={() => setShowImportModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

              {/* Summary */}
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ padding: '0.5rem 0.9rem', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <CheckCircle size={14} /> <strong>{importRows.filter(r => r._valid).length}</strong> valid rows ready to import
                </div>
                {importErrors.length > 0 && (
                  <div style={{ padding: '0.5rem 0.9rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AlertCircle size={14} /> <strong>{importErrors.length}</strong> rows with errors (will be skipped)
                  </div>
                )}
              </div>

              {/* Column format hint */}
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.6rem 0.9rem', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                📋 <strong>Expected columns:</strong> <code>Admission No</code>, <code>Full Name</code>, <code>Class</code>, <code>Parent Contact</code> — column order does not matter.
              </div>

              {/* Preview table */}
              <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
                <table style={{ fontSize: '0.78rem' }}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Adm No</th>
                      <th>Full Name</th>
                      <th>Class</th>
                      <th>Contact</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importRows.map((row, i) => (
                      <tr key={i} style={{ opacity: row._valid ? 1 : 0.55 }}>
                        <td style={{ color: 'var(--text-muted)' }}>#{row._row}</td>
                        <td style={{ fontWeight: 600 }}>{row.admissionNumber || '—'}</td>
                        <td>{row.fullName || '—'}</td>
                        <td>{row.classGrade || '—'}</td>
                        <td>{row.parentContact || '—'}</td>
                        <td>
                          {row._valid
                            ? <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>Ready</span>
                            : <span className="badge badge-danger" title={row._errors.join(', ')} style={{ fontSize: '0.65rem', cursor: 'help' }}>
                                ⚠ {row._errors[0]}
                              </span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)} style={{ fontSize: '0.82rem' }}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmImport}
                disabled={importing || importRows.filter(r => r._valid).length === 0}
                style={{ fontSize: '0.82rem' }}
              >
                {importing ? 'Importing...' : `Import ${importRows.filter(r => r._valid).length} Students`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
