import type { SessionStatusFilter } from '../lib/sessionFilters';
import type { SessionType } from '../types';

export type Page =
  | 'dashboard'
  | 'homeDashboard'
  | 'patients'
  | 'patientEntry'
  | 'patientDetail'
  | 'sessions'
  | 'scheduleNew'
  | 'homeVisits'
  | 'homeVisitCalendar'
  | 'calendar'
  | 'clinics'
  | 'staff'
  | 'staffAttendance'
  | 'expenses'
  | 'reminders';

export type SchedulePreset = { patientId?: string; sessionType?: SessionType; templateSessionId?: string };

export type PatientScope = 'clinics' | 'home-patients';

export type NavIntent = {
  page: Page;
  status?: SessionStatusFilter;
  clinicId?: string;
  patientScope?: PatientScope;
  patientActive?: 'active' | 'inactive';
};

export type NavigateTo = (page: Page, intent?: Omit<NavIntent, 'page'>) => void;

export function pageTitle(page: Page) {
  const titles: Record<Page, string> = {
    dashboard: 'Dashboard',
    homeDashboard: 'Home Dashboard',
    patients: 'Patient records',
    patientEntry: 'Add patient',
    patientDetail: 'Patient details',
    sessions: 'Sessions',
    scheduleNew: 'Schedule sessions',
    homeVisits: 'Home Visits',
    homeVisitCalendar: 'Home Visit Calendar',
    calendar: 'Clinic calendar',
    clinics: 'Clinics',
    staff: 'Staff access',
    staffAttendance: 'Staff Attendance',
    expenses: 'Expenses & Equipment',
    reminders: 'WhatsApp reminders',
  };
  return titles[page];
}
