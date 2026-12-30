import { Activity, CalendarDays, DollarSign, TrendingUp, UserCheck, Users } from 'lucide-react';
import { useState } from 'react';
import type { NavigateTo } from '../../app/navigation';
import { MetricCard } from '../../components/ui/MetricCard';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency } from '../../lib/formatting';
import type { SessionStatusFilter } from '../../lib/sessionFilters';
import type { AppData, Profile } from '../../types';
import { DashboardActivity } from './components/DashboardActivity';
import { DashboardCharts } from './components/DashboardCharts';
import { DashboardExpenseCharts } from './components/DashboardExpenseCharts';
import { DashboardExpenses } from './components/DashboardExpenses';
import { DashboardStatistics } from './components/DashboardStatistics';
import { selectDashboard } from './dashboardSelectors';

export function Dashboard({
  data, allData, currentUser, onOpenPatient, onNavigate,
}: {
  data: Pick<AppData, 'clinics' | 'profiles' | 'patients' | 'therapySessions'>;
  allData: AppData;
  currentUser: Profile;
  onOpenPatient: (id: string) => void;
  onNavigate: NavigateTo;
}) {
  const today = todayStr;
  const [clinicFilter, setClinicFilter] = useState(
    currentUser.role === 'admin' ? 'all' : currentUser.clinicId ?? data.clinics[0]?.id ?? 'all'
  );
  const { allSessions, completedSess, scheduledSess, cancelledSess, noShowSess, actualRevenue, estimatedRevenue, activePatients, todayClinic, clinicSessions, totalSessions, completionRate, weeklyVolume, maxWeekly, weeklyRevenue, maxRevenue, thisMonth, revenueClinics, clinicRevenue, maxClinicRev, filteredExpenses, expensesThisMonth, expensesThisYear, monthRevenue, netThisMonth, expensesByCategory, maxExpenseCategory, clinicExpenses, maxClinicExpense, recentExpenses, upcoming, recentPatients, pendingStaff } = selectDashboard({ data, clinicFilter, allData, today });


  // ── KPI numbers ──






  // Actual revenue — money actually recorded in the payment ledger

  // Estimated revenue — scheduled sessions where an expected amount was pre-recorded







  // ── Weekly volume (last 7 days) ──




  // ── Revenue last 7 days ──



  // ── This month revenue per clinic ──





  // ── Clinic expenses (filtered by clinic) ──














  // ── Upcoming list ──


  // ── Recent patients ──



  const scopedClinicId = clinicFilter === 'all' ? undefined : clinicFilter;
  const showSessions = (status: SessionStatusFilter) => onNavigate('sessions', { status, clinicId: scopedClinicId });
  const showCalendar = () => onNavigate('calendar', { clinicId: scopedClinicId });

  return (
    <div className="content-stack">
      {currentUser.role === 'admin' && pendingStaff.length > 0 && (
        <div className="alert-banner">
          <UserCheck size={16} />
          {pendingStaff.length} staff account{pendingStaff.length > 1 ? 's' : ''} awaiting approval — go to Staff to approve
        </div>
      )}

      <section className="panel compact-filter-panel">
        <div className="toolbar">
          <PanelTitle title="Clinic dashboard" subtitle="Clinic sessions only — home visits are tracked separately" />
          <div className="toolbar-right">
            <select
              className="clinic-filter-select"
              value={clinicFilter}
              onChange={(e) => setClinicFilter(e.target.value)}
              disabled={currentUser.role !== 'admin'}
            >
              {currentUser.role === 'admin' && <option value="all">All clinics</option>}
              {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
      </section>

      {/* ── Row 1: KPI cards ── */}
      <section className="metric-grid metric-grid-5">
        <MetricCard icon={Users} label="Active patients" value={activePatients.toString()} accent="teal"
          sub="View patient list"
          onClick={() => onNavigate('patients', { patientScope: scopedClinicId ? undefined : 'clinics', clinicId: scopedClinicId, patientActive: 'active' })} />
        <MetricCard icon={DollarSign} label="Actual revenue" value={formatCurrency(actualRevenue)} accent="green"
          sub="Completed sessions with payment" />
        <MetricCard icon={TrendingUp} label="Estimated revenue" value={estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}
          accent="blue" sub="Scheduled sessions (pre-set)" />
        <MetricCard icon={CalendarDays} label="Clinic sessions today" value={todayClinic.toString()} accent="amber"
          sub="Open calendar" onClick={showCalendar} />
        <MetricCard icon={Activity} label="Completion rate" value={`${completionRate}%`} accent="teal"
          sub="View completed sessions" onClick={() => showSessions('completed')} />
      </section>

      {/* ── Row 2: Charts ── */}
      <DashboardCharts
        weeklyVolume={weeklyVolume}
        maxWeekly={maxWeekly}
        today={today}
        scheduledSess={scheduledSess}
        completedSess={completedSess}
        totalSessions={totalSessions}
        clinicSessions={clinicSessions}
        weeklyRevenue={weeklyRevenue}
        maxRevenue={maxRevenue}
      />

      {/* ── Row 3: Status summary numbers + clinic bars ── */}
      <DashboardStatistics
        scheduledSess={scheduledSess}
        showCalendar={showCalendar}
        estimatedRevenue={estimatedRevenue}
        completedSess={completedSess}
        showSessions={showSessions}
        actualRevenue={actualRevenue}
        cancelledSess={cancelledSess}
        noShowSess={noShowSess}
        thisMonth={thisMonth}
        clinicRevenue={clinicRevenue}
        maxClinicRev={maxClinicRev}
      />

      {/* ── Row 3b: Clinic expenses ── */}
      <DashboardExpenses
        thisMonth={thisMonth}
        clinicFilter={clinicFilter}
        revenueClinics={revenueClinics}
        onNavigate={onNavigate}
        expensesThisMonth={expensesThisMonth}
        expensesThisYear={expensesThisYear}
        netThisMonth={netThisMonth}
        monthRevenue={monthRevenue}
        filteredExpenses={filteredExpenses}
      />

      <DashboardExpenseCharts
        thisMonth={thisMonth}
        expensesByCategory={expensesByCategory}
        maxExpenseCategory={maxExpenseCategory}
        clinicFilter={clinicFilter}
        clinicExpenses={clinicExpenses}
        maxClinicExpense={maxClinicExpense}
      />

      {/* ── Row 4: Upcoming + recent patients ── */}
      <DashboardActivity upcoming={upcoming} data={data} recentPatients={recentPatients} allSessions={allSessions} onOpenPatient={onOpenPatient} recentExpenses={recentExpenses} />
    </div>
  );
}
