import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, logAuditEvent, getSetting } from '../db';
import { useAuth, useNotification } from '../App';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  Plus, 
  Search, 
  CreditCard, 
  FileDown, 
  X, 
  ArrowUpRight, 
  DollarSign, 
  Calendar 
} from 'lucide-react';

export default function Payments() {
  const { user } = useAuth();
  const { showNotification } = useNotification();

  // Database Queries
  const payments = useLiveQuery(() => db.payments.toArray()) || [];
  const students = useLiveQuery(() => db.students.toArray()) || [];
  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const studentTermFees = useLiveQuery(() => db.student_term_fees.toArray()) || [];
  const termsList = useLiveQuery(() => db.terms.toArray()) || [];

  const [activeTermId, setActiveTermId] = useState(null);
  useEffect(() => {
    getSetting('activeTermId').then(id => {
      setActiveTermId(id);
      if (id) setFormTermId(id);
    });
  }, []);

  // View States
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // Form States
  const [formStudentId, setFormStudentId] = useState('');
  const [formTermId, setFormTermId] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formMethod, setFormMethod] = useState('M-Pesa');
  const [formReference, setFormReference] = useState('');
  const [formDescription, setFormDescription] = useState('');

  const isReadOnly = user?.role === 'Read-Only Auditor';

  // Compute detailed payments list
  const detailedPayments = payments.map(pay => {
    const student = students.find(s => s.id === pay.studentId);
    return {
      ...pay,
      studentName: student ? student.fullName : 'Unknown Student',
      admissionNumber: student ? student.admissionNumber : 'N/A',
      classGrade: student ? student.classGrade : 'N/A'
    };
  }).reverse(); // Latest first

  // Filter payments
  const filteredPayments = detailedPayments.filter(pay => {
    return pay.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
           pay.admissionNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
           pay.receiptNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
           (pay.reference && pay.reference.toLowerCase().includes(searchTerm.toLowerCase()));
  });

  // Calculate current balances to show in student selection dropdown
  const studentsWithBalance = students.map(student => {
    const termFees = studentTermFees.filter(f => f.studentId === student.id);
    const totalDue = termFees.reduce((sum, f) => sum + f.amountDue, 0);
    const studentPayments = payments.filter(p => p.studentId === student.id);
    const totalPaid = studentPayments.reduce((sum, p) => sum + p.amount, 0);
    const balance = Math.max(0, totalDue - totalPaid);

    return {
      ...student,
      balance
    };
  });

  // Generate Receipt PDF
  const generateReceiptPDF = (pay) => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a5' // A5 size is standard and neat for receipts
    });

    const student = students.find(s => s.id === pay.studentId);
    const termFees = studentTermFees.filter(f => f.studentId === pay.studentId);
    const totalDue = termFees.reduce((sum, f) => sum + f.amountDue, 0);
    const studentPayments = payments.filter(p => p.studentId === pay.studentId && new Date(p.date) <= new Date(pay.date));
    const totalPaidToDate = studentPayments.reduce((sum, p) => sum + p.amount, 0);
    const remainingBalance = Math.max(0, totalDue - totalPaidToDate);

    const termName = termsList.find(t => t.id === pay.termId)?.name || 'Unknown Term';

    // Styling
    doc.setFillColor(15, 17, 26);
    doc.rect(0, 0, 148, 18, 'F');

    // Header Title
    doc.setTextColor(255, 255, 255);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('SCHOOL FINANCE MANAGEMENT SYSTEM', 74, 11, { align: 'center' });

    // Receipt Information Banner
    doc.setTextColor(15, 17, 26);
    doc.setFontSize(10);
    doc.text('OFFICIAL PAYMENT RECEIPT', 10, 28);
    
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Receipt Number: ${pay.receiptNumber}`, 10, 33);
    doc.text(`Payment Date: ${pay.date}`, 10, 37);
    doc.text(`Payment Method: ${pay.method}`, 10, 41);
    doc.text(`Reference No: ${pay.reference || 'N/A'}`, 10, 45);

    // Student Details Box
    doc.setDrawColor(220, 220, 220);
    doc.setFillColor(248, 250, 252);
    doc.rect(10, 50, 128, 25, 'FD');

    doc.setFont('Helvetica', 'bold');
    doc.text('STUDENT INFORMATION', 14, 55);
    doc.setFont('Helvetica', 'normal');
    doc.text(`Name: ${pay.studentName}`, 14, 60);
    doc.text(`Admission Number: ${pay.admissionNumber}`, 14, 64);
    doc.text(`Class/Grade: ${pay.classGrade}`, 14, 68);
    doc.text(`Paid For Term: ${termName}`, 14, 72);

    // Receipt Payment Details Table
    autoTable(doc, {
      startY: 82,
      head: [['Description', 'Amount (KES)']],
      body: [
        [pay.description || 'School Fee Payment', new Intl.NumberFormat('en-KE').format(pay.amount)],
      ],
      theme: 'grid',
      headStyles: { fillColor: [99, 102, 241] },
      styles: { fontSize: 8, cellPadding: 2.5 },
      margin: { left: 10, right: 10 }
    });

    const finalY = doc.lastAutoTable.finalY + 8;

    // Financial Status Summary
    doc.setFont('Helvetica', 'bold');
    doc.text('LEDGER SUMMARY (KES)', 10, finalY);
    doc.setFont('Helvetica', 'normal');
    doc.text(`Total Fee Obligation:`, 10, finalY + 5);
    doc.text(`${new Intl.NumberFormat('en-KE').format(totalDue)}`, 138, finalY + 5, { align: 'right' });

    doc.text(`Total Paid to Date:`, 10, finalY + 9);
    doc.text(`${new Intl.NumberFormat('en-KE').format(totalPaidToDate)}`, 138, finalY + 9, { align: 'right' });

    doc.setFont('Helvetica', 'bold');
    doc.text(`Remaining Balance:`, 10, finalY + 14);
    doc.text(`${new Intl.NumberFormat('en-KE').format(remainingBalance)}`, 138, finalY + 14, { align: 'right' });

    // Footer Signature Space
    doc.setFont('Helvetica', 'italic');
    doc.setFontSize(7);
    doc.text('Thank you for your payment. This is an automatically generated local receipt.', 74, 200, { align: 'center' });

    doc.save(`Receipt_${pay.receiptNumber}_${pay.admissionNumber}.pdf`);
    showNotification(`Receipt PDF downloaded successfully`, 'success');
  };

  // Submit Payment Record
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!formStudentId || !formAmount || !formDate || !formMethod) {
      showNotification('Please fill in all required fields', 'warning');
      return;
    }

    const amountNum = Number(formAmount);
    if (amountNum <= 0) {
      showNotification('Payment amount must be greater than zero', 'warning');
      return;
    }

    const selectedStdObj = studentsWithBalance.find(s => s.id === Number(formStudentId));
    if (!selectedStdObj) {
      showNotification('Selected student not found', 'danger');
      return;
    }

    try {
      // Receipt number auto increment
      const count = payments.length;
      const receiptNumber = `REC-${String(count + 1).padStart(4, '0')}`;

      const paymentRecord = {
        studentId: Number(formStudentId),
        termId: Number(formTermId) || activeTermId,
        amount: amountNum,
        date: formDate,
        method: formMethod,
        reference: formReference.trim(),
        description: formDescription.trim() || `Fee payment - ${formMethod}`,
        receiptNumber,
        createdAt: new Date().toISOString()
      };

      const newId = await db.payments.add(paymentRecord);
      await logAuditEvent(user.id, user.username, 'Collect Payment', 'Payment', newId, { 
        student: selectedStdObj.fullName, 
        amount: amountNum, 
        receipt: receiptNumber 
      });

      showNotification('Payment recorded successfully', 'success');
      setShowAddModal(false);

      // Reset
      setFormStudentId('');
      if (activeTermId) setFormTermId(activeTermId);
      setFormAmount('');
      setFormReference('');
      setFormDescription('');
      
    } catch (err) {
      console.error(err);
      showNotification('Failed to record payment', 'danger');
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="page-wrapper">
      {/* Head */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.15rem' }}>Fee Collection</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Process student fee payments and generate offline PDF receipts.</p>
        </div>
        {!isReadOnly && (
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)} style={{ fontSize: '0.82rem', padding: '0.55rem 1rem' }}>
            <Plus size={15} /> Record Payment
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-panel" style={{ padding: '0.85rem 1.25rem', marginBottom: '1.25rem' }}>
        <div className="search-filter-bar" style={{ marginBottom: 0 }}>
          <div className="search-input-wrapper">
            <Search size={15} className="search-icon" />
            <input 
              type="text" 
              placeholder="Search student, receipt or reference..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Table of payments */}
      <div className="glass-panel table-container">
        <table>
          <thead>
            <tr>
              <th>Receipt No</th>
              <th>Student Name</th>
              <th>Adm No</th>
              <th>Payment Date</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Amount</th>
              <th style={{ textAlign: 'right' }}>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {filteredPayments.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  No fee payment records found.
                </td>
              </tr>
            ) : (
              filteredPayments.map(pay => (
                <tr key={pay.id}>
                  <td style={{ fontWeight: 600 }}>{pay.receiptNumber}</td>
                  <td>{pay.studentName}</td>
                  <td>{pay.admissionNumber}</td>
                  <td>{pay.date}</td>
                  <td>{pay.method}</td>
                  <td><code>{pay.reference || 'N/A'}</code></td>
                  <td style={{ color: 'var(--color-success)', fontWeight: 600 }}>{formatCurrency(pay.amount)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => generateReceiptPDF(pay)} title="Download PDF Receipt">
                      <FileDown size={14} /> PDF
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record Payment Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CreditCard size={16} className="gradient-text" /> Record Fee Payment
              </h3>
              <button onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRecordPayment}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                <div className="form-group">
                  <label htmlFor="studentSelect">Select Student</label>
                  <select 
                    id="studentSelect"
                    value={formStudentId} 
                    onChange={(e) => setFormStudentId(e.target.value)}
                    required
                  >
                    <option value="">Choose Student...</option>
                    {studentsWithBalance.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.admissionNumber}) — Arrears: {formatCurrency(s.balance)}
                      </option>
                    ))}
                  </select>
                </div>
                
                <div className="form-group">
                  <label htmlFor="termSelect">Academic Term (Paying For)</label>
                  <select 
                    id="termSelect"
                    value={formTermId} 
                    onChange={(e) => setFormTermId(e.target.value)}
                    required
                  >
                    <option value="">Select Term...</option>
                    {termsList.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} {activeTermId === t.id ? '(Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="payAmt">Payment Amount (KES)</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="payAmt"
                        type="number" 
                        value={formAmount} 
                        onChange={(e) => setFormAmount(e.target.value)} 
                        placeholder="Amount"
                        min="1"
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <DollarSign size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="payDate">Payment Date</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        id="payDate"
                        type="date" 
                        value={formDate} 
                        onChange={(e) => setFormDate(e.target.value)} 
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                      <Calendar size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="payMethod">Payment Method</label>
                    <select id="payMethod" value={formMethod} onChange={(e) => setFormMethod(e.target.value)} required>
                      <option value="M-Pesa">M-Pesa</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="txRef">Transaction Reference</label>
                    <input 
                      id="txRef"
                      type="text" 
                      value={formReference} 
                      onChange={(e) => setFormReference(e.target.value)} 
                      placeholder="e.g. QEJ45K98L2 or CHQ-088"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="payDesc">Payment Description / Notes</label>
                  <input 
                    id="payDesc"
                    type="text" 
                    value={formDescription} 
                    onChange={(e) => setFormDescription(e.target.value)} 
                    placeholder="e.g. Tuition fee partial payment"
                  />
                </div>

              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-success" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <ArrowUpRight size={16} /> Record & Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
