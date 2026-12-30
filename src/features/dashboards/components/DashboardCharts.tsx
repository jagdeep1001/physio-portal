import { PanelTitle } from '../../../components/ui/PanelTitle';
import { formatCurrency } from '../../../lib/formatting';
import { DonutChart } from '../DonutChart';

export function DashboardCharts({ weeklyVolume, maxWeekly, today, scheduledSess, completedSess, totalSessions, clinicSessions, weeklyRevenue, maxRevenue }: {
  weeklyVolume: { label: string; dateStr: string; clinic: number; }[];
  maxWeekly: number;
  today: string;
  scheduledSess: number;
  completedSess: number;
  totalSessions: number;
  clinicSessions: number;
  weeklyRevenue: { dateStr: string; amount: number; }[];
  maxRevenue: number;
}) {
  return (
    <section className="dash-charts-row">

      {/* Weekly volume bar chart */}
      <div className="panel dash-chart-panel">
        <PanelTitle title="Weekly volume" subtitle="Sessions per day — last 7 days" />
        <div className="bar-chart">
          {weeklyVolume.map((day) => {
            const total = day.clinic;
            const clinicPct = maxWeekly > 0 ? (day.clinic / maxWeekly) * 100 : 0;
            const isToday = day.dateStr === today;
            return (
              <div key={day.dateStr} className={`bar-col ${isToday ? 'today' : ''}`}>
                <span className="bar-value">{total > 0 ? total : ''}</span>
                <div className="bar-stack">
                  {clinicPct > 0 && <div className="bar-segment clinic" style={{ height: `${clinicPct}%` }} />}
                </div>
                <span className="bar-label">{day.label}</span>
              </div>
            );
          })}
        </div>
        <div className="chart-legend">
          <span><span className="legend-dot clinic" />Clinic</span>
        </div>
      </div>

      {/* Clinic status donut */}
      <div className="panel dash-chart-panel">
        <PanelTitle title="Clinic session mix" subtitle="Scheduled vs completed" />
        <DonutChart
          segments={[
            { label: 'Scheduled', value: scheduledSess, color: 'var(--blue)' },
            { label: 'Completed', value: completedSess, color: 'var(--green)' },
          ]}
          total={totalSessions}
          centerLabel={totalSessions.toString()}
          centerSub="total"
        />
        <div className="donut-legend">
          <div className="donut-legend-item">
            <span className="donut-dot" style={{ background: 'var(--teal)' }} />
            <span>Total clinic</span>
            <strong>{clinicSessions}</strong>
            <small>{totalSessions > 0 ? Math.round((clinicSessions / totalSessions) * 100) : 0}%</small>
          </div>
          <div className="donut-legend-item">
            <span className="donut-dot" style={{ background: 'var(--green)' }} />
            <span>Completed</span>
            <strong>{completedSess}</strong>
            <small>{totalSessions > 0 ? Math.round((completedSess / totalSessions) * 100) : 0}%</small>
          </div>
        </div>
      </div>

      {/* Revenue sparkline */}
      <div className="panel dash-chart-panel">
        <PanelTitle title="Daily revenue" subtitle="Last 7 days" />
        <div className="sparkline-chart">
          {weeklyRevenue.map((day) => {
            const pct = maxRevenue > 0 ? (day.amount / maxRevenue) * 100 : 0;
            const isToday = day.dateStr === today;
            return (
              <div key={day.dateStr} className={`spark-col ${isToday ? 'today' : ''}`}>
                <span className="spark-value">{day.amount > 0 ? `₹${Math.round(day.amount / 100) > 0 ? (day.amount / 1000).toFixed(1) + 'k' : day.amount}` : ''}</span>
                <div className="spark-bar-wrap">
                  <div className="spark-bar" style={{ height: `${pct}%` }} />
                </div>
                <span className="bar-label">{new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(day.dateStr + 'T12:00'))}</span>
              </div>
            );
          })}
        </div>
        <div className="chart-total-row">
          <span>7-day total</span>
          <strong>{formatCurrency(weeklyRevenue.reduce((s, d) => s + d.amount, 0))}</strong>
        </div>
      </div>
    </section>
  );
}
