import type { NavigateTo } from '../../../app/navigation';
import { PanelTitle } from '../../../components/ui/PanelTitle';
import { formatCurrency } from '../../../lib/formatting';
import type { Clinic, ClinicExpense } from '../../../types';

export function DashboardExpenses({ thisMonth, clinicFilter, revenueClinics, onNavigate, expensesThisMonth, expensesThisYear, netThisMonth, monthRevenue, filteredExpenses }: {
  thisMonth: string;
  clinicFilter: string;
  revenueClinics: Clinic[];
  onNavigate: NavigateTo;
  expensesThisMonth: number;
  expensesThisYear: number;
  netThisMonth: number;
  monthRevenue: number;
  filteredExpenses: ClinicExpense[];
}) {
  return (
    <section className="panel dash-expenses-overview">
      <PanelTitle title="Clinic expenses" subtitle={`${thisMonth} · ${clinicFilter === 'all' ? 'All clinics' : revenueClinics[0]?.name ?? 'Selected clinic'}`} />
      <div className="dash-exp-kpi-grid">
        <button type="button" className="dash-exp-kpi exp-kpi-red dash-clickable" title="Open expenses and equipment" onClick={() => onNavigate('expenses')}>
          <span className="dash-exp-kpi-icon">💸</span>
          <div className="dash-exp-kpi-body">
            <span className="dash-exp-kpi-label">This month</span>
            <strong className="dash-exp-kpi-value">{formatCurrency(expensesThisMonth)}</strong>
          </div>
        </button>
        <button type="button" className="dash-exp-kpi exp-kpi-purple dash-clickable" title="Open expenses and equipment" onClick={() => onNavigate('expenses')}>
          <span className="dash-exp-kpi-icon">📊</span>
          <div className="dash-exp-kpi-body">
            <span className="dash-exp-kpi-label">This year</span>
            <strong className="dash-exp-kpi-value">{formatCurrency(expensesThisYear)}</strong>
          </div>
        </button>
        <button type="button" className="dash-exp-kpi exp-kpi-green dash-clickable" title="Open expenses and equipment" onClick={() => onNavigate('expenses')}>
          <span className="dash-exp-kpi-icon">📈</span>
          <div className="dash-exp-kpi-body">
            <span className="dash-exp-kpi-label">Net this month</span>
            <strong className={`dash-exp-kpi-value ${netThisMonth >= 0 ? 'positive' : 'negative'}`}>
              {formatCurrency(netThisMonth)}
            </strong>
            <small className="dash-exp-net-sub">Revenue {formatCurrency(monthRevenue)} − expenses</small>
          </div>
        </button>
        <button type="button" className="dash-exp-kpi exp-kpi-slate dash-clickable" title="Open expenses and equipment" onClick={() => onNavigate('expenses')}>
          <span className="dash-exp-kpi-icon">🗂</span>
          <div className="dash-exp-kpi-body">
            <span className="dash-exp-kpi-label">Records</span>
            <strong className="dash-exp-kpi-value">{filteredExpenses.length}</strong>
          </div>
        </button>
      </div>
    </section>
  );
}
