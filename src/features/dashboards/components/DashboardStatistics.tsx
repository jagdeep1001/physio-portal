import { DollarSign, TrendingUp } from 'lucide-react';
import { PanelTitle } from '../../../components/ui/PanelTitle';
import { formatCurrency } from '../../../lib/formatting';
import type { SessionStatusFilter } from '../../../lib/sessionFilters';
import type { Clinic } from '../../../types';

export function DashboardStatistics({ scheduledSess, showCalendar, estimatedRevenue, completedSess, showSessions, actualRevenue, cancelledSess, noShowSess, thisMonth, clinicRevenue, maxClinicRev }: {
  scheduledSess: number;
  showCalendar: () => void;
  estimatedRevenue: number;
  completedSess: number;
  showSessions: (status: SessionStatusFilter) => void;
  actualRevenue: number;
  cancelledSess: number;
  noShowSess: number;
  thisMonth: string;
  clinicRevenue: { clinic: Clinic; amount: number; count: number; }[];
  maxClinicRev: number;
}) {
  return (
    <section className="dash-stats-row">
      <div className="panel">
        <PanelTitle title="Session status" subtitle="All time breakdown" />
        <div className="stat-numbers">
          <button type="button" className="stat-num-item stat-num-scheduled dash-clickable"
            aria-label={`Open calendar: ${scheduledSess} scheduled sessions`} onClick={showCalendar}>
            <strong>{scheduledSess}</strong>
            <span className="status scheduled">Scheduled</span>
            <div className="stat-revenue-line">
              <TrendingUp size={11} />
              <span>Est. {estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}</span>
            </div>
          </button>
          <button type="button" className="stat-num-item stat-num-completed dash-clickable"
            aria-label={`Show ${completedSess} completed sessions`} onClick={() => showSessions('completed')}>
            <strong>{completedSess}</strong>
            <span className="status completed">Completed</span>
            <div className="stat-revenue-line">
              <DollarSign size={11} />
              <span>{formatCurrency(actualRevenue)} collected</span>
            </div>
          </button>
          <button type="button" className="stat-num-item dash-clickable"
            aria-label={`Show ${cancelledSess} cancelled sessions`} onClick={() => showSessions('cancelled')}>
            <strong>{cancelledSess}</strong>
            <span className="status cancelled">Cancelled</span>
          </button>
          <button type="button" className="stat-num-item dash-clickable"
            aria-label={`Show ${noShowSess} no-show sessions`} onClick={() => showSessions('no_show')}>
            <strong>{noShowSess}</strong>
            <span className="status no_show">No show</span>
          </button>
        </div>
      </div>

      <div className="panel">
        <PanelTitle title="Revenue by clinic" subtitle={`This month · ${thisMonth}`} />
        <div className="horiz-bars">
          {clinicRevenue.map(({ clinic, amount, count }) => (
            <div key={clinic.id} className="horiz-bar-row">
              <span className="horiz-bar-label">{clinic.name}</span>
              <div className="horiz-bar-track">
                <div
                  className="horiz-bar-fill"
                  style={{ width: `${maxClinicRev > 0 ? (amount / maxClinicRev) * 100 : 0}%` }}
                />
              </div>
              <div className="horiz-bar-meta">
                <span className="revenue-badge">{formatCurrency(amount)}</span>
                <small>{count} sess.</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
