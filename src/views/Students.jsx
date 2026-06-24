import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import * as XLSX from 'xlsx';
import { db, logAuditEvent, getSetting } from '../db';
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
  const studentTermFees = useLiveQuery(() => db.student_term_fees.toArray()) || [];
  const termsList = useLiveQuery(() => db.terms.toArray()) || [];

  const [activeTermId, setActiveTermId] = useState(null);
  useEffect(() => {
    getSetting('activeTermId').then(id => setActiveTermId(id));
  }, []);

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
    const termFees = studentTermFees.filter(f => f.studentId === student.id);
    const totalDue = termFees.reduce((sum, f) => sum + f.amountDue, 0);
    const studentPayments = payments.filter(p => p.studentId === student.id);
    const totalPaid = studentPayments.reduce((sum, p) => sum + p.amount, 0);
    const balance = Math.max(0, totalDue - totalPaid);
    
    // Fallbacks for display
    const baseDue = fs ? fs.totalAmount : 0;
    const adjustments = student.feeAdjustments || 0;
    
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
      termFeesList: termFees,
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
        if (activeTermId && fs) {
          const existingFees = await db.student_term_fees.where('studentId').equals(editingStudent.id).toArray();
          const activeTermFee = existingFees.find(f => f.termId === activeTermId);
          const amountDue = Math.max(0, fs.totalAmount - studentData.feeAdjustments);
          if (activeTermFee) {
            await db.student_term_fees.update(activeTermFee.id, {
              feeStructureId: fs.id,
              originalAmount: fs.totalAmount,
              feeAdjustments: studentData.feeAdjustments,
              amountDue: amountDue
            });
          } else {
            await db.student_term_fees.add({
              studentId: editingStudent.id, termId: activeTermId, feeStructureId: fs.id,
              originalAmount: fs.totalAmount, feeAdjustments: studentData.feeAdjustments,
              amountDue: amountDue, createdAt: new Date().toISOString()
            });
          }
        }
        await logAuditEvent(user.id, user.username, 'Update Student', 'Student', editingStudent.id, { admissionNumber: formAdmNo });
        showNotification('Student details updated', 'success');
      } else {
        const existing = await db.students.where('admissionNumber').equalsIgnoreCase(formAdmNo.trim()).first();
        if (existing) { showNotification('Admission number already exists', 'danger'); return; }
        const newId = await db.students.add({ ...studentData, createdAt: new Date().toISOString() });
        if (activeTermId && fs) {
          await db.student_term_fees.add({
            studentId: newId, termId: activeTermId, feeStructureId: fs.id,
            originalAmount: fs.totalAmount, feeAdjustments: studentData.feeAdjustments,
            amountDue: Math.max(0, fs.totalAmount - studentData.feeAdjustments),
            createdAt: new Date().toISOString()
          });
        }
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

  // ── Smart Excel / CSV Import (any format) ──────────────────────────────────

  // All known aliases for each field — the more the better
  const FIELD_ALIASES = {
    admissionNumber: [
      'adm no', 'adm number', 'admno', 'admission no', 'admission number',
      'admission', 'reg no', 'reg number', 'registration no', 'registration number',
      'student no', 'student id', 'id', 'no', 'number', 'roll no', 'roll number',
      'index no', 'index number', 'ref no', 'ref', 'student number'
    ],
    fullName: [
      'full name', 'name', 'student name', 'pupil name', 'learner name',
      'student', 'names', 'fullname', 'surname', 'first name', 'lastname',
      'child name', 'pupil', 'learner'
    ],
    classGrade: [
      'class', 'grade', 'class grade', 'form', 'year', 'level', 'stream',
      'class name', 'grade name', 'classroom', 'section', 'standard',
      'classgrade', 'gradeclass', 'current class', 'current grade'
    ],
    parentContact: [
      'parent contact', 'contact', 'phone', 'mobile', 'tel', 'telephone',
      'parent phone', 'guardian phone', 'parent mobile', 'guardian mobile',
      'parent no', 'contact no', 'phone no', 'mobile no', 'cell',
      'parent', 'guardian', 'emergency contact', 'parent tel', 'guardian tel'
    ],
  };

  // Normalize a string for fuzzy matching
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Find best field match for a given column header
  const detectField = (header) => {
    const n = norm(header);
    if (!n) return null;
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      for (const alias of aliases) {
        if (norm(alias) === n) return field; // exact match
      }
    }
    // Partial / contains match
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      for (const alias of aliases) {
        const na = norm(alias);
        if (n.includes(na) || na.includes(n)) return field;
      }
    }
    return null;
  };

  // Normalize any grade string to our system's grade names
  const normalizeGrade = (raw) => {
    if (!raw) return '';
    const s = String(raw).trim();
    // Direct match
    if (SCHOOL_GRADES.includes(s)) return s;
    const low = s.toLowerCase().replace(/\s+/g, ' ').trim();
    // PP variations
    if (/^(pp|pre|pre-?primary|preprimary|nursery|baby|reception)\s*1$/i.test(low)) return 'PP1';
    if (/^(pp|pre|pre-?primary|preprimary|nursery|middle)\s*2$/i.test(low)) return 'PP2';
    if (/^(pp|pre|pre-?primary|preprimary|nursery|top|upper)\s*3$/i.test(low)) return 'PP3';
    // Grade 1-8
    for (let g = 1; g <= 8; g++) {
      const patterns = [
        new RegExp(`^(grade|gr|std|standard|class|cl|form|yr|year)\\s*0?${g}$`, 'i'),
        new RegExp(`^0?${g}$`),
      ];
      if (patterns.some(p => p.test(low))) return `Grade ${g}`;
    }
    return s; // return as-is, let validation handle it
  };

  // Find header row — scan first 10 rows for the row with most recognized field headers
  const findHeaderRow = (rows) => {
    let bestRow = 0, bestScore = 0;
    for (let i = 0; i < Math.min(10, rows.length); i++) {
      const score = Object.values(rows[i]).filter(v => detectField(String(v))).length;
      if (score > bestScore) { bestScore = score; bestRow = i; }
    }
    return bestRow;
  };

  const [columnMapping, setColumnMapping] = useState({}); // { excelCol -> systemField }
  const [rawHeaders, setRawHeaders] = useState([]);
  const [rawData, setRawData] = useState([]);
  const [showMappingStep, setShowMappingStep] = useState(false);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];

        // Read all rows as arrays (to detect header row position)
        const allRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (allRows.length < 2) {
          showNotification('The sheet appears to be empty.', 'danger');
          return;
        }

        // Find which row is the header row
        const headerRowIdx = findHeaderRow(allRows);
        const headers = allRows[headerRowIdx].map(h => String(h).trim()).filter(Boolean);

        // Auto-detect field mapping from headers
        const autoMapping = {};
        headers.forEach(h => {
          const field = detectField(h);
          if (field && !Object.values(autoMapping).includes(field)) {
            autoMapping[h] = field;
          }
        });

        // Data rows come after header row
        const dataRows = allRows.slice(headerRowIdx + 1).filter(row =>
          row.some(cell => String(cell).trim() !== '')
        );

        setRawHeaders(headers);
        setRawData(dataRows);
        setColumnMapping(autoMapping);
        setShowMappingStep(true);
        setShowImportModal(true);
      } catch (err) {
        console.error(err);
        showNotification('Could not read file. Ensure it is .xlsx, .xls, or .csv.', 'danger');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Apply column mapping to raw data and build import rows
  const applyMapping = () => {
    const parsed = rawData.map((row, i) => {
      const mapped = {};
      rawHeaders.forEach((h, idx) => {
        const field = columnMapping[h];
        if (field) mapped[field] = String(row[idx] ?? '').trim();
      });

      // Normalize grade
      if (mapped.classGrade) mapped.classGrade = normalizeGrade(mapped.classGrade);

      // Auto-generate admission number if missing
      if (!mapped.admissionNumber || mapped.admissionNumber === '') {
        mapped.admissionNumber = `IMP-${new Date().getFullYear()}-${String(i + 1).padStart(4, '0')}`;
      }
      // Default contact if missing
      if (!mapped.parentContact || mapped.parentContact === '') {
        mapped.parentContact = 'N/A';
      }

      const errors = [];
      if (!mapped.fullName) errors.push('Missing Name');
      if (!mapped.classGrade) errors.push('Missing Class');
      if (mapped.classGrade && !SCHOOL_GRADES.includes(mapped.classGrade))
        errors.push(`Unknown class: "${mapped.classGrade}"`);

      return { ...mapped, _row: i + 2 + rawHeaders.length, _errors: errors, _valid: errors.length === 0 };
    });

    setImportRows(parsed);
    setImportErrors(parsed.filter(r => !r._valid));
    setShowMappingStep(false);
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
                  { label: 'Current Base Fee', value: selectedStudent.baseDue, color: 'var(--text-primary)' },
                  { label: 'Current Exemptions', value: selectedStudent.adjustments, color: 'var(--color-warning)' },
                  { label: 'Total Due (All Terms)', value: selectedStudent.totalDue, color: 'var(--text-primary)' },
                  { label: 'Total Paid', value: selectedStudent.totalPaid, color: 'var(--color-success)' },
                  { label: 'Arrears Balance', value: selectedStudent.balance, color: selectedStudent.balance > 0 ? 'var(--color-danger)' : 'var(--text-secondary)' }
                ].map(({ label, value, color }) => (
                  <div key={label} className="glass-panel" style={{ padding: '0.85rem', textAlign: 'center' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{label}</span>
                    <p style={{ fontSize: '0.9rem', fontWeight: 700, color, marginTop: '0.2rem', whiteSpace: 'nowrap' }}>{formatCurrency(value)}</p>
                  </div>
                ))}
              </div>
              
              {/* Term Breakdown */}
              {selectedStudent.termFeesList.length > 0 && (
                <div>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 600, borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem', marginBottom: '0.6rem' }}>
                    Term Obligations Breakdown
                  </h4>
                  <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                    <table style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Term</th>
                          <th style={{ textAlign: 'right' }}>Amount Due</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedStudent.termFeesList.map(fee => {
                          const termName = termsList.find(t => t.id === fee.termId)?.name || 'Unknown Term';
                          return (
                            <tr key={fee.id}>
                              <td style={{ whiteSpace: 'nowrap' }}>{termName}</td>
                              <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{formatCurrency(fee.amountDue)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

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

      {/* Excel Import Modal — Step 1: Column Mapping */}
      {showImportModal && showMappingStep && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '680px', width: '95vw' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <FileSpreadsheet size={17} className="gradient-text" /> Step 1 — Confirm Column Mapping
              </h3>
              <button onClick={() => { setShowImportModal(false); setShowMappingStep(false); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                The system auto-detected these column mappings from your file. Review and correct any that are wrong, then click <strong>Continue</strong>.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {rawHeaders.map(header => (
                  <div key={header} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Excel Column</span>
                      <p style={{ fontSize: '0.82rem', fontWeight: 600, marginTop: '0.1rem' }}>{header}</p>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Maps To</span>
                      <select
                        value={columnMapping[header] || ''}
                        onChange={e => setColumnMapping(prev => ({ ...prev, [header]: e.target.value || undefined }))}
                        style={{ marginTop: '0.1rem', fontSize: '0.8rem', padding: '0.3rem 0.5rem',
                          borderColor: columnMapping[header] ? 'rgba(99,102,241,0.4)' : 'rgba(255,255,255,0.1)',
                          background: columnMapping[header] ? 'rgba(99,102,241,0.08)' : undefined }}
                      >
                        <option value="">— Skip this column —</option>
                        <option value="admissionNumber">Admission Number</option>
                        <option value="fullName">Full Name</option>
                        <option value="classGrade">Class / Grade</option>
                        <option value="parentContact">Parent Contact</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ padding: '0.5rem 0.75rem', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.15)', borderRadius: '8px', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                💡 <strong>Full Name</strong> and <strong>Class</strong> are required. Admission No and Contact will be auto-generated if not mapped.
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => { setShowImportModal(false); setShowMappingStep(false); }}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={applyMapping}
                disabled={!Object.values(columnMapping).includes('fullName') || !Object.values(columnMapping).includes('classGrade')}>
                Continue →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import Modal — Step 2: Preview & Confirm */}
      {showImportModal && !showMappingStep && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '780px', width: '95vw' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <FileSpreadsheet size={17} className="gradient-text" /> Step 2 — Preview & Import
              </h3>
              <button onClick={() => setShowImportModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ padding: '0.5rem 0.9rem', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <CheckCircle size={14} /> <strong>{importRows.filter(r => r._valid).length}</strong> students ready to import
                </div>
                {importErrors.length > 0 && (
                  <div style={{ padding: '0.5rem 0.9rem', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <AlertCircle size={14} /> <strong>{importErrors.length}</strong> rows with errors (will be skipped)
                  </div>
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => { setShowMappingStep(true); }} style={{ fontSize: '0.75rem' }}>
                  ← Fix Column Mapping
                </button>
              </div>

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
                        <td style={{ fontWeight: 600, fontSize: '0.72rem' }}>{row.admissionNumber || '—'}</td>
                        <td>{row.fullName || '—'}</td>
                        <td>{row.classGrade || '—'}</td>
                        <td style={{ fontSize: '0.72rem' }}>{row.parentContact || '—'}</td>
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
              <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmImport}
                disabled={importing || importRows.filter(r => r._valid).length === 0}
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
