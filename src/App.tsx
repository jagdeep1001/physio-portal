import { navigationItems } from './app/navigationItems';
import { PortalPages } from './app/PortalPages';
import { Sidebar } from './app/Sidebar';
import { usePortalData } from './app/usePortalData';
import { usePortalNavigation } from './app/usePortalNavigation';
import { usePortalScope } from './app/usePortalScope';
import { useRoleGuard } from './app/useRoleGuard';
import { portalRemote } from './data/persistence/remotePortal';
import { AuthScreen } from './features/auth/AuthScreen';
import { useAuthSession } from './features/auth/useAuthSession';
import { useClinicActions } from './features/clinics/useClinicActions';
import { isLowStockEquipment, normalizeEquipment } from './features/equipment/equipment';
import { useEquipmentActions } from './features/equipment/useEquipmentActions';
import { useExpenseActions } from './features/expenses/useExpenseActions';
import { usePatientActions } from './features/patients/usePatientActions';
import { useReminderActions } from './features/reminders/useReminderActions';
import { usePaymentActions } from './features/sessions/usePaymentActions';
import { useSessionActions } from './features/sessions/useSessionActions';
import { useAttendanceActions } from './features/staff/useAttendanceActions';
import { useStaffActions } from './features/staff/useStaffActions';

export function App() {
  const store = usePortalData();
  const navigation = usePortalNavigation();
  const auth = useAuthSession({ ...store, setPage: navigation.setPage, repository: portalRemote?.auth ?? null });
  useRoleGuard({ currentUser: auth.currentUser, page: navigation.page, setPage: navigation.setPage });
  const scope = usePortalScope({ currentUser: auth.currentUser, data: store.data });
  const actionContext = { ...store, refreshRemoteData: auth.refreshRemoteData };
  const payments = usePaymentActions({ ...actionContext, repository: portalRemote?.payments ?? null });
  const sessions = useSessionActions({
    ...actionContext, repository: portalRemote?.sessions ?? null, savePatientPayments: payments.savePatientPayments,
  });
  const patients = usePatientActions({
    ...actionContext, ...scope, ...navigation, repository: portalRemote,
    currentUser: auth.currentUser, savePatientPayments: payments.savePatientPayments,
  });
  const clinics = useClinicActions({ ...actionContext, repository: portalRemote?.clinics ?? null });
  const staff = useStaffActions({ ...actionContext, repository: portalRemote?.staff ?? null });
  const attendance = useAttendanceActions({
    ...actionContext, currentUser: auth.currentUser, repository: portalRemote?.attendance ?? null,
  });
  const expenses = useExpenseActions({ ...actionContext, repository: portalRemote?.expenses ?? null });
  const equipment = useEquipmentActions({ ...actionContext, repository: portalRemote?.equipment ?? null });
  const reminders = useReminderActions({ ...actionContext, repository: portalRemote?.reminders ?? null });

  if (auth.sessionLoading) {
    return (
      <div className="session-loading">
        <div className="session-loading-inner">
          <div className="session-spinner" />
          <p>Restoring session…</p>
        </div>
      </div>
    );
  }
  if (!auth.currentUser) {
    return (
      <AuthScreen
        mode={auth.authMode} setMode={auth.setAuthMode}
        clinics={store.data.clinics.filter((clinic) => clinic.active)}
        error={auth.authError} onLogin={auth.handleLogin} onSignup={auth.handleSignup}
      />
    );
  }
  const lowStockEquipmentCount = (store.data.equipment ?? []).map(normalizeEquipment).filter(isLowStockEquipment).length;
  return (
    <div className="app-shell">
      <Sidebar
        {...navigation} navItems={navigationItems} currentUser={auth.currentUser}
        clinics={store.data.clinics} signOut={auth.signOut} lowStockEquipmentCount={lowStockEquipmentCount}
      />
      <PortalPages
        {...navigation} {...scope} {...patients} {...payments} {...sessions} {...clinics}
        {...staff} {...attendance} {...expenses} {...equipment} {...reminders}
        data={store.data} currentUser={auth.currentUser} systemNotice={store.systemNotice}
      />
    </div>
  );
}
