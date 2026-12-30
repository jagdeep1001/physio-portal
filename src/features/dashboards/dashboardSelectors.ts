import { formatLocalDateFromDate, sessionInMonth, sessionOnDate } from '../../lib/datetime';
import { normalizeMoney } from '../../lib/payments';
import type { AppData, ExpenseCategory } from '../../types';

export function selectDashboard({ data, clinicFilter, allData, today }: {
  data: Pick<AppData, "clinics" | "profiles" | "patients" | "therapySessions">;
  clinicFilter: string;
  allData: AppData;
  today: string;
}) {
  const allSessions = data.therapySessions
    .filter((s) => s.sessionType === 'clinic')
    .filter((s) => clinicFilter === 'all' || s.clinicId === clinicFilter);

  const dashboardPatients = data.patients
    .filter((p) => p.clinicId !== null)
    .filter((p) => clinicFilter === 'all' || p.clinicId === clinicFilter);

  const completedSess = allSessions.filter((s) => s.status === 'completed').length;

  const scheduledSess = allSessions.filter((s) => s.status === 'scheduled').length;

  const cancelledSess = allSessions.filter((s) => s.status === 'cancelled').length;

  const noShowSess = allSessions.filter((s) => s.status === 'no_show').length;

  const visiblePaymentPatientIds = new Set(allSessions.map((s) => s.patientId));

  const visiblePayments = allData.payments.filter((payment) => visiblePaymentPatientIds.has(payment.patientId));

  const actualRevenue = visiblePayments.reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);

  const estimatedRevenue = allSessions
    .filter((s) => s.status === 'scheduled' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);

  const activePatients = dashboardPatients.filter((p) => p.active).length;

  const todayClinic = allSessions.filter((s) => sessionOnDate(s.scheduledAt, today) && s.sessionType === 'clinic').length;

  const clinicSessions = allSessions.filter((s) => s.sessionType === 'clinic').length;

  const totalSessions = allSessions.length;

  const completionRate = totalSessions > 0 ? Math.round((completedSess / totalSessions) * 100) : 0;

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return formatLocalDateFromDate(d);
  });

  const weeklyVolume = weekDays.map((dateStr) => ({
    label: new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(dateStr + 'T12:00')),
    dateStr,
    clinic: allSessions.filter((s) => sessionOnDate(s.scheduledAt, dateStr) && s.sessionType === 'clinic').length,
  }));

  const maxWeekly = Math.max(...weeklyVolume.map((d) => d.clinic), 1);

  const weeklyRevenue = weekDays.map((dateStr) => ({
    dateStr,
    amount: visiblePayments
      .filter((payment) => sessionOnDate(payment.paidAt, dateStr))
      .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0),
  }));

  const maxRevenue = Math.max(...weeklyRevenue.map((d) => d.amount), 1);

  const thisMonth = today.slice(0, 7);

  const revenueClinics = data.clinics.filter((clinic) => clinicFilter === 'all' || clinic.id === clinicFilter);

  const clinicRevenue = revenueClinics.map((clinic) => {
    const amount = visiblePayments
      .filter((payment) => payment.clinicId === clinic.id && sessionInMonth(payment.paidAt, thisMonth))
      .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
    const count = allSessions.filter((s) => s.clinicId === clinic.id && sessionInMonth(s.scheduledAt, thisMonth)).length;
    return { clinic, amount, count };
  });

  const maxClinicRev = Math.max(...clinicRevenue.map((c) => c.amount), 1);

  const thisYear = today.slice(0, 4);

  const visibleClinicIds = revenueClinics.map((c) => c.id);

  const filteredExpenses = (allData.expenses ?? []).filter((e) =>
    clinicFilter === 'all' ? visibleClinicIds.includes(e.clinicId) : e.clinicId === clinicFilter
  );

  const expensesThisMonth = filteredExpenses
    .filter((e) => e.date.startsWith(thisMonth))
    .reduce((sum, e) => sum + e.amount, 0);

  const expensesThisYear = filteredExpenses
    .filter((e) => e.date.startsWith(thisYear))
    .reduce((sum, e) => sum + e.amount, 0);

  const monthRevenue = visiblePayments
    .filter((payment) => sessionInMonth(payment.paidAt, thisMonth))
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);

  const netThisMonth = monthRevenue - expensesThisMonth;

  const expenseCategories: ExpenseCategory[] = ['Rent', 'Electricity', 'Cleaning', 'Salaries', 'Maintenance', 'Other'];

  const expensesByCategory = expenseCategories
    .map((cat) => ({
      cat,
      total: filteredExpenses
        .filter((e) => e.category === cat && e.date.startsWith(thisMonth))
        .reduce((sum, e) => sum + e.amount, 0),
    }))
    .filter((r) => r.total > 0);

  const maxExpenseCategory = Math.max(...expensesByCategory.map((r) => r.total), 1);

  const clinicExpenses = revenueClinics.map((clinic) => ({
    clinic,
    amount: filteredExpenses
      .filter((e) => e.clinicId === clinic.id && e.date.startsWith(thisMonth))
      .reduce((sum, e) => sum + e.amount, 0),
  }));

  const maxClinicExpense = Math.max(...clinicExpenses.map((c) => c.amount), 1);

  const recentExpenses = [...filteredExpenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const upcoming = allSessions
    .filter((s) => s.status === 'scheduled' && s.scheduledAt >= today)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 5);

  const recentPatients = dashboardPatients.slice(0, 5);

  const pendingStaff = allData.profiles.filter((p) => p.status === 'pending');
  return { allSessions, completedSess, scheduledSess, cancelledSess, noShowSess, actualRevenue, estimatedRevenue, activePatients, todayClinic, clinicSessions, totalSessions, completionRate, weeklyVolume, maxWeekly, weeklyRevenue, maxRevenue, thisMonth, revenueClinics, clinicRevenue, maxClinicRev, filteredExpenses, expensesThisMonth, expensesThisYear, monthRevenue, netThisMonth, expensesByCategory, maxExpenseCategory, clinicExpenses, maxClinicExpense, recentExpenses, upcoming, recentPatients, pendingStaff };
}
