import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logAuditEvent } from '../db';
import { useAuth, useNotification } from '../App';
import { Plus, Trash, Edit2, X, CheckCircle, DollarSign } from 'lucide-react';

// All school grades in order
export const SCHOOL_GRADES = [
  'PP1', 'PP2', 'PP3',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4',
  'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'
];

export default function Fees() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const students = useLiveQuery(() => db.students.toArray()) || [];

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingStructure, setEditingStructure] = useState(null); // null = create, object = edit

  // Form fields
  const [formGrade, setFormGrade] = useState('');
  const [categories, setCategories] = useState([
    { name: 'Tuition', amount: 0 },
    { name: 'Meals', amount: 0 },
    { name: 'Transport', amount: 0 }
  ]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatAmount, setNewCatAmount] = useState('');

  const formatCurrency = (val) =>
    new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val || 0);

  // Grades that already have a fee structure (for create mode — block duplicates)
  const usedGrades = feeStructures.map(fs => fs.grade);

  // Available grades for creation (not yet assigned)
  const availableGradesForCreate = SCHOOL_GRADES.filter(g => !usedGrades.includes(g));

  // Open modal for creating a new grade fee
  const handleOpenCreate = () => {
    if (isReadOnly) return;
    setEditingStructure(null);
    setFormGrade('');
    setCategories([
      { name: 'Tuition', amount: 0 },
      { name: 'Meals', amount: 0 },
      { name: 'Transport', amount: 0 }
    ]);
    setNewCatName('');
    setNewCatAmount('');
    setShowModal(true);
  };

  // Open modal for editing existing structure
  const handleOpenEdit = (fs) => {
    if (isReadOnly) return;
    setEditingStructure(fs);
    setFormGrade(fs.grade);
    let cats = [];
    try { cats = JSON.parse(fs.categories); } catch (e) { cats = []; }
    setCategories(cats);
    setNewCatName('');
    setNewCatAmount('');
    setShowModal(true);
  };

  const handleCatAmountChange = (index, value) => {
    const updated = [...categories];
    updated[index].amount = Math.max(0, Number(value));
    setCategories(updated);
  };

  const handleAddCategory = () => {
    if (!newCatName.trim() || !newCatAmount) {
      showNotification('Enter category name and amount', 'warning');
      return;
    }
    setCategories([...categories, { name: newCatName.trim(), amount: Math.max(0, Number(newCatAmount)) }]);
    setNewCatName('');
    setNewCatAmount('');
  };

  const handleRemoveCategory = (index) => {
    setCategories(categories.filter((_, i) => i !== index));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!formGrade) { showNotification('Please select a grade', 'warning'); return; }
    if (categories.length === 0) { showNotification('Add at least one fee category', 'warning'); return; }
    const totalAmount = categories.reduce((s, c) => s + c.amount, 0);
    if (totalAmount <= 0) { showNotification('Total must be greater than zero', 'warning'); return; }

    try {
      const data = {
        name: `${formGrade} Fee Structure`,
        grade: formGrade,
        totalAmount,
        categories: JSON.stringify(categories),
        updatedAt: new Date().toISOString()
      };

      if (editingStructure) {
        await db.fee_structures.update(editingStructure.id, data);
        await logAuditEvent(user.id, user.username, 'Update Fee Structure', 'FeeStructure', editingStructure.id, { grade: formGrade, total: totalAmount });
        showNotification(`${formGrade} fee structure updated`, 'success');
      } else {
        // Check not already exists
        const existing = feeStructures.find(fs => fs.grade === formGrade);
        if (existing) { showNotification(`${formGrade} already has a fee structure. Edit it instead.`, 'danger'); return; }
        const newId = await db.fee_structures.add({ ...data, createdAt: new Date().toISOString() });
        await logAuditEvent(user.id, user.username, 'Create Fee Structure', 'FeeStructure', newId, { grade: formGrade, total: totalAmount });
        showNotification(`${formGrade} fee structure created`, 'success');
      }
      setShowModal(false);
    } catch (err) {
      console.error(err);
      showNotification('Failed to save fee structure', 'danger');
    }
  };

  const handleDelete = async (fs) => {
    if (isReadOnly) return;
    const enrolled = students.filter(s => s.feeStructureId === fs.id).length;
    if (enrolled > 0) {
      showNotification(`Cannot delete — ${enrolled} student(s) are assigned to ${fs.grade}.`, 'danger');
      return;
    }
    if (window.confirm(`Delete fee structure for ${fs.grade}?`)) {
      try {
        await db.fee_structures.delete(fs.id);
        await logAuditEvent(user.id, user.username, 'Delete Fee Structure', 'FeeStructure', fs.id, { grade: fs.grade });
        showNotification(`${fs.grade} fee structure deleted`, 'success');
      } catch (err) {
        showNotification('Failed to delete', 'danger');
      }
    }
  };

  // Sort structures by grade order
  const sortedStructures = [...feeStructures].sort((a, b) =>
    SCHOOL_GRADES.indexOf(a.grade) - SCHOOL_GRADES.indexOf(b.grade)
  );

  const totalComputed = categories.reduce((s, c) => s + c.amount, 0);

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.15rem' }}>School Fee Pricing</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Set fee amounts per class — one fee structure per grade.</p>
        </div>
        {!isReadOnly && availableGradesForCreate.length > 0 && (
          <button className="btn btn-primary" onClick={handleOpenCreate} style={{ fontSize: '0.82rem', padding: '0.55rem 1rem' }}>
            <Plus size={15} /> Add Grade Fees
          </button>
        )}
      </div>

      {/* Grade Coverage Summary */}
      <div className="glass-panel" style={{ padding: '1rem 1.25rem', marginBottom: '1.25rem', display: 'flex', gap: '0.5rem', flexWrap: 'nowrap', overflowX: 'auto' }}>
        {SCHOOL_GRADES.map(grade => {
          const fs = feeStructures.find(f => f.grade === grade);
          return (
            <div
              key={grade}
              title={fs ? `${grade}: ${formatCurrency(fs.totalAmount)}` : `${grade}: Not set`}
              style={{
                padding: '0.3rem 0.6rem',
                borderRadius: '6px',
                fontSize: '0.72rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                background: fs ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.04)',
                color: fs ? 'var(--color-success)' : 'var(--text-muted)',
                border: `1px solid ${fs ? 'rgba(16,185,129,0.3)' : 'var(--border-color)'}`,
                cursor: fs && !isReadOnly ? 'pointer' : 'default',
                flexShrink: 0
              }}
              onClick={() => { if (fs && !isReadOnly) handleOpenEdit(fs); }}
            >
              {grade}
              {fs ? <CheckCircle size={10} style={{ marginLeft: '4px', display: 'inline' }} /> : ''}
            </div>
          );
        })}
      </div>

      {/* Fee Structures Table */}
      <div className="glass-panel table-container" style={{ marginTop: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Grade / Class</th>
              <th>Tuition</th>
              <th>Other Charges</th>
              <th>Total Fee (KES)</th>
              <th>Enrolled</th>
              {!isReadOnly && <th style={{ textAlign: 'right' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {sortedStructures.length === 0 ? (
              <tr>
                <td colSpan={isReadOnly ? 5 : 6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  No fee structures defined yet. Click "Add Grade Fees" to set pricing.
                </td>
              </tr>
            ) : (
              sortedStructures.map(fs => {
                let cats = [];
                try { cats = JSON.parse(fs.categories); } catch (e) {}
                const tuition = cats.find(c => c.name.toLowerCase() === 'tuition');
                const otherTotal = cats.filter(c => c.name.toLowerCase() !== 'tuition').reduce((s, c) => s + c.amount, 0);
                const enrolled = students.filter(s => s.feeStructureId === fs.id).length;
                return (
                  <tr key={fs.id}>
                    <td style={{ fontWeight: 600 }}>{fs.grade}</td>
                    <td>{tuition ? formatCurrency(tuition.amount) : '—'}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{otherTotal > 0 ? formatCurrency(otherTotal) : '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{formatCurrency(fs.totalAmount)}</td>
                    <td>{enrolled} {enrolled === 1 ? 'student' : 'students'}</td>
                    {!isReadOnly && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => handleOpenEdit(fs)} title="Edit Pricing">
                            <Edit2 size={13} />
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(fs)} title="Delete">
                            <Trash size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem' }}>
                {editingStructure ? `Edit Fees — ${editingStructure.grade}` : 'Set Grade Fee Pricing'}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Grade selector — locked on edit */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="grade">Grade / Class</label>
                  {editingStructure ? (
                    <input type="text" value={formGrade} readOnly style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                  ) : (
                    <select id="grade" value={formGrade} onChange={(e) => setFormGrade(e.target.value)} required>
                      <option value="">Select Grade</option>
                      {availableGradesForCreate.map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Fee Categories */}
                <div>
                  <h4 style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.6rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Fee Items
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.75rem', maxHeight: '200px', overflowY: 'auto' }}>
                    {categories.map((cat, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ flex: 2, fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cat.name}</span>
                        <div style={{ flex: 2, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>KES</span>
                          <input
                            type="number"
                            value={cat.amount}
                            onChange={(e) => handleCatAmountChange(idx, e.target.value)}
                            min="0"
                            style={{ padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                            required
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCategory(idx)}
                          style={{ background: 'none', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', flexShrink: 0 }}
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add new item row */}
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder="Item name"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      style={{ flex: 2, padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      placeholder="KES"
                      value={newCatAmount}
                      onChange={(e) => setNewCatAmount(e.target.value)}
                      min="0"
                      style={{ flex: 1.5, padding: '0.35rem 0.5rem', fontSize: '0.8rem' }}
                    />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddCategory} style={{ flexShrink: 0, fontSize: '0.78rem' }}>
                      <Plus size={13} /> Add
                    </button>
                  </div>
                </div>

                {/* Total */}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', fontWeight: 700, borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><DollarSign size={14} /> Total Per Term:</span>
                  <span className="gradient-text">{formatCurrency(totalComputed)}</span>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)} style={{ fontSize: '0.82rem' }}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ fontSize: '0.82rem' }}>
                  {editingStructure ? 'Save Changes' : 'Create Pricing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
