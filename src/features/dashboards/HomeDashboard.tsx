import { Activity, Calendar, CalendarDays, Check, DollarSign, TrendingUp, Users } from 'lucide-react';
import { useState } from 'react';
import type { NavigateTo } from '../../app/navigation';
import { EmptyState } from '../../components/ui/EmptyState';
import { MetricCard } from '../../components/ui/MetricCard';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { formatSessionTime, sessionOnDate } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency, formatDate, formatDateTime, nameInitial, statusLabel } from '../../lib/formatting';
import { normalizeMoney } from '../../lib/payments';
import { formatTherapyTypeDisplay } from '../../lib/therapy';
import type { AppData } from '../../types';
import { patientDisplayName } from '../patients/patientSelectors';
import { DonutChart } from './DonutChart';

export function HomeDashboard({
  data, onOpenPatient, onNavigate,
}: {
  data: Pick<AppData, 'patients' | 'therapySessions' | 'clinics' | 'payments'>;
  onOpenPatient: (id: string) => void;
  onNavigate: NavigateTo;
}) {
  const today = todayStr;
  const homeSessions = data.therapySessions.filter((s) => s.sessionType === 'home');
  const homePatientIds = new Set(homeSessions.map((s) => s.patientId));
  const homePatients = data.patients.filter((p) => p.homeVisitDetails || homePatientIds.has(p.id));
  const completed = homeSessions.filter((s) => s.status === 'completed');
  const scheduled = homeSessions.filter((s) => s.status === 'scheduled');
  const todaySessions = homeSessions
    .filter((s) => sessionOnDate(s.scheduledAt, today))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const todayHome = todaySessions.length;
  const [showTodaySessions, setShowTodaySessions] = useState(false);
  const upcoming = scheduled
    .filter((s) => s.scheduledAt >= today)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 6);
  const homePatientSet = new Set(homeSessions.map((s) => s.patientId));
  const revenue = data.payments
    .filter((payment) => homePatientSet.has(payment.patientId))
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const estimatedRevenue = scheduled
    .filter((s) => s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);
  const attentionPatients = homePatients
    .map((patient) => {
      const sessions = homeSessions.filter((s) => s.patientId === patient.id);
      const lastDone = sessions
        .filter((s) => s.status === 'completed')
        .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
      const next = sessions
        .filter((s) => s.status === 'scheduled' && s.scheduledAt >= today)
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
      return { patient, lastDone, next, count: sessions.length };
    })
    .filter((item) => !item.next || !item.lastDone)
    .slice(0, 6);

  const totalHome = homeSessions.length;
  const completionRate = totalHome > 0 ? Math.round((completed.length / totalHome) * 100) : 0;
  const cancelled = homeSessions.filter((s) => s.status === 'cancelled' || s.status === 'no_show').length;

  return (
    <div className="content-stack home-dashboard">
      <section className="metric-grid metric-grid-5">
        <MetricCard icon={Users} label="Home patients" value={homePatients.length.toString()} accent="teal"
          sub="View patient list" onClick={() => onNavigate('patients', { patientScope: 'home-patients' })} />
        <MetricCard
          icon={CalendarDays}
          label="Today"
          value={todayHome.toString()}
          accent="blue"
          sub={showTodaySessions ? 'Showing today sessions' : 'Click to view sessions'}
          onClick={() => setShowTodaySessions((value) => !value)}
        />
        <MetricCard icon={Activity} label="Upcoming" value={upcoming.length.toString()} accent="blue"
          sub="Open calendar" onClick={() => onNavigate('homeVisitCalendar')} />
        <MetricCard icon={Check} label="Completed" value={completed.length.toString()} accent="green"
          sub="View completed visits" onClick={() => onNavigate('homeVisits', { status: 'completed' })} />
        <MetricCard icon={DollarSign} label="Actual revenue" value={formatCurrency(revenue)} accent="green"
          sub="Completed visits with payment" />
      </section>

      {showTodaySessions && (
        <section className="panel home-today-panel">
          <div className="sessions-toolbar">
            <PanelTitle title="Today's home visits" subtitle={formatDate(today)} />
            <button type="button" className="secondary-button" onClick={() => onNavigate('homeVisitCalendar')}>
              <Calendar size={14} /> Open calendar
            </button>
          </div>
          {todaySessions.length === 0 ? (
            <EmptyState message="No home visits scheduled today" />
          ) : (
            <div className="compact-list">
              {todaySessions.map((session) => {
                const patient = data.patients.find((p) => p.id === session.patientId);
                return (
                  <button key={session.id} className="compact-row clickable" onClick={() => patient && onOpenPatient(patient.id)}>
                    <span className="compact-type-dot home" />
                    <div className="compact-info">
                      <strong>{patient ? patientDisplayName(patient) : 'Unknown patient'} {patient?.gender && <span className="patient-gender-chip">{patient.gender}</span>}</strong>
                      <small>{formatSessionTime(session.scheduledAt)} · {formatTherapyTypeDisplay(session.therapyType)}</small>
                    </div>
                    <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="metric-grid metric-grid-2">
        <MetricCard icon={TrendingUp} label="Estimated revenue" value={estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}
          accent="blue" sub="Scheduled visits (pre-set amount)" />
        <MetricCard icon={Activity} label="Completion rate" value={`${completionRate}%`} accent="teal"
          sub={`${completed.length} of ${totalHome} visits done`}
          onClick={() => onNavigate('homeVisits', { status: 'completed' })} />
      </section>

      <section className="dash-charts-row">
        <div className="panel dash-chart-panel">
          <PanelTitle title="Home visit status" subtitle="Scheduled, completed and missed visits" />
          <DonutChart
            segments={[
              { label: 'Scheduled', value: scheduled.length, color: 'var(--blue)' },
              { label: 'Completed', value: completed.length, color: 'var(--green)' },
              { label: 'Missed', value: cancelled, color: 'var(--coral)' },
            ]}
            total={totalHome}
            centerLabel={`${completionRate}%`}
            centerSub="done"
          />
          <div className="donut-legend">
            <button type="button" className="donut-legend-item dash-clickable"
              aria-label={`Open calendar: ${scheduled.length} scheduled home visits`} onClick={() => onNavigate('homeVisitCalendar')}>
              <span className="donut-dot" style={{ background: 'var(--blue)' }} /><span>Scheduled</span><strong>{scheduled.length}</strong>
            </button>
            <button type="button" className="donut-legend-item dash-clickable"
              aria-label={`Show ${completed.length} completed home visits`} onClick={() => onNavigate('homeVisits', { status: 'completed' })}>
              <span className="donut-dot" style={{ background: 'var(--green)' }} /><span>Completed</span><strong>{completed.length}</strong>
            </button>
            <button type="button" className="donut-legend-item dash-clickable"
              aria-label={`Show ${cancelled} missed or cancelled home visits`} onClick={() => onNavigate('homeVisits', { status: 'missed' })}>
              <span className="donut-dot" style={{ background: 'var(--coral)' }} /><span>Missed/cancelled</span><strong>{cancelled}</strong>
            </button>
          </div>
        </div>

        <div className="panel dash-chart-panel">
          <PanelTitle title="Upcoming home visits" subtitle="Next scheduled visits" />
          {upcoming.length === 0 ? (
            <EmptyState message="No upcoming home visits" />
          ) : (
            <div className="compact-list">
              {upcoming.map((session) => {
                const patient = data.patients.find((p) => p.id === session.patientId);
                return (
                  <button key={session.id} className="compact-row clickable" onClick={() => patient && onOpenPatient(patient.id)}>
                    <span className="compact-type-dot home" />
                    <div className="compact-info">
                      <strong>{patient ? patientDisplayName(patient) : 'Unknown patient'} {patient?.gender && <span className="patient-gender-chip">{patient.gender}</span>}</strong>
                      <small>{formatDateTime(session.scheduledAt)} · {formatTherapyTypeDisplay(session.therapyType)}</small>
                    </div>
                    <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel dash-chart-panel">
          <PanelTitle title="Needs attention" subtitle="No next visit or no completed visit yet" />
          {attentionPatients.length === 0 ? (
            <EmptyState message="All home patients have activity" />
          ) : (
            <div className="compact-list">
              {attentionPatients.map(({ patient, lastDone, next, count }) => (
                <button key={patient.id} className="compact-row clickable" onClick={() => onOpenPatient(patient.id)}>
                  <span className="compact-avatar">{nameInitial(patient.name)}</span>
                  <div className="compact-info">
                    <strong>{patientDisplayName(patient)} <span className="patient-gender-chip">{patient.gender}</span></strong>
                    <small>{next ? `Next ${formatDateTime(next.scheduledAt)}` : 'No upcoming visit'} · {lastDone ? `Last ${formatDate(lastDone.scheduledAt)}` : 'No completed visit'}</small>
                  </div>
                  <span className="compact-count">{count} visits</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
