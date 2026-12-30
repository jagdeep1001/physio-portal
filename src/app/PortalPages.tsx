import type { Dispatch, RefObject, SetStateAction } from 'react';
import { AppFooter } from '../components/ui/AppFooter';
import { CalendarView } from '../features/calendar/CalendarView';
import { HomeVisitCalendarView } from '../features/calendar/HomeVisitCalendarView';
import { ClinicsView } from '../features/clinics/ClinicsView';
import type { ClinicDraft } from '../features/clinics/types';
import { Dashboard } from '../features/dashboards/Dashboard';
import { HomeDashboard } from '../features/dashboards/HomeDashboard';
import { ExpensesView } from '../features/expenses/ExpensesView';
import { PatientDetailView } from '../features/patients/PatientDetailView';
import { PatientEntryView } from '../features/patients/PatientEntryView';
import { PatientsView } from '../features/patients/PatientsView';
import type { HomeVisitSync, PatientDraft, SavePatient } from '../features/patients/types';
import { RemindersView } from '../features/reminders/RemindersView';
import { ScheduleNewPage } from '../features/scheduling/ScheduleNewPage';
import { HomeVisitsView } from '../features/sessions/HomeVisitsView';
import { SessionsView } from '../features/sessions/SessionsView';
import type { CompletionResult, PaymentChanges } from '../features/sessions/types';
import { StaffAttendanceView } from '../features/staff/StaffAttendanceView';
import { StaffView } from '../features/staff/StaffView';
import type { CompletionPayment } from '../lib/payments';
import type { AppData, AttendanceSlot, Clinic, ClinicExpense, Equipment, Patient, PaymentRecord, Profile, ReminderSettings, SessionStatus, SessionType, StaffAttendanceRecord, TherapySession } from '../types';
import type { NavigateTo, NavIntent, SchedulePreset } from './navigation';
import { type Page, pageTitle } from './navigation';

export function PortalPages({ mainRef, page, currentUser, systemNotice, scoped, data, goToPatientDetail, navigateTo, intentFor, setPage, defaultClinicId, savePatient, selectedPatientId, deletePatient, syncHomeVisitLog, updateSession, recordPayment, updatePayment, deletePayment, deleteSession, goToScheduleForPatient, completeSession, bulkUpdateSessions, bulkDeleteSessions, changeSessionStatus, setSchedulePreset, goToScheduleFromSession, addSession, schedulePreset, addSessions, saveClinic, toggleClinic, deleteClinic, updateProfile, addProfile, deleteProfile, setStaffAttendance, addExpense, updateExpense, deleteExpense, addEquipment, updateEquipment, deleteEquipment, saveReminderSettings, resetClinicReminderOverride }: {
  mainRef: RefObject<HTMLElement>;
  page: Page;
  currentUser: Profile;
  systemNotice: string;
  scoped: { clinics: Clinic[]; profiles: Profile[]; patients: Patient[]; therapySessions: TherapySession[]; payments: PaymentRecord[]; expenses: ClinicExpense[]; equipment: Equipment[]; reminderSettings: ReminderSettings[]; staffAttendance: StaffAttendanceRecord[]; };
  data: AppData;
  goToPatientDetail: (patientId: string) => void;
  navigateTo: NavigateTo;
  intentFor: (target: Page) => NavIntent | undefined;
  setPage: Dispatch<SetStateAction<Page>>;
  defaultClinicId: string;
  savePatient: SavePatient;
  selectedPatientId: string;
  deletePatient: (patientId: string) => Promise<void>;
  syncHomeVisitLog: (patientId: string, updatedPatient: PatientDraft, requestedSync: HomeVisitSync) => Promise<void>;
  updateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment | undefined) => Promise<void>;
  recordPayment: (payment: Omit<PaymentRecord, "id" | "createdAt" | "allocations">) => Promise<void>;
  updatePayment: (paymentId: string, changes: PaymentChanges) => Promise<void>;
  deletePayment: (paymentId: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  goToScheduleForPatient: (patientId: string, sessionType: SessionType) => void;
  completeSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  bulkUpdateSessions: (items: { sessionId: string; updates: Partial<TherapySession>; }[], receivePayment?: boolean) => Promise<void>;
  bulkDeleteSessions: (sessionIds: string[]) => Promise<void>;
  changeSessionStatus: (sessionId: string, status: SessionStatus) => void;
  setSchedulePreset: Dispatch<SetStateAction<SchedulePreset>>;
  goToScheduleFromSession: (session: TherapySession) => void;
  addSession: (session: Omit<TherapySession, "id">) => Promise<void>;
  schedulePreset: SchedulePreset;
  addSessions: (sessions: Omit<TherapySession, "id">[]) => Promise<boolean>;
  saveClinic: (clinic: ClinicDraft, editingId: string | null) => Promise<void>;
  toggleClinic: (clinicId: string) => Promise<void>;
  deleteClinic: (clinicId: string) => Promise<void>;
  updateProfile: (profile: Profile) => Promise<void>;
  addProfile: (profile: Omit<Profile, "id"> & { password: string; }) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
  setStaffAttendance: (staff: Profile, date: string, slot: AttendanceSlot, absent: boolean, notes: string) => Promise<void>;
  addExpense: (expense: Omit<ClinicExpense, "id">) => Promise<void>;
  updateExpense: (expense: ClinicExpense) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  addEquipment: (item: Omit<Equipment, "id">) => Promise<void>;
  updateEquipment: (item: Equipment) => Promise<void>;
  deleteEquipment: (id: string) => Promise<void>;
  saveReminderSettings: (settings: ReminderSettings) => Promise<void>;
  resetClinicReminderOverride: (clinicId: string) => Promise<void>;
}) {
  return (
    <main className="main" ref={mainRef}>
      <header className="topbar">
        <div>
          {page !== 'homeVisitCalendar' && page !== 'homeDashboard' && (
            <p className="eyebrow">{currentUser.role === 'admin' ? 'Global admin view' : 'Clinic staff view'}</p>
          )}
          <h1>{pageTitle(page)}</h1>
        </div>
        {/* <div className="topbar-actions">
            <span className="connection-pill">
              <ShieldCheck size={16} />
              {isSupabaseConfigured ? 'Supabase ready' : 'Demo mode'}
            </span>
          </div> */}
      </header>

      {systemNotice && <div className="system-notice">{systemNotice}</div>}

      {page === 'dashboard' && currentUser.role === 'admin' && (
        <Dashboard
          data={scoped}
          allData={data}
          currentUser={currentUser}
          onOpenPatient={goToPatientDetail}
          onNavigate={navigateTo}
        />
      )}
      {page === 'homeDashboard' && currentUser.role === 'admin' && (
        <HomeDashboard
          data={scoped}
          onOpenPatient={goToPatientDetail}
          onNavigate={navigateTo}
        />
      )}
      {page === 'patients' && (
        <PatientsView
          data={scoped}
          allClinics={data.clinics}
          profiles={data.profiles}
          intent={intentFor('patients')}
          onGoToAddPatient={() => setPage('patientEntry')}
          onOpenPatient={goToPatientDetail}
        />
      )}
      {page === 'patientEntry' && (
        <PatientEntryView
          patients={scoped.patients}
          clinics={currentUser.role === 'admin' ? data.clinics.filter((c) => c.active) : scoped.clinics}
          staff={data.profiles}
          currentUser={currentUser}
          defaultClinicId={defaultClinicId}
          onSavePatient={savePatient}
          onOpenPatient={goToPatientDetail}
          onBack={() => setPage('patients')}
        />
      )}
      {page === 'patientDetail' && (
        <PatientDetailView
          data={scoped}
          allClinics={data.clinics}
          staff={data.profiles}
          currentUser={currentUser}
          defaultClinicId={defaultClinicId}
          patientId={selectedPatientId}
          onSavePatient={savePatient}
          onDeletePatient={deletePatient}
          onSyncHomeVisitLog={syncHomeVisitLog}
          onUpdateSession={updateSession}
          onRecordPayment={recordPayment}
          onUpdatePayment={updatePayment}
          onDeletePayment={deletePayment}
          onDeleteSession={deleteSession}
          onBack={() => setPage('patients')}
          onGoToAddPatient={() => setPage('patientEntry')}
          onScheduleSession={goToScheduleForPatient}
        />
      )}
      {page === 'sessions' && (
        <SessionsView
          data={scoped}
          allClinics={data.clinics}
          profiles={scoped.profiles}
          intent={intentFor('sessions')}
          onOpenPatient={goToPatientDetail}
          onUpdateSession={updateSession}
          onCompleteSession={completeSession}
          onBulkUpdateSessions={bulkUpdateSessions}
          onBulkDeleteSessions={bulkDeleteSessions}
          onChangeStatus={changeSessionStatus}
          onDeleteSession={deleteSession}
          onScheduleNew={() => { setSchedulePreset({}); setPage('scheduleNew'); }}
          onScheduleFromSession={goToScheduleFromSession}
          onRecordSession={addSession}
        />
      )}
      {page === 'homeVisits' && (
        <HomeVisitsView
          data={scoped}
          staff={data.profiles}
          currentUser={currentUser}
          preset={schedulePreset}
          intent={intentFor('homeVisits')}
          onAddSessions={addSessions}
          onUpdateSession={updateSession}
          onCompleteSession={completeSession}
          onBulkUpdateSessions={bulkUpdateSessions}
          onBulkDeleteSessions={bulkDeleteSessions}
          onChangeStatus={changeSessionStatus}
          onDeleteSession={deleteSession}
          onOpenPatient={goToPatientDetail}
          onClearPreset={() => setSchedulePreset({})}
          onScheduleMixed={(patientId) => {
            setSchedulePreset({ patientId, sessionType: 'home' });
            setPage('scheduleNew');
          }}
        />
      )}
      {page === 'homeVisitCalendar' && currentUser.role === 'admin' && (
        <HomeVisitCalendarView
          data={scoped}
          staff={data.profiles}
          onOpenPatient={goToPatientDetail}
          onCompleteSession={completeSession}
          onUpdateSession={updateSession}
          onChangeStatus={changeSessionStatus}
          onDeleteSession={deleteSession}
        />
      )}
      {page === 'scheduleNew' && (
        <ScheduleNewPage
          data={scoped}
          staff={data.profiles}
          currentUser={currentUser}
          preset={schedulePreset}
          onAddSessions={addSessions}
          onBack={() => setPage('sessions')}
          onClearPreset={() => setSchedulePreset({})}
        />
      )}
      {page === 'calendar' && (
        <CalendarView
          data={scoped}
          allClinics={data.clinics}
          currentUser={currentUser}
          intent={intentFor('calendar')}
          onOpenPatient={goToPatientDetail}
          onAddSession={addSession}
          onUpdateSession={updateSession}
          onDeleteSession={deleteSession}
        />
      )}
      {page === 'clinics' && currentUser.role === 'admin' && (
        <ClinicsView
          clinics={data.clinics}
          profiles={data.profiles}
          onSaveClinic={saveClinic}
          onToggleClinic={toggleClinic}
          onDeleteClinic={deleteClinic}
          onUpdateProfile={updateProfile}
        />
      )}
      {page === 'staff' && currentUser.role === 'admin' && (
        <StaffView
          profiles={data.profiles}
          clinics={data.clinics}
          onUpdateProfile={updateProfile}
          onAddProfile={addProfile}
          onDeleteProfile={deleteProfile}
        />
      )}
      {page === 'staffAttendance' && currentUser.role === 'admin' && (
        <StaffAttendanceView
          profiles={data.profiles}
          clinics={data.clinics}
          attendance={data.staffAttendance ?? []}
          onSetAttendance={setStaffAttendance}
        />
      )}
      {page === 'expenses' && currentUser.role === 'admin' && (
        <ExpensesView
          clinics={data.clinics}
          expenses={data.expenses ?? []}
          equipment={data.equipment ?? []}
          onAddExpense={addExpense}
          onUpdateExpense={updateExpense}
          onDeleteExpense={deleteExpense}
          onAddEquipment={addEquipment}
          onUpdateEquipment={updateEquipment}
          onDeleteEquipment={deleteEquipment}
        />
      )}
      {page === 'reminders' && currentUser.role === 'admin' && (
        <RemindersView
          clinics={data.clinics}
          reminderSettings={data.reminderSettings ?? []}
          onSaveSettings={saveReminderSettings}
          onResetClinicOverride={resetClinicReminderOverride}
        />
      )}
      <AppFooter />
    </main>
  );
}
