import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useNotification } from '../App';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  FileText, 
  FileDown, 
  Table, 
  Calendar, 
  Coins, 
  UserX, 
  Activity, 
  Wallet 
} from 'lucide-react';

export default function Reports() {
  const { showNotification } = useNotification();

  // Database Queries
  const students = useLiveQuery(() => db.students.toArray()) || [];
  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const payments = useLiveQuery(() => db.payments.toArray()) || [];
  const staff = useLiveQuery(() => db.staff.toArray()) || [];
  const salaryPayments = useLiveQuery(() => db.salary_payments.toArray()) || [];
  const expenses = useLiveQuery(() => db.expenses.toArray()) || [];
  const incomes = useLiveQuery(() => db.incomes.toArray()) || [];

  // Report Type Selection
  const [reportType, setReportType] = useState('fees'); // 'fees' | 'debtors' | 'cashflow' | 'payroll' | 'daily'
  
  // Parameter selections
  const currentMonthName = new Date().toLocaleString('default', { month: 'long' });
  const currentYearString = String(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentMonthName);
  const [selectedYear, setSelectedYear] = useState(currentYearString);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  // Formatter
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val);
  };

  // Helper to compile data based on selection
  const getReportData = () => {
    switch (reportType) {
      case 'fees': {
        // Fee collection summary per grade
        const report = feeStructures.map(fs => {
          const enrolled = students.filter(s => s.feeStructureId === fs.id);
          const totalExpected = enrolled.length * fs.totalAmount;
          
          // Sum payments for these students
          const studentIds = enrolled.map(s => s.id);
          const collected = payments
            .filter(p => studentIds.includes(p.studentId))
            .reduce((sum, p) => sum + p.amount, 0);

          const outstanding = Math.max(0, totalExpected - collected);

          return {
            planName: fs.name,
            grade: fs.grade,
            enrolledCount: enrolled.length,
            expected: totalExpected,
            collected,
            outstanding
          };
        });
        return {
          title: 'Fee Collection Summary',
          headers: ['Plan Name', 'Grade', 'Enrolled', 'Expected Revenue', 'Fees Collected', 'Outstanding'],
          keys: ['planName', 'grade', 'enrolledCount', 'expected', 'collected', 'outstanding'],
          rows: report,
          raw: report
        };
      }

      case 'debtors': {
        // Students with outstanding balances
        const report = [];
        students.forEach(student => {
          const fs = feeStructures.find(f => f.id === student.feeStructureId);
          const totalDue = fs ? fs.totalAmount : 0;
          const totalPaid = payments.filter(p => p.studentId === student.id).reduce((s, p) => s + p.amount, 0);
          const balance = totalDue - totalPaid;

          if (balance > 0) {
            report.push({
              admNo: student.admissionNumber,
              name: student.fullName,
              class: student.classGrade,
              contact: student.parentContact,
              expected: totalDue,
              paid: totalPaid,
              balance
            });
          }
        });
        return {
          title: 'Debtors Outstanding Balances',
          headers: ['Adm No', 'Student Name', 'Class/Grade', 'Parent Contact', 'Expected Fees', 'Total Paid', 'Arrears Balance'],
          keys: ['admNo', 'name', 'class', 'contact', 'expected', 'paid', 'balance'],
          rows: report,
          raw: report
        };
      }

      case 'payroll': {
        // Staff salary logs for selected month
        const report = salaryPayments
          .filter(p => p.month === selectedMonth && p.year === selectedYear)
          .map(p => {
            const st = staff.find(s => s.id === p.staffId);
            return {
              staffName: st ? st.fullName : 'Unknown Employee',
              role: st ? st.role : 'N/A',
              month: `${p.month} ${p.year}`,
              date: p.date,
              method: p.method || 'Cash',
              reference: p.reference,
              amount: p.amount
            };
          });
        return {
          title: `Payroll Summary - ${selectedMonth} ${selectedYear}`,
          headers: ['Employee Name', 'Role', 'Disbursement Period', 'Disbursed Date', 'Method', 'Reference', 'Paid Net Salary'],
          keys: ['staffName', 'role', 'month', 'date', 'method', 'reference', 'amount'],
          rows: report,
          raw: report
        };
      }

      case 'cashflow': {
        // Monthly cash balance analysis (Income vs Expense breakdown)
        const currentMonthPayments = payments.reduce((acc, curr) => acc + curr.amount, 0);
        const currentOtherIncomes = incomes.reduce((acc, curr) => acc + curr.amount, 0);
        const currentExpenses = expenses.reduce((acc, curr) => acc + curr.amount, 0);
        const currentSalaries = salaryPayments.reduce((acc, curr) => acc + curr.amount, 0);

        const summary = [
          { item: 'Fee Collections (Students)', type: 'Income', amount: currentMonthPayments },
          { item: 'Other Revenue (Rentals/Donations/etc)', type: 'Income', amount: currentOtherIncomes },
          { item: 'Staff Payroll Disbursements', type: 'Expense', amount: currentSalaries },
          { item: 'School Operational Expenses', type: 'Expense', amount: currentExpenses }
        ];

        return {
          title: 'General Ledger Summary',
          headers: ['Financial Ledger Item', 'Flow Type', 'Amount (KES)'],
          keys: ['item', 'type', 'amount'],
          rows: summary,
          raw: summary
        };
      }

      case 'daily': {
        // Daily Activity report for selectedDate
        const dayPayments = payments.filter(p => p.date === selectedDate).map(p => {
          const st = students.find(s => s.id === p.studentId);
          return {
            time: p.createdAt ? new Date(p.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '00:00',
            description: `Fee Payment: ${st ? st.fullName : 'Student'} (${p.receiptNumber})`,
            type: 'Income',
            amount: p.amount
          };
        });

        const dayIncomes = incomes.filter(inc => inc.date === selectedDate).map(inc => ({
          time: inc.createdAt ? new Date(inc.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '00:00',
          description: `Other Income: ${inc.source} (${inc.description})`,
          type: 'Income',
          amount: inc.amount
        }));

        const dayExpenses = expenses.filter(exp => exp.date === selectedDate).map(exp => ({
          time: exp.createdAt ? new Date(exp.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '00:00',
          description: `Expense: ${exp.category} (${exp.description})`,
          type: 'Expense',
          amount: exp.amount
        }));

        const daySalaries = salaryPayments.filter(sal => sal.date === selectedDate).map(sal => {
          const st = staff.find(s => s.id === sal.staffId);
          return {
            time: sal.createdAt ? new Date(sal.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '00:00',
            description: `Salary Payout: ${st ? st.fullName : 'Employee'} (${sal.reference})`,
            type: 'Expense',
            amount: sal.amount
          };
        });

        const compiled = [...dayPayments, ...dayIncomes, ...dayExpenses, ...daySalaries];

        return {
          title: `Daily Cash Log - ${selectedDate}`,
          headers: ['Time Stamp', 'Transaction Particulars', 'Flow Type', 'Amount (KES)'],
          keys: ['time', 'description', 'type', 'amount'],
          rows: compiled,
          raw: compiled
        };
      }

      default:
        return { title: 'Unknown', headers: [], keys: [], rows: [], raw: [] };
    }
  };

  const currentReport = getReportData();

  // Export to Excel / CSV using SheetJS
  const exportToExcel = (format) => {
    if (currentReport.rows.length === 0) {
      showNotification('No data to export', 'warning');
      return;
    }

    // Format rows for export sheet
    const formattedData = currentReport.rows.map(row => {
      const formattedRow = {};
      currentReport.headers.forEach((h, idx) => {
        const key = currentReport.keys[idx];
        const val = row[key];
        // Format currency for numbers
        if (typeof val === 'number' && key !== 'enrolledCount') {
          formattedRow[h] = val; // Store raw numeric value
        } else {
          formattedRow[h] = val;
        }
      });
      return formattedRow;
    });

    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');

    if (format === 'xlsx') {
      XLSX.writeFile(workbook, `${currentReport.title.replace(/\s+/g, '_')}.xlsx`);
      showNotification('Excel report generated', 'success');
    } else {
      // CSV
      const csvOutput = XLSX.utils.sheet_to_csv(worksheet);
      const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', `${currentReport.title.replace(/\s+/g, '_')}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showNotification('CSV report generated', 'success');
    }
  };

  // Export to PDF using jsPDF
  const exportToPDF = () => {
    if (currentReport.rows.length === 0) {
      showNotification('No data to export', 'warning');
      return;
    }

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // Title Block
    doc.setFillColor(15, 17, 26);
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SCHOOL FINANCE MANAGEMENT SYSTEM', 105, 12, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`OFFICIAL REPORT: ${currentReport.title.toUpperCase()}`, 105, 18, { align: 'center' });

    // Metadata
    doc.setTextColor(50, 50, 50);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 15, 33);
    doc.text(`System Status: OFFLINE VERIFIED`, 15, 37);

    // Auto Table Build
    const tableBody = currentReport.rows.map(row => {
      return currentReport.keys.map(k => {
        const val = row[k];
        if (typeof val === 'number' && k !== 'enrolledCount') {
          return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(val);
        }
        return val;
      });
    });

    autoTable(doc, {
      startY: 44,
      head: [currentReport.headers],
      body: tableBody,
      theme: 'grid',
      headStyles: { fillColor: [99, 102, 241] },
      styles: { fontSize: 8.5 },
      margin: { left: 15, right: 15 }
    });

    // Summary footer total if relevant
    const finalY = doc.lastAutoTable.finalY + 10;
    if (reportType === 'debtors') {
      const totalDebts = currentReport.rows.reduce((sum, r) => sum + r.balance, 0);
      doc.setFont('Helvetica', 'bold');
      doc.text(`Total Outstanding Debt: ${formatCurrency(totalDebts)}`, 15, finalY);
    } else if (reportType === 'daily') {
      const dayIncome = currentReport.rows.filter(r => r.type === 'Income').reduce((s, r) => s + r.amount, 0);
      const dayExpense = currentReport.rows.filter(r => r.type === 'Expense').reduce((s, r) => s + r.amount, 0);
      doc.setFont('Helvetica', 'bold');
      doc.text(`Daily Inflow: ${formatCurrency(dayIncome)} | Outflow: ${formatCurrency(dayExpense)} | Net: ${formatCurrency(dayIncome - dayExpense)}`, 15, finalY);
    }

    doc.save(`${currentReport.title.replace(/\s+/g, '_')}.pdf`);
    showNotification('PDF report generated', 'success');
  };

  return (
    <div className="page-wrapper">
      {/* Head */}
      <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.25rem' }}>Financial Reporting</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Generate, review, and export PDF statements or spreadsheet ledgers.</p>
        </div>
      </div>

      {/* Selector Panels Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr', gap: '1.5rem', alignItems: 'flex-start' }}>
        
        {/* Reports Navigation Menu */}
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'bold', padding: '0 0.5rem', marginBottom: '0.5rem' }}>REPORT CATEGORIES</span>
          
          <button 
            className={`tab-btn ${reportType === 'fees' ? 'active' : ''}`}
            onClick={() => setReportType('fees')}
            style={{ textAlign: 'left', width: '100%', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Coins size={16} /> Fee Targets Summary
          </button>
          
          <button 
            className={`tab-btn ${reportType === 'debtors' ? 'active' : ''}`}
            onClick={() => setReportType('debtors')}
            style={{ textAlign: 'left', width: '100%', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <UserX size={16} /> Outstanding Debts
          </button>
          
          <button 
            className={`tab-btn ${reportType === 'cashflow' ? 'active' : ''}`}
            onClick={() => setReportType('cashflow')}
            style={{ textAlign: 'left', width: '100%', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Activity size={16} /> Ledger Cash Flow
          </button>

          <button 
            className={`tab-btn ${reportType === 'payroll' ? 'active' : ''}`}
            onClick={() => setReportType('payroll')}
            style={{ textAlign: 'left', width: '100%', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Wallet size={16} /> Payroll Log
          </button>

          <button 
            className={`tab-btn ${reportType === 'daily' ? 'active' : ''}`}
            onClick={() => setReportType('daily')}
            style={{ textAlign: 'left', width: '100%', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Calendar size={16} /> Daily Cash log
          </button>
        </div>

        {/* Live Preview Display and Actions */}
        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Header parameters */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><FileText size={18} className="gradient-text" /> {currentReport.title}</h3>
            
            {/* Conditional Parameters Selector */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              
              {reportType === 'payroll' && (
                <>
                  <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} style={{ width: 'auto', padding: '0.4rem' }}>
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
                  <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} style={{ width: 'auto', padding: '0.4rem' }}>
                    <option value="2026">2026</option>
                    <option value="2027">2027</option>
                    <option value="2028">2028</option>
                  </select>
                </>
              )}

              {reportType === 'daily' && (
                <input 
                  type="date" 
                  value={selectedDate} 
                  onChange={(e) => setSelectedDate(e.target.value)} 
                  style={{ width: 'auto', padding: '0.4rem' }}
                />
              )}

              {/* Export Buttons */}
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => exportToExcel('csv')} title="Export CSV">
                  CSV
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => exportToExcel('xlsx')} title="Export Excel">
                  Excel
                </button>
                <button className="btn btn-primary btn-sm" onClick={exportToPDF} style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                  <FileDown size={12} /> PDF
                </button>
              </div>

            </div>
          </div>

          {/* Table Preview */}
          <div>
            <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}><Table size={14} /> Live Preview Table</h4>
            <div className="table-container" style={{ margin: 0, maxHeight: '350px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {currentReport.headers.map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {currentReport.rows.length === 0 ? (
                    <tr>
                      <td colSpan={currentReport.headers.length} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                        No records match the current report filters.
                      </td>
                    </tr>
                  ) : (
                    currentReport.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {currentReport.keys.map((k, kIdx) => {
                          const val = row[k];
                          const isCurrency = typeof val === 'number' && k !== 'enrolledCount';
                          return (
                            <td key={kIdx} style={{ 
                              fontWeight: k === 'name' || k === 'planName' || k === 'staffName' || k === 'item' ? 600 : 'normal',
                              color: isCurrency ? (k === 'outstanding' || k === 'balance' || row.type === 'Expense' ? 'var(--color-danger)' : 'var(--color-success)') : 'inherit',
                              textAlign: isCurrency || k === 'enrolledCount' ? 'right' : 'left'
                            }}>
                              {isCurrency ? formatCurrency(val) : val}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
