import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  UserCheck, 
  CreditCard, 
  Activity,
  AlertTriangle,
  Award
} from 'lucide-react';

export default function Dashboard() {
  // Pull data reactively
  const students = useLiveQuery(() => db.students.toArray()) || [];
  const feeStructures = useLiveQuery(() => db.fee_structures.toArray()) || [];
  const payments = useLiveQuery(() => db.payments.toArray()) || [];
  const staff = useLiveQuery(() => db.staff.toArray()) || [];
  const salaryPayments = useLiveQuery(() => db.salary_payments.toArray()) || [];
  const expenses = useLiveQuery(() => db.expenses.toArray()) || [];
  const incomes = useLiveQuery(() => db.incomes.toArray()) || [];
  const recentLogs = useLiveQuery(() => db.audit_logs.orderBy('id').reverse().limit(5).toArray()) || [];

  // Calculations
  // 1. Expected Fee Revenue = sum of fee structures mapped to each student
  let expectedFeeRevenue = 0;
  students.forEach(student => {
    const fs = feeStructures.find(f => f.id === student.feeStructureId);
    if (fs) {
      const adjustments = student.feeAdjustments || 0;
      expectedFeeRevenue += Math.max(0, fs.totalAmount - adjustments);
    }
  });

  // 2. Fees Collected
  const totalFeesCollected = payments.reduce((acc, curr) => acc + curr.amount, 0);

  // 3. Outstanding Fee Balances
  const outstandingFeeBalances = Math.max(0, expectedFeeRevenue - totalFeesCollected);

  // 4. Other Incomes
  const totalOtherIncome = incomes.reduce((acc, curr) => acc + curr.amount, 0);

  // 5. Total Income = Fees Collected + Other Incomes
  const totalIncome = totalFeesCollected + totalOtherIncome;

  // 6. Direct Expenses
  const totalDirectExpenses = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  // 7. Salary Payments
  const totalSalaryPayments = salaryPayments.reduce((acc, curr) => acc + curr.amount, 0);

  // 8. Total Expenses = Direct Expenses + Salary Payments
  const totalExpenses = totalDirectExpenses + totalSalaryPayments;

  // 9. Net Financial Position
  const netFinancialPosition = totalIncome - totalExpenses;

  // 10. Salary Obligations (Active staff monthly totals)
  const totalSalaryObligations = staff.reduce((acc, curr) => {
    const total = curr.salaryAmount + (curr.allowances || 0) - (curr.deductions || 0);
    return acc + total;
  }, 0);

  // 11. Outstanding Salary Liabilities
  // Define as current month obligations minus actual salary payments done in current month dynamically
  const currentMonth = new Date().toLocaleString('default', { month: 'long' });
  const currentYear = String(new Date().getFullYear());
  const paidThisMonth = salaryPayments
    .filter(p => p.month === currentMonth && p.year === currentYear)
    .reduce((acc, curr) => acc + curr.amount, 0);
  const outstandingSalaryLiabilities = Math.max(0, totalSalaryObligations - paidThisMonth);

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 }).format(value);
  };

  const feeCollectionRate = expectedFeeRevenue > 0 ? (totalFeesCollected / expectedFeeRevenue) * 100 : 0;

  return (
    <div className="page-wrapper">
      {/* Header section */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.15rem' }}>Financial Overview</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Real-time school financial indicators and activities.</p>
      </div>

      {/* Metrics Grid */}
      <div className="metrics-grid">
        {/* Expected Fee Revenue */}
        <div className="glass-panel metric-card metric-primary">
          <div className="metric-info">
            <span className="metric-label">Expected Fees</span>
            <span className="metric-value">{formatCurrency(expectedFeeRevenue)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <DollarSign size={24} />
          </div>
        </div>

        {/* Collected Fees */}
        <div className="glass-panel metric-card metric-success">
          <div className="metric-info">
            <span className="metric-label">Fees Collected</span>
            <span className="metric-value">{formatCurrency(totalFeesCollected)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <CreditCard size={24} />
          </div>
        </div>

        {/* Outstanding Fees */}
        <div className="glass-panel metric-card metric-danger">
          <div className="metric-info">
            <span className="metric-label">Outstanding Fees</span>
            <span className="metric-value">{formatCurrency(outstandingFeeBalances)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <AlertTriangle size={24} />
          </div>
        </div>

        {/* Total Income */}
        <div className="glass-panel metric-card metric-success">
          <div className="metric-info">
            <span className="metric-label">Total Income</span>
            <span className="metric-value">{formatCurrency(totalIncome)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <TrendingUp size={24} />
          </div>
        </div>

        {/* Total Expenses */}
        <div className="glass-panel metric-card metric-danger">
          <div className="metric-info">
            <span className="metric-label">Total Expenses</span>
            <span className="metric-value">{formatCurrency(totalExpenses)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <TrendingDown size={24} />
          </div>
        </div>

        {/* Net Position */}
        <div className={`glass-panel metric-card ${netFinancialPosition >= 0 ? 'metric-success' : 'metric-danger'}`}>
          <div className="metric-info">
            <span className="metric-label">Net Position</span>
            <span className="metric-value">{formatCurrency(netFinancialPosition)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <Award size={24} />
          </div>
        </div>

        {/* Monthly Payroll */}
        <div className="glass-panel metric-card metric-info">
          <div className="metric-info">
            <span className="metric-label">Salary Obligations</span>
            <span className="metric-value">{formatCurrency(totalSalaryObligations)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <UserCheck size={24} />
          </div>
        </div>

        {/* Salary Payments */}
        <div className="glass-panel metric-card metric-success">
          <div className="metric-info">
            <span className="metric-label">Salary Payments</span>
            <span className="metric-value">{formatCurrency(totalSalaryPayments)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <CreditCard size={24} />
          </div>
        </div>

        {/* Salary Liabilities */}
        <div className="glass-panel metric-card metric-warning">
          <div className="metric-info">
            <span className="metric-label">Salary Liabilities</span>
            <span className="metric-value">{formatCurrency(outstandingSalaryLiabilities)}</span>
          </div>
          <div className="metric-icon-wrapper">
            <AlertTriangle size={24} />
          </div>
        </div>
      </div>

      {/* Charts & Activities section */}
      <div className="dashboard-grid">
        {/* Cash Flow and Progress Panel */}
        <div className="glass-panel chart-panel" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Activity size={16} className="gradient-text" /> Cash Flow Structure
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Proportional balance of Income vs Expenses.</p>
          </div>

          {/* SVG Progress Indicators */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Fee collection progress */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                <span>Fee Collection Target</span>
                <span className="gradient-text">{feeCollectionRate.toFixed(1)}% Completed</span>
              </div>
              <div style={{ height: '10px', background: 'var(--border-color)', borderRadius: '5px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${Math.min(100, feeCollectionRate)}%`,
                  background: 'var(--color-success-gradient)',
                  borderRadius: '5px',
                  transition: 'width 0.5s ease-in-out'
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                <span>Collected: {formatCurrency(totalFeesCollected)}</span>
                <span>Expected: {formatCurrency(expectedFeeRevenue)}</span>
              </div>
            </div>

            {/* Income vs Expense comparison SVG chart */}
            <div>
              <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>Overall Cash Balance Summary</h4>
              <div style={{ display: 'flex', gap: '1rem', height: '180px', alignItems: 'flex-end', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', position: 'relative' }}>
                
                {/* Income Bar */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-success)' }}>{formatCurrency(totalIncome)}</span>
                  <div style={{
                    width: '60px',
                    height: `${totalIncome > 0 ? Math.max(10, (totalIncome / (totalIncome + totalExpenses)) * 140) : 0}px`,
                    background: 'var(--color-success-gradient)',
                    borderRadius: '8px 8px 0 0',
                    transition: 'height 0.5s ease'
                  }} />
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>Total Income</span>
                </div>

                {/* Expense Bar */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-danger)' }}>{formatCurrency(totalExpenses)}</span>
                  <div style={{
                    width: '60px',
                    height: `${totalExpenses > 0 ? Math.max(10, (totalExpenses / (totalIncome + totalExpenses)) * 140) : 0}px`,
                    background: 'var(--color-danger-gradient)',
                    borderRadius: '8px 8px 0 0',
                    transition: 'height 0.5s ease'
                  }} />
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>Total Expenses</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Audit Activities */}
        <div className="glass-panel recent-activity-panel">
          <div>
            <h3 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Activity size={16} className="gradient-text" /> Recent Operations
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Latest activity logs recorded for audit.</p>
          </div>

          <div className="activity-list">
            {recentLogs.length === 0 ? (
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', textAlign: 'center', margin: 'auto' }}>No activities recorded yet.</p>
            ) : (
              recentLogs.map(log => {
                const dateStr = new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(log.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' });
                let detailsMsg = '';
                try {
                  const detailsObj = JSON.parse(log.details);
                  detailsMsg = detailsObj.message || '';
                } catch(e) {}
                
                return (
                  <div key={log.id} className="activity-item">
                    <div className="activity-icon">
                      <TrendingUp size={16} className="gradient-text" />
                    </div>
                    <div className="activity-details">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <p className="activity-text">{log.username} : {log.action}</p>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{dateStr}</span>
                      </div>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        {log.entity} #{log.entityId} {detailsMsg && `(${detailsMsg})`}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
