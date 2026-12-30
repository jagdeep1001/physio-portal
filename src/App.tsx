import {
  Activity,
  Bell,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Minus,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  TrendingUp,
  Upload,
  User,
  UserCheck,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { demoPasswords, initialData } from './data/mockData';
import {
  deleteClinicExpenseRecord,
  deleteEquipmentRecord,
  deleteReminderSettingsRecord,
  deleteStaffAttendanceRecord,
  insertClinicExpense,
  insertEquipmentRecord,
  isSupabaseConfigured,
  loadRemoteData,
  loginWithProfiles,
  saveReminderSettingsRecord,
  supabase,
  toPatientRow,
  toPaymentRow,
  toProfileRow,
  toTherapySessionRow,
  updateClinicExpenseRecord,
  updateEquipmentRecord,
  upsertStaffAttendanceRecord,
} from './lib/supabase';
import {
  ACCEPTED_REPORT_TYPES,
  deletePatientReports,
  isR2Configured,
  isStoredReportKey,
  openStoredReport,
  uploadPatientReport,
} from './lib/r2';
import { InvoiceModal } from './components/InvoiceModal';
import { TimeInput } from './components/TimeInput';
import type { InvoiceMode } from './lib/invoice';
import { capitalizeName } from './lib/names';
import { ageFromDateOfBirth, formatPatientAge as patientAgeValue } from './lib/age';
import { findPatientDuplicates, SALUTATION_PATTERN, splitSalutation } from './lib/patientDuplicates';
import type { PatientDuplicateMatch } from './lib/patientDuplicates';
import { formatTherapyTypeDisplay, groupedTherapyTypes, inferredTherapyLevel, splitTherapyTypes, THERAPY_GROUPS, THERAPY_SEPARATOR } from './lib/therapy';
import { combinedSessionUpdates, combinedTherapyTotal, combinedTherapyType, completedTherapyTotal, parseCombinedTherapies } from './lib/combinedSessions';
import { comparePatientsByLatestSession, latestSessionAddedByPatient } from './lib/sessionOrdering';
import { applySessionLocations, sessionLocationFields, sessionLocationValue } from './lib/sessionLocations';
import { paginateItems } from './lib/pagination';
import { matchesSessionStatus } from './lib/sessionFilters';
import type { SessionStatusFilter } from './lib/sessionFilters';
import {
  allocatePatientCredit,
  allocatedTotal,
  buildLegacyPayments,
  completionPayment,
  normalizeMoney,
  patientCredit,
  patientDue,
  paidForSession,
  PAYMENT_METHODS,
  paymentStatusLabel,
  sessionBalance,
  sessionFee,
  sessionPaymentStatus,
  settleSessionPayments,
  withLegacyPayments,
} from './lib/payments';
import type { CompletionPayment } from './lib/payments';
import {
  buildLocalDateTime,
  CLINIC_VISIT_SLOTS,
  formatLocalDateFromDate,
  formatLocalDateTimeFromDate,
  formatSessionDateTime,
  formatSessionTime,
  genVisitSlots,
  formatVisitSlotLabel,
  HOME_VISIT_SLOTS,
  isHomeVisitSlot,
  isSchedulableDate,
  localDateTimeInputValue,
  localTodayStr,
  MAX_SCHEDULE_DATE,
  MIN_SCHEDULE_DATE,
  nowWallClockTimestamp,
  parseAppDate,
  parseScheduledAt,
  sessionDateKey,
  sessionInMonth,
  sessionOnDate,
  sessionTimeKey,
  snapToHomeVisitSlot,
  toDateTimeLocalInput,
  toDbScheduledAt,
  withLocalTime,
} from './lib/datetime';
import type {
  AppData,
  AttendanceSlot,
  Clinic,
  ClinicExpense,
  CombinedTherapies,
  Equipment,
  EquipmentCategory,
  EquipmentCondition,
  ExpenseCategory,
  ExpenseRecurrence,
  HomeVisitDetails,
  HomeSessionRecord,
  Patient,
  PatientReport,
  PaymentMethod,
  PaymentRecord,
  Profile,
  ReminderSettings,
  Role,
  Salutation,
  SessionStatus,
  SessionType,
  SignupForm,
  StaffStatus,
  StaffAttendanceRecord,
  TherapyLevel,
  TherapySession,
} from './types';

type Page =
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

type PatientDraft = Omit<Patient, 'id' | 'active'>;
type PatientSaveResult =
  | { status: 'saved' }
  | { status: 'duplicate'; matches: PatientDuplicateMatch[] }
  | { status: 'error'; message: string };
type SavePatient = (patient: PatientDraft, editingId: string | null, newPatientId?: string) => Promise<PatientSaveResult>;
type SchedulePreset = { patientId?: string; sessionType?: SessionType; templateSessionId?: string };
type PatientScope = 'clinics' | 'home-patients';
type NavIntent = {
  page: Page;
  status?: SessionStatusFilter;
  clinicId?: string;
  patientScope?: PatientScope;
  patientActive?: 'active' | 'inactive';
};
type NavigateTo = (page: Page, intent?: Omit<NavIntent, 'page'>) => void;
type ClinicDraft = Omit<Clinic, 'id' | 'active'>;

const storageKey = 'physio-care-demo-data';
const todayStr = localTodayStr();
const CASE_OPTIONS = [
  'Post-operative rehab',
  'Sports injury',
  'Neurological rehab',
  'Chronic pain',
  'Geriatric mobility',
  'Pediatric physiotherapy',
  'Posture correction',
  'Home care',
];
const SALUTATION_OPTIONS: Salutation[] = ['', 'Mr', 'Mrs', 'Ms', 'Master', 'Dr'];
const REFERRAL_SOURCE_OPTIONS = ['Dr. Naveen Sahu', 'Dr. G.S. Goyal', 'Dr. Saheb Jangra'];
const CUSTOM_REFERRAL_SOURCE = '__custom_referral__';

const emptyHomeVisitDetails = (): HomeVisitDetails => ({
  caregiverName: '',
  caregiverRelation: '',
  caregiverPhone: '',
  condition: '',
  homeVisitStartDate: '',
  dischargeDate: '',
  homeSessionLog: [],
  homeSessionNotes: {},
});

const emptyPatient = (clinicId: string | null): PatientDraft => ({
  clinicId,
  salutation: '',
  primaryDoctorId: '',
  createdByStaffId: '',
  name: '',
  phone: '',
  dateOfBirth: '',
  age: '',
  ageMonths: '',
  occupation: '',
  gender: 'Female',
  address: '',
  signs: '',
  symptoms: '',
  patientHistory: '',
  caseType: '',
  condition: '',
  diagnosis: '',
  referralSource: '',
  emergencyContact: '',
  notes: '',
  complications: '',
  surgeries: '',
  reports: [],
  homeVisitDetails: undefined,
});

const emptyClinic: ClinicDraft = { name: '', address: '', phone: '' };

function loadInitialData(): AppData {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return initialData;
  try {
    const parsed = JSON.parse(saved) as AppData & { visits?: unknown[] };
    // strip legacy visits if present, patch missing fields
    const { visits: _v, ...rest } = parsed as typeof parsed & { visits?: unknown[] };
    void _v;
    const therapySessions = (rest.therapySessions ?? []).map((s) => ({
      ...s,
      sessionType: (s as TherapySession).sessionType ?? ('clinic' as SessionType),
      therapyLevel: (s as TherapySession).therapyLevel ?? ('basic' as TherapyLevel),
      treatmentNotes: (s as TherapySession).treatmentNotes ?? '',
      amountCollected: (s as TherapySession).amountCollected ?? null,
    }));
    return {
      ...rest,
      patients: (rest.patients ?? []).map((p) => {
        const hvd = (p as Patient).homeVisitDetails;
        const nameParts = splitSalutation((p as Patient).name, (p as Patient).salutation);
        return {
          ...p,
          salutation: nameParts.salutation,
          name: nameParts.name,
          primaryDoctorId: (p as Patient).primaryDoctorId ?? therapySessions.find((s) => s.patientId === (p as Patient).id)?.assignedStaffId ?? '',
          createdByStaffId: (p as Patient).createdByStaffId ?? '',
          createdAt: (p as Patient).createdAt ?? '',
          age: (p as Patient).age ?? '',
          ageMonths: p.ageMonths ?? '',
          occupation: (p as Patient).occupation ?? '',
          reports: (p as Patient).reports ?? [],
          signs:         (p as Patient).signs         ?? '',
          symptoms:      (p as Patient).symptoms      ?? '',
          patientHistory: (p as Patient).patientHistory ?? '',
          caseType:      patientCaseCondition(p as Patient) || (hvd?.condition ?? ''),
          condition:     '',
          complications: (p as Patient).complications ?? '',
          surgeries:     (p as Patient).surgeries     ?? '',
          homeVisitDetails: hvd
            ? { ...hvd, caregiverPhone: hvd.caregiverPhone ?? '', homeVisitStartDate: hvd.homeVisitStartDate ?? '', homeSessionLog: hvd.homeSessionLog ?? [], homeSessionNotes: hvd.homeSessionNotes ?? {} }
            : undefined,
        };
      }),
      therapySessions,
      payments: withLegacyPayments(therapySessions, (rest.payments ?? []) as PaymentRecord[]),
      expenses:  (rest.expenses  ?? []) as ClinicExpense[],
      equipment: ((rest.equipment ?? []) as Equipment[]).map(normalizeEquipment),
      reminderSettings: (rest.reminderSettings ?? initialData.reminderSettings) as ReminderSettings[],
      staffAttendance: (rest.staffAttendance ?? []) as StaffAttendanceRecord[],
    };
  } catch {
    return initialData;
  }
}

function saveData(data: AppData) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function normalizeEquipment(item: Equipment): Equipment {
  const legacyCost = item.purchaseCost ?? null;
  const rawQuantity = Number(item.quantity ?? 1);
  const rawMinimumQuantity = Number(item.minimumQuantity ?? 0);
  const rawUnitPrice = item.unitPrice ?? legacyCost;
  const quantity = Number.isFinite(rawQuantity) && rawQuantity >= 0 ? rawQuantity : 1;
  const unitPrice = rawUnitPrice != null && Number.isFinite(Number(rawUnitPrice)) ? Number(rawUnitPrice) : null;
  return {
    ...item,
    purchaseCost: item.purchaseCost ?? (unitPrice != null ? quantity * unitPrice : null),
    quantity,
    unitPrice,
    minimumQuantity: Number.isFinite(rawMinimumQuantity) && rawMinimumQuantity >= 0 ? rawMinimumQuantity : 0,
    details: item.details ?? '',
    serialNumber: item.serialNumber ?? '',
    notes: item.notes ?? '',
  };
}

function normalizeEquipmentInput(item: Omit<Equipment, 'id'>): Omit<Equipment, 'id'> {
  const normalized = normalizeEquipment({ ...item, id: '__draft__' });
  const totalValue = equipmentTotalValue(normalized);
  const { id: _id, ...rest } = normalized;
  void _id;
  return {
    ...rest,
    purchaseCost: totalValue > 0 ? totalValue : null,
  };
}

function equipmentTotalValue(item: Pick<Equipment, 'quantity' | 'unitPrice' | 'purchaseCost'>) {
  const quantity = Number(item.quantity ?? 1);
  const unitPrice = item.unitPrice ?? item.purchaseCost ?? 0;
  return Math.max(0, Number.isFinite(quantity) ? quantity : 1) * Math.max(0, Number(unitPrice) || 0);
}

function isLowStockEquipment(item: Equipment) {
  return (item.minimumQuantity ?? 0) > 0 && (item.quantity ?? 0) <= item.minimumQuantity;
}

function createDbId() {
  return crypto.randomUUID();
}

function formatDateTime(value: string) {
  return formatSessionDateTime(value);
}

function formatDate(value: string) {
  if (!value) return '';
  const d = parseAppDate(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

// created_at is a real UTC timestamp, so convert it to local time rather than reading it as wall-clock.
function patientAddedOn(createdAt: string | undefined) {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

function nameInitial(name: string | undefined | null) {
  const cleaned = (name ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(SALUTATION_PATTERN, '')
    .trim();
  return (cleaned.match(/[A-Za-z0-9]/)?.[0] ?? '?').toUpperCase();
}

function patientDisplayName(patient: Pick<Patient, 'name'> & Partial<Pick<Patient, 'salutation'>>) {
  const split = splitSalutation(patient.name, patient.salutation);
  return [split.salutation, split.name].filter(Boolean).join('. ') || patient.name;
}

function patientCaseCondition(patient: Pick<Patient, 'caseType' | 'condition'> | Pick<PatientDraft, 'caseType' | 'condition'>) {
  const caseType = patient.caseType?.trim() ?? '';
  const condition = patient.condition?.trim() ?? '';
  if (caseType && condition && caseType !== condition) return `${caseType} / ${condition}`;
  return caseType || condition;
}

function profileDisplayName(profiles: Profile[], id: string | undefined | null) {
  if (!id) return '';
  return profiles.find((profile) => profile.id === id)?.name ?? '';
}

function patientDoctorName(patient: Patient | undefined | null, profiles: Profile[]) {
  return profileDisplayName(profiles, patient?.primaryDoctorId);
}

function sessionDoctorName(session: TherapySession | undefined | null, patient: Patient | undefined | null, profiles: Profile[]) {
  return profileDisplayName(profiles, session?.assignedStaffId) || patientDoctorName(patient, profiles);
}

function statusLabel(status: SessionStatus) {
  return status === 'no_show' ? 'No show' : status[0].toUpperCase() + status.slice(1);
}

function formatCurrency(amount: number | null) {
  if (amount === null || amount === undefined) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    amount
  );
}

// ─── App Root ────────────────────────────────────────────────────────────────

const SESSION_USER_KEY      = 'physio_session_user_id';
const SESSION_TIMEOUT_MINS  = 30;   // auto-logout after 30 min of inactivity

export function App() {
  const [data, setData] = useState<AppData>(() => loadInitialData());
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [schedulePreset, setSchedulePreset] = useState<SchedulePreset>({});
  const [navIntent, setNavIntent] = useState<NavIntent | null>(null);
  // Dashboard filters only apply to the page they were opened for.
  useEffect(() => {
    if (navIntent && navIntent.page !== page) setNavIntent(null);
  }, [navIntent, page]);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authError, setAuthError] = useState('');
  const [systemNotice, setSystemNotice] = useState('');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page, selectedPatientId]);

  // Persist user ID to localStorage so the session survives a page refresh
  const signIn = (user: Profile) => {
    localStorage.setItem(SESSION_USER_KEY, user.id);
    setCurrentUser(user);
  };

  const signOut = () => {
    localStorage.removeItem(SESSION_USER_KEY);
    setCurrentUser(null);
  };

  const refreshRemoteData = async (userId?: string) => {
    if (!supabase) return null;
    const remote = await loadRemoteData();
    const normalizedRemote = { ...remote, equipment: remote.equipment.map(normalizeEquipment) };
    setData(normalizedRemote);
    const targetUserId = userId ?? currentUser?.id ?? localStorage.getItem(SESSION_USER_KEY);
    if (targetUserId) {
      const refreshedUser = normalizedRemote.profiles.find((p) => p.id === targetUserId);
      if (refreshedUser) setCurrentUser(refreshedUser);
    }
    return normalizedRemote;
  };

  const reportRemoteError = (error: unknown) => {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Something went wrong while saving data.';
    setSystemNotice(message);
    return message;
  };

  const missingPatientColumn = (error: unknown) => {
    const message = typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : error instanceof Error
        ? error.message
        : '';
    const match = message.match(/'([^']+)' column of 'patients'/);
    return match?.[1] ?? '';
  };

  const patientRowWithoutMissingColumn = (row: Record<string, unknown>, column: string) => {
    const next = { ...row };
    delete next[column];
    if (column === 'created_by_staff_id') delete next.primary_doctor_id;
    if (column === 'primary_doctor_id') delete next.created_by_staff_id;
    if (column === 'age') delete next.age;
    if (column === 'occupation') delete next.occupation;
    return next;
  };

  // Restore session on mount
  useEffect(() => {
    const savedId = localStorage.getItem(SESSION_USER_KEY);
    const restore = async () => {
      if (supabase) {
        // Fetch fresh data, then look up saved user in remote profiles
        try {
          const remote = await loadRemoteData();
          const normalizedRemote = { ...remote, equipment: remote.equipment.map(normalizeEquipment) };
          setData(normalizedRemote);
          if (savedId) {
            const user = normalizedRemote.profiles.find((p) => p.id === savedId);
            if (user && user.status === 'active') {
              setCurrentUser(user);
              setPage(user.role === 'admin' ? 'dashboard' : 'sessions');
            } else {
              // Saved ID invalid or account deactivated — clear it
              localStorage.removeItem(SESSION_USER_KEY);
            }
          }
        } catch {
          // If remote load fails, fall through to demo mode below
        }
      } else if (savedId) {
        // Demo / localStorage mode: restore from in-memory data
        const localData = loadInitialData();
        const user = localData.profiles.find((p) => p.id === savedId);
        if (user && user.status === 'active') {
          setCurrentUser(user);
          setPage(user.role === 'admin' ? 'dashboard' : 'sessions');
        } else {
          localStorage.removeItem(SESSION_USER_KEY);
        }
      }
      setSessionLoading(false);
    };
    void restore();
  }, []);

  // Auto-logout after SESSION_TIMEOUT_MINS of inactivity (DPDP / HIPAA requirement)
  useEffect(() => {
    if (!currentUser) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        signOut();
        alert('You have been logged out due to inactivity.');
      }, SESSION_TIMEOUT_MINS * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [currentUser]); // eslint-disable-line react-hooks/exhaustive-deps

  const defaultPageForRole = (role: Profile['role']): Page =>
    role === 'admin' ? 'dashboard' : 'sessions';

  const isAdminOnlyPage = (p: Page) =>
    p === 'dashboard' || p === 'homeDashboard' || p === 'homeVisitCalendar' || p === 'clinics' || p === 'staff' || p === 'staffAttendance' || p === 'expenses' || p === 'reminders';

  const persist = (updater: (draft: AppData) => AppData) => {
    setData((current) => {
      const next = updater(current);
      saveData(next);
      return next;
    });
  };

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'admin' && isAdminOnlyPage(page)) {
      setPage('sessions');
    }
  }, [currentUser, page]);

  const visibleClinicIds = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'admin') return data.clinics.map((c) => c.id);
    return currentUser.clinicId ? [currentUser.clinicId] : [];
  }, [currentUser, data.clinics]);

  const scoped = useMemo(() => {
    const clinics = data.clinics.filter((c) => visibleClinicIds.includes(c.id));
    return {
      clinics,
      profiles:
        currentUser?.role === 'admin'
          ? data.profiles
          : data.profiles.filter((p) => !p.clinicId || visibleClinicIds.includes(p.clinicId)),
      patients: data.patients.filter((p) => p.clinicId === null || visibleClinicIds.includes(p.clinicId)),
      therapySessions: data.therapySessions.filter((s) => s.clinicId === null || visibleClinicIds.includes(s.clinicId)),
      payments: data.payments,
      expenses: data.expenses,
      equipment: data.equipment,
      reminderSettings: data.reminderSettings,
      staffAttendance: data.staffAttendance ?? [],
    };
  }, [currentUser?.role, data, visibleClinicIds]);

  const defaultClinicId =
    currentUser?.role === 'staff' && currentUser.clinicId
      ? currentUser.clinicId
      : data.clinics.find((c) => c.active)?.id ?? data.clinics[0]?.id ?? '';

  // ── Auth handlers ──
  const handleLogin = async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    if (supabase) {
      try {
        // Load latest data first so profiles are fresh
        const remote = await refreshRemoteData();
        const user = await loginWithProfiles(normalized, password);
        if (!user) {
          setAuthError('Incorrect email or password.');
          return;
        }
        if (user.status !== 'active') {
          setAuthError('This account is waiting for admin approval.');
          return;
        }
        // Ensure we have the full profile from refreshed remote data
        const freshUser = remote?.profiles.find((p) => p.id === user.id) ?? user;
        signIn(freshUser);
        setPage(defaultPageForRole(freshUser.role));
        setAuthError('');
        setSystemNotice('');
      } catch (error) {
        setAuthError(error instanceof Error ? error.message : 'Could not log in.');
      }
      return;
    }
    // Demo mode fallback
    const user = data.profiles.find((p) => p.email.toLowerCase() === normalized);
    if (!user || demoPasswords[normalized] !== password) {
      setAuthError('Incorrect email or password.');
      return;
    }
    if (user.status !== 'active') { setAuthError('This account is waiting for admin approval.'); return; }
    signIn(user);
    setPage(defaultPageForRole(user.role));
    setAuthError('');
  };

  const handleSignup = async (form: SignupForm) => {
    const email = form.email.trim().toLowerCase();
    if (supabase) {
      try {
        // Check if email already exists
        const { data: existing } = await supabase.from('profiles').select('id').eq('email', email).maybeSingle();
        if (existing) { setAuthError('An account with this email already exists.'); return; }
        const insert = await supabase.from('profiles').insert({
          name: capitalizeName(form.name), email, password: form.password,
          phone: form.phone, role: 'staff', title: form.title,
          clinic_id: form.clinicId || null, status: 'pending',
        });
        if (insert.error) throw insert.error;
        await refreshRemoteData();
        setAuthError('Account created. An admin can approve it from the Staff page.');
        setAuthMode('login');
        return;
      } catch (error) {
        setAuthError(error instanceof Error ? error.message : 'Could not create staff account.');
        return;
      }
    }
    if (data.profiles.some((p) => p.email.toLowerCase() === email)) {
      setAuthError('An account with this email already exists.'); return;
    }
    const profile: Profile = {
      id: createId('staff'), name: capitalizeName(form.name), email, phone: form.phone,
      role: 'staff', title: form.title, clinicId: form.clinicId, status: 'pending',
    };
    demoPasswords[email] = form.password;
    persist((draft) => ({ ...draft, profiles: [...draft.profiles, profile] }));
    setAuthError('Account created. An admin can approve it from Staff.');
    setAuthMode('login');
  };

  // ── Data handlers ──
  const savePatient: SavePatient = async (patient, editingId, newPatientId) => {
    const existing = editingId ? data.patients.find((p) => p.id === editingId) : null;
    const patientToSave: PatientDraft = {
      ...patient,
      name: capitalizeName(patient.name),
      caseType: patientCaseCondition(patient).trim(),
      condition: '',
      primaryDoctorId: patient.primaryDoctorId || existing?.primaryDoctorId || currentUser?.id || '',
      createdByStaffId: editingId
        ? patient.createdByStaffId || existing?.createdByStaffId || currentUser?.id || ''
        : patient.createdByStaffId || currentUser?.id || '',
    };
    const patientId = editingId ?? newPatientId ?? (supabase ? createDbId() : createId('patient'));
    const updatePatientData = (current: AppData): AppData => ({
      ...current,
      patients: editingId
        ? current.patients.map((item) => item.id === editingId ? { ...item, ...patientToSave } : item)
        : [...current.patients, { ...patientToSave, id: patientId, active: true, createdAt: new Date().toISOString() }],
    });
    if (supabase) {
      try {
        if (!editingId) {
          const remote = await refreshRemoteData();
          if (!remote) throw new Error('Could not check existing patients. Please try again.');
          const accessiblePatients = remote.patients.filter((p) => p.clinicId === null || visibleClinicIds.includes(p.clinicId));
          const matches = findPatientDuplicates(accessiblePatients, patientToSave);
          if (matches.length) return { status: 'duplicate', matches };
        }
        const row = toPatientRow(patientToSave);
        let q = editingId
          ? await supabase.from('patients').update(row).eq('id', editingId)
          : await supabase.from('patients').insert({ ...row, id: patientId, active: true });
        const missingColumn = q.error ? missingPatientColumn(q.error) : '';
        if (missingColumn === 'age_months' && patientToSave.ageMonths !== '' && patientToSave.ageMonths != null) {
          throw new Error('Age months could not be saved. Apply supabase/add-patient-age-months.sql to your Supabase database and try again.');
        }
        if (q.error && missingColumn) {
          const fallbackRow = patientRowWithoutMissingColumn(row, missingColumn);
          q = editingId
            ? await supabase.from('patients').update(fallbackRow).eq('id', editingId)
            : await supabase.from('patients').insert({ ...fallbackRow, id: patientId, active: true });
        }
        if (q.error) throw q.error;
      } catch (error) {
        return { status: 'error', message: reportRemoteError(error) };
      }
      setData(updatePatientData);
      try {
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) {
        const message = reportRemoteError(error);
        setSystemNotice(`Patient saved, but refreshing data failed: ${message}`);
      }
      return { status: 'saved' };
    }
    const matches = editingId ? [] : findPatientDuplicates(scoped.patients, patientToSave);
    if (matches.length) return { status: 'duplicate', matches };
    try {
      const next = updatePatientData(data);
      saveData(next);
      setData(next);
      return { status: 'saved' };
    } catch (error) {
      return { status: 'error', message: reportRemoteError(error) };
    }
  };

  const deletePatient = async (patientId: string) => {
    const patient = data.patients.find((p) => p.id === patientId);
    if (!patient) return;

    const sessionCount = data.therapySessions.filter((s) => s.patientId === patientId).length;
    const storedReportCount = (patient.reports ?? []).filter((r) => isStoredReportKey(r.fileUrl)).length;
    const confirmLines = [
      `Delete ${patient.name} and all related data?`,
      sessionCount > 0 ? `• ${sessionCount} therapy session(s)` : null,
      storedReportCount > 0 ? `• ${storedReportCount} uploaded report file(s)` : null,
      'This cannot be undone.',
    ].filter(Boolean);

    if (!window.confirm(confirmLines.join('\n'))) return;

    if (isR2Configured) {
      try {
        await deletePatientReports(patientId);
      } catch (error) {
        reportRemoteError(error);
        if (!window.confirm('Could not delete report files from storage. Delete the patient record anyway?')) return;
      }
    }

    if (supabase) {
      try {
        const d = await supabase.from('patients').delete().eq('id', patientId);
        if (d.error) throw d.error;
        await refreshRemoteData();
        setSystemNotice('');
        setSelectedPatientId('');
        setPage('patients');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    persist((draftData) => ({
      ...draftData,
      patients: draftData.patients.filter((p) => p.id !== patientId),
      therapySessions: draftData.therapySessions.filter((s) => s.patientId !== patientId),
      payments: draftData.payments.filter((payment) => payment.patientId !== patientId),
    }));
    setSelectedPatientId('');
    setPage('patients');
  };

  const addSession = async (session: Omit<TherapySession, 'id'>) => {
    if (supabase) {
      try {
        const insert = await supabase.from('therapy_sessions').insert(toTherapySessionRow(session));
        if (insert.error) throw insert.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      therapySessions: [...draftData.therapySessions, { ...session, createdAt: new Date().toISOString(), id: createId('session') }],
    }));
  };

  const addSessions = async (sessions: Omit<TherapySession, 'id'>[]): Promise<boolean> => {
    if (sessions.length === 0) return false;
    if (supabase) {
      try {
        const insert = await supabase.from('therapy_sessions').insert(sessions.map(toTherapySessionRow));
        if (insert.error) throw insert.error;
      } catch (error) {
        reportRemoteError(error);
        return false;
      }
      try {
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) {
        reportRemoteError(new Error(`Visits were saved, but refreshing failed: ${error instanceof Error ? error.message : String(error)}`));
      }
      return true;
    }
    const createdAt = new Date().toISOString();
    persist((draftData) => ({
      ...draftData,
      therapySessions: [...draftData.therapySessions, ...sessions.map((session) => ({ ...session, createdAt, id: createId('session') }))],
    }));
    return true;
  };

  const updateSession = async (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => {
    const existingSession = data.therapySessions.find((s) => s.id === sessionId);
    if (existingSession) {
      try {
        updates = combinedSessionUpdates(existingSession, updates);
      } catch (error) { reportRemoteError(error); return; }
    }
    // A session newly marked completed counts its fee as received unless the user opted out.
    const newlyCompleted = Boolean(existingSession && existingSession.status !== 'completed' && updates.status === 'completed');
    if (newlyCompleted) updates = { ...updates, paymentTracked: true };
    const paymentsFor = (sessions: TherapySession[], payments: PaymentRecord[], existing: TherapySession) =>
      newlyCompleted
        ? paymentsAfterCompletion(sessions, payments, { ...existing, ...updates } as TherapySession, payment ?? { mode: 'none' })
        : reallocatePatients([existing.patientId], sessions, payments);
    const shouldReallocate = 'status' in updates || 'amountCollected' in updates;
    if (supabase) {
      try {
        const row: Record<string, unknown> = {};
        if ('status' in updates)        row.status           = updates.status;
        if ('completedAt' in updates)   row.completed_at     = updates.completedAt;
        if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
        if ('treatmentNotes' in updates) row.treatment_notes  = updates.treatmentNotes;
        if ('therapyType' in updates)   row.therapy_type     = updates.therapyType;
        if ('sessionType' in updates)   row.session_type     = updates.sessionType;
        if ('clinicId' in updates)      row.clinic_id        = updates.clinicId;
        if ('therapyLevel' in updates)  row.therapy_level    = updates.therapyLevel;
        if ('scheduledAt' in updates)   row.scheduled_at     = toDbScheduledAt(updates.scheduledAt!);
        if ('notes' in updates)         row.notes            = updates.notes;
        if ('problem' in updates)       row.problem          = updates.problem;
        if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
        if (newlyCompleted) row.payment_tracked = true;
        const update = await supabase.from('therapy_sessions').update(row).eq('id', sessionId);
        if (update.error) throw update.error;
        if (existingSession && shouldReallocate) {
          const nextSessions = data.therapySessions.map((s) =>
            s.id === sessionId ? { ...s, ...updates } : s
          );
          const nextPayments = paymentsFor(nextSessions, data.payments, existingSession);
          await savePatientPayments(existingSession.patientId, nextPayments);
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const draftExisting = draftData.therapySessions.find((s) => s.id === sessionId);
      const therapySessions = draftData.therapySessions.map((s) =>
        s.id === sessionId ? { ...s, ...updates } : s
      );
      return {
        ...draftData,
        therapySessions,
        payments: draftExisting && shouldReallocate
          ? paymentsFor(therapySessions, draftData.payments, draftExisting)
          : draftData.payments,
      };
    });
  };

  const savePatientPayments = async (patientId: string, payments: PaymentRecord[]) => {
    const patientPayments = payments.filter((payment) => payment.patientId === patientId);
    if (supabase) {
      for (const payment of patientPayments.filter((payment) => !payment.id.startsWith('legacy-payment-'))) {
        const { id, ...rest } = payment;
        const upsert = await supabase.from('patient_payments').upsert({ ...toPaymentRow(rest), id });
        if (upsert.error) throw upsert.error;
      }
      return;
    }
  };

  const reallocatePatients = (patientIds: string[], sessions: TherapySession[], payments: PaymentRecord[]) => {
    const uniqueIds = Array.from(new Set(patientIds.filter(Boolean)));
    return uniqueIds.reduce(
      (nextPayments, patientId) => allocatePatientCredit(patientId, sessions, nextPayments),
      payments
    );
  };

  const recordPayment = async (payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'allocations'>) => {
    const created: PaymentRecord = {
      ...payment,
      amount: normalizeMoney(payment.amount),
      id: createDbId(),
      createdAt: new Date().toISOString(),
      allocations: [],
    };
    const nextPayments = allocatePatientCredit(payment.patientId, data.therapySessions, [...data.payments, created]);

    if (supabase) {
      try {
        await savePatientPayments(payment.patientId, nextPayments);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    persist((draftData) => ({
      ...draftData,
      payments: allocatePatientCredit(payment.patientId, draftData.therapySessions, [...draftData.payments, created]),
    }));
  };

  const updatePayment = async (paymentId: string, changes: PaymentChanges) => {
    const existing = data.payments.find((payment) => payment.id === paymentId);
    if (!existing || paymentId.startsWith('legacy-payment-')) return;
    const applyChange = (sessions: TherapySession[], payments: PaymentRecord[]) =>
      allocatePatientCredit(existing.patientId, sessions, payments.map((payment) =>
        payment.id === paymentId ? { ...payment, ...changes, amount: normalizeMoney(changes.amount) } : payment
      ));
    if (supabase) {
      try {
        await savePatientPayments(existing.patientId, applyChange(data.therapySessions, data.payments));
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({ ...draftData, payments: applyChange(draftData.therapySessions, draftData.payments) }));
  };

  const deletePayment = async (paymentId: string) => {
    const existing = data.payments.find((payment) => payment.id === paymentId);
    if (!existing || paymentId.startsWith('legacy-payment-')) return;
    const applyDelete = (sessions: TherapySession[], payments: PaymentRecord[]) =>
      allocatePatientCredit(existing.patientId, sessions, payments.filter((payment) => payment.id !== paymentId));
    if (supabase) {
      try {
        const d = await supabase.from('patient_payments').delete().eq('id', paymentId);
        if (d.error) throw d.error;
        await savePatientPayments(existing.patientId, applyDelete(data.therapySessions, data.payments));
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({ ...draftData, payments: applyDelete(draftData.therapySessions, draftData.payments) }));
  };

  const paymentsAfterCompletion = (
    sessions: TherapySession[],
    payments: PaymentRecord[],
    completedSession: TherapySession,
    payment: CompletionPayment,
  ): PaymentRecord[] => {
    if (payment.mode === 'full') return settleSessionPayments([completedSession.id], sessions, payments, createDbId);
    const now = nowWallClockTimestamp();
    const created: PaymentRecord[] = payment.mode === 'amount'
      ? [{
          id: createDbId(),
          patientId: completedSession.patientId,
          clinicId: completedSession.clinicId,
          paidAt: now,
          amount: normalizeMoney(payment.amount),
          method: 'Cash',
          notes: 'Payment received at completion',
          allocations: [{ sessionId: completedSession.id, amount: 0, priority: true }],
          createdAt: now,
        }]
      : [];
    return allocatePatientCredit(completedSession.patientId, sessions, [...payments, ...created]);
  };

  const completeSession = async (
    sessionId: string,
    updates: Partial<TherapySession>,
    payment: CompletionPayment,
  ): Promise<CompletionResult> => {
    const session = data.therapySessions.find((s) => s.id === sessionId);
    if (!session) return { saved: false, message: 'Session not found. Refresh the page and try again.' };
    try {
      updates = { ...combinedSessionUpdates(session, updates), paymentTracked: true };
    } catch (error) {
      return { saved: false, message: reportRemoteError(error) };
    }
    const completedSession = { ...session, ...updates } as TherapySession;
    const nextSessions = data.therapySessions.map((s) => (s.id === sessionId ? completedSession : s));
    const nextPayments = paymentsAfterCompletion(nextSessions, data.payments, completedSession, payment);

    if (supabase) {
      try {
        const row: Record<string, unknown> = {};
        if ('status' in updates)        row.status           = updates.status;
        if ('completedAt' in updates)   row.completed_at     = updates.completedAt;
        if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
        if ('treatmentNotes' in updates) row.treatment_notes  = updates.treatmentNotes;
        if ('therapyType' in updates)   row.therapy_type     = updates.therapyType;
        if ('therapyLevel' in updates)  row.therapy_level    = updates.therapyLevel;
        if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
        row.payment_tracked = true;
        const update = await supabase.from('therapy_sessions').update(row).eq('id', sessionId).select('id');
        if (update.error) throw update.error;
        if (update.data.length !== 1) throw new Error('The session was not updated. Check your permissions and refresh the page.');
      } catch (error) {
        const message = reportRemoteError(error);
        return { saved: false, message: message.includes('payment_tracked')
          ? 'The database is missing payment tracking. Run supabase/add-session-payment-tracking.sql in Supabase, then try again.'
          : message };
      }
      let warning = '';
      try {
        await savePatientPayments(session.patientId, nextPayments);
      } catch (error) {
        const detail = reportRemoteError(error);
        warning = `Session was marked complete, but payment saving failed: ${detail}. Check payments before recording it again.`;
      }
      try {
        await refreshRemoteData();
      } catch (error) {
        const detail = reportRemoteError(error);
        warning = `${warning ? `${warning} ` : 'Session was marked complete, but '}Refresh failed: ${detail}. Reload the page.`;
      }
      setSystemNotice(warning);
      return { saved: true };
    }

    persist((draftData) => {
      const draftSessions = draftData.therapySessions.map((s) =>
        s.id === sessionId ? { ...s, ...updates } : s
      );
      return {
        ...draftData,
        therapySessions: draftSessions,
        payments: paymentsAfterCompletion(draftSessions, draftData.payments, { ...session, ...updates } as TherapySession, payment),
      };
    });
    return { saved: true };
  };

  const bulkUpdateSessions = async (
    items: { sessionId: string; updates: Partial<TherapySession> }[],
    receivePayment = true,
  ) => {
    if (items.length === 0) return;
    try {
      items = items.map((item) => {
        const session = data.therapySessions.find((s) => s.id === item.sessionId);
        if (!session) return item;
        const updates = combinedSessionUpdates(session, item.updates);
        // Sessions newly completed here count their fee as received unless the user opted out.
        return session.status !== 'completed' && updates.status === 'completed'
          ? { ...item, updates: { ...updates, paymentTracked: true } }
          : { ...item, updates };
      });
    } catch (error) { reportRemoteError(error); return; }
    const newlyCompletedIds = items.filter((item) => item.updates.paymentTracked === true).map((item) => item.sessionId);
    const paymentsFor = (sessions: TherapySession[], payments: PaymentRecord[], patientIds: string[]) => {
      const reallocated = reallocatePatients(patientIds, sessions, payments);
      return receivePayment && newlyCompletedIds.length > 0
        ? settleSessionPayments(newlyCompletedIds, sessions, reallocated, createDbId)
        : reallocated;
    };
    const itemMap = new Map(items.map((item) => [item.sessionId, item.updates]));
    const shouldReallocate = items.some((item) => 'status' in item.updates || 'amountCollected' in item.updates);
    const affectedPatientIds = data.therapySessions
      .filter((session) => itemMap.has(session.id))
      .map((session) => session.patientId);
    if (supabase) {
      try {
        for (const { sessionId, updates } of items) {
          const row: Record<string, unknown> = {};
          if ('clinicId' in updates)      row.clinic_id        = updates.clinicId;
          if ('status' in updates)        row.status           = updates.status;
          if ('completedAt' in updates)   row.completed_at     = updates.completedAt;
          if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
          if ('treatmentNotes' in updates) row.treatment_notes  = updates.treatmentNotes;
          if ('therapyType' in updates)   row.therapy_type     = updates.therapyType;
          if ('sessionType' in updates)   row.session_type     = updates.sessionType;
          if ('therapyLevel' in updates)  row.therapy_level    = updates.therapyLevel;
          if ('scheduledAt' in updates)   row.scheduled_at     = toDbScheduledAt(updates.scheduledAt!);
          if ('notes' in updates)         row.notes            = updates.notes;
          if ('problem' in updates)       row.problem          = updates.problem;
          if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
          if (updates.paymentTracked) row.payment_tracked = true;
          const update = await supabase.from('therapy_sessions').update(row).eq('id', sessionId);
          if (update.error) throw update.error;
        }
        if (shouldReallocate && affectedPatientIds.length > 0) {
          const nextSessions = data.therapySessions.map((session) => {
            const updates = itemMap.get(session.id);
            return updates ? { ...session, ...updates } : session;
          });
          const nextPayments = paymentsFor(nextSessions, data.payments, affectedPatientIds);
          for (const patientId of Array.from(new Set(affectedPatientIds))) {
            await savePatientPayments(patientId, nextPayments);
          }
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const draftItemMap = new Map(items.map((item) => [item.sessionId, item.updates]));
      const draftAffectedPatientIds = draftData.therapySessions
        .filter((session) => draftItemMap.has(session.id))
        .map((session) => session.patientId);
      const therapySessions = draftData.therapySessions.map((s) => {
        const updates = draftItemMap.get(s.id);
        return updates ? { ...s, ...updates } : s;
      });
      return {
        ...draftData,
        therapySessions,
        payments: shouldReallocate
          ? paymentsFor(therapySessions, draftData.payments, draftAffectedPatientIds)
          : draftData.payments,
      };
    });
  };

  const changeSessionStatus = (sessionId: string, status: SessionStatus) => {
    const completedAt = status === 'completed' ? nowWallClockTimestamp() : null;
    void updateSession(sessionId, {
      status,
      completedAt,
      ...(status === 'cancelled' || status === 'no_show' ? { amountCollected: null } : {}),
    });
  };

  const deleteSession = async (sessionId: string) => {
    const session = data.therapySessions.find((s) => s.id === sessionId);
    const visitLabel = session?.sessionType === 'home' ? 'home visit' : 'clinic session';
    const when = session ? formatDateTime(session.scheduledAt) : 'this session';
    if (!window.confirm(`Delete scheduled ${visitLabel} on ${when}? This cannot be undone.`)) return;
    if (supabase) {
      try {
        if (session) {
          const nextSessions = data.therapySessions.filter((s) => s.id !== sessionId);
          const clearedPayments = data.payments.map((payment) => ({
            ...payment,
            allocations: payment.allocations.filter((allocation) => allocation.sessionId !== sessionId),
          }));
          const nextPayments = reallocatePatients([session.patientId], nextSessions, clearedPayments);
          await savePatientPayments(session.patientId, nextPayments);
        }
        const d = await supabase.from('therapy_sessions').delete().eq('id', sessionId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const deletedSession = draftData.therapySessions.find((s) => s.id === sessionId);
      const therapySessions = draftData.therapySessions.filter((s) => s.id !== sessionId);
      const clearedPayments = draftData.payments.map((payment) => ({
        ...payment,
        allocations: payment.allocations.filter((allocation) => allocation.sessionId !== sessionId),
      }));
      return {
        ...draftData,
        therapySessions,
        payments: deletedSession
          ? reallocatePatients([deletedSession.patientId], therapySessions, clearedPayments)
          : clearedPayments,
      };
    });
  };

  const bulkDeleteSessions = async (sessionIds: string[]) => {
    if (sessionIds.length === 0) return;
    const idSet = new Set(sessionIds);
    const label = sessionIds.length === 1
      ? 'this scheduled session'
      : `${sessionIds.length} scheduled sessions`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    if (supabase) {
      try {
        const affectedPatientIds = data.therapySessions
          .filter((session) => idSet.has(session.id))
          .map((session) => session.patientId);
        const nextSessions = data.therapySessions.filter((s) => !idSet.has(s.id));
        const clearedPayments = data.payments.map((payment) => ({
          ...payment,
          allocations: payment.allocations.filter((allocation) => !idSet.has(allocation.sessionId)),
        }));
        const nextPayments = reallocatePatients(affectedPatientIds, nextSessions, clearedPayments);
        for (const patientId of Array.from(new Set(affectedPatientIds))) {
          await savePatientPayments(patientId, nextPayments);
        }
        const d = await supabase.from('therapy_sessions').delete().in('id', sessionIds);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const affectedPatientIds = draftData.therapySessions
        .filter((session) => idSet.has(session.id))
        .map((session) => session.patientId);
      const therapySessions = draftData.therapySessions.filter((s) => !idSet.has(s.id));
      const clearedPayments = draftData.payments.map((payment) => ({
        ...payment,
        allocations: payment.allocations.filter((allocation) => !idSet.has(allocation.sessionId)),
      }));
      return {
        ...draftData,
        therapySessions,
        payments: reallocatePatients(affectedPatientIds, therapySessions, clearedPayments),
      };
    });
  };

  // ── Atomic: save homeVisitDetails + create/update TherapySession in one transaction ──
  // Eliminates the race condition where two separate refreshRemoteData() calls
  // can overwrite each other's freshly committed rows.
  type HomeVisitSync =
    | { action: 'create'; session: Omit<TherapySession, 'id'> }
    | { action: 'update'; sessionId: string; updates: Partial<TherapySession> }
    | { action: 'none' };

  // Applies a home-log change to sessions and payments the same way the completion modal does:
  // a newly completed visit counts its fee as received; any other change reallocates credit.
  const applyHomeVisitSync = (
    sessions: TherapySession[],
    payments: PaymentRecord[],
    patientId: string,
    sync: HomeVisitSync,
    newSessionId: string,
  ): { sessions: TherapySession[]; payments: PaymentRecord[]; sync: HomeVisitSync } => {
    if (sync.action === 'create') {
      const created = { ...sync.session, id: newSessionId, createdAt: new Date().toISOString(), paymentTracked: true } as TherapySession;
      const nextSessions = [...sessions, created];
      return {
        sessions: nextSessions,
        payments: created.status === 'completed'
          ? paymentsAfterCompletion(nextSessions, payments, created, { mode: 'full' })
          : reallocatePatients([patientId], nextSessions, payments),
        sync: { action: 'create', session: { ...sync.session, paymentTracked: true } },
      };
    }
    if (sync.action === 'update') {
      const existing = sessions.find((s) => s.id === sync.sessionId);
      if (!existing) return { sessions, payments, sync };
      const newlyCompleted = existing.status !== 'completed' && sync.updates.status === 'completed';
      const updates = newlyCompleted ? { ...sync.updates, paymentTracked: true } : sync.updates;
      const updated = { ...existing, ...updates } as TherapySession;
      const nextSessions = sessions.map((s) => (s.id === existing.id ? updated : s));
      return {
        sessions: nextSessions,
        payments: newlyCompleted
          ? paymentsAfterCompletion(nextSessions, payments, updated, { mode: 'full' })
          : reallocatePatients([existing.patientId], nextSessions, payments),
        sync: { ...sync, updates },
      };
    }
    return { sessions, payments, sync };
  };

  const syncHomeVisitLog = async (
    patientId: string,
    updatedPatient: PatientDraft,
    requestedSync: HomeVisitSync,
  ) => {
    if (supabase) {
      const newSessionId = createDbId();
      const applied = applyHomeVisitSync(data.therapySessions, data.payments, patientId, requestedSync, newSessionId);
      const sync = applied.sync;
      try {
        // 1. Save patient homeVisitDetails
        const row = toPatientRow(updatedPatient);
        let pr = await supabase.from('patients').update(row).eq('id', patientId);
        const missingColumn = pr.error ? missingPatientColumn(pr.error) : '';
        if (pr.error && missingColumn) {
          pr = await supabase.from('patients').update(patientRowWithoutMissingColumn(row, missingColumn)).eq('id', patientId);
        }
        if (pr.error) throw pr.error;

        // 2. Create or update session
        if (sync.action === 'create') {
          const sr = await supabase.from('therapy_sessions').insert({ ...toTherapySessionRow(sync.session), id: newSessionId });
          if (sr.error) throw sr.error;
        } else if (sync.action === 'update') {
          const row: Record<string, unknown> = {};
          const u = sync.updates;
          if ('status'          in u) row.status           = u.status;
          if ('completedAt'     in u) row.completed_at     = u.completedAt ?? null;
          if ('amountCollected' in u) row.amount_collected = u.amountCollected;
          if ('treatmentNotes'  in u) row.treatment_notes  = u.treatmentNotes;
          if (u.paymentTracked) row.payment_tracked = true;
          const sr = await supabase.from('therapy_sessions').update(row).eq('id', sync.sessionId);
          if (sr.error) throw sr.error;
        }
        if (sync.action !== 'none') await savePatientPayments(patientId, applied.payments);

        // 3. Single refresh — all writes are committed before this runs
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    // localStorage / demo mode
    persist((d) => {
      const patients = d.patients.map((p) =>
        p.id === patientId ? { ...p, ...updatedPatient } : p
      );
      const applied = applyHomeVisitSync(d.therapySessions, d.payments, patientId, requestedSync, createId('session'));
      return { ...d, patients, therapySessions: applied.sessions, payments: applied.payments };
    });
  };

  const saveClinic = async (clinic: ClinicDraft, editingId: string | null) => {
    if (supabase) {
      try {
        const q = editingId
          ? await supabase.from('clinics').update(clinic).eq('id', editingId)
          : await supabase.from('clinics').insert({ ...clinic, active: true });
        if (q.error) throw q.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: editingId
        ? draftData.clinics.map((item) => (item.id === editingId ? { ...item, ...clinic } : item))
        : [...draftData.clinics, { ...clinic, id: createId('clinic'), active: true }],
    }));
  };

  const toggleClinic = async (clinicId: string) => {
    const clinic = data.clinics.find((c) => c.id === clinicId);
    if (!clinic) return;
    if (supabase) {
      try {
        const u = await supabase.from('clinics').update({ active: !clinic.active }).eq('id', clinicId);
        if (u.error) throw u.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: draftData.clinics.map((c) => (c.id === clinicId ? { ...c, active: !c.active } : c)),
    }));
  };

  const deleteClinic = async (clinicId: string) => {
    if (!window.confirm('Delete this clinic? This cannot be undone.')) return;
    if (supabase) {
      try {
        const d = await supabase.from('clinics').delete().eq('id', clinicId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: draftData.clinics.filter((c) => c.id !== clinicId),
    }));
  };

  const saveReminderSettings = async (settings: ReminderSettings) => {
    if (supabase) {
      try {
        await saveReminderSettingsRecord(settings);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const existing = draftData.reminderSettings ?? [];
      const found = existing.some((s) => s.clinicId === settings.clinicId);
      return {
        ...draftData,
        reminderSettings: found
          ? existing.map((s) => (s.clinicId === settings.clinicId ? settings : s))
          : [...existing, settings],
      };
    });
  };

  const resetClinicReminderOverride = async (clinicId: string) => {
    if (supabase) {
      try {
        await deleteReminderSettingsRecord(clinicId);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      reminderSettings: (draftData.reminderSettings ?? []).filter((s) => s.clinicId !== clinicId),
    }));
  };

  const addProfile = async (profile: Omit<Profile, 'id'> & { password: string }) => {
    profile = { ...profile, name: capitalizeName(profile.name) };
    if (supabase) {
      try {
        const ins = await supabase.from('profiles').insert(toProfileRow(profile));
        if (ins.error) throw ins.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    const { password: _pw, ...profileData } = profile;
    void _pw;
    persist((draftData) => ({
      ...draftData,
      profiles: [...draftData.profiles, { ...profileData, id: createId('staff') }],
    }));
  };

  const deleteProfile = async (profileId: string) => {
    if (!window.confirm('Remove this staff member? This cannot be undone.')) return;
    if (supabase) {
      try {
        const d = await supabase.from('profiles').delete().eq('id', profileId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      profiles: draftData.profiles.filter((p) => p.id !== profileId),
    }));
  };

  const updateProfile = async (profile: Profile) => {
    profile = { ...profile, name: capitalizeName(profile.name) };
    if (supabase) {
      try {
        const u = await supabase.from('profiles').update(toProfileRow(profile)).eq('id', profile.id);
        if (u.error) throw u.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      profiles: draftData.profiles.map((item) => (item.id === profile.id ? profile : item)),
    }));
  };

  const setStaffAttendance = async (
    staff: Profile,
    date: string,
    slot: AttendanceSlot,
    absent: boolean,
    notes: string,
  ) => {
    const nextRecord: StaffAttendanceRecord = {
      id: createDbId(),
      staffId: staff.id,
      clinicId: staff.clinicId,
      date,
      slot,
      status: 'absent',
      notes,
      updatedBy: currentUser?.id ?? '',
      updatedAt: new Date().toISOString(),
    };

    if (supabase) {
      try {
        if (absent) {
          await upsertStaffAttendanceRecord(nextRecord);
        } else {
          await deleteStaffAttendanceRecord(staff.id, date, slot);
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }

    persist((draftData) => {
      const existing = (draftData.staffAttendance ?? []).filter(
        (record) => !(record.staffId === staff.id && record.date === date && record.slot === slot)
      );
      return {
        ...draftData,
        staffAttendance: absent ? [...existing, { ...nextRecord, id: createId('attendance') }] : existing,
      };
    });
  };

  // ── Expenses CRUD ──
  const addExpense = async (expense: Omit<ClinicExpense, 'id'>) => {
    if (supabase) {
      try {
        await insertClinicExpense(expense, createDbId());
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: [...(d.expenses ?? []), { ...expense, id: createId('exp') }] }));
  };
  const updateExpense = async (expense: ClinicExpense) => {
    if (supabase) {
      try {
        await updateClinicExpenseRecord(expense);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: (d.expenses ?? []).map((e) => (e.id === expense.id ? expense : e)) }));
  };
  const deleteExpense = async (id: string) => {
    if (!window.confirm('Delete this expense record?')) return;
    if (supabase) {
      try {
        await deleteClinicExpenseRecord(id);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: (d.expenses ?? []).filter((e) => e.id !== id) }));
  };

  // ── Equipment CRUD ──
  const addEquipment = async (item: Omit<Equipment, 'id'>) => {
    const normalizedItem = normalizeEquipmentInput(item);
    if (supabase) {
      try {
        await insertEquipmentRecord(normalizedItem, createDbId());
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: [...(d.equipment ?? []), { ...normalizedItem, id: createId('equip') }] }));
  };
  const updateEquipment = async (item: Equipment) => {
    const normalizedItem = { ...normalizeEquipmentInput(item), id: item.id };
    if (supabase) {
      try {
        await updateEquipmentRecord(normalizedItem);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: (d.equipment ?? []).map((e) => (e.id === item.id ? normalizedItem : e)) }));
  };
  const deleteEquipment = async (id: string) => {
    if (!window.confirm('Delete this equipment record?')) return;
    if (supabase) {
      try {
        await deleteEquipmentRecord(id);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: (d.equipment ?? []).filter((e) => e.id !== id) }));
  };

  if (sessionLoading) {
    return (
      <div className="session-loading">
        <div className="session-loading-inner">
          <div className="session-spinner" />
          <p>Restoring session…</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        mode={authMode}
        setMode={setAuthMode}
        clinics={data.clinics.filter((c) => c.active)}
        error={authError}
        onLogin={handleLogin}
        onSignup={handleSignup}
      />
    );
  }

  const navItems: Array<{ page: Page; label: string; icon: LucideIcon; adminOnly?: boolean }> = [
    { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, adminOnly: true },
    { page: 'homeDashboard', label: 'Home Dashboard', icon: Home, adminOnly: true },
    { page: 'patients', label: 'Patients', icon: Users },
    { page: 'sessions', label: 'Sessions', icon: CalendarDays },
    { page: 'homeVisits', label: 'Home Visits', icon: Home },
    { page: 'homeVisitCalendar', label: 'Home Visit Calendar', icon: Calendar, adminOnly: true },
    { page: 'calendar', label: 'Calendar', icon: Calendar },
    { page: 'clinics', label: 'Clinics', icon: Building2, adminOnly: true },
    { page: 'staff', label: 'Staff', icon: UserCheck, adminOnly: true },
    { page: 'staffAttendance', label: 'Staff Attendance', icon: UserRoundCheck, adminOnly: true },
    { page: 'expenses', label: 'Expenses & Equipment', icon: Receipt, adminOnly: true },
    { page: 'reminders', label: 'Reminders', icon: Bell, adminOnly: true },
  ];
  const lowStockEquipmentCount = (data.equipment ?? []).map(normalizeEquipment).filter(isLowStockEquipment).length;

  const goToPatientDetail = (patientId: string) => {
    setSelectedPatientId(patientId);
    setPage('patientDetail');
  };

  const navigateTo: NavigateTo = (target, intent) => {
    setSchedulePreset({});
    setNavIntent(intent ? { ...intent, page: target } : null);
    setPage(target);
  };
  const intentFor = (target: Page) => (navIntent?.page === target ? navIntent : undefined);


  const goToScheduleForPatient = (patientId: string, sessionType: SessionType) => {
    setSchedulePreset({ patientId, sessionType });
    setPage(sessionType === 'home' ? 'homeVisits' : 'scheduleNew');
  };

  const goToScheduleFromSession = (session: TherapySession) => {
    setSchedulePreset({ patientId: session.patientId, sessionType: session.sessionType, templateSessionId: session.id });
    setPage(session.sessionType === 'home' ? 'homeVisits' : 'scheduleNew');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Stethoscope size={22} /></div>
          <div>
            <strong>PhysioCare</strong>
            <span>Clinic Portal</span>
          </div>
        </div>

        <nav>
          {navItems
            .filter((item) => currentUser.role === 'admin' || !item.adminOnly)
            .map((item) => {
              const Icon = item.icon;
              const isActive = page === item.page ||
                (item.page === 'patients' && (page === 'patientDetail' || page === 'patientEntry')) ||
                (item.page === 'sessions' && page === 'scheduleNew');
              return (
                <button
                  key={item.page}
                  className={`nav-button ${isActive ? 'active' : ''}`}
                  onClick={() => { setNavIntent(null); setPage(item.page); }}
                  title={item.label}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                  {item.page === 'expenses' && lowStockEquipmentCount > 0 && (
                    <span className="nav-alert-dot" title={`${lowStockEquipmentCount} low-stock item${lowStockEquipmentCount === 1 ? '' : 's'}`} />
                  )}
                </button>
              );
            })}
        </nav>

        <div className="user-card">
          <span className={`role-pill ${currentUser.role}`}>{currentUser.role}</span>
          <strong>{currentUser.name}</strong>
          <small>{currentUser.role === 'admin' ? 'All clinics' : clinicName(data.clinics, currentUser.clinicId)}</small>
          <button className="ghost-button" onClick={() => signOut()}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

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
    </div>
  );
}

// ─── Auth Screen ─────────────────────────────────────────────────────────────

function AppFooter({ onDark = false }: { onDark?: boolean }) {
  return (
    <footer className={`app-footer${onDark ? ' app-footer-on-dark' : ''}`}>
      <strong>ActivEra</strong> <span>© 2026 All rights reserved.</span>
    </footer>
  );
}

function AuthScreen({
  mode, setMode, clinics, error, onLogin, onSignup,
}: {
  mode: 'login' | 'signup';
  setMode: (m: 'login' | 'signup') => void;
  clinics: Clinic[];
  error: string;
  onLogin: (email: string, password: string) => void;
  onSignup: (form: SignupForm) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState<SignupForm>({
    name: '', email: '', password: '', phone: '', title: 'Physiotherapist',
    clinicId: clinics[0]?.id ?? '',
  });

  return (
    <main className="auth-layout">
      <section className="auth-hero">
        <div className="brand large">
          <div className="brand-mark"><Stethoscope size={26} /></div>
          <div>
            <strong>PhysioCare Portal</strong>
            <span>Internal clinic management</span>
          </div>
        </div>
        <h1>One calm workspace for patients, therapies, and home visits.</h1>
        <div className="hero-stats">
          <span><strong>3</strong>clinics</span>
          <span><strong>Role-based</strong> access</span>
          <span><strong>Clinic + Home</strong> sessions</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="segmented">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Login</button>
          <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Staff signup</button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={(e) => { e.preventDefault(); onLogin(email, password); }} className="form-grid">
            <label>Email<input required type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Password<input required type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></label>
            <button className="primary-button" type="submit">Enter portal</button>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); onSignup(signup); }} className="form-grid">
            <label>Full name<input required value={signup.name} onChange={(e) => setSignup({ ...signup, name: e.target.value })} /></label>
            <label>Email<input required type="email" value={signup.email} onChange={(e) => setSignup({ ...signup, email: e.target.value })} /></label>
            <label>Password<input required type="password" value={signup.password} onChange={(e) => setSignup({ ...signup, password: e.target.value })} /></label>
            <label>Phone<input required value={signup.phone} onChange={(e) => setSignup({ ...signup, phone: e.target.value })} /></label>
            <label>Title<input required value={signup.title} onChange={(e) => setSignup({ ...signup, title: e.target.value })} /></label>
            <label>
              Clinic
              <select required value={signup.clinicId} onChange={(e) => setSignup({ ...signup, clinicId: e.target.value })}>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <button className="primary-button" type="submit">Create staff account</button>
          </form>
        )}
        {error && <div className="notice">{error}</div>}
      </section>
      <AppFooter onDark />
    </main>
  );
}

// ─── Dashboard ───────────────────────────────────────────────────────────────

function Dashboard({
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
  const allSessions = data.therapySessions
    .filter((s) => s.sessionType === 'clinic')
    .filter((s) => clinicFilter === 'all' || s.clinicId === clinicFilter);
  const dashboardPatients = data.patients
    .filter((p) => p.clinicId !== null)
    .filter((p) => clinicFilter === 'all' || p.clinicId === clinicFilter);

  // ── KPI numbers ──
  const completedSess    = allSessions.filter((s) => s.status === 'completed').length;
  const scheduledSess    = allSessions.filter((s) => s.status === 'scheduled').length;
  const cancelledSess    = allSessions.filter((s) => s.status === 'cancelled').length;
  const noShowSess       = allSessions.filter((s) => s.status === 'no_show').length;
  const visiblePaymentPatientIds = new Set(allSessions.map((s) => s.patientId));
  const visiblePayments = allData.payments.filter((payment) => visiblePaymentPatientIds.has(payment.patientId));
  // Actual revenue — money actually recorded in the payment ledger
  const actualRevenue = visiblePayments.reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  // Estimated revenue — scheduled sessions where an expected amount was pre-recorded
  const estimatedRevenue = allSessions
    .filter((s) => s.status === 'scheduled' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);
  const activePatients = dashboardPatients.filter((p) => p.active).length;
  const todayClinic    = allSessions.filter((s) => sessionOnDate(s.scheduledAt, today) && s.sessionType === 'clinic').length;
  const clinicSessions = allSessions.filter((s) => s.sessionType === 'clinic').length;
  const totalSessions  = allSessions.length;
  const completionRate = totalSessions > 0 ? Math.round((completedSess / totalSessions) * 100) : 0;

  // ── Weekly volume (last 7 days) ──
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

  // ── Revenue last 7 days ──
  const weeklyRevenue = weekDays.map((dateStr) => ({
    dateStr,
    amount: visiblePayments
      .filter((payment) => sessionOnDate(payment.paidAt, dateStr))
      .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0),
  }));
  const maxRevenue = Math.max(...weeklyRevenue.map((d) => d.amount), 1);

  // ── This month revenue per clinic ──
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

  // ── Clinic expenses (filtered by clinic) ──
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

  // ── Upcoming list ──
  const upcoming = allSessions
    .filter((s) => s.status === 'scheduled' && s.scheduledAt >= today)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 5);

  // ── Recent patients ──
  const recentPatients = dashboardPatients.slice(0, 5);

  const pendingStaff = allData.profiles.filter((p) => p.status === 'pending');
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
        <MetricCard icon={Users}        label="Active patients"    value={activePatients.toString()} accent="teal"
          sub="View patient list"
          onClick={() => onNavigate('patients', { patientScope: scopedClinicId ? undefined : 'clinics', clinicId: scopedClinicId, patientActive: 'active' })} />
        <MetricCard icon={DollarSign}   label="Actual revenue"     value={formatCurrency(actualRevenue)}    accent="green"
          sub="Completed sessions with payment" />
        <MetricCard icon={TrendingUp}   label="Estimated revenue"  value={estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}
          accent="blue" sub="Scheduled sessions (pre-set)" />
        <MetricCard icon={CalendarDays} label="Clinic sessions today" value={todayClinic.toString()} accent="amber"
          sub="Open calendar" onClick={showCalendar} />
        <MetricCard icon={Activity}     label="Completion rate"    value={`${completionRate}%`} accent="teal"
          sub="View completed sessions" onClick={() => showSessions('completed')} />
      </section>

      {/* ── Row 2: Charts ── */}
      <section className="dash-charts-row">

        {/* Weekly volume bar chart */}
        <div className="panel dash-chart-panel">
          <PanelTitle title="Weekly volume" subtitle="Sessions per day — last 7 days" />
          <div className="bar-chart">
            {weeklyVolume.map((day) => {
              const total = day.clinic;
              const clinicPct = maxWeekly > 0 ? (day.clinic / maxWeekly) * 100 : 0;
              const isToday   = day.dateStr === today;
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

      {/* ── Row 3: Status summary numbers + clinic bars ── */}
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

      {/* ── Row 3b: Clinic expenses ── */}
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

      <section className="dash-expenses-charts-row">
        <div className="panel">
          <PanelTitle title="Expenses by category" subtitle={`This month · ${thisMonth}`} />
          {expensesByCategory.length === 0 ? (
            <EmptyState message="No expenses recorded this month" />
          ) : (
            <div className="horiz-bars">
              {expensesByCategory.map(({ cat, total }) => (
                <div key={cat} className="horiz-bar-row">
                  <span className="horiz-bar-label">{cat}</span>
                  <div className="horiz-bar-track">
                    <div
                      className="horiz-bar-fill expense"
                      style={{ width: `${maxExpenseCategory > 0 ? (total / maxExpenseCategory) * 100 : 0}%` }}
                    />
                  </div>
                  <div className="horiz-bar-meta">
                    <span className="revenue-badge expense">{formatCurrency(total)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {clinicFilter === 'all' && (
          <div className="panel">
            <PanelTitle title="Expenses by clinic" subtitle={`This month · ${thisMonth}`} />
            {clinicExpenses.every((c) => c.amount === 0) ? (
              <EmptyState message="No expenses recorded this month" />
            ) : (
              <div className="horiz-bars">
                {clinicExpenses.filter((c) => c.amount > 0).map(({ clinic, amount }) => (
                  <div key={clinic.id} className="horiz-bar-row">
                    <span className="horiz-bar-label">{clinic.name}</span>
                    <div className="horiz-bar-track">
                      <div
                        className="horiz-bar-fill expense"
                        style={{ width: `${maxClinicExpense > 0 ? (amount / maxClinicExpense) * 100 : 0}%` }}
                      />
                    </div>
                    <div className="horiz-bar-meta">
                      <span className="revenue-badge expense">{formatCurrency(amount)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Row 4: Upcoming + recent patients ── */}
      <section className="dash-lists-row">
        <div className="panel">
          <PanelTitle title="Upcoming sessions" subtitle="Next 5 scheduled" />
          {upcoming.length === 0 ? (
            <EmptyState message="No upcoming sessions" />
          ) : (
            <div className="compact-list">
              {upcoming.map((session) => {
                const patient = data.patients.find((p) => p.id === session.patientId);
                return (
                  <div key={session.id} className="compact-row">
                    <span className={`compact-type-dot ${session.sessionType}`} />
                    <div className="compact-info">
                      <TherapyTypeSummary value={session.therapyType} compact />
                      <small>{patient ? patientDisplayName(patient) : '—'}{patient?.gender ? ` · ${patient.gender}` : ''} · {formatDateTime(session.scheduledAt)}</small>
                    </div>
                    <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel">
          <PanelTitle title="Recent patients" subtitle="Click to open record" />
          {recentPatients.length === 0 ? (
            <EmptyState message="No patients yet" />
          ) : (
            <div className="compact-list">
              {recentPatients.map((patient) => {
                const sessCount = allSessions.filter((s) => s.patientId === patient.id).length;
                return (
                  <button key={patient.id} className="compact-row clickable" onClick={() => onOpenPatient(patient.id)}>
                    <span className="compact-avatar">{nameInitial(patient.name)}</span>
                    <div className="compact-info">
                      <strong>{patientDisplayName(patient)} <span className="patient-gender-chip">{patient.gender}</span></strong>
                      <small>{patientCaseSummary(patient).slice(0, 40)}{patientCaseSummary(patient).length > 40 ? '…' : ''}</small>
                    </div>
                    <span className="compact-count">{sessCount} sess.</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel">
          <PanelTitle title="Recent expenses" subtitle="Latest clinic costs" />
          {recentExpenses.length === 0 ? (
            <EmptyState message="No expenses recorded yet" />
          ) : (
            <div className="compact-list">
              {recentExpenses.map((expense) => {
                const clinic = data.clinics.find((c) => c.id === expense.clinicId);
                return (
                  <div key={expense.id} className="compact-row">
                    <span className="compact-type-dot expense" />
                    <div className="compact-info">
                      <strong>{expense.category}</strong>
                      <small>
                        {clinic?.name ?? 'Clinic'} · {formatDate(expense.date)}
                        {expense.notes ? ` · ${expense.notes.slice(0, 36)}${expense.notes.length > 36 ? '…' : ''}` : ''}
                      </small>
                    </div>
                    <span className="revenue-badge expense">{formatCurrency(expense.amount)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ── Donut chart (pure SVG) ──
function DonutChart({
  segments, total, centerLabel, centerSub,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  total: number;
  centerLabel: string;
  centerSub: string;
}) {
  const size = 120;
  const strokeWidth = 22;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const arcs = segments.map((seg) => {
    const pct = total > 0 ? seg.value / total : 0;
    const dash = pct * circumference;
    const gap  = circumference - dash;
    const arc  = { ...seg, dash, gap, offset: offset * circumference };
    offset += pct;
    return arc;
  });

  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {total === 0 ? (
          <circle
            cx={size / 2} cy={size / 2} r={r}
            fill="none" stroke="var(--border)" strokeWidth={strokeWidth}
          />
        ) : (
          arcs.map((arc) => (
            <circle
              key={arc.label}
              cx={size / 2} cy={size / 2} r={r}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${arc.dash} ${arc.gap}`}
              strokeDashoffset={-arc.offset}
              style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
            />
          ))
        )}
        <text x={size / 2} y={size / 2 - 5} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--ink)">
          {centerLabel}
        </text>
        <text x={size / 2} y={size / 2 + 14} textAnchor="middle" fontSize="11" fill="var(--muted)">
          {centerSub}
        </text>
      </svg>
    </div>
  );
}

// ─── Home Dashboard ───────────────────────────────────────────────────────────

function HomeDashboard({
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

// ─── Patients View ────────────────────────────────────────────────────────────

function PatientsView({
  data, allClinics, profiles, intent, onGoToAddPatient, onOpenPatient,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  allClinics: Clinic[];
  profiles: Profile[];
  intent?: NavIntent;
  onGoToAddPatient: () => void;
  onOpenPatient: (patientId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [clinicFilter, setClinicFilter] = useState(intent?.patientScope ?? intent?.clinicId ?? 'all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>(intent?.patientActive ?? 'all');
  const homeVisitPatientIds = new Set(data.therapySessions.filter((s) => s.sessionType === 'home').map((s) => s.patientId));

  const filtered = data.patients
    .filter((p) => {
      if (clinicFilter === 'all') return true;
      if (clinicFilter === 'home') return isHomeOnlyPatient(p);
      if (clinicFilter === 'clinics') return p.clinicId !== null;
      if (clinicFilter === 'home-patients') return Boolean(p.homeVisitDetails) || homeVisitPatientIds.has(p.id);
      return p.clinicId === clinicFilter;
    })
    .filter((p) => activeFilter === 'all' || (activeFilter === 'active' ? p.active : !p.active))
    .filter((p) => [p.name, p.phone, p.caseType, p.condition, p.diagnosis, p.patientHistory].join(' ').toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const aTime = a.createdAt ? Date.parse(a.createdAt) : NaN;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : NaN;
      // Newest patients first; records without a creation date go last.
      return (Number.isFinite(bTime) ? bTime : -Infinity) - (Number.isFinite(aTime) ? aTime : -Infinity)
        || patientDisplayName(a).localeCompare(patientDisplayName(b))
        || a.id.localeCompare(b.id);
    });

  return (
    <section className="panel">
      <div className="toolbar">
        <PanelTitle title="All patients" subtitle={`${filtered.length} of ${data.patients.length} records`} />
        <div className="toolbar-right">
          <div className="search-field">
            <Search size={16} />
            <input placeholder="Search patients…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select
            className="clinic-filter-select"
            value={clinicFilter}
            onChange={(e) => setClinicFilter(e.target.value)}
          >
            <option value="all">All clinics</option>
            <option value="clinics">All clinic patients</option>
            <option value="home">Home only patients</option>
            <option value="home-patients">Home visit patients</option>
            {allClinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            className="clinic-filter-select"
            aria-label="Patient status"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as typeof activeFilter)}
          >
            <option value="all">All patients</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button className="primary-button" type="button" onClick={onGoToAddPatient}>
            <Plus size={16} /> Add patient
          </button>
        </div>
      </div>
      <div className="table">
        {filtered.length === 0 ? (
          <EmptyState message="No patients found" />
        ) : (
          filtered.map((patient) => {
            const sessions = data.therapySessions.filter((s) => s.patientId === patient.id);
            const lastSession = sessions.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
            const homeOnly = isHomeOnlyPatient(patient);
            const hasHomeSessions = sessions.some((s) => s.sessionType === 'home');
            const doctorName = patientDoctorName(patient, profiles) || sessionDoctorName(lastSession, patient, profiles);
            return (
              <button key={patient.id} className="table-row patient-row" onClick={() => onOpenPatient(patient.id)}>
                <span className={`patient-avatar${homeOnly ? ' patient-avatar-home' : ''}`}>{nameInitial(patient.name)}</span>
                <span>
                  <strong className="patient-name-row">
                    {patientDisplayName(patient)}
                    <span className="patient-gender-chip">{patient.gender}</span>
                    {homeOnly && <span className="home-badge-sm" title="Home only patient"><Home size={10} /></span>}
                  </strong>
                  <small>{patientCaseSummary(patient)}{doctorName ? ` · Doctor: ${doctorName}` : ''}</small>
                </span>
                <span>
                  {homeOnly ? (
                    <span className="home-only-label"><Home size={11} /> Home only</span>
                  ) : (
                    <>
                      {clinicName(allClinics, patient.clinicId)}
                      {hasHomeSessions && <span className="home-badge-sm" title="Has home visits"><Home size={10} /></span>}
                    </>
                  )}
                </span>
                <span>{patient.phone}</span>
                <span>
                  {lastSession ? (
                    <span className={`status ${lastSession.status}`}>{statusLabel(lastSession.status)}</span>
                  ) : (
                    <small>No sessions</small>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

// ─── Patient Entry (Add) ──────────────────────────────────────────────────────

function PatientEntryView({
  patients, clinics, staff, currentUser, defaultClinicId, onSavePatient, onOpenPatient, onBack,
}: {
  patients: Patient[];
  clinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  defaultClinicId: string;
  onSavePatient: SavePatient;
  onOpenPatient: (patientId: string) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState<PatientDraft>(() => ({
    ...emptyPatient(defaultClinicId),
    primaryDoctorId: currentUser.id,
    createdByStaffId: currentUser.id,
  }));
  const newPatientId = useRef(createDbId()).current;
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveConflict, setSaveConflict] = useState<{ draft: PatientDraft; matches: PatientDuplicateMatch[] } | null>(null);
  const duplicateMatches = useMemo(
    () => saveConflict?.draft === draft ? saveConflict.matches : findPatientDuplicates(patients, draft),
    [patients, draft, saveConflict],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingRef.current || duplicateMatches.length) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const result = await onSavePatient(draft, null, newPatientId);
      if (result.status === 'saved') onBack();
      else if (result.status === 'duplicate') setSaveConflict({ draft, matches: result.matches });
      else setSaveError(result.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="content-stack patient-entry-page">
      <div className="pe-topbar">
        <button className="ghost-button pe-back-btn" type="button" onClick={onBack} disabled={saving}>
          <ChevronLeft size={16} /> Patients
        </button>
      </div>
      <PatientForm
        title="Add new patient"
        draft={draft}
        setDraft={(next) => {
          setDraft(next);
          setSaveError('');
          setSaveConflict(null);
        }}
        clinics={clinics}
        staff={staff}
        currentUser={currentUser}
        storagePatientId={newPatientId}
        onSubmit={submit}
        onCancel={onBack}
        editing={false}
        mode="entry"
        duplicateMatches={duplicateMatches}
        onOpenPatient={onOpenPatient}
        saving={saving}
        saveError={saveError}
      />
    </div>
  );
}

// ─── Patient Detail ───────────────────────────────────────────────────────────

type HomeVisitSync =
  | { action: 'create'; session: Omit<TherapySession, 'id'> }
  | { action: 'update'; sessionId: string; updates: Partial<TherapySession> }
  | { action: 'none' };

function PatientDetailView({
  data, allClinics, staff, currentUser, defaultClinicId,
  patientId, onSavePatient, onDeletePatient, onSyncHomeVisitLog, onUpdateSession, onDeleteSession,
  onRecordPayment, onUpdatePayment, onDeletePayment, onBack, onGoToAddPatient, onScheduleSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  allClinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  defaultClinicId: string;
  patientId: string;
  onSavePatient: SavePatient;
  onDeletePatient: (patientId: string) => void | Promise<void>;
  onSyncHomeVisitLog: (patientId: string, updatedPatient: PatientDraft, sync: HomeVisitSync) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDeleteSession: (sessionId: string) => void;
  onRecordPayment: (payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'allocations'>) => void;
  onUpdatePayment: (paymentId: string, changes: PaymentChanges) => void;
  onDeletePayment: (paymentId: string) => void;
  onBack: () => void;
  onGoToAddPatient: () => void;
  onScheduleSession: (patientId: string, sessionType: SessionType) => void;
}) {
  const patient = data.patients.find((p) => p.id === patientId);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [draft, setDraft] = useState<PatientDraft>(() => emptyPatient(defaultClinicId));
  const [paymentDraft, setPaymentDraft] = useState({
    amount: '',
    paidAt: todayStr,
    method: 'Cash' as PaymentMethod,
    notes: '',
  });
  const [paymentError, setPaymentError] = useState('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentEditDraft, setPaymentEditDraft] = useState({ amount: '', paidAt: '', method: 'Cash' as PaymentMethod, notes: '' });

  useEffect(() => {
    if (!patient) return;
    const nameParts = splitSalutation(patient.name, patient.salutation);
    setDraft({
      clinicId: patient.clinicId,
      salutation: nameParts.salutation,
      primaryDoctorId: patient.primaryDoctorId ?? '',
      createdByStaffId: patient.createdByStaffId ?? '',
      name: nameParts.name,
      phone: patient.phone,
      dateOfBirth: patient.dateOfBirth,
      age: patient.age ?? '',
      ageMonths: patient.ageMonths ?? '',
      occupation: patient.occupation ?? '',
      gender: patient.gender,
      address: patient.address,
      signs: patient.signs ?? '',
      symptoms: patient.symptoms ?? '',
      patientHistory: patient.patientHistory ?? '',
      caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
      condition: '',
      diagnosis: patient.diagnosis,
      referralSource: patient.referralSource,
      emergencyContact: patient.emergencyContact,
      notes: patient.notes,
      complications: patient.complications ?? '',
      surgeries: patient.surgeries ?? '',
      reports: patient.reports ?? [],
      homeVisitDetails: patient.homeVisitDetails,
    });
  }, [patient]);

  if (!patient) {
    return (
      <section className="panel">
        <PanelTitle title="Patient not found" subtitle="The selected record is no longer available" />
        <div className="button-row">
          <button className="ghost-button" type="button" onClick={onBack}>Back to patients</button>
          <button className="primary-button" type="button" onClick={onGoToAddPatient}>
            <Plus size={16} /> Add patient
          </button>
        </div>
      </section>
    );
  }

  const patientSessions = data.therapySessions
    .filter((s) => s.patientId === patient.id)
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  const completedSessions = patientSessions.filter((s) => s.status === 'completed');
  const scheduledSessions = patientSessions.filter((s) => s.status === 'scheduled');
  const homeVisitSessions = patientSessions.filter((s) => s.sessionType === 'home');
  const clinicSessions    = patientSessions.filter((s) => s.sessionType === 'clinic');
  const totalSpent = data.payments
    .filter((payment) => payment.patientId === patient.id)
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const nextSession = patientSessions
    .filter((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  const patientPayments = data.payments
    .filter((payment) => payment.patientId === patient.id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const credit = patientCredit(patient.id, data.payments);
  const due = patientDue(patient.id, patientSessions, data.payments);
  const totalReceived = patientPayments.reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const totalApplied = patientPayments.reduce((sum, payment) => sum + allocatedTotal(payment), 0);
  const doctorName = patientDoctorName(patient, staff) || sessionDoctorName(nextSession ?? patientSessions[0], patient, staff);
  const addedByName = profileDisplayName(staff, patient.createdByStaffId);

  const paymentAllocationRows = (payment: PaymentRecord) =>
    payment.allocations
      .map((allocation) => {
        const session = patientSessions.find((s) => s.id === allocation.sessionId);
        return { allocation, session };
      })
      .sort((a, b) => (a.session?.scheduledAt ?? '').localeCompare(b.session?.scheduledAt ?? ''));

  const openEdit = () => {
    const nameParts = splitSalutation(patient.name, patient.salutation);
    setDraft({
      clinicId: patient.clinicId,
      salutation: nameParts.salutation,
      primaryDoctorId: patient.primaryDoctorId ?? '',
      createdByStaffId: patient.createdByStaffId ?? '',
      name: nameParts.name,
      phone: patient.phone,
      dateOfBirth: patient.dateOfBirth,
      age: patient.age ?? '',
      ageMonths: patient.ageMonths ?? '',
      occupation: patient.occupation ?? '',
      gender: patient.gender,
      address: patient.address,
      signs: patient.signs ?? '',
      symptoms: patient.symptoms ?? '',
      patientHistory: patient.patientHistory ?? '',
      caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
      condition: '',
      diagnosis: patient.diagnosis,
      referralSource: patient.referralSource,
      emergencyContact: patient.emergencyContact,
      notes: patient.notes,
      complications: patient.complications ?? '',
      surgeries: patient.surgeries ?? '',
      reports: patient.reports ?? [],
      homeVisitDetails: patient.homeVisitDetails,
    });
    setEditing(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSavePatient(draft, patient.id);
    setEditing(false);
  };

  const submitPayment = (e: FormEvent) => {
    e.preventDefault();
    const amount = normalizeMoney(parseFloat(paymentDraft.amount));
    if (!amount || amount <= 0) {
      setPaymentError('Enter an amount of at least ₹1 (whole rupees).');
      return;
    }
    setPaymentError('');
    onRecordPayment({
      patientId: patient.id,
      clinicId: patient.clinicId,
      paidAt: paymentDraft.paidAt,
      amount,
      method: paymentDraft.method,
      notes: paymentDraft.notes,
    });
    setPaymentDraft({ amount: '', paidAt: todayStr, method: 'Cash', notes: '' });
  };

  const startPaymentEdit = (payment: PaymentRecord) => {
    setEditingPaymentId(payment.id);
    setPaymentError('');
    setPaymentEditDraft({
      amount: String(normalizeMoney(payment.amount)),
      paidAt: sessionDateKey(payment.paidAt),
      method: payment.method,
      notes: payment.notes,
    });
  };

  const submitPaymentEdit = (payment: PaymentRecord) => {
    const amount = normalizeMoney(parseFloat(paymentEditDraft.amount));
    if (!amount || amount <= 0 || !paymentEditDraft.paidAt) {
      setPaymentError('Enter an amount of at least ₹1 (whole rupees) and a date.');
      return;
    }
    setPaymentError('');
    // Keep the original time of day when only the date is unchanged.
    const paidAt = paymentEditDraft.paidAt === sessionDateKey(payment.paidAt) ? payment.paidAt : paymentEditDraft.paidAt;
    onUpdatePayment(payment.id, { amount, paidAt, method: paymentEditDraft.method, notes: paymentEditDraft.notes });
    setEditingPaymentId(null);
  };

  const removePayment = (payment: PaymentRecord) => {
    if (!window.confirm(`Delete the ${formatCurrency(normalizeMoney(payment.amount))} payment from ${formatDate(payment.paidAt)}? Sessions it was applied to will show as due again unless other credit covers them.`)) return;
    onDeletePayment(payment.id);
  };

  return (
    <div className="content-stack patient-detail-page">
      <div className="pp-topbar">
        <button className="ghost-button pp-back-btn" type="button" onClick={onBack}>
          <ChevronLeft size={16} /> Patients
        </button>
        <div className="pp-topbar-actions">
          <button className="secondary-button" type="button" onClick={() => (editing ? setEditing(false) : openEdit())}>
            {editing ? <><X size={15} /> Close edit</> : <><ClipboardList size={15} /> Edit record</>}
          </button>
          <button
            className="danger-button"
            type="button"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try { await onDeletePatient(patient.id); } finally { setDeleting(false); }
            }}
          >
            {deleting ? <Loader2 size={15} className="icon-spin" /> : <Trash2 size={15} />}
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>

      {/* ── Hero header ── */}
      <section className="pp-hero">
        <div className="pp-hero-accent" />
        <div className="pp-hero-body">
          <div className="pp-hero-main">
            <div className="pp-avatar">{nameInitial(patient.name)}</div>
            <div className="pp-identity">
              <p className="pp-eyebrow">{patient.clinicId ? clinicName(allClinics, patient.clinicId) : 'Home only patient'}</p>
              <h1 className="pp-name">{patientDisplayName(patient)}</h1>
              <p className="pp-diagnosis">{patientCaseSummary(patient)}</p>
              <div className="pp-badges">
                <span className="pp-badge">{patient.gender}</span>
                {patientAgeValue(patient) && <span className="pp-badge">{patientAgeValue(patient)}</span>}
                <span className={`pp-badge pp-badge-${patient.active ? 'active' : 'inactive'}`}>
                  {patient.active ? 'Active' : 'Inactive'}
                </span>
                {doctorName && (
                  <span className="pp-badge"><UserCheck size={11} /> Doctor: {doctorName}</span>
                )}
                {addedByName && addedByName !== doctorName && (
                  <span className="pp-badge"><ClipboardList size={11} /> Added by: {addedByName}</span>
                )}
                {patientAddedOn(patient.createdAt) && (
                  <span className="pp-badge"><CalendarDays size={11} /> Added on: {patientAddedOn(patient.createdAt)}</span>
                )}
                {homeVisitSessions.length > 0 && (
                  <span className="pp-badge pp-badge-home"><Home size={11} /> Home visits</span>
                )}
              </div>
            </div>
          </div>
          <div className="pp-hero-actions">
            <button className="secondary-button" type="button" onClick={() => setShowInvoice(true)}>
              <FileText size={15} /> Generate invoice
            </button>
            <button className="primary-button" onClick={() => onScheduleSession(patient.id, 'clinic')}>
              <Stethoscope size={15} /> Schedule clinic
            </button>
            <button className="amber-button" onClick={() => onScheduleSession(patient.id, 'home')}>
              <Home size={15} /> Schedule home
            </button>
          </div>
        </div>

        {/* Quick stats strip */}
        <div className="pp-stats-strip">
          <div className="pp-stat">
            <CalendarDays size={16} />
            <div><strong>{patientSessions.length}</strong><span>Total sessions</span></div>
          </div>
          <div className="pp-stat">
            <Check size={16} />
            <div><strong>{completedSessions.length}</strong><span>Completed</span></div>
          </div>
          <div className="pp-stat">
            <Activity size={16} />
            <div><strong>{scheduledSessions.length}</strong><span>Scheduled</span></div>
          </div>
          <div className="pp-stat">
            <DollarSign size={16} />
            <div><strong>{formatCurrency(totalSpent)}</strong><span>Total paid</span></div>
          </div>
          {nextSession && (
            <div className="pp-stat pp-stat-next">
              <Clock size={16} />
              <div><strong>{formatDateTime(nextSession.scheduledAt)}</strong><span>Next visit</span></div>
            </div>
          )}
        </div>
      </section>

      {/* ── Contact & info cards ── */}
      <div className="pp-info-grid">
        <div className="pp-info-card pp-info-card-doctor">
          <UserCheck size={15} className="pp-info-icon" />
          <span className="pp-info-label">Doctor / therapist</span>
          <span className="pp-info-value">{doctorName || 'Not assigned'}</span>
          {addedByName && addedByName !== doctorName && (
            <small className="pp-info-subvalue">Added by {addedByName}</small>
          )}
        </div>
        <div className="pp-info-card">
          <Phone size={15} className="pp-info-icon" />
          <span className="pp-info-label">Phone</span>
          <span className="pp-info-value">{patient.phone || '—'}</span>
        </div>
        <div className="pp-info-card">
          <MapPin size={15} className="pp-info-icon" />
          <span className="pp-info-label">Address</span>
          <span className="pp-info-value">{patient.address || '—'}</span>
        </div>
        <div className="pp-info-card">
          <UserCheck size={15} className="pp-info-icon" />
          <span className="pp-info-label">Emergency contact</span>
          <span className="pp-info-value">{patient.emergencyContact || '—'}</span>
        </div>
        <div className="pp-info-card">
          <ExternalLink size={15} className="pp-info-icon" />
          <span className="pp-info-label">Referral source</span>
          <span className="pp-info-value">{patient.referralSource || '—'}</span>
        </div>
        <div className="pp-info-card">
          <User size={15} className="pp-info-icon" />
          <span className="pp-info-label">Occupation</span>
          <span className="pp-info-value">{patient.occupation || '—'}</span>
        </div>
        <div className="pp-info-card">
          <Calendar size={15} className="pp-info-icon" />
          <span className="pp-info-label">Age / DOB</span>
          <span className="pp-info-value">
            {patientAgeValue(patient)
              ? patient.dateOfBirth
                ? `${patientAgeValue(patient)} · ${formatDate(patient.dateOfBirth)}`
                : patientAgeValue(patient)
              : '—'}
          </span>
        </div>
        <div className="pp-info-card">
          <Stethoscope size={15} className="pp-info-icon" />
          <span className="pp-info-label">Session mix</span>
          <span className="pp-info-value">{clinicSessions.length} clinic · {homeVisitSessions.length} home</span>
        </div>
      </div>

      {/* ── Two-column body ── */}
      <div className="pp-body-grid">

        {/* Left: clinical + home visit */}
        <div className="pp-body-col">

          {/* Clinical overview */}
          {(patient.patientHistory || patientCaseCondition(patient) || patient.diagnosis || patient.signs || patient.symptoms || patient.complications || patient.surgeries || patient.notes) && (
            <section className="panel pp-section">
              <PanelTitle title="Clinical overview" subtitle="History, case / condition and diagnosis" />
              {(patient.patientHistory || patientCaseCondition(patient) || patient.diagnosis) && (
                <div className="pp-clinical-grid">
                  {patient.patientHistory && (
                    <div className="pp-clinical-block">
                      <span className="pp-clinical-label">Patient history</span>
                      <p>{patient.patientHistory}</p>
                    </div>
                  )}
                  {patientCaseCondition(patient) && (
                    <div className="pp-clinical-block">
                      <span className="pp-clinical-label">Case / condition</span>
                      <p>{patientCaseCondition(patient)}</p>
                    </div>
                  )}
                  {patient.diagnosis && (
                    <div className="pp-clinical-block">
                      <span className="pp-clinical-label">Diagnosis</span>
                      <p>{patient.diagnosis}</p>
                    </div>
                  )}
                </div>
              )}
              {(patient.signs || patient.symptoms) && (
                <div className="pp-clinical-grid">
                  {patient.signs && (
                    <div className="pp-clinical-block pp-clinical-signs">
                      <span className="pp-clinical-label">Signs</span>
                      <p>{patient.signs}</p>
                    </div>
                  )}
                  {patient.symptoms && (
                    <div className="pp-clinical-block pp-clinical-symptoms">
                      <span className="pp-clinical-label">Symptoms</span>
                      <p>{patient.symptoms}</p>
                    </div>
                  )}
                </div>
              )}
              {(patient.complications || patient.surgeries) && (
                <div className="pp-clinical-tags">
                  {patient.complications && (
                    <div className="pp-tag pp-tag-warn"><strong>Complications:</strong> {patient.complications}</div>
                  )}
                  {patient.surgeries && (
                    <div className="pp-tag pp-tag-surgery"><strong>Surgeries:</strong> {patient.surgeries}</div>
                  )}
                </div>
              )}
              {patient.notes && (
                <div className="pp-notes-block">
                  <span className="pp-clinical-label">General notes</span>
                  <p>{patient.notes}</p>
                </div>
              )}
            </section>
          )}

          {/* Home visit panel */}
          {(homeVisitSessions.length > 0 || patient.homeVisitDetails) && (
            <HomeVisitPanel
              patient={patient}
              homeVisitSessions={homeVisitSessions}
              staff={staff}
              onToggleHomeLog={(date, record) => {
                const hvd   = patient.homeVisitDetails ?? emptyHomeVisitDetails();
                const log   = hvd.homeSessionLog ?? [];
                const notes = { ...(hvd.homeSessionNotes ?? {}) };
                const buildPayload = (newHvd: HomeVisitDetails): PatientDraft => ({
                  clinicId: patient.clinicId, salutation: patient.salutation ?? '',
                  primaryDoctorId: patient.primaryDoctorId ?? '', createdByStaffId: patient.createdByStaffId ?? '',
                  name: patient.name, phone: patient.phone,
                  dateOfBirth: patient.dateOfBirth, age: patient.age ?? '', ageMonths: patient.ageMonths ?? '', occupation: patient.occupation ?? '', gender: patient.gender, address: patient.address,
                  signs: patient.signs ?? '', symptoms: patient.symptoms ?? '',
                  patientHistory: patient.patientHistory ?? '', caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
                  condition: '',
                  diagnosis: patient.diagnosis, referralSource: patient.referralSource,
                  emergencyContact: patient.emergencyContact, notes: patient.notes,
                  complications: patient.complications ?? '', surgeries: patient.surgeries ?? '',
                  reports: patient.reports ?? [], homeVisitDetails: newHvd,
                });
                if (record === null) {
                  const matchingSession = patientSessions.find(
                    (s) => s.sessionType === 'home' && sessionOnDate(s.scheduledAt, date) && s.status === 'completed'
                  );
                  if (!window.confirm(`Undo the home visit on ${formatDate(date)}?${matchingSession ? ' The visit goes back to scheduled and any payment applied to it returns to the patient\'s credit.' : ''}`)) return;
                  delete notes[date];
                  const updated: HomeVisitDetails = { ...hvd, homeSessionLog: log.filter((d) => d !== date), homeSessionNotes: notes };
                  onSyncHomeVisitLog(patient.id, buildPayload(updated),
                    matchingSession
                      ? { action: 'update', sessionId: matchingSession.id, updates: { status: 'scheduled', completedAt: null } }
                      : { action: 'none' }
                  );
                } else {
                  notes[date] = record;
                  const updated: HomeVisitDetails = { ...hvd, homeSessionLog: log.includes(date) ? log : [...log, date], homeSessionNotes: notes };
                  const existingSession = patientSessions.find((s) => s.sessionType === 'home' && sessionOnDate(s.scheduledAt, date));
                  onSyncHomeVisitLog(patient.id, buildPayload(updated),
                    existingSession
                      ? { action: 'update', sessionId: existingSession.id, updates: {
                          status: 'completed', completedAt: existingSession.completedAt ?? buildLocalDateTime(date, '12:00'),
                          treatmentNotes: record.notes, amountCollected: record.amount ?? existingSession.amountCollected,
                        }}
                      : { action: 'create', session: {
                          patientId: patient.id, clinicId: null,
                          sessionType: 'home', therapyType: 'Home Visit', therapyLevel: 'basic',
                          assignedStaffId: patient.primaryDoctorId || currentUser.id, scheduledAt: buildLocalDateTime(date, '09:00'),
                          status: 'completed', completedAt: buildLocalDateTime(date, '09:00'),
                          notes: '', treatmentNotes: record.notes, amountCollected: record.amount,
                        }}
                  );
                }
              }}
            />
          )}
        </div>

        {/* Right: reports + payments */}
        <div className="pp-body-col pp-side-col">
          <section className="panel pp-section">
            <PanelTitle title="Reports & documents" subtitle={`${(patient.reports ?? []).length} attached`} />
            {(patient.reports ?? []).length === 0 ? (
              <EmptyState message="No reports yet. Use Edit record to attach documents." />
            ) : (
              <div className="pp-reports-grid">
                {(patient.reports ?? []).map((report) => (
                  <div key={report.id} className="pp-report-card">
                    <div className="pp-report-icon"><FileText size={20} /></div>
                    <div className="pp-report-body">
                      <strong>{report.title}</strong>
                      <small>{formatDate(report.date)}</small>
                      {report.fileName && <span className="pp-report-file">{report.fileName}</span>}
                      {report.notes && <p className="pp-report-notes">{report.notes}</p>}
                    </div>
                    {report.fileUrl && <ReportDownloadButton report={report} />}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel pp-section pp-sessions-panel pp-payments-panel">
            <details className="pp-sessions-disclosure pp-payment-disclosure">
              <summary>
                <div className="pp-sessions-summary-head">
                  <div>
                    <h3>Payment ledger</h3>
                    <p>{patientPayments.length} payments · {formatCurrency(due)} due · {formatCurrency(credit)} credit</p>
                  </div>
                  <span className="pp-expand-pill"><ChevronRight size={14} /> View ledger</span>
                </div>
                <div className="pp-session-summary-grid pp-payment-summary-grid">
                  <div className="pp-session-summary-card payment-summary-card received">
                    <Receipt size={15} />
                    <span>Received</span>
                    <strong>{formatCurrency(totalReceived)}</strong>
                  </div>
                  <div className="pp-session-summary-card payment-summary-card applied">
                    <Check size={15} />
                    <span>Applied</span>
                    <strong>{formatCurrency(totalApplied)}</strong>
                  </div>
                  <div className="pp-session-summary-card payment-summary-card credit">
                    <TrendingUp size={15} />
                    <span>Credit</span>
                    <strong>{formatCurrency(credit)}</strong>
                  </div>
                  <div className="pp-session-summary-card payment-summary-card due">
                    <DollarSign size={15} />
                    <span>Due</span>
                    <strong>{formatCurrency(due)}</strong>
                  </div>
                </div>
              </summary>
              <div className="payment-ledger-body">
                <form className="payment-form" onSubmit={submitPayment}>
                  <div className="payment-form-head">
                    <strong>Record payment</strong>
                    <small>Advance or later payments auto-apply to oldest dues.</small>
                  </div>
                  <div className="form-two-col">
                    <label>
                      Amount received (₹)
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        value={paymentDraft.amount}
                        onChange={(e) => setPaymentDraft({ ...paymentDraft, amount: e.target.value })}
                        placeholder="0"
                      />
                    </label>
                    <label>
                      Date
                      <input
                        type="date"
                        value={paymentDraft.paidAt}
                        onChange={(e) => setPaymentDraft({ ...paymentDraft, paidAt: e.target.value })}
                      />
                    </label>
                    <label>
                      Method
                      <select
                        value={paymentDraft.method}
                        onChange={(e) => setPaymentDraft({ ...paymentDraft, method: e.target.value as PaymentMethod })}
                      >
                        {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                      </select>
                    </label>
                    <label>
                      Notes
                      <input
                        value={paymentDraft.notes}
                        onChange={(e) => setPaymentDraft({ ...paymentDraft, notes: e.target.value })}
                        placeholder="Reference, package, remarks..."
                      />
                    </label>
                  </div>
                  {paymentError && !editingPaymentId && <p className="form-error" role="alert">{paymentError}</p>}
                  <button className="primary-button" type="submit"><DollarSign size={14} /> Record payment</button>
                </form>
                <div className="payment-history-block">
                  <div className="payment-form-head">
                    <strong>Payment history</strong>
                    <small>{patientPayments.length === 0 ? 'No payments recorded yet.' : 'Applied amounts and remaining credit'}</small>
                  </div>
                  {patientPayments.length === 0 ? (
                    <EmptyState message="No payments recorded yet." />
                  ) : (
                    <div className="payment-history-list">
                      {patientPayments.map((payment) => {
                        const applied = allocatedTotal(payment);
                        const remaining = Math.max(0, normalizeMoney(payment.amount) - applied);
                        const rows = paymentAllocationRows(payment);
                        return (
                          <div key={payment.id} className="payment-history-row">
                            <div className="pp-session-date payment-history-date">
                              <span className="pp-session-day">{new Intl.DateTimeFormat('en', { day: 'numeric' }).format(parseAppDate(payment.paidAt))}</span>
                              <span className="pp-session-mon">{new Intl.DateTimeFormat('en', { month: 'short' }).format(parseAppDate(payment.paidAt))}</span>
                            </div>
                            <div className="payment-history-main">
                              <div className="payment-history-heading">
                                <div>
                                  <strong>{formatCurrency(normalizeMoney(payment.amount))}</strong>
                                  <small>{payment.method}</small>
                                </div>
                                <div className="payment-history-totals">
                                  <span className="payment-allocation-note">Applied {formatCurrency(applied)}</span>
                                  {remaining > 0 && <span className="payment-credit-note">Credit {formatCurrency(remaining)}</span>}
                                  {!payment.id.startsWith('legacy-payment-') && editingPaymentId !== payment.id && (
                                    <span className="payment-row-actions">
                                      <button type="button" className="ghost-button icon-only" title="Edit payment" aria-label="Edit payment"
                                        onClick={() => startPaymentEdit(payment)}><Pencil size={12} /></button>
                                      <button type="button" className="ghost-button icon-only" title="Delete payment" aria-label="Delete payment"
                                        onClick={() => removePayment(payment)}><Trash2 size={12} /></button>
                                    </span>
                                  )}
                                </div>
                              </div>
                              {editingPaymentId === payment.id && (
                                <div className="payment-form payment-edit-form">
                                  <div className="form-two-col">
                                    <label>
                                      Amount (₹)
                                      <input type="number" min="1" step="1" value={paymentEditDraft.amount}
                                        onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, amount: e.target.value })} />
                                    </label>
                                    <label>
                                      Date
                                      <input type="date" value={paymentEditDraft.paidAt}
                                        onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, paidAt: e.target.value })} />
                                    </label>
                                    <label>
                                      Method
                                      <select value={paymentEditDraft.method}
                                        onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, method: e.target.value as PaymentMethod })}>
                                        {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                                      </select>
                                    </label>
                                    <label>
                                      Notes
                                      <input value={paymentEditDraft.notes}
                                        onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, notes: e.target.value })} />
                                    </label>
                                  </div>
                                  {paymentError && <p className="form-error" role="alert">{paymentError}</p>}
                                  <div className="payment-edit-actions">
                                    <button type="button" className="ghost-button" onClick={() => { setEditingPaymentId(null); setPaymentError(''); }}>
                                      <X size={14} /> Cancel
                                    </button>
                                    <button type="button" className="primary-button" onClick={() => submitPaymentEdit(payment)}>
                                      <Check size={14} /> Save payment
                                    </button>
                                  </div>
                                </div>
                              )}
                              {payment.notes && <small className="payment-history-notes">{payment.notes}</small>}
                              {rows.length > 0 ? (
                                <div className="payment-allocation-list">
                                  {rows.map(({ allocation, session }) => (
                                    <div key={`${payment.id}-${allocation.sessionId}`} className="payment-allocation-row">
                                      <span>
                                        {session
                                          ? `${formatDate(session.scheduledAt)} · ${formatTherapyTypeDisplay(session.therapyType)}`
                                          : 'Removed session'}
                                      </span>
                                      <strong>{formatCurrency(normalizeMoney(allocation.amount))}</strong>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <small className="payment-history-notes">No session allocation yet. This amount is available as advance credit.</small>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </details>
          </section>
        </div>
      </div>

      <section className="panel pp-section pp-sessions-panel">
        <details className="pp-sessions-disclosure">
          <summary>
            <div className="pp-sessions-summary-head">
              <div>
                <h3>Session summary</h3>
                <p>{patientSessions.length} sessions · {completedSessions.length} completed · {scheduledSessions.length} scheduled</p>
              </div>
              <span className="pp-expand-pill"><ChevronRight size={14} /> View details</span>
            </div>
            <div className="pp-session-summary-grid">
              <div className="pp-session-summary-card">
                <CalendarDays size={15} />
                <span>Total</span>
                <strong>{patientSessions.length}</strong>
              </div>
              <div className="pp-session-summary-card">
                <Check size={15} />
                <span>Completed</span>
                <strong>{completedSessions.length}</strong>
              </div>
              <div className="pp-session-summary-card">
                <Activity size={15} />
                <span>Scheduled</span>
                <strong>{scheduledSessions.length}</strong>
              </div>
              <div className="pp-session-summary-card">
                <Stethoscope size={15} />
                <span>Mix</span>
                <strong>{clinicSessions.length} / {homeVisitSessions.length}</strong>
              </div>
            </div>
          </summary>
          {patientSessions.length === 0 ? (
            <EmptyState message="No sessions recorded yet." />
          ) : (
            <div className="pp-session-list">
              {patientSessions.map((session) => {
                const sessionDoctor = sessionDoctorName(session, patient, staff);
                return (
                  <div key={session.id} className={`pp-session-item status-${session.status}`}>
                    <div className="pp-session-date">
                      <span className="pp-session-day">{new Intl.DateTimeFormat('en', { day: 'numeric' }).format(parseScheduledAt(session.scheduledAt))}</span>
                      <span className="pp-session-mon">{new Intl.DateTimeFormat('en', { month: 'short' }).format(parseScheduledAt(session.scheduledAt))}</span>
                    </div>
                    <div className="pp-session-body">
                      <div className="pp-session-top">
                        <TherapyTypeSummary value={session.therapyType} compact />
                        <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                      </div>
                      <div className="pp-session-meta">
                        {session.sessionType === 'home'
                          ? <span className="badge badge-amber"><Home size={10} /> Home</span>
                          : <span className="badge badge-teal"><Stethoscope size={10} /> Clinic</span>}
                        <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                        <span className="pp-session-time"><Clock size={10} /> {formatDateTime(session.scheduledAt)}</span>
                        {sessionDoctor && <span className="pp-session-time"><UserCheck size={10} /> {sessionDoctor}</span>}
                      </div>
                      {session.treatmentNotes && (
                        <p className="pp-session-notes">{session.treatmentNotes}</p>
                      )}
                    </div>
                    {session.amountCollected !== null && session.status === 'completed' && (
                      <span className="revenue-badge pp-session-amount">{formatCurrency(session.amountCollected)}</span>
                    )}
                    {session.amountCollected !== null && session.status === 'scheduled' && (
                      <span className="revenue-badge est pp-session-amount">Est. {formatCurrency(session.amountCollected)}</span>
                    )}
                    <PaymentBadge session={session} payments={data.payments} />
                    <div className="pp-session-actions">
                      <button
                        className="secondary-button icon-only"
                        title={editSessionTitle(session.status)}
                        onClick={() => setEditingSession(session)}
                      >
                        <ClipboardList size={12} />
                      </button>
                      {session.status === 'scheduled' && (
                        <button
                          className="danger-button icon-only"
                          title="Delete scheduled session"
                          onClick={() => void onDeleteSession(session.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </details>
      </section>

      {/* Edit form modal */}
      {editing && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setEditing(false); }}>
          <PatientForm
            title="Update patient record"
            draft={draft}
            setDraft={setDraft}
            clinics={currentUser.role === 'admin' ? allClinics.filter((c) => c.active) : data.clinics}
            staff={staff}
            currentUser={currentUser}
            storagePatientId={patient.id}
            onSubmit={submit}
            onCancel={() => setEditing(false)}
            editing
          />
        </div>
      )}

      {showInvoice && (
        <InvoiceModal
          patient={patient}
          sessions={data.therapySessions}
          payments={data.payments}
          clinics={allClinics}
          profiles={staff}
          onClose={() => setShowInvoice(false)}
        />
      )}

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}
    </div>
  );
}

// ─── Home Visit Panel ─────────────────────────────────────────────────────────

function HomeVisitPanel({
  patient, homeVisitSessions, staff, onToggleHomeLog,
}: {
  patient: Patient;
  homeVisitSessions: TherapySession[];
  staff: Profile[];
  onToggleHomeLog: (date: string, record: { notes: string; amount: number | null } | null) => void;
}) {
  const hvd = patient.homeVisitDetails;
  const now = new Date();
  const [logYear, setLogYear] = useState(now.getFullYear());
  const [logMonth, setLogMonth] = useState(now.getMonth());
  const log = hvd?.homeSessionLog ?? [];
  const sessionNotes = hvd?.homeSessionNotes ?? {};

  // Mark-done popup state
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [popupForm, setPopupForm] = useState({ notes: '', amount: '' });

  const openMarkDone = (dateStr: string) => {
    const existing = sessionNotes[dateStr];
    const scheduledFee = homeVisitSessions.find((s) => sessionOnDate(s.scheduledAt, dateStr))?.amountCollected;
    const amount = existing?.amount ?? scheduledFee;
    setPopupForm({
      notes:  existing?.notes  ?? '',
      amount: amount != null ? String(amount) : '',
    });
    setPendingDate(dateStr);
  };

  const submitMarkDone = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingDate) return;
    onToggleHomeLog(pendingDate, {
      notes:  popupForm.notes,
      amount: popupForm.amount !== '' ? parseFloat(popupForm.amount) : null,
    });
    setPendingDate(null);
    setPopupForm({ notes: '', amount: '' });
  };

  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(logYear, logMonth));
  const firstDay = new Date(logYear, logMonth, 1).getDay();
  const daysInMonth = new Date(logYear, logMonth + 1, 0).getDate();
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  const prevLogMonth = () => { if (logMonth === 0) { setLogMonth(11); setLogYear((y) => y - 1); } else setLogMonth((m) => m - 1); };
  const nextLogMonth = () => { if (logMonth === 11) { setLogMonth(0); setLogYear((y) => y + 1); } else setLogMonth((m) => m + 1); };

  const sessionDates = new Set(homeVisitSessions.map((s) => sessionDateKey(s.scheduledAt)));

  return (
    <section className="panel home-visit-panel">
      {/* Mark-done popup */}
      {pendingDate && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setPendingDate(null); }}>
          <form className="modal-panel" style={{ maxWidth: 420 }} onSubmit={submitMarkDone}>
            <div className="modal-accent modal-accent-teal" />
            <div className="modal-header">
              <div className="modal-header-icon">✅</div>
              <div>
                <h3 className="modal-title">Mark session done</h3>
                <p className="modal-sub">{pendingDate}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setPendingDate(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <label>
              Treatment notes
              <textarea
                rows={3}
                value={popupForm.notes}
                onChange={(e) => setPopupForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Describe treatment performed, exercises, patient response…"
              />
            </label>
              <label>
                Amount collected (₹)
                <input type="number" min="0" step="0.01" value={popupForm.amount}
                  onChange={(e) => setPopupForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0" />
              </label>
            </div>
            <div className="modal-footer">
              <button className="ghost-button" type="button" onClick={() => setPendingDate(null)}><X size={14} /> Cancel</button>
              <button className="primary-button" type="submit"><Check size={14} /> Mark done</button>
            </div>
          </form>
        </div>
      )}

      <PanelTitle title="Home visit record" subtitle={`${homeVisitSessions.length} home sessions scheduled`} />

      {/* Caregiver card */}
      {hvd && (hvd.caregiverName || hvd.homeVisitStartDate) && (
        <div className="caregiver-card">
          <div className="caregiver-icon"><Home size={20} /></div>
          <div className="caregiver-details">
            {hvd.caregiverName && (
              <div className="caregiver-row">
                <strong>Caregiver:</strong>
                <span>{hvd.caregiverName}{hvd.caregiverRelation ? ` (${hvd.caregiverRelation})` : ''}</span>
              </div>
            )}
            {hvd.caregiverPhone && (
              <div className="caregiver-row">
                <strong>Phone:</strong>
                <a href={`tel:${hvd.caregiverPhone}`} className="caregiver-phone">{hvd.caregiverPhone}</a>
              </div>
            )}
            {hvd.homeVisitStartDate && (
              <div className="caregiver-row">
                <strong>Home visit started:</strong><span>{formatDate(hvd.homeVisitStartDate)}</span>
              </div>
            )}
            {hvd.dischargeDate && (
              <div className="caregiver-row">
                <strong>Discharged:</strong><span>{formatDate(hvd.dischargeDate)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily session log calendar */}
      <div className="home-log-section">
        <div className="home-log-header">
          <h4 className="home-log-title">Daily session log</h4>
          <div className="home-log-nav">
            <button className="ghost-button icon-only" type="button" onClick={prevLogMonth}><ChevronLeft size={15} /></button>
            <span className="home-log-month">{monthName}</span>
            <button className="ghost-button icon-only" type="button" onClick={nextLogMonth}><ChevronRight size={15} /></button>
          </div>
          <small className="home-log-hint">Click a day to mark done · click again to undo. Manage multiple-therapy visits in Home Visits.</small>
        </div>
        <div className="home-log-grid">
          {['S','M','T','W','T','F','S'].map((d, i) => (
            <div key={`${d}-${i}`} className="home-log-dow">{d}</div>
          ))}
          {Array.from({ length: totalCells }, (_, i) => {
            const dayNum = i - firstDay + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
              return <div key={`empty-${i}`} className="home-log-cell empty" />;
            }
            const mm = String(logMonth + 1).padStart(2, '0');
            const dd = String(dayNum).padStart(2, '0');
            const dateStr = `${logYear}-${mm}-${dd}`;
            const isDone    = log.includes(dateStr);
            const isSchd    = sessionDates.has(dateStr);
            const isToday   = dateStr === todayStr;
            const hasMultiple = homeVisitSessions.some((s) => (s.combinedTherapies || s.problem !== undefined) && sessionOnDate(s.scheduledAt, dateStr));
            const rec       = sessionNotes[dateStr];
            const tipParts  = [
              isDone ? 'Done' : isSchd ? 'Scheduled' : '',
              rec?.notes  ? `Notes: ${rec.notes}` : '',
              rec?.amount != null ? `₹${rec.amount}` : '',
            ].filter(Boolean);
            return (
              <button
                key={dateStr}
                type="button"
                disabled={hasMultiple}
                className={`home-log-cell${isDone ? ' done' : ''}${isSchd ? ' scheduled' : ''}${isToday ? ' today' : ''}`}
                onClick={() => isDone ? onToggleHomeLog(dateStr, null) : openMarkDone(dateStr)}
                title={hasMultiple ? 'Manage these sessions in Home Visits' : tipParts.length ? tipParts.join(' · ') : dateStr}
              >
                {dayNum}
                {isDone && <span className="log-tick">✓</span>}
                {isDone && rec?.amount != null && <span className="log-amount">₹{rec.amount}</span>}
              </button>
            );
          })}
        </div>
        <div className="home-log-legend">
          <span><span className="log-swatch done" />Done</span>
          <span><span className="log-swatch scheduled" />Scheduled</span>
          <span><span className="log-swatch today" />Today</span>
        </div>
      </div>

      {/* Session list */}
      {homeVisitSessions.length > 0 && (
        <div className="list">
          {homeVisitSessions.map((session) => {
            const therapist = staff.find((p) => p.id === session.assignedStaffId);
            return (
              <div key={session.id} className="list-row vertical">
                <div className="session-header-row">
                  <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                  <span className="badge badge-amber"><Home size={12} /> Home visit</span>
                  <span className={`therapy-level-badge ${session.therapyLevel}`}>{session.therapyLevel}</span>
                  <TherapyTypeSummary value={session.therapyType} compact />
                  {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                  {session.problem && <small>Condition: {session.problem}</small>}
                  <small>{formatDateTime(session.scheduledAt)}</small>
                </div>
                {therapist && <small>Therapist: {therapist.name}</small>}
                {session.notes && <p className="clinical-note">{session.notes}</p>}
                {session.treatmentNotes && (
                  <p className="clinical-note"><strong>Treatment:</strong> {session.treatmentNotes}</p>
                )}
                {session.amountCollected !== null && (
                  <p className="clinical-note"><strong>Amount:</strong> {formatCurrency(session.amountCollected)}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ─── Patient Form (Add / Edit) ────────────────────────────────────────────────

function ReportDownloadButton({ report }: { report: PatientReport }) {
  const [opening, setOpening] = useState(false);

  if (!report.fileUrl) return null;

  if (!isStoredReportKey(report.fileUrl)) {
    return (
      <a className="secondary-button icon-only" href={report.fileUrl} target="_blank" rel="noreferrer" title="Open report">
        <ExternalLink size={14} />
      </a>
    );
  }

  return (
    <button
      className="secondary-button icon-only"
      type="button"
      disabled={opening}
      title={report.fileName ? `Open ${report.fileName}` : 'Open report'}
      onClick={async () => {
        setOpening(true);
        try {
          await openStoredReport(report.fileUrl!);
        } catch (error) {
          window.alert(error instanceof Error ? error.message : 'Could not open report.');
        } finally {
          setOpening(false);
        }
      }}
    >
      {opening ? <Loader2 size={14} className="icon-spin" /> : <ExternalLink size={14} />}
    </button>
  );
}

function PatientFormSection({
  entry, step, title, subtitle, icon: Icon, children,
}: {
  entry: boolean;
  step?: number;
  title?: string;
  subtitle?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  if (!entry) return <>{children}</>;
  return (
    <section className="pe-section">
      <div className="pe-section-head">
        {step != null && <span className="pe-step">{step}</span>}
        <div className="pe-section-titles">
          {Icon && title && (
            <h3><Icon size={16} /> {title}</h3>
          )}
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <div className="pe-section-body">{children}</div>
    </section>
  );
}

function PatientForm({
  title, draft, setDraft, clinics, staff, currentUser, storagePatientId, onSubmit, onCancel, editing,
  mode = 'compact', duplicateMatches = [], onOpenPatient, saving = false, saveError = '',
}: {
  title: string;
  draft: PatientDraft;
  setDraft: (d: PatientDraft) => void;
  clinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  storagePatientId: string;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  editing: boolean;
  mode?: 'entry' | 'compact';
  duplicateMatches?: PatientDuplicateMatch[];
  onOpenPatient?: (patientId: string) => void;
  saving?: boolean;
  saveError?: string;
}) {
  const isEntry = mode === 'entry';
  const hasDuplicates = !editing && duplicateMatches.length > 0;
  const duplicateNoticeId = `patient-duplicates-${storagePatientId}`;
  const [newReport, setNewReport] = useState<Omit<PatientReport, 'id'>>({
    title: '', date: todayStr, notes: '', fileUrl: '', fileName: '',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [reportError, setReportError] = useState('');
  const [referralMode, setReferralMode] = useState<'preset' | 'custom'>(
    draft.referralSource && !REFERRAL_SOURCE_OPTIONS.includes(draft.referralSource) ? 'custom' : 'preset'
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isCustomReferralSource = referralMode === 'custom';

  useEffect(() => {
    if (draft.referralSource && !REFERRAL_SOURCE_OPTIONS.includes(draft.referralSource)) {
      setReferralMode('custom');
    }
  }, [draft.referralSource]);

  const completion = useMemo(() => {
    const checks = [
      Boolean(draft.name.trim()),
      Boolean(draft.phone.trim()),
      isHomeOnlyPatient(draft) ? true : Boolean(draft.clinicId),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [draft]);

  const previewInitials = useMemo(() => {
    const parts = draft.name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
  }, [draft.name]);

  const resetReportForm = () => {
    setNewReport({ title: '', date: todayStr, notes: '', fileUrl: '', fileName: '' });
    setSelectedFile(null);
    setReportError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const addReport = async () => {
    if (!newReport.title.trim()) return;
    if (selectedFile && !isR2Configured) {
      setReportError('Report uploads require Cloudflare R2. Add VITE_R2_API_URL and VITE_R2_API_TOKEN.');
      return;
    }

    setReportError('');
    setUploadingReport(true);

    try {
      const reportId = createId('report');
      let fileUrl = newReport.fileUrl;
      let fileName = newReport.fileName;

      if (selectedFile) {
        const uploaded = await uploadPatientReport(storagePatientId, reportId, selectedFile);
        fileUrl = uploaded.key;
        fileName = uploaded.fileName;
      }

      const report: PatientReport = {
        ...newReport,
        id: reportId,
        fileUrl: fileUrl || undefined,
        fileName: fileName || undefined,
      };
      setDraft({ ...draft, reports: [...(draft.reports ?? []), report] });
      resetReportForm();
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not upload report.');
    } finally {
      setUploadingReport(false);
    }
  };

  const removeReport = (reportId: string) => {
    setDraft({ ...draft, reports: (draft.reports ?? []).filter((r) => r.id !== reportId) });
  };

  const setClinicPatient = () => {
    setDraft({
      ...draft,
      clinicId: draft.clinicId ?? clinics[0]?.id ?? '',
      homeVisitDetails: undefined,
    });
  };

  const setHomePatient = () => {
    setDraft({
      ...draft,
      clinicId: null,
      homeVisitDetails: draft.homeVisitDetails ?? emptyHomeVisitDetails(),
    });
  };

  const genderOptions: Patient['gender'][] = ['Female', 'Male', 'Other'];
  const activeStaff = staff.filter((profile) => profile.status === 'active');
  const doctorOptions = activeStaff.some((profile) => profile.id === currentUser.id)
    ? activeStaff
    : [currentUser, ...activeStaff];
  const caseListId = `case-options-${storagePatientId}`;

  const reportsBlock = (
    <>
      {!isR2Configured && (
        <p className="report-upload-hint">
          Connect Cloudflare R2 to upload PDFs and images. Reports can still be saved with title and notes only.
        </p>
      )}
      {(draft.reports ?? []).length > 0 && (
        <div className={isEntry ? 'pe-reports-list' : 'list'}>
          {(draft.reports ?? []).map((report) => (
            <div key={report.id} className={isEntry ? 'pe-report-chip' : 'list-row compact report-row'}>
              <span>
                <strong>{report.title}</strong>
                <small>{formatDate(report.date)}</small>
                {report.fileName && <small className="report-file-name">{report.fileName}</small>}
              </span>
              <button className="ghost-button icon-only" type="button" onClick={() => removeReport(report.id)} title="Remove">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className={isEntry ? 'pe-add-report' : 'add-report-form'}>
        <input
          placeholder="Report title"
          value={newReport.title}
          onChange={(e) => setNewReport({ ...newReport, title: e.target.value })}
        />
        <input
          type="date"
          value={newReport.date}
          onChange={(e) => setNewReport({ ...newReport, date: e.target.value })}
        />
        <label className="file-upload-field">
          <span>Upload report file (optional)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_REPORT_TYPES}
            disabled={!isR2Configured || uploadingReport}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
          {selectedFile && <small className="report-file-name">{selectedFile.name}</small>}
        </label>
        <textarea
          placeholder="Notes (optional)"
          value={newReport.notes}
          onChange={(e) => setNewReport({ ...newReport, notes: e.target.value })}
        />
        {reportError && <p className="report-upload-error">{reportError}</p>}
        <button className="secondary-button" type="button" onClick={() => void addReport()} disabled={uploadingReport}>
          {uploadingReport ? <Loader2 size={14} className="icon-spin" /> : <Upload size={14} />}
          {uploadingReport ? 'Uploading…' : 'Add report'}
        </button>
      </div>
    </>
  );

  return (
    <form
      className={
        isEntry ? 'pe-form'
          : editing ? 'modal-panel patient-edit-modal form-grid'
          : 'panel form-grid'
      }
      onSubmit={onSubmit}
      aria-busy={saving}
    >
      <fieldset disabled={saving} className="patient-form-fields">
      {isEntry ? (
        <>
          <div className="pe-hero">
            <div className="pe-hero-accent" />
            <div className="pe-hero-body">
              <div className="pe-hero-preview">
                <div className="pe-avatar">{previewInitials}</div>
                <div>
                  <h1 className="pe-hero-title">{draft.name.trim() || 'New patient'}</h1>
                  <p className="pe-hero-sub">
                    {(patientCaseCondition(draft) || draft.diagnosis).trim() || 'Fill in details below to create the clinical record'}
                  </p>
                  <div className="pe-hero-badges">
                    {draft.homeVisitDetails ? (
                      <span className="pe-hero-badge home"><Home size={12} /> Home only</span>
                    ) : (
                      <span className="pe-hero-badge clinic"><Building2 size={12} /> Clinic patient</span>
                    )}
                    {patientAgeValue(draft) && (
                      <span className="pe-hero-badge">{patientAgeValue(draft)}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="pe-progress-wrap">
                <div className="pe-progress-label">
                  <span>Profile completion</span>
                  <strong>{completion}%</strong>
                </div>
                <div className="pe-progress-track">
                  <div className="pe-progress-fill" style={{ width: `${completion}%` }} />
                </div>
              </div>
            </div>
          </div>

          <PatientFormSection
            entry
            step={1}
            title="Patient type"
            subtitle="Clinic patients visit a location; home only patients are treated at home"
            icon={MapPin}
          >
            <div className="pe-type-cards">
              <button
                type="button"
                className={`pe-type-card${!draft.homeVisitDetails ? ' active' : ''}`}
                onClick={setClinicPatient}
              >
                <Building2 size={22} />
                <strong>Clinic patient</strong>
                <span>Assigned to a clinic location</span>
              </button>
              <button
                type="button"
                className={`pe-type-card${draft.homeVisitDetails ? ' active' : ''}`}
                onClick={setHomePatient}
              >
                <Home size={22} />
                <strong>Home only</strong>
                <span>No clinic — physiotherapy at home</span>
              </button>
            </div>
            {!draft.homeVisitDetails && (
              <label className="pe-clinic-select">
                Clinic <span className="required">*</span>
                <select required value={draft.clinicId ?? ''} onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                  {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
          </PatientFormSection>
        </>
      ) : editing ? (
        <>
          <div className="modal-accent modal-accent-teal" />
          <div className="modal-header">
            <div className="modal-header-icon"><User size={18} /></div>
            <div>
              <h3 className="modal-title">{title}</h3>
              <p className="modal-sub">Update clinical record, home visit details and reports</p>
            </div>
            <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close"><X size={18} /></button>
          </div>
        </>
      ) : (
        <PanelTitle title={title} subtitle="Clinical record details" />
      )}

      <div className={!isEntry && editing ? 'modal-body' : undefined}>
      {editing && !isEntry && (
        <div className="pf-type-row">
          <span className="pf-type-label">Patient type</span>
          <div className="pe-type-cards">
            <button
              type="button"
              className={`pe-type-card compact${!draft.homeVisitDetails ? ' active' : ''}`}
              onClick={setClinicPatient}
            >
              <Building2 size={18} />
              <strong>Clinic</strong>
            </button>
            <button
              type="button"
              className={`pe-type-card compact${draft.homeVisitDetails ? ' active' : ''}`}
              onClick={setHomePatient}
            >
              <Home size={18} />
              <strong>Home only</strong>
            </button>
          </div>
        </div>
      )}
      <PatientFormSection
        entry={isEntry}
        step={2}
        title="Personal details"
        subtitle="Contact information and demographics"
        icon={User}
      >
        {!editing && (
          <div className="patient-duplicate-region" aria-live="polite" aria-atomic="true" id={duplicateNoticeId}>
            {hasDuplicates && (
              <section className="patient-duplicate-notice" aria-label="Existing patient matches">
                <strong>Patient already exists</strong>
                <p>A patient with this name or phone already exists {draft.clinicId === null ? 'among home-only patients' : 'in this clinic'}. Open their profile or change the details before adding.</p>
                {duplicateMatches.map(({ patient, nameMatches, phoneMatches }) => (
                  <div className="patient-duplicate-card" key={patient.id}>
                    <div className="patient-duplicate-details">
                      <strong>{patientDisplayName(patient)}</strong>
                      <span>{patient.phone || 'No phone recorded'}</span>
                      <small>
                        {patient.clinicId === null ? 'Home only' : clinicName(clinics, patient.clinicId)}
                        {patientAgeValue(patient) ? ` / ${patientAgeValue(patient)}` : ''}
                        {patient.gender ? ` / ${patient.gender}` : ''}
                        {!patient.active ? ' / Inactive' : ''}
                      </small>
                      <span className="patient-duplicate-reason">
                        {nameMatches && phoneMatches ? 'Name and phone match' : nameMatches ? 'Name matches' : 'Phone matches'}
                      </span>
                    </div>
                    {onOpenPatient && (
                      <button className="secondary-button" type="button" onClick={() => onOpenPatient(patient.id)}>
                        <ExternalLink size={14} /> Open profile
                      </button>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
        {!isEntry && (
          <div className="form-two-col">
            {!draft.homeVisitDetails ? (
              <label>
                Clinic <span className="required">*</span>
                <select required value={draft.clinicId ?? ''} onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                  {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            ) : (
              <div className="home-no-clinic-note">
                <Home size={15} />
                Home only patient — no clinic assignment required
              </div>
            )}
            <label>
              Gender
              <select value={draft.gender} onChange={(e) => setDraft({ ...draft, gender: e.target.value as Patient['gender'] })}>
                {genderOptions.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          </div>
        )}

        {isEntry && (
          <div className="pe-field-block">
            <span className="pe-field-label">Gender</span>
            <div className="pe-gender-pills">
              {genderOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`pe-gender-pill${draft.gender === g ? ' active' : ''}`}
                  onClick={() => setDraft({ ...draft, gender: g })}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="form-two-col">
          <label>
            Salutation <span className="required">*</span>
            <select required value={draft.salutation ?? ''} onChange={(e) => setDraft({ ...draft, salutation: e.target.value as Salutation })}>
              {SALUTATION_OPTIONS.map((value) => <option key={value || 'blank'} value={value}>{value || 'Select salutation'}</option>)}
            </select>
          </label>
          <label>
            Full name <span className="required">*</span>
            <input required value={draft.name} aria-invalid={!editing && duplicateMatches.some((match) => match.nameMatches)} aria-describedby={hasDuplicates ? duplicateNoticeId : undefined} onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
            }} placeholder="Patient full name" />
          </label>
          <label>
            Doctor / therapist <span className="required">*</span>
            <select
              required
              value={draft.primaryDoctorId || currentUser.id}
              onChange={(e) => setDraft({ ...draft, primaryDoctorId: e.target.value })}
            >
              {doctorOptions.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.name} — {profile.title}</option>
              ))}
            </select>
          </label>
          <label>
            Phone <span className="required">*</span>
            <input required type="tel" value={draft.phone} aria-invalid={!editing && duplicateMatches.some((match) => match.phoneMatches)} aria-describedby={hasDuplicates ? duplicateNoticeId : undefined} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="+91 …" />
          </label>
          <div className="patient-age-fields" role="group" aria-label="Age">
            <label>
              Age (years)
              <input
                type="number"
                min="0"
                max="130"
                step="1"
                value={draft.dateOfBirth ? ageFromDateOfBirth(draft.dateOfBirth).years : draft.age ?? ''}
                onChange={(e) => setDraft({ ...draft, age: e.target.value, dateOfBirth: '' })}
                placeholder="Years"
                disabled={Boolean(draft.dateOfBirth)}
              />
            </label>
            <label>
              Age (months)
              <input
                type="number"
                min="0"
                max="11"
                step="1"
                value={draft.dateOfBirth ? ageFromDateOfBirth(draft.dateOfBirth).months : draft.ageMonths ?? ''}
                onChange={(e) => setDraft({ ...draft, ageMonths: e.target.value, dateOfBirth: '' })}
                placeholder="Months"
                disabled={Boolean(draft.dateOfBirth)}
              />
            </label>
          </div>
          <label>
            Date of birth
            <input type="date" max={todayStr} value={draft.dateOfBirth} onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value, age: e.target.value ? '' : draft.age, ageMonths: e.target.value ? '' : draft.ageMonths })} />
            {draft.dateOfBirth && (
              <span className="dob-age-hint">Age: <strong>{patientAgeValue(draft)}</strong></span>
            )}
          </label>
          <label>
            Occupation
            <input value={draft.occupation ?? ''} onChange={(e) => setDraft({ ...draft, occupation: e.target.value })} placeholder="Occupation / work" />
          </label>
          <label>
            Address
            <input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Street, city, pin code" />
          </label>
          <label>
            Referral source
            <select
              value={isCustomReferralSource ? CUSTOM_REFERRAL_SOURCE : draft.referralSource}
              onChange={(e) => {
                if (e.target.value === CUSTOM_REFERRAL_SOURCE) {
                  setReferralMode('custom');
                  setDraft({ ...draft, referralSource: '' });
                  return;
                }
                setReferralMode('preset');
                setDraft({ ...draft, referralSource: e.target.value });
              }}
            >
              <option value="">Select referral source</option>
              {REFERRAL_SOURCE_OPTIONS.map((source) => <option key={source} value={source}>{source}</option>)}
              <option value={CUSTOM_REFERRAL_SOURCE}>Enter manually</option>
            </select>
            {isCustomReferralSource && (
              <input
                value={draft.referralSource}
                onChange={(e) => setDraft({ ...draft, referralSource: e.target.value })}
                placeholder="Enter referral source"
                style={{ marginTop: 8 }}
              />
            )}
          </label>
          <label>
            Emergency contact
            <input value={draft.emergencyContact} onChange={(e) => setDraft({ ...draft, emergencyContact: e.target.value })} placeholder="Name and phone" />
          </label>
        </div>
      </PatientFormSection>

      <PatientFormSection
        entry={isEntry}
        step={3}
        title="Clinical overview"
        subtitle="History, case / condition, signs and diagnosis"
        icon={Stethoscope}
      >
        <datalist id={caseListId}>
          {CASE_OPTIONS.map((option) => <option key={option} value={option} />)}
        </datalist>

        <label>
          Patient history
          <textarea
            value={draft.patientHistory ?? ''}
            onChange={(e) => setDraft({ ...draft, patientHistory: e.target.value })}
            placeholder="Relevant medical, lifestyle or injury history"
            rows={3}
          />
        </label>

        <label>
          Case / condition
          <input
            list={caseListId}
            value={draft.caseType ?? ''}
            onChange={(e) => setDraft({ ...draft, caseType: e.target.value, condition: '' })}
            placeholder="Choose or type case / condition"
          />
        </label>

        <label>
          Diagnosis
          <textarea value={draft.diagnosis} onChange={(e) => setDraft({ ...draft, diagnosis: e.target.value })} placeholder="Primary diagnosis" />
        </label>

        <div className="form-two-col">
          <label>
            Signs
            <textarea
              value={draft.signs ?? ''}
              onChange={(e) => setDraft({ ...draft, signs: e.target.value })}
              placeholder="Observable clinical signs (e.g. swelling, tenderness, reduced ROM)"
              rows={3}
            />
          </label>
          <label>
            Symptoms
            <textarea
              value={draft.symptoms ?? ''}
              onChange={(e) => setDraft({ ...draft, symptoms: e.target.value })}
              placeholder="Patient-reported symptoms (e.g. pain, stiffness, weakness)"
              rows={3}
            />
          </label>
        </div>

        <div className="form-two-col">
          <label>
            Complications (if any)
            <textarea
              rows={2}
              placeholder="e.g. Diabetes, hypertension, neuropathy…"
              value={draft.complications ?? ''}
              onChange={(e) => setDraft({ ...draft, complications: e.target.value })}
            />
          </label>
          <label>
            Surgeries (if any)
            <textarea
              rows={2}
              placeholder="e.g. ACL reconstruction March 2026, L4/L5 discectomy 2023…"
              value={draft.surgeries ?? ''}
              onChange={(e) => setDraft({ ...draft, surgeries: e.target.value })}
            />
          </label>
        </div>

        <label>
          Notes
          <textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Additional clinical notes" />
        </label>
      </PatientFormSection>

      {(draft.homeVisitDetails || !isEntry) && (
        <PatientFormSection
          entry={isEntry}
          step={4}
          title="Home visit details"
          subtitle="Caregiver and visit schedule information"
          icon={Home}
        >
          {!isEntry ? (
            <div className="form-section">
              <div className="form-section-header">
                <h3 className="form-section-title"><Home size={15} /> Home visit details</h3>
                {!draft.homeVisitDetails ? (
                  <button
                    type="button" className="ghost-button"
                    onClick={() => setDraft({ ...draft, clinicId: null, homeVisitDetails: emptyHomeVisitDetails() })}
                  >
                    <Plus size={14} /> Enable
                  </button>
                ) : (
                  <button
                    type="button" className="ghost-button"
                    onClick={() => setDraft({ ...draft, clinicId: clinics[0]?.id ?? '', homeVisitDetails: undefined })}
                  >
                    <X size={14} /> Remove
                  </button>
                )}
              </div>
              {draft.homeVisitDetails && (
                <div className="form-two-col">
                  <label>
                    Caregiver name
                    <input
                      value={draft.homeVisitDetails.caregiverName}
                      onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverName: e.target.value } })}
                      placeholder="Name of the primary caregiver"
                    />
                  </label>
                  <label>
                    Relation to patient
                    <input
                      value={draft.homeVisitDetails.caregiverRelation}
                      onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverRelation: e.target.value } })}
                      placeholder="e.g. Son, Spouse, Parent…"
                    />
                  </label>
                  <label>
                    Caregiver phone
                    <input
                      type="tel"
                      value={draft.homeVisitDetails.caregiverPhone ?? ''}
                      onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverPhone: e.target.value } })}
                      placeholder="Caregiver contact number"
                    />
                  </label>
                  <label>
                    Home visit started
                    <input
                      type="date"
                      value={draft.homeVisitDetails.homeVisitStartDate ?? ''}
                      onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, homeVisitStartDate: e.target.value } })}
                    />
                  </label>
                  <label>
                    Discharge date
                    <input
                      type="date"
                      value={draft.homeVisitDetails.dischargeDate}
                      onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, dischargeDate: e.target.value } })}
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div className="form-two-col">
              <label>
                Caregiver name
                <input
                  value={draft.homeVisitDetails!.caregiverName}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverName: e.target.value } })}
                  placeholder="Name of the primary caregiver"
                />
              </label>
              <label>
                Relation to patient
                <input
                  value={draft.homeVisitDetails!.caregiverRelation}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverRelation: e.target.value } })}
                  placeholder="e.g. Son, Spouse, Parent…"
                />
              </label>
              <label>
                Caregiver phone
                <input
                  type="tel"
                  value={draft.homeVisitDetails!.caregiverPhone ?? ''}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverPhone: e.target.value } })}
                  placeholder="Caregiver contact number"
                />
              </label>
              <label>
                Home visit started
                <input
                  type="date"
                  value={draft.homeVisitDetails!.homeVisitStartDate ?? ''}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, homeVisitStartDate: e.target.value } })}
                />
              </label>
              <label>
                Discharge date
                <input
                  type="date"
                  value={draft.homeVisitDetails!.dischargeDate}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, dischargeDate: e.target.value } })}
                />
              </label>
            </div>
          )}
        </PatientFormSection>
      )}

      <PatientFormSection
        entry={isEntry}
        step={draft.homeVisitDetails ? 5 : 4}
        title="Reports"
        subtitle="Upload scans, prescriptions or assessment documents"
        icon={FileText}
      >
        {!isEntry ? (
          <div className="form-section">
            <h3 className="form-section-title"><FileText size={15} /> Reports</h3>
            {reportsBlock}
          </div>
        ) : (
          reportsBlock
        )}
      </PatientFormSection>
      </div>

      {saveError && <p className="patient-save-error" role="alert">{saveError}</p>}
      <div className={isEntry ? 'pe-footer' : editing ? 'modal-footer' : 'button-row'}>
        {isEntry && (
          <div className="pe-footer-meta">
            <Sparkles size={15} />
            <span>{saving ? 'Checking and saving patient...' : hasDuplicates ? 'Existing patient found - open their profile or change the details' : completion === 100 ? 'Ready to save' : `${completion}% complete — fill required fields to save`}</span>
          </div>
        )}
        <div className={isEntry ? 'pe-footer-actions' : undefined}>
          {(isEntry || editing) && (
            <button className="ghost-button" type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button className="primary-button" type="submit" disabled={saving || hasDuplicates}>
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Add patient'}
          </button>
        </div>
      </div>
      </fieldset>
    </form>
  );
}

// ─── Sessions View (list + actions) ──────────────────────────────────────────

const SESSION_PATIENT_PAGE_SIZE = 15;

function SessionPagination({ page, pages, total, onPageChange }: {
  page: number; pages: number; total: number; onPageChange: (page: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav className="session-pagination" aria-label="Patient pages">
      <span aria-live="polite">
        Patients {(page - 1) * SESSION_PATIENT_PAGE_SIZE + 1}–{Math.min(page * SESSION_PATIENT_PAGE_SIZE, total)} of {total}
      </span>
      <div className="session-pagination-controls">
        <button type="button" className="secondary-button" disabled={page === 1}
          onClick={() => onPageChange(page - 1)}><ChevronLeft size={14} /> Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" className="secondary-button" disabled={page === pages}
          onClick={() => onPageChange(page + 1)}>Next <ChevronRight size={14} /></button>
      </div>
    </nav>
  );
}

function SessionsView({
  data, allClinics, profiles, intent, onOpenPatient, onUpdateSession, onCompleteSession, onBulkUpdateSessions, onBulkDeleteSessions, onChangeStatus, onDeleteSession, onScheduleNew, onScheduleFromSession, onRecordSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  allClinics: Clinic[];
  profiles: Profile[];
  intent?: NavIntent;
  onOpenPatient: (patientId: string) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onBulkUpdateSessions: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment?: boolean) => void;
  onBulkDeleteSessions: (sessionIds: string[]) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
  onScheduleNew: () => void;
  onScheduleFromSession: (session: TherapySession) => void;
  onRecordSession: (session: Omit<TherapySession, 'id'>) => void;
}) {
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [bulkEditTarget, setBulkEditTarget] = useState<BulkEditTarget | null>(null);
  const [filterStatus, setFilterStatus] = useState<SessionStatusFilter>(intent?.status ?? 'all');
  const [filterLevel, setFilterLevel] = useState<'all' | TherapyLevel>('all');
  const [filterClinic, setFilterClinic] = useState(intent?.clinicId ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionPage, setSessionPage] = useState(1);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [expandedPatients, setExpandedPatients] = useState<Set<string>>(new Set());
  const [invoiceModal, setInvoiceModal] = useState<{
    patientId: string;
    mode?: InvoiceMode;
    sessionId?: string;
  } | null>(null);

  const togglePatient = (patientId: string) =>
    setExpandedPatients((prev) => {
      const next = new Set(prev);
      next.has(patientId) ? next.delete(patientId) : next.add(patientId);
      return next;
    });

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const filteredSessions = data.therapySessions
    .filter((s) => s.sessionType === 'clinic')
    .filter((s) => matchesSessionStatus(s.status, filterStatus))
    .filter((s) => filterLevel === 'all' || s.therapyLevel === filterLevel)
    .filter((s) => !filterClinic || s.clinicId === filterClinic)
    .filter((s) => {
      if (!searchQuery) return true;
      const patient = data.patients.find((p) => p.id === s.patientId);
      return [s.therapyType, patient?.name ?? ''].join(' ').toLowerCase().includes(searchQuery.toLowerCase());
    });

  // Group by patient
  const patientGroups = useMemo(() => {
    const map = new Map<string, TherapySession[]>();
    const latestSession = latestSessionAddedByPatient(data.therapySessions.filter((s) => s.sessionType === 'clinic'));
    filteredSessions.forEach((s) => {
      if (!map.has(s.patientId)) map.set(s.patientId, []);
      map.get(s.patientId)!.push(s);
    });
    return Array.from(map.entries())
      .map(([patientId, sessions]) => {
        const patient = data.patients.find((p) => p.id === patientId);
        const sorted = [...sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
        return {
          patient,
          patientId,
          sessions: sorted,
          total:     sessions.length,
          scheduled: sessions.filter((s) => s.status === 'scheduled').length,
          completed: sessions.filter((s) => s.status === 'completed').length,
          cancelled: sessions.filter((s) => s.status === 'cancelled' || s.status === 'no_show').length,
          revenue:   data.payments.filter((p) => p.patientId === patientId)
                             .reduce((sum, p) => sum + p.amount, 0),
          next:      sorted.find((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr),
        };
      })
      .sort((a, b) => comparePatientsByLatestSession(
        { patientId: a.patientId, name: a.patient?.name ?? '' },
        { patientId: b.patientId, name: b.patient?.name ?? '' },
        latestSession,
      ));
  }, [filteredSessions, data.patients, data.therapySessions]);
  const clinicPage = paginateItems(patientGroups, sessionPage, SESSION_PATIENT_PAGE_SIZE);
  useEffect(() => {
    if (sessionPage !== clinicPage.page) setSessionPage(clinicPage.page);
  }, [sessionPage, clinicPage.page]);

  const totalScheduled = filteredSessions.filter((s) => s.status === 'scheduled').length;
  const totalCompleted = filteredSessions.filter((s) => s.status === 'completed').length;
  const visiblePatientIds = new Set(filteredSessions.map((s) => s.patientId));
  const totalRevenue = data.payments
    .filter((payment) => visiblePatientIds.has(payment.patientId))
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const estimatedRevenue = filteredSessions
    .filter((s) => s.status === 'scheduled' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);

  const invoicePatient = invoiceModal
    ? data.patients.find((p) => p.id === invoiceModal.patientId)
    : undefined;

  return (
    <>
      {/* Complete session modal */}
      {completingId && (
        <CompleteSessionModal
          title="Complete session"
          subtitle="Record therapy, treatment notes and payment"
          accentClass="modal-accent-green"
          icon="🏁"
          data={completionData}
          onChange={(updates) => setCompletionData((prev) => ({ ...prev, ...updates }))}
          onSubmit={submitCompletion}
          onClose={() => { setCompletingId(null); setCompletionData(emptyCompletionForm()); }}
        />
      )}

      {bulkEditTarget && (
        <BulkEditSessionsModal
          target={bulkEditTarget}
          clinics={data.clinics}
          onApply={(items, receivePayment) => { void onBulkUpdateSessions(items, receivePayment); setBulkEditTarget(null); }}
          onDeleteAll={(ids) => { void onBulkDeleteSessions(ids); setBulkEditTarget(null); }}
          onClose={() => setBulkEditTarget(null)}
        />
      )}

      {/* Edit session modal */}
      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {/* Record walk-in modal */}
      {showRecordModal && (
        <RecordSessionModal
          data={data}
          onSave={(session) => { onRecordSession(session); setShowRecordModal(false); }}
          onClose={() => setShowRecordModal(false)}
        />
      )}

      {invoiceModal && invoicePatient && (
        <InvoiceModal
          patient={invoicePatient}
          sessions={data.therapySessions}
          payments={data.payments}
          clinics={allClinics}
          profiles={profiles}
          initialMode={invoiceModal.mode}
          initialSessionId={invoiceModal.sessionId}
          onClose={() => setInvoiceModal(null)}
        />
      )}

      <div className="content-stack">
        {/* Summary metrics */}
        <section className="metric-grid metric-grid-5">
          <MetricCard icon={Users}        label="Patients"           value={patientGroups.length.toString()}   accent="teal" />
          <MetricCard icon={Activity}     label="Scheduled"          value={totalScheduled.toString()}          accent="blue" />
          <MetricCard icon={Check}        label="Completed"          value={totalCompleted.toString()}          accent="green" />
          <MetricCard icon={DollarSign}   label="Actual revenue"     value={formatCurrency(totalRevenue)}       accent="green"
            sub="Completed with payment" />
          <MetricCard icon={TrendingUp}   label="Estimated revenue"  value={estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}
            accent="blue" sub="Scheduled (pre-set amount)" />
        </section>

        <section className="panel">
          <div className="sessions-toolbar">
            <PanelTitle title="Clinic sessions by patient" subtitle="Home visits are managed in the Home Visits tab" />
            <div className="toolbar-actions">
              <button className="ghost-button accent" onClick={() => setShowRecordModal(true)}>
                <ClipboardList size={16} /> Record walk-in
              </button>
              <button className="primary-button" onClick={onScheduleNew}>
                <Plus size={16} /> Schedule sessions
              </button>
            </div>
          </div>

          <div className="sessions-filters">
            <div className="search-field">
              <Search size={15} />
              <input
                placeholder="Search patient or therapy…"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSessionPage(1); }}
              />
            </div>
            <select value={filterClinic} onChange={(e) => { setFilterClinic(e.target.value); setSessionPage(1); }}>
              <option value="">All clinics</option>
              {allClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
            </select>
            <select value={filterLevel} onChange={(e) => { setFilterLevel(e.target.value as typeof filterLevel); setSessionPage(1); }}>
              <option value="all">All levels</option>
              <option value="basic">Basic</option>
              <option value="rehab">Rehab</option>
              <option value="advance">Advance</option>
            </select>
            <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value as typeof filterStatus); setSessionPage(1); }}>
              <option value="all">All statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No show</option>
              <option value="missed">Cancelled + no show</option>
            </select>
          </div>

          {patientGroups.length === 0 ? (
            <EmptyState message="No sessions match your filters" />
          ) : (
            <div className="patient-session-groups">
              {clinicPage.items.map((group) => {
                const { patient, patientId, sessions, total, scheduled, completed, cancelled, revenue, next } = group;
                const isExpanded = expandedPatients.has(patientId);
                const doctorName = patientDoctorName(patient, profiles) || sessionDoctorName(next ?? sessions[0], patient, profiles);
                const scheduleTemplate = next ?? [...sessions]
                  .filter((session) => session.status === 'scheduled' || session.status === 'completed')
                  .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
                const bulkEditableSessions = group.sessions;
                return (
                  <div key={patientId} className="patient-session-group">
                    <div className="patient-group-header">
                      <div
                        className="patient-group-header-main"
                        onClick={(event) => {
                          if (event.target instanceof Element && event.target.closest('button')) return;
                          togglePatient(patientId);
                        }}
                      >
                        <button
                          className="patient-group-avatar"
                          type="button"
                          title="Open patient profile"
                          aria-label={`Open patient profile for ${patient ? patientDisplayName(patient) : 'unknown patient'}`}
                          disabled={!patient}
                          onClick={() => patient && onOpenPatient(patient.id)}
                        >
                          {nameInitial(patient?.name)}
                        </button>
                        <div className="patient-group-info">
                          <strong>
                            {patient ? (
                              <button
                                className="patient-group-name"
                                type="button"
                                title="Open patient profile"
                                onClick={() => onOpenPatient(patient.id)}
                              >
                                {patientDisplayName(patient)}
                              </button>
                            ) : 'Unknown patient'}
                            {patient?.gender && <span className="patient-gender-chip">{patient.gender}</span>}
                          </strong>
                          <span className="patient-group-clinic">
                            <Building2 size={11} />
                            {[...new Set(sessions.map((session) => clinicName(allClinics, session.clinicId)))].join(' · ')}
                          </span>
                          {doctorName && (
                            <small><UserCheck size={11} /> Doctor: {doctorName}</small>
                          )}
                          {next && <small>Next: {formatDateTime(next.scheduledAt)} · {formatTherapyTypeDisplay(next.therapyType)}</small>}
                        </div>
                        <button
                          className="patient-group-expand"
                          type="button"
                          aria-label={`${isExpanded ? 'Hide' : 'Show'} sessions for ${patient ? patientDisplayName(patient) : 'unknown patient'}`}
                          aria-expanded={isExpanded}
                          aria-controls={`patient-sessions-${patientId}`}
                          onClick={() => togglePatient(patientId)}
                        >
                          <span className="patient-group-stats">
                            <span className="pg-stat total"><CalendarDays size={12} />{total}</span>
                            <span className="pg-stat scheduled"><Activity size={12} />{scheduled}</span>
                            <span className="pg-stat completed"><Check size={12} />{completed}</span>
                            {cancelled > 0 && <span className="pg-stat cancelled"><X size={12} />{cancelled}</span>}
                            {revenue > 0 && <span className="pg-stat revenue"><DollarSign size={12} />{formatCurrency(revenue)}</span>}
                          </span>
                          <span className={`group-chevron ${isExpanded ? 'open' : ''}`}>
                            <ChevronRight size={16} />
                          </span>
                        </button>
                      </div>
                      {patient && revenue > 0 && (
                        <button
                          type="button"
                          className="secondary-button icon-only patient-group-invoice-btn"
                          title="Generate invoice"
                          onClick={() => setInvoiceModal({ patientId, mode: 'period' })}
                        >
                          <FileText size={14} />
                        </button>
                      )}
                      {patient && scheduleTemplate && (
                        <button
                          type="button"
                          className="secondary-button patient-group-schedule-more-btn"
                          title="Schedule more sessions for this patient"
                          onClick={() => onScheduleFromSession(scheduleTemplate)}
                        >
                          <Plus size={14} /> Schedule more
                        </button>
                      )}
                      {bulkEditableSessions.length >= 2 && (
                        <button
                          type="button"
                          className="secondary-button patient-group-bulk-btn"
                          title="Bulk edit sessions"
                          onClick={() => setBulkEditTarget({
                            patientName: patient ? patientDisplayName(patient) : 'Patient',
                            sessionType: 'clinic',
                            sessions: bulkEditableSessions,
                          })}
                        >
                          <ClipboardList size={14} /> Bulk edit ({bulkEditableSessions.length})
                        </button>
                      )}
                    </div>

                    {/* Expanded session rows — grouped by date */}
                    {isExpanded && (
                      <div className="patient-group-sessions" id={`patient-sessions-${patientId}`}>
                        {(() => {
                          // Group sessions by calendar date
                          const byDate = new Map<string, TherapySession[]>();
                          sessions.forEach((s) => {
                            const key = sessionDateKey(s.scheduledAt);
                            if (!byDate.has(key)) byDate.set(key, []);
                            byDate.get(key)!.push(s);
                          });
                          return Array.from(byDate.entries()).map(([dateKey, daySessions]) => {
                            const dateLabel = new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(dateKey + 'T12:00'));
                            return (
                              <div key={dateKey} className="session-date-group">
                                <div className="session-date-header">
                                  <Calendar size={12} />
                                  {dateLabel}
                                  {daySessions.length > 1 && (
                                    <span className="session-date-count">{daySessions.length} sessions</span>
                                  )}
                                </div>
                                {daySessions.map((session) => (
                                  <div key={session.id} className="group-session-row">
                                    <div className="group-session-badges">
                                      {session.sessionType === 'home'
                                        ? <span className="badge badge-amber"><Home size={10} /> Home</span>
                                        : <span className="badge badge-teal"><Stethoscope size={10} /> Clinic</span>}
                                      <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                                    </div>
                                    <div className="group-session-info">
                                      <TherapyTypeSummary value={session.therapyType} compact />
                                      {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                                      {session.problem && <small>Condition: {session.problem}</small>}
                                      <div className="group-session-meta">
                                        <small className="group-session-clinic">
                                          <Building2 size={10} /> {clinicName(allClinics, session.clinicId)}
                                        </small>
                                        <span className="group-session-meta-sep">·</span>
                                        <small className="session-slot-time"><Clock size={10} /> {formatSessionTime(session.scheduledAt)}</small>
                                        {sessionDoctorName(session, patient, profiles) && (
                                          <>
                                            <span className="group-session-meta-sep">·</span>
                                            <small><UserCheck size={10} /> Doctor: {sessionDoctorName(session, patient, profiles)}</small>
                                          </>
                                        )}
                                      </div>
                                      {session.treatmentNotes && <p className="clinical-note">{session.treatmentNotes}</p>}
                                    </div>
                                    <div className="group-session-right">
                                      <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                                      {session.amountCollected !== null && (
                                        <span className={`revenue-badge${session.status === 'scheduled' ? ' est' : ''}`}>
                                          {session.status === 'scheduled' ? 'Est. ' : ''}{formatCurrency(session.amountCollected)}
                                        </span>
                                      )}
                                      <PaymentBadge session={session} payments={data.payments} />
                                    </div>
                                    <div className="group-session-actions">
                                      <button className="secondary-button icon-only" title={editSessionTitle(session.status)} onClick={() => setEditingSession(session)}>
                                        <FileText size={13} />
                                      </button>
                                      {(session.status === 'completed' || session.status === 'scheduled') && (
                                        <button
                                          className="secondary-button icon-only"
                                          title="Schedule more using this session"
                                          onClick={() => onScheduleFromSession(session)}
                                        >
                                          <Plus size={13} />
                                        </button>
                                      )}
                                      {session.status === 'scheduled' && (
                                        <>
                                          <button className="primary-button icon-only" title="Mark complete"
                                            onClick={() => {
                                              setCompletingId(session.id);
                                              setCompletionData(completionFormFromSession(session, data.therapySessions));
                                            }}>
                                            <Check size={13} />
                                          </button>
                                          <button className="ghost-button icon-only" title="No show" onClick={() => onChangeStatus(session.id, 'no_show')}>NS</button>
                                          <button className="ghost-button icon-only" title="Cancel" onClick={() => onChangeStatus(session.id, 'cancelled')}><X size={13} /></button>
                                          <button className="danger-button icon-only" title="Delete scheduled session" onClick={() => void onDeleteSession(session.id)}><Trash2 size={13} /></button>
                                        </>
                                      )}
                                      {session.status === 'completed' && session.amountCollected !== null && patient && (
                                        <button
                                          className="secondary-button icon-only"
                                          title="Generate invoice"
                                          onClick={() => setInvoiceModal({
                                            patientId: patient.id,
                                            mode: 'single',
                                            sessionId: session.id,
                                          })}
                                        >
                                          <Receipt size={13} />
                                        </button>
                                      )}
                                      {session.status !== 'scheduled' && (
                                        <button className="danger-button icon-only" title="Delete" onClick={() => onDeleteSession(session.id)}><Trash2 size={13} /></button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <SessionPagination {...clinicPage} onPageChange={setSessionPage} />
        </section>
      </div>
    </>
  );
}

// ─── Home Visits View (home-only scheduling + management) ─────────────────────

type HomeScheduleMode = 'single' | 'same' | 'different';
type HomeScheduleEntry = { id: string; problem: string; therapyType: string; fee: string; time: string };

function newHomeScheduleEntry(time = '09:00'): HomeScheduleEntry {
  return { id: createId('therapy'), problem: '', therapyType: '', fee: '', time };
}

function HomeVisitsView({
  data, staff, currentUser, preset, intent, onAddSessions, onUpdateSession, onCompleteSession, onBulkUpdateSessions, onBulkDeleteSessions, onChangeStatus, onDeleteSession, onOpenPatient, onClearPreset, onScheduleMixed,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  staff: Profile[];
  currentUser: Profile;
  preset: SchedulePreset;
  intent?: NavIntent;
  onAddSessions: (sessions: Omit<TherapySession, 'id'>[]) => Promise<boolean>;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onBulkUpdateSessions: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment?: boolean) => void;
  onBulkDeleteSessions: (sessionIds: string[]) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenPatient: (patientId: string) => void;
  onClearPreset: () => void;
  onScheduleMixed: (patientId: string) => void;
}) {
  const homeSessions = data.therapySessions.filter((s) => s.sessionType === 'home');
  const homePatientIds = new Set(homeSessions.map((s) => s.patientId));
  const homePatients = data.patients.filter((p) => p.homeVisitDetails || homePatientIds.has(p.id) || p.id === preset.patientId);
  const [patientId, setPatientId] = useState(preset.patientId ?? homePatients[0]?.id ?? '');
  const [therapyType, setTherapyType] = useState('');
  const [scheduleMode, setScheduleMode] = useState<HomeScheduleMode>('single');
  const [sameEntries, setSameEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry(), newHomeScheduleEntry()]);
  const [differentEntries, setDifferentEntries] = useState<HomeScheduleEntry[]>(() => [
    newHomeScheduleEntry(HOME_VISIT_SLOTS[0]), newHomeScheduleEntry(HOME_VISIT_SLOTS[1]),
  ]);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleSuccess, setScheduleSuccess] = useState('');
  const [showScheduleSuccess, setShowScheduleSuccess] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [startDate, setStartDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [visitCount, setVisitCount] = useState<number | ''>(1);
  const [freqDays, setFreqDays] = useState(1);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [bulkEditTarget, setBulkEditTarget] = useState<BulkEditTarget | null>(null);
  const [sessionPage, setSessionPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<SessionStatusFilter>(intent?.status ?? 'all');
  const selectedPatient = data.patients.find((p) => p.id === patientId);
  const assignedStaffId = selectedPatient?.primaryDoctorId || currentUser.id;
  const entries = scheduleMode === 'same' ? sameEntries : differentEntries;
  const setEntries = scheduleMode === 'same' ? setSameEntries : setDifferentEntries;
  const updateEntry = (id: string, updates: Partial<HomeScheduleEntry>) => {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...updates } : entry));
  };
  const addEntry = () => {
    const availableTime = HOME_VISIT_SLOTS.find((slot) => !entries.some((entry) => entry.time === slot));
    if (scheduleMode === 'different' && !availableTime) return;
    setEntries((current) => [...current, newHomeScheduleEntry(availableTime)]);
  };

  useEffect(() => {
    if (preset.patientId) {
      setPatientId(preset.patientId);
      return;
    }
    if (!patientId && homePatients[0]) setPatientId(homePatients[0].id);
  }, [homePatients, patientId, preset.patientId]);

  const submitSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleError('');
    setScheduleSuccess('');
    if (!isSchedulableDate(startDate)) {
      setScheduleError('Enter a valid start date.');
      return;
    }
    if (!patientId || !isHomeVisitSlot(startTime)) {
      setScheduleError('Select a patient and a valid time slot.');
      return;
    }
    let combinedTherapies: CombinedTherapies | undefined;
    if (scheduleMode === 'same') {
      try {
        combinedTherapies = parseCombinedTherapies(entries.map((entry) => ({
          problem: entry.problem, therapyType: entry.therapyType, fee: entry.fee === '' ? NaN : Number(entry.fee),
        })));
      } catch (error) {
        setScheduleError(error instanceof Error ? error.message : 'Unable to schedule the combined session.');
        return;
      }
    }
    if (scheduleMode === 'single' && !therapyType.trim()) {
      setScheduleError('Select a therapy.');
      return;
    }
    if (scheduleMode === 'different') {
      if (entries.length < 2) {
        setScheduleError('Add at least two sessions, or switch to single-visit scheduling.');
        return;
      }
      if (entries.some((entry) =>
        !entry.problem.trim() || !splitTherapyTypes(entry.therapyType).length ||
        entry.fee === '' || !Number.isFinite(Number(entry.fee)) || Number(entry.fee) < 0 ||
        Number(entry.fee) > 99999999 || !isHomeVisitSlot(entry.time)
      )) {
        setScheduleError('Enter a condition, therapy, valid time and nonnegative fee for each session.');
        return;
      }
      if (new Set(entries.map((entry) => entry.time)).size !== entries.length) {
        setScheduleError('Choose a different time for each session.');
        return;
      }
    }

    const count = Math.max(1, Math.min(visitCount === '' ? 1 : visitCount, 60));
    const gap = Math.max(1, freqDays);
    const parsedAmount = amount ? parseFloat(amount) : null;
    const selectedPatient = data.patients.find((p) => p.id === patientId);
    const doctorName = patientDoctorName(selectedPatient, staff) || currentUser.name;
    const totalSessions = scheduleMode === 'different' ? count * entries.length : count;
    const confirmLines = [
      `Schedule ${totalSessions} home visit${totalSessions !== 1 ? 's' : ''}${selectedPatient ? ` for ${selectedPatient.name}` : ''}?`,
      `Doctor / therapist: ${doctorName}`,
      `Start: ${formatDate(startDate)}${scheduleMode === 'different' ? '' : ` at ${formatVisitSlotLabel(startTime)}`}`,
      scheduleMode === 'different' ? `Sessions each day:\n${entries.map((entry) => `${formatVisitSlotLabel(entry.time)} — ${entry.problem.trim()}: ${formatTherapyTypeDisplay(entry.therapyType)} (${formatCurrency(Number(entry.fee))})`).join('\n')}` : null,
      combinedTherapies ? `Same-time therapies: ${combinedTherapies.map((part) => `${part.problem}: ${formatTherapyTypeDisplay(part.therapyType)} (${formatCurrency(part.fee)})`).join('; ')}\nTotal per visit: ${formatCurrency(combinedTherapyTotal(combinedTherapies))}` : null,
      count > 1 ? `Repeat every ${gap} day${gap !== 1 ? 's' : ''} for ${count} visit day${count !== 1 ? 's' : ''}.` : null,
    ].filter(Boolean);
    if (!window.confirm(confirmLines.join('\n'))) return;

    const base = {
      patientId,
      clinicId: null,
      sessionType: 'home' as const,
      assignedStaffId,
      status: 'scheduled' as const,
      completedAt: null,
      notes,
      treatmentNotes: '',
      amountCollected: parsedAmount,
    };

    const sessions: Omit<TherapySession, 'id'>[] = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(`${startDate}T${startTime}`);
      d.setDate(d.getDate() + i * gap);
      if (scheduleMode === 'different') {
        for (const entry of entries) sessions.push({
          ...base,
          scheduledAt: formatLocalDateTimeFromDate(d, entry.time),
          problem: entry.problem.trim(),
          therapyType: entry.therapyType.trim(),
          therapyLevel: inferredTherapyLevel(entry.therapyType),
          amountCollected: Number(entry.fee),
        });
      } else {
        sessions.push({
          ...base,
          scheduledAt: formatLocalDateTimeFromDate(d, startTime),
          therapyType: combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType.trim(),
          therapyLevel: inferredTherapyLevel(combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType),
          ...(combinedTherapies ? { combinedTherapies, amountCollected: combinedTherapyTotal(combinedTherapies) } : {}),
        });
      }
    }
    setScheduling(true);
    const saved = await onAddSessions(sessions);
    setScheduling(false);
    if (!saved) setScheduleError('Unable to schedule visits. Check the error notice and try again.');
    else {
      setScheduleSuccess(`Scheduled ${totalSessions} home session${totalSessions === 1 ? '' : 's'}${selectedPatient ? ` for ${patientDisplayName(selectedPatient)}` : ''}.`);
      setShowScheduleSuccess(true);
    }
  };

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const latestHomeSession = latestSessionAddedByPatient(homeSessions);
  const patientHomeSessions = (id: string) => homeSessions.filter((s) => s.patientId === id);
  const visibleHomeSessions = homeSessions.filter((s) => matchesSessionStatus(s.status, filterStatus));
  const groups = Array.from(
    visibleHomeSessions.reduce((map, session) => {
      if (!map.has(session.patientId)) map.set(session.patientId, []);
      map.get(session.patientId)!.push(session);
      return map;
    }, new Map<string, TherapySession[]>())
  ).map(([id, sessions]) => {
    const patient = data.patients.find((p) => p.id === id);
    const sorted = [...sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return {
      patient,
      patientId: id,
      sessions: sorted,
      total: sessions.length,
      scheduled: sessions.filter((s) => s.status === 'scheduled').length,
      completed: sessions.filter((s) => s.status === 'completed').length,
      missed: sessions.filter((s) => s.status === 'cancelled' || s.status === 'no_show').length,
      // The completed/next indicators describe the patient overall, not just the filtered sessions.
      allCompleted: patientHomeSessions(id).every((s) => s.status !== 'scheduled'),
      next: patientHomeSessions(id)
        .filter((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr)
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0],
    };
  }).sort((a, b) => comparePatientsByLatestSession(
    { patientId: a.patientId, name: a.patient?.name ?? '' },
    { patientId: b.patientId, name: b.patient?.name ?? '' },
    latestHomeSession,
  ));
  const homePage = paginateItems(groups, sessionPage, SESSION_PATIENT_PAGE_SIZE);
  useEffect(() => {
    if (sessionPage !== homePage.page) setSessionPage(homePage.page);
  }, [sessionPage, homePage.page]);

  // Which patient cards are expanded to show sessions
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const scheduleMoreForPatient = (nextPatientId: string) => {
    setPatientId(nextPatientId);
    setVisitCount(1);
    setStartDate(todayStr);
    setStartTime('09:00');
    requestAnimationFrame(() => {
      document.querySelector('.home-visit-scheduler')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="content-stack">
      {showScheduleSuccess && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowScheduleSuccess(false); }}>
          <div
            className="modal-panel schedule-success-modal"
            style={{ maxWidth: 440 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-schedule-success-title"
            aria-describedby="home-schedule-success-message"
            onKeyDown={(e) => { if (e.key === 'Escape') setShowScheduleSuccess(false); }}
          >
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Check size={18} /></div>
              <h3 className="modal-title" id="home-schedule-success-title">Sessions scheduled</h3>
            </div>
            <div className="modal-body">
              <p className="schedule-success-msg" id="home-schedule-success-message">{scheduleSuccess}</p>
            </div>
            <div className="modal-footer">
              <button className="primary-button" type="button" autoFocus onClick={() => setShowScheduleSuccess(false)}>
                <Check size={14} /> Done
              </button>
            </div>
          </div>
        </div>
      )}
      {completingId && (
        <CompleteSessionModal
          title="Complete home visit"
          subtitle="Record therapy, treatment notes and amount collected"
          accentClass="modal-accent-teal"
          icon={<Home size={18} />}
          data={completionData}
          onChange={(updates) => setCompletionData((prev) => ({ ...prev, ...updates }))}
          onSubmit={submitCompletion}
          onClose={() => { setCompletingId(null); setCompletionData(emptyCompletionForm()); }}
        />
      )}

      {bulkEditTarget && (
        <BulkEditSessionsModal
          target={bulkEditTarget}
          clinics={data.clinics}
          onApply={(items, receivePayment) => { void onBulkUpdateSessions(items, receivePayment); setBulkEditTarget(null); }}
          onDeleteAll={(ids) => { void onBulkDeleteSessions(ids); setBulkEditTarget(null); }}
          onClose={() => setBulkEditTarget(null)}
        />
      )}

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      <section className="panel home-visit-scheduler">
        <div className="toolbar">
          <PanelTitle title="Schedule home visits" subtitle="9 AM–10 PM slots · schedule one or multiple therapies per visit day" />
          <button className="secondary-button" type="button" onClick={() => onScheduleMixed(patientId)}>
            <Building2 size={14} /> Schedule across locations
          </button>
          {preset.patientId && (
            <button className="ghost-button" type="button" onClick={onClearPreset}>Clear patient preset</button>
          )}
        </div>
        {homePatients.length === 0 ? (
          <EmptyState message="Enable Home visit details on a patient record before scheduling home visits." />
        ) : (
          <form className="home-schedule-grid" onSubmit={submitSchedule}>
            <label>
              Patient
              <select required value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                {homePatients.map((p) => <option key={p.id} value={p.id}>{patientDisplayName(p)}</option>)}
              </select>
              {selectedPatient && (
                <small className="form-hint">
                  Doctor / therapist: {patientDoctorName(selectedPatient, staff) || currentUser.name}
                </small>
              )}
            </label>

            <div className="dual-therapy-block home-dual-block">
              <div className="dual-therapy-header home-therapy-header">
                <span className="dual-therapy-label">Therapy / treatment type</span>
                <div className="home-therapy-mode-actions" role="group" aria-label="Multiple session options">
                  {([
                    ['same', 'Same time'],
                    ['different', 'Different times'],
                  ] as const).map(([mode, title]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`toggle-btn${scheduleMode === mode ? ' active' : ''}`}
                      aria-pressed={scheduleMode === mode}
                      disabled={scheduling}
                      onClick={() => {
                        setScheduleMode((current) => current === mode ? 'single' : mode);
                        setScheduleError('');
                        setScheduleSuccess('');
                      }}
                    >
                      <Plus size={13} /> {title}
                    </button>
                  ))}
                </div>
              </div>
              {scheduleMode === 'single' && (
                <TherapyTypeSelect ariaLabel="Therapy / treatment type" value={therapyType} onChange={setTherapyType} />
              )}
            </div>

            {scheduleMode !== 'single' && (
              <div className="home-schedule-entry-list">
                <div className="home-schedule-entry-heading">
                  <div>
                    <strong>{scheduleMode === 'same' ? 'Therapies in one visit' : 'Separate sessions'}</strong>
                    <p>{scheduleMode === 'same'
                      ? 'All entries share one time, status and payment. Fees are fixed after scheduling.'
                      : 'Each session has its own time, status, payment and editable fee. Fees are rounded to whole rupees for billing.'}</p>
                  </div>
                  <button type="button" className="secondary-button" onClick={addEntry}
                    disabled={scheduleMode === 'different' && entries.length >= HOME_VISIT_SLOTS.length}>
                    <Plus size={14} /> Add {scheduleMode === 'same' ? 'therapy' : 'session'}
                  </button>
                </div>
                {entries.map((entry, index) => (
                  <div key={entry.id} className="home-schedule-entry">
                    <div className="home-schedule-entry-header">
                      <strong>{scheduleMode === 'same' ? 'Therapy' : 'Session'} {index + 1}</strong>
                      <button type="button" className="ghost-button" disabled={scheduling || entries.length <= 1}
                        aria-label={`Remove ${scheduleMode === 'same' ? 'therapy' : 'session'} ${index + 1}`}
                        onClick={() => {
                          setEntries((current) => current.filter((item) => item.id !== entry.id));
                          setScheduleError('');
                          setScheduleSuccess('');
                        }}>
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                    <div className="home-schedule-entry-fields">
                      <label>Condition {index + 1}
                        <input required value={entry.problem} onChange={(e) => updateEntry(entry.id, { problem: e.target.value })} placeholder="e.g. Knee pain" />
                      </label>
                      <div>
                        <label>Therapy {index + 1}</label>
                        <TherapyTypeSelect ariaLabel={`Therapy ${index + 1}`} value={entry.therapyType} onChange={(value) => updateEntry(entry.id, { therapyType: value })} />
                      </div>
                      {scheduleMode === 'different' && (
                        <label>Time {index + 1}
                          <select value={entry.time} onChange={(e) => updateEntry(entry.id, { time: e.target.value })}>
                            {HOME_VISIT_SLOTS.map((slot) => <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>)}
                          </select>
                        </label>
                      )}
                      <label>Fee {index + 1} (₹)
                        <input type="number" min="0" max="99999999" step={scheduleMode === 'same' ? '1' : '0.01'} required
                          value={entry.fee} onChange={(e) => updateEntry(entry.id, { fee: e.target.value })} placeholder="0" />
                      </label>
                    </div>
                  </div>
                ))}
                {scheduleMode === 'different' && entries.length >= HOME_VISIT_SLOTS.length && (
                  <small>All available time slots have been added.</small>
                )}
                {entries.length === 1 && (
                  <small className="form-hint">
                    Add another {scheduleMode === 'same' ? 'therapy' : 'session'} to schedule, or select the active option above to return to a single visit.
                  </small>
                )}
                <small className="form-hint">
                  {entries.length} {scheduleMode === 'same' ? 'therapies in one visit' : 'sessions'} per visit day
                  {entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee))) &&
                    ` · Total: ${formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0))}`}
                </small>
              </div>
            )}

            <label>
              Start date
              <input type="date" required min={MIN_SCHEDULE_DATE} max={MAX_SCHEDULE_DATE} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            {scheduleMode !== 'different' && <label>
              Time slot
              <select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
                {HOME_VISIT_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
                ))}
              </select>
            </label>}
            <label>
              Number of visits
              <input
                type="number"
                min="1"
                max="60"
                value={visitCount}
                onChange={(e) => {
                  const val = e.target.value;
                  setVisitCount(val === '' ? '' : parseInt(val, 10));
                }}
              />
            </label>
            <label>
              Repeat every (days)
              <input type="number" min="1" value={freqDays} onChange={(e) => setFreqDays(parseInt(e.target.value || '1', 10))} />
            </label>
            {scheduleMode === 'single' && (
              <label>
                Estimated amount (₹)
                <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
            )}
            <label className="home-schedule-notes">
              Notes
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <div className="form-actions">
              {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
              {scheduleSuccess && <p role="status">{scheduleSuccess}</p>}
              <button className="primary-button" type="submit" disabled={scheduling}>
                <Plus size={15} />
                {scheduling ? 'Scheduling…' : scheduleMode === 'same' ? 'Schedule combined visits'
                  : scheduleMode === 'different' ? 'Schedule separate sessions' : 'Schedule home visit'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="sessions-toolbar">
          <PanelTitle
            title="Home visit patients"
            subtitle={`${groups.length} patient${groups.length !== 1 ? 's' : ''} · ${visibleHomeSessions.length} ${filterStatus === 'all' ? 'total' : 'matching'} visits`}
          />
          <select
            className="clinic-filter-select"
            aria-label="Filter home visits by status"
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value as SessionStatusFilter); setSessionPage(1); }}
          >
            <option value="all">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No show</option>
            <option value="missed">Cancelled + no show</option>
          </select>
        </div>
        {groups.length === 0 ? (
          <EmptyState message={homeSessions.length === 0 ? 'No home visits scheduled yet' : 'No home visits match this status'} />
        ) : (
          <div className="hv-patient-list">
            {homePage.items.map((group) => {
              const { patient, patientId: gpId, sessions, total, scheduled, completed, missed, allCompleted, next } = group;
              const isOpen = expandedIds.has(gpId);
              const hvd = patient?.homeVisitDetails;
              const age = patient ? patientAgeValue(patient) : '';
              const doctorName = patientDoctorName(patient, staff) || sessionDoctorName(next ?? sessions[0], patient, staff);
              const bulkEditableSessions = group.sessions;

              return (
                <div key={gpId} className={`hv-patient-card${isOpen ? ' open' : ''}${allCompleted ? ' all-completed' : ''}`}>
                  {/* ── Collapsed header (always visible) ── */}
                  <div
                    className="hv-card-header"
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => toggleExpand(gpId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleExpand(gpId);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="hv-card-avatar hv-profile-trigger"
                      title="Open patient profile"
                      onClick={(e) => {
                        e.stopPropagation();
                        patient && onOpenPatient(patient.id);
                      }}
                    >
                      {nameInitial(patient?.name)}
                    </button>

                    <div className="hv-card-main">
                      <div className="hv-card-name-row">
                        <button
                          type="button"
                          className="hv-card-name"
                          title="Open patient profile"
                          onClick={(e) => {
                            e.stopPropagation();
                            patient && onOpenPatient(patient.id);
                          }}
                        >
                          {patient ? patientDisplayName(patient) : 'Unknown patient'}
                        </button>
                        {patient?.gender && <span className="hv-detail-chip">{patient.gender}</span>}
                        {age && <span className="hv-detail-chip">{age}</span>}
                        {(patient ? patientCaseCondition(patient) : hvd?.condition) && (
                          <span className="hv-detail-chip hv-chip-condition">{patient ? patientCaseCondition(patient) : hvd?.condition}</span>
                        )}
                        {allCompleted && (
                          <span className="hv-detail-chip hv-chip-completed"><Check size={11} /> All scheduled sessions done</span>
                        )}
                      </div>

                      <div className="hv-card-meta-row">
                        {patient?.phone && (
                          <span className="hv-meta-item"><Phone size={11} /> {patient.phone}</span>
                        )}
                        {doctorName && (
                          <span className="hv-meta-item"><UserCheck size={11} /> Doctor: {doctorName}</span>
                        )}
                        {hvd?.homeVisitStartDate && (
                          <span className="hv-meta-item"><Calendar size={11} /> Since {hvd.homeVisitStartDate}</span>
                        )}
                        {hvd?.caregiverName && (
                          <span className="hv-meta-item"><UserCheck size={11} /> {hvd.caregiverName}
                            {hvd.caregiverRelation ? ` (${hvd.caregiverRelation})` : ''}
                            {hvd.caregiverPhone ? ` · ${hvd.caregiverPhone}` : ''}
                          </span>
                        )}
                        {next
                          ? <span className="hv-meta-item hv-meta-next"><Activity size={11} /> Next: {formatDateTime(next.scheduledAt)}</span>
                          : allCompleted
                            ? <span className="hv-meta-item hv-meta-complete"><Check size={11} /> Ready to schedule more</span>
                            : <span className="hv-meta-item hv-meta-none">No upcoming visit</span>
                        }
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="hv-card-stats">
                      <div className="hv-stat-pill hv-stat-total"><Home size={11} />{total}</div>
                      <div className="hv-stat-pill hv-stat-sched"><Activity size={11} />{scheduled}</div>
                      <div className="hv-stat-pill hv-stat-done"><Check size={11} />{completed}</div>
                      {missed > 0 && <div className="hv-stat-pill hv-stat-miss"><X size={11} />{missed}</div>}
                    </div>

                    {/* Controls */}
                    <div className="hv-card-controls">
                      <button
                        type="button"
                        className={`hv-action-icon${allCompleted ? ' primary' : ''}`}
                        title="Schedule more"
                        aria-label={`Schedule more for ${patient ? patientDisplayName(patient) : 'patient'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          scheduleMoreForPatient(gpId);
                        }}
                      >
                        <Plus size={15} />
                      </button>
                      {bulkEditableSessions.length >= 2 && (
                        <button
                          type="button"
                          className="hv-action-icon"
                          title={`Bulk edit ${bulkEditableSessions.length} sessions`}
                          aria-label={`Bulk edit ${bulkEditableSessions.length} sessions for ${patient ? patientDisplayName(patient) : 'patient'}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setBulkEditTarget({
                              patientName: patient ? patientDisplayName(patient) : 'Patient',
                              sessionType: 'home',
                              sessions: bulkEditableSessions,
                            });
                          }}
                        >
                          <ClipboardList size={15} />
                        </button>
                      )}
                      <ChevronRight size={17} className={`hv-chevron${isOpen ? ' rotated' : ''}`} aria-hidden="true" />
                    </div>
                  </div>

                  {/* ── Expanded sessions ── */}
                  {isOpen && (
                    <div className="hv-sessions-body">
                      {sessions.map((session) => (
                        <div key={session.id} className="hv-session-row">
                          <div className="hv-session-left">
                            <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                            <div className="hv-session-info">
                              <TherapyTypeSummary value={session.therapyType} compact />
                              {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                              {session.problem && <span className="hv-session-note">Condition: {session.problem}</span>}
                              <span className="hv-session-time"><Clock size={10} /> {formatDateTime(session.scheduledAt)}</span>
                              {sessionDoctorName(session, patient, staff) && (
                                <span className="hv-session-note">Doctor: {sessionDoctorName(session, patient, staff)}</span>
                              )}
                              {session.notes && <span className="hv-session-note">{session.notes}</span>}
                            </div>
                          </div>
                          <div className="hv-session-right">
                            <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                            {session.amountCollected !== null && (
                              <span className={`revenue-badge${session.status === 'scheduled' ? ' est' : ''}`}>
                                {session.status === 'scheduled' ? 'Est. ' : ''}{formatCurrency(session.amountCollected)}
                              </span>
                            )}
                            <PaymentBadge session={session} payments={data.payments} />
                            <div className="hv-session-actions">
                              <button className="secondary-button icon-only" title={editSessionTitle(session.status)}
                                onClick={() => setEditingSession(session)}>
                                <ClipboardList size={12} />
                              </button>
                              {session.status === 'scheduled' && (
                                <>
                                  <button className="primary-button icon-only" title="Mark complete"
                                    onClick={() => {
                                      setCompletingId(session.id);
                                      setCompletionData(completionFormFromSession(session, data.therapySessions));
                                    }}>
                                    <Check size={12} />
                                  </button>
                                  <button className="ghost-button icon-only" title="No show"
                                    onClick={() => onChangeStatus(session.id, 'no_show')}>NS</button>
                                  <button className="ghost-button icon-only" title="Cancel"
                                    onClick={() => onChangeStatus(session.id, 'cancelled')}><X size={12} /></button>
                                </>
                              )}
                              <button className="danger-button icon-only" title="Delete scheduled session"
                                onClick={() => void onDeleteSession(session.id)}><Trash2 size={12} /></button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <SessionPagination {...homePage} onPageChange={setSessionPage} />
      </section>
    </div>
  );
}

// ─── Bulk edit scheduled sessions ─────────────────────────────────────────────

type BulkEditTarget = {
  patientName: string;
  sessionType: SessionType;
  sessions: TherapySession[];
};

type BulkEditForm = {
  location: string;
  status: '' | SessionStatus;
  shiftDays: string;
  newTime: string;
  therapyType: string;
  therapyLevel: '' | TherapyLevel;
  amountCollected: string;
  treatmentNotes: string;
  notes: string;
};

const emptyBulkEditForm = (): BulkEditForm => ({
  location: '',
  status: '',
  shiftDays: '',
  newTime: '',
  therapyType: '',
  therapyLevel: '',
  amountCollected: '',
  treatmentNotes: '',
  notes: '',
});

function buildBulkSessionUpdates(session: TherapySession, form: BulkEditForm, clinics: Clinic[]): Partial<TherapySession> {
  const updates: Partial<TherapySession> = {};
  if (form.status) {
    updates.status = form.status;
    updates.completedAt = form.status === 'completed' ? session.completedAt ?? nowWallClockTimestamp() : null;
  }
  let scheduledAt = session.scheduledAt;

  if (form.shiftDays !== '' && form.shiftDays !== '0') {
    const d = parseScheduledAt(scheduledAt);
    d.setDate(d.getDate() + parseInt(form.shiftDays, 10));
    scheduledAt = formatLocalDateTimeFromDate(d, sessionTimeKey(scheduledAt));
  }
  if (form.newTime) {
    scheduledAt = buildLocalDateTime(sessionDateKey(scheduledAt), form.newTime);
  }
  if ((form.shiftDays !== '' && form.shiftDays !== '0') || form.newTime) {
    updates.scheduledAt = scheduledAt;
  }
  if (form.location) {
    Object.assign(updates, sessionLocationFields(form.location, clinics, session.clinicId));
    if (updates.sessionType === 'home' && !isHomeVisitSlot(sessionTimeKey(scheduledAt))) {
      throw new Error('Home visits need a 30-minute time slot between 9:00 AM and 10:00 PM. Choose a valid Set time slot before applying.');
    }
  }
  if (form.therapyType.trim()) updates.therapyType = form.therapyType.trim();
  if (form.therapyLevel) updates.therapyLevel = form.therapyLevel;
  if (form.amountCollected !== '') updates.amountCollected = parseFloat(form.amountCollected);
  // Missed sessions carry no fee, matching single-session status changes.
  if (form.status === 'cancelled' || form.status === 'no_show') updates.amountCollected = null;
  if (form.treatmentNotes !== '') updates.treatmentNotes = form.treatmentNotes;
  if (form.notes !== '') updates.notes = form.notes;
  return updates;
}

function BulkEditSessionsModal({
  target, clinics, onApply, onDeleteAll, onClose,
}: {
  target: BulkEditTarget;
  clinics: Clinic[];
  onApply: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment: boolean) => void;
  onDeleteAll: (sessionIds: string[]) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(emptyBulkEditForm);
  const [receivePayment, setReceivePayment] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(target.sessions.map((s) => s.id))
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const isHome = target.sessionType === 'home';
  const slotOptions = (form.location ? form.location === 'home' : isHome) ? HOME_VISIT_SLOTS : CLINIC_VISIT_SLOTS;
  const sorted = [...target.sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const selectedSessions = sorted.filter((s) => selectedIds.has(s.id));
  const hasCombinedSessions = selectedSessions.some((s) => s.combinedTherapies);
  const marksMissed = form.status === 'cancelled' || form.status === 'no_show';
  const blockedCombinedEdit = hasCombinedSessions && Boolean(form.therapyType || form.therapyLevel || (!marksMissed && form.amountCollected !== ''));
  const reverted = form.status && form.status !== 'completed' ? selectedSessions.filter((s) => s.status === 'completed') : [];
  const newlyCompleted = form.status === 'completed' ? selectedSessions.filter((s) => s.status !== 'completed') : [];
  const newlyCompletedFee = newlyCompleted.reduce((sum, session) => {
    const override = form.amountCollected !== '' && !session.combinedTherapies ? Number(form.amountCollected) : null;
    return sum + normalizeMoney(override ?? (session.combinedTherapies ? completedTherapyTotal(session.combinedTherapies) : session.amountCollected));
  }, 0);

  const set = (k: keyof BulkEditForm, v: string) => {
    setFormError('');
    setForm((f) => ({ ...f, [k]: v }));
  };
  const toggleSession = (sessionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(sessionId) ? next.delete(sessionId) : next.add(sessionId);
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (blockedCombinedEdit) return;
    setFormError('');
    let items: { sessionId: string; updates: Partial<TherapySession> }[];
    try {
      items = selectedSessions
        .map((session) => ({
          sessionId: session.id,
          updates: buildBulkSessionUpdates(session, form, clinics),
        }))
        .filter((item) => Object.keys(item.updates).length > 0);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Check the session locations.');
      return;
    }
    if (items.length === 0) return;
    const noFeeCount = form.amountCollected !== '' ? 0 : newlyCompleted.filter((session) =>
      normalizeMoney(session.combinedTherapies ? completedTherapyTotal(session.combinedTherapies) : session.amountCollected) <= 0
    ).length;
    if (noFeeCount > 0 && !window.confirm(
      `${noFeeCount} selected session${noFeeCount === 1 ? ' has' : 's have'} no fee and will be marked "No charge". Continue?`
    )) return;
    if (reverted.length > 0 && !window.confirm(
      `${reverted.length} completed session${reverted.length === 1 ? '' : 's'} will be changed to "${statusLabel(form.status as SessionStatus)}". Money already received stays on the patient's account and may be applied to other dues. Continue?`
    )) return;
    setSaving(true);
    onApply(items, receivePayment);
    setSaving(false);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel bulk-edit-modal" style={{ maxWidth: 520 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${isHome ? 'modal-accent-teal' : 'modal-accent-violet'}`} />
        <div className="modal-header">
          <div className="modal-header-icon">
            {isHome ? <Home size={18} /> : <Stethoscope size={18} />}
          </div>
          <div>
            <h3 className="modal-title">Bulk edit sessions</h3>
            <p className="modal-sub">
              {target.patientName} · {selectedSessions.length} of {sorted.length} selected
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <p className="bulk-edit-hint">
            Select the sessions first, then fill only the fields you want to change. Blank fields are left unchanged.
          </p>
          {hasCombinedSessions && (
            <p className="bulk-edit-field-hint" role={blockedCombinedEdit ? 'alert' : undefined}>
              Combined sessions have fixed fees. Clear therapy type, therapy level and fee to apply bulk changes, or deselect combined sessions.
              Edit conditions and therapies individually instead.
            </p>
          )}

          <div className="bulk-session-picker">
            <div className="bulk-session-picker-header">
              <span>Choose sessions</span>
              <div className="bulk-session-picker-actions">
                <button
                  type="button"
                  className="ghost-link"
                  onClick={() => setSelectedIds(new Set(sorted.map((s) => s.id)))}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="ghost-link"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="bulk-session-option-list">
              {sorted.map((session) => (
                <label key={session.id} className="bulk-session-option">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(session.id)}
                    onChange={() => toggleSession(session.id)}
                  />
                  <span>
                    <strong>{formatSessionDateTime(session.scheduledAt)}</strong>
                    <small>
                      {statusLabel(session.status)} · {formatTherapyTypeDisplay(session.therapyType)}
                      {` · ${session.sessionType === 'home' ? 'Home visit' : clinicName(clinics, session.clinicId)}`}
                      {session.amountCollected !== null ? ` · ${session.status === 'completed' ? 'Fee' : 'Est.'} ${formatCurrency(session.amountCollected)}` : ''}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <label>
            Session location
            <select value={form.location} onChange={(e) => set('location', e.target.value)}>
              <option value="">— keep current locations —</option>
              {clinics.filter((clinic) => clinic.active).map((clinic) => (
                <option key={clinic.id} value={clinic.id}>{clinic.name}</option>
              ))}
              <option value="home">Home visit</option>
            </select>
            <small className="bulk-edit-field-hint">
              Applies only to selected sessions. The patient&apos;s registered clinic stays unchanged.
              Clinic sessions appear in Sessions; home visits appear in Home Visits.
            </small>
          </label>

          <label>
            Session status
            <select value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="">— keep current status —</option>
              <option value="completed">Completed</option>
              <option value="scheduled">Back to scheduled</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No show</option>
            </select>
            {marksMissed && (
              <small className="bulk-edit-field-hint">Fees are removed from cancelled and no-show sessions.</small>
            )}
            {form.status === 'scheduled' && (
              <small className="bulk-edit-field-hint">Completion is cleared. Enter a fee below if the sessions have none.</small>
            )}
            {form.status === 'completed' && (
              <small className="bulk-edit-field-hint">
                Mark all selected sessions as completed. Existing fees are kept unless you change the fee below.
              </small>
            )}
          </label>

          {newlyCompleted.length > 0 && (
            <div className="completion-payment">
              <button type="button" className="completion-payment-switch"
                role="switch" aria-checked={receivePayment}
                onClick={() => setReceivePayment((value) => !value)}>
                <span>Payment received</span>
                <span className="completion-payment-track" aria-hidden="true">
                  <span className="completion-payment-thumb" />
                </span>
              </button>
              <small className="form-hint">
                {receivePayment
                  ? `Counts the session fee as received for ${newlyCompleted.length} newly completed session${newlyCompleted.length === 1 ? '' : 's'} (${formatCurrency(newlyCompletedFee)}), after any credit already on the account.`
                  : 'No payment will be recorded, so the fees of newly completed sessions stay due unless the patient has credit.'}
              </small>
            </div>
          )}

          <div className="form-two-col">
            <label>
              Shift all dates (days)
              <input
                type="number"
                value={form.shiftDays}
                onChange={(e) => set('shiftDays', e.target.value)}
                placeholder="e.g. 1 or -2"
              />
            </label>
            <label>
              Set time slot
              <select value={form.newTime} onChange={(e) => set('newTime', e.target.value)}>
                <option value="">— keep current times —</option>
                {form.newTime && !slotOptions.includes(form.newTime) && (
                  <option value={form.newTime}>{formatVisitSlotLabel(form.newTime)}</option>
                )}
                {slotOptions.map((slot) => (
                  <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Therapy type
            <TherapyTypeSelect value={form.therapyType} onChange={(v) => set('therapyType', v)} />
            {!form.therapyType && <small className="bulk-edit-field-hint">Leave empty to keep current therapy on each session</small>}
          </label>

          <label>
            Therapy level
            <select value={form.therapyLevel} onChange={(e) => set('therapyLevel', e.target.value)}>
              <option value="">— keep current level —</option>
              <option value="basic">Basic</option>
              <option value="rehab">Rehab</option>
              <option value="advance">Advance</option>
            </select>
          </label>

          <label>
            Session fee / estimated amount (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={marksMissed ? '' : form.amountCollected}
              disabled={marksMissed}
              onChange={(e) => set('amountCollected', e.target.value)}
              placeholder={marksMissed ? 'No fee for missed sessions' : 'Leave blank to keep current'}
            />
          </label>

          <label>
            Treatment notes
            <textarea
              rows={3}
              value={form.treatmentNotes}
              onChange={(e) => set('treatmentNotes', e.target.value)}
              placeholder="Leave blank to keep current treatment notes"
            />
          </label>

          <label>
            Notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="Leave blank to keep current notes"
            />
          </label>

          <div className="bulk-edit-preview">
            <span className="bulk-edit-preview-label">Selected sessions</span>
            <ul className="bulk-edit-preview-list">
              {selectedSessions.slice(0, 8).map((s) => (
                <li key={s.id}>
                  {formatSessionDateTime(s.scheduledAt)} · {formatTherapyTypeDisplay(s.therapyType)}
                </li>
              ))}
              {selectedSessions.length === 0 && <li className="bulk-edit-preview-more">No sessions selected</li>}
              {selectedSessions.length > 8 && <li className="bulk-edit-preview-more">+{selectedSessions.length - 8} more</li>}
            </ul>
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
        </div>
        <div className="modal-footer bulk-edit-footer">
          <button
            className="danger-button"
            type="button"
            disabled={selectedSessions.length === 0}
            onClick={() => onDeleteAll(selectedSessions.map((s) => s.id))}
          >
            <Trash2 size={14} /> Delete selected {selectedSessions.length}
          </button>
          <div className="bulk-edit-footer-actions">
            <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
            <button className="primary-button" type="submit" disabled={saving || selectedSessions.length === 0 || blockedCombinedEdit}>
              <Check size={14} /> Apply to {selectedSessions.length} session{selectedSessions.length !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Edit Session Modal ────────────────────────────────────────────────────────

function EditSessionModal({
  session, data, onSave, onDelete, onClose,
}: {
  session: TherapySession;
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  onSave: (updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [location, setLocation] = useState(sessionLocationValue(session));
  const [form, setForm] = useState({
    therapyType:   session.therapyType,
    therapyLevel:  session.therapyLevel as TherapyLevel,
    homeDate:      sessionDateKey(session.scheduledAt),
    homeTime:      snapToHomeVisitSlot(sessionTimeKey(session.scheduledAt)),
    clinicDate:    sessionDateKey(session.scheduledAt),
    clinicTime:    sessionTimeKey(session.scheduledAt),
    notes:         session.notes,
    treatmentNotes: session.treatmentNotes,
    problem:       session.problem ?? '',
    amountCollected: session.amountCollected != null ? String(session.amountCollected) : '',
    status:        session.status as SessionStatus,
  });
  const [combinedParts, setCombinedParts] = useState<CombinedTherapies | undefined>(
    () => session.combinedTherapies?.map((part) => ({ ...part }))
  );
  const [combinedError, setCombinedError] = useState('');
  const [receivePayment, setReceivePayment] = useState(true);
  const [paymentReceived, setPaymentReceived] = useState('');

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setStatus = (status: SessionStatus) => setForm((f) => ({
    ...f,
    status,
    amountCollected: status === 'cancelled' || status === 'no_show' ? '' : f.amountCollected,
  }));
  const isHome = location === 'home';
  const hasBillableAmount = form.status === 'completed' || form.status === 'scheduled';
  const newlyCompleted = form.status === 'completed' && session.status !== 'completed';
  const feeForPayment = combinedParts
    ? completedTherapyTotal(combinedParts)
    : form.amountCollected !== '' && Number.isFinite(Number(form.amountCollected)) ? Number(form.amountCollected) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    let locationFields: Pick<TherapySession, 'sessionType' | 'clinicId'>;
    try {
      locationFields = sessionLocationFields(location, data.clinics, session.clinicId, session.clinicId);
    } catch (error) {
      setCombinedError(error instanceof Error ? error.message : 'Check the session location.');
      return;
    }
    const status = form.status;
    let payment: CompletionPayment | undefined;
    if (newlyCompleted) {
      try {
        payment = completionPayment(receivePayment, paymentReceived, feeForPayment);
      } catch (error) {
        setCombinedError(error instanceof Error ? error.message : 'Check the payment received.');
        return;
      }
    }
    let updatedParts: CombinedTherapies | undefined;
    if (combinedParts) {
      try {
        updatedParts = parseCombinedTherapies(combinedParts);
      } catch (error) {
        setCombinedError(error instanceof Error ? error.message : 'Invalid combined session details.');
        return;
      }
    }
    if (session.problem !== undefined && !form.problem.trim()) {
      setCombinedError('Enter a condition for this session.');
      return;
    }
    const scheduledAt = isHome
      ? buildLocalDateTime(form.homeDate, form.homeTime)
      : buildLocalDateTime(form.clinicDate, form.clinicTime);
    onSave({
      status,
      completedAt: status === 'completed' ? (session.completedAt ?? nowWallClockTimestamp()) : null,
      therapyType:     form.therapyType,
      ...locationFields,
      therapyLevel:    form.therapyLevel,
      scheduledAt,
      notes:           form.notes,
      treatmentNotes:  form.treatmentNotes,
      amountCollected: hasBillableAmount && form.amountCollected !== '' ? parseFloat(form.amountCollected) : null,
      ...(updatedParts ? { combinedTherapies: updatedParts } : {}),
      ...(session.problem !== undefined ? { problem: form.problem.trim() } : {}),
    }, payment);
  };

  const patient = data.patients.find((p) => p.id === session.patientId);
  const slotOptions = isHome ? HOME_VISIT_SLOTS : CLINIC_VISIT_SLOTS;

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel" style={{ maxWidth: 440 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${isHome ? 'modal-accent-teal' : 'modal-accent-violet'}`} />
        <div className="modal-header">
          <div className="modal-header-icon">
            {isHome ? <Home size={18} /> : <Stethoscope size={18} />}
          </div>
          <div>
            <h3 className="modal-title">{editSessionTitle(session.status)}</h3>
            <p className="modal-sub">
              {patient ? patientDisplayName(patient) : 'Unknown'}
              {isHome ? ' · Home visit' : ' · Clinic'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <label>
            Session location
            <select required value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">Select a clinic</option>
              {data.clinics.filter((clinic) => clinic.active || clinic.id === session.clinicId).map((clinic) => (
                <option key={clinic.id} value={clinic.id}>{clinic.name}{clinic.active ? '' : ' (inactive)'}</option>
              ))}
              <option value="home">Home visit</option>
            </select>
          </label>
          {combinedParts ? (
            <>
              {combinedParts.map((part, index) => (
                <div key={index} className="dual-therapy-block home-dual-block">
                  <label>
                    Condition {index + 1}
                    <input required value={part.problem} onChange={(e) => setCombinedParts((prev) => {
                      if (!prev) return prev;
                      return prev.map((item, i) => i === index ? { ...item, problem: e.target.value } : item);
                    })} />
                  </label>
                  <label>Therapy {index + 1}
                    <TherapyTypeSelect required value={part.therapyType} onChange={(therapyType) => setCombinedParts((prev) => {
                      if (!prev) return prev;
                      return prev.map((item, i) => i === index ? { ...item, therapyType } : item);
                    })} />
                  </label>
                  <small>Fixed fee: {formatCurrency(part.fee)}</small>
                </div>
              ))}
            </>
          ) : (
            <>
              {session.problem !== undefined && (
                <label>Condition <input required value={form.problem} onChange={(e) => set('problem', e.target.value)} /></label>
              )}
              <label>
                Therapy type <span className="required">*</span>
                <TherapyTypeSelect required value={form.therapyType} onChange={(v) => set('therapyType', v)} />
              </label>
            </>
          )}
          {combinedError && <p className="form-error" role="alert">{combinedError}</p>}
          <label>
            Date &amp; time
            <div className="form-two-col" style={{ marginTop: 6 }}>
              <input
                type="date"
                required
                value={isHome ? form.homeDate : form.clinicDate}
                onChange={(e) => set(isHome ? 'homeDate' : 'clinicDate', e.target.value)}
              />
              <select
                value={isHome ? form.homeTime : form.clinicTime}
                onChange={(e) => set(isHome ? 'homeTime' : 'clinicTime', e.target.value)}
              >
                {!isHome && !CLINIC_VISIT_SLOTS.some((slot) => slot === form.clinicTime) && (
                  <option value={form.clinicTime}>{formatVisitSlotLabel(form.clinicTime)}</option>
                )}
                {slotOptions.map((slot) => (
                  <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
                ))}
              </select>
            </div>
          </label>
          {!combinedParts && <label>
            Therapy level
            <div className="toggle-row">
              {(['basic', 'rehab', 'advance'] as TherapyLevel[]).map((lvl) => (
                <button key={lvl} type="button" className={`toggle-btn level-${lvl} ${form.therapyLevel === lvl ? 'active' : ''}`} onClick={() => set('therapyLevel', lvl)}>
                  {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                </button>
              ))}
            </div>
          </label>}
          <label>
            Session status
            <div className="toggle-row">
              {(['scheduled', 'completed', 'cancelled', 'no_show'] as SessionStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`toggle-btn status-${status} ${form.status === status ? 'active' : ''}`}
                  onClick={() => setStatus(status)}
                >
                  {statusLabel(status)}
                </button>
              ))}
            </div>
          </label>
          <label>
            {form.status === 'completed' ? 'Session fee (₹)' : 'Estimated amount (₹)'}
            <input
              type="number"
              min="0"
              step="0.01"
              value={combinedParts && hasBillableAmount ? String(form.status === 'completed' ? completedTherapyTotal(combinedParts) : combinedTherapyTotal(combinedParts)) : form.amountCollected}
              onChange={(e) => set('amountCollected', e.target.value)}
              disabled={!hasBillableAmount || Boolean(combinedParts)}
              placeholder="Leave blank if unknown"
            />
            {combinedParts && <small className="form-hint">The combined therapy fees are fixed after scheduling.</small>}
          </label>
          {newlyCompleted && (
            <PaymentReceivedControl
              receive={receivePayment}
              amount={paymentReceived}
              total={feeForPayment}
              onChange={(updates) => {
                if (updates.receivePayment !== undefined) setReceivePayment(updates.receivePayment);
                if (updates.paymentReceived !== undefined) setPaymentReceived(updates.paymentReceived);
                setCombinedError('');
              }}
            />
          )}
          <label>
            Treatment notes
            <textarea
              rows={3}
              value={form.treatmentNotes}
              onChange={(e) => set('treatmentNotes', e.target.value)}
              placeholder="Describe treatment performed, exercises, patient response…"
            />
          </label>
          <label>
            Notes
            <textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Any notes for this session…" />
          </label>
        </div>
        <div className="modal-footer edit-session-footer">
          {session.status === 'scheduled' && onDelete && (
            <button className="danger-button" type="button" onClick={onDelete}>
              <Trash2 size={14} /> Delete session
            </button>
          )}
          <div className="edit-session-footer-actions">
            <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
            <button className="primary-button" type="submit"><Check size={14} /> Save changes</button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Schedule New Page ────────────────────────────────────────────────────────

type ScheduleMode = 'count' | 'range';
type FrequencyUnit = 'days' | 'weeks' | 'months';

function generateDates(
  mode: ScheduleMode,
  startDate: string,
  startTime: string,
  countMode: { count: number; freqValue: number; freqUnit: FrequencyUnit },
  rangeMode: { endDate: string; freqValue: number; freqUnit: FrequencyUnit }
): string[] {
  const dates: string[] = [];
  if (!isSchedulableDate(startDate) || !startTime) return dates;

  // Offsets are computed from the start date (not chained) so monthly visits keep their day of month,
  // clamped to the month's last day (Jan 31 → Feb 28 → Mar 31).
  const nthDate = (base: Date, steps: number, unit: FrequencyUnit): Date => {
    const d = new Date(base);
    if (unit === 'days')   d.setDate(d.getDate() + steps);
    if (unit === 'weeks')  d.setDate(d.getDate() + steps * 7);
    if (unit === 'months') {
      const targetMonth = base.getMonth() + steps;
      const lastDay = new Date(base.getFullYear(), targetMonth + 1, 0).getDate();
      d.setDate(1);
      d.setMonth(targetMonth);
      d.setDate(Math.min(base.getDate(), lastDay));
    }
    return d;
  };

  const toISO = (d: Date) => formatLocalDateTimeFromDate(d, startTime);

  const start = new Date(`${startDate}T${startTime}`);
  if (isNaN(start.getTime())) return dates;

  if (mode === 'count') {
    const { count, freqValue, freqUnit } = countMode;
    if (count < 1 || freqValue < 1) return dates;
    for (let i = 0; i < Math.min(count, 60); i++) {
      dates.push(toISO(nthDate(start, i * freqValue, freqUnit)));
    }
  } else {
    const { endDate, freqValue, freqUnit } = rangeMode;
    if (!isSchedulableDate(endDate) || freqValue < 1) return dates;
    const end = new Date(`${endDate}T${startTime}`);
    if (isNaN(end.getTime()) || end < start) return dates;
    for (let i = 0; dates.length < 60; i++) {
      const current = nthDate(start, i * freqValue, freqUnit);
      if (current > end) break;
      dates.push(toISO(current));
    }
  }
  return dates;
}

// ─── Record walk-in session modal ────────────────────────────────────────────

function RecordSessionModal({
  data, onSave, onClose,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  onSave: (session: Omit<TherapySession, 'id'>) => void;
  onClose: () => void;
}) {
  const nowLocal = localDateTimeInputValue();
  const [sessionDate, setSessionDate] = useState(nowLocal.slice(0, 10));
  const [sessionTime, setSessionTime] = useState(nowLocal.slice(11, 16));

  const [form, setForm] = useState({
    patientId: '',
    clinicId: data.clinics[0]?.id ?? '',
    therapyType: '',
    status: 'completed' as SessionStatus,
    amountCollected: '',
    treatmentNotes: '',
    staffId: '',
  });

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.patientId) return;
    onSave({
      patientId:        form.patientId,
      clinicId:         form.clinicId,
      therapyType:      form.therapyType,
      sessionType:      'clinic',
      therapyLevel:     inferredTherapyLevel(form.therapyType),
      scheduledAt:      sessionDate && sessionTime ? buildLocalDateTime(sessionDate, sessionTime) : '',
      status:           form.status,
      amountCollected:  form.amountCollected ? parseFloat(form.amountCollected) : null,
      treatmentNotes:   form.treatmentNotes,
      assignedStaffId:  form.staffId,
      notes:            '',
      completedAt:      form.status === 'completed' ? nowWallClockTimestamp() : null,
    });
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel record-session-modal" onSubmit={handleSubmit}>
        <div className="modal-accent" />
        <div className="modal-header">
          <div className="modal-header-icon"><Stethoscope size={18} /></div>
          <div>
            <h3 className="modal-title">Record session</h3>
            <p className="modal-sub">Log a walk-in or already-completed session</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="record-session-grid">
          {/* Left column */}
          <div className="form-col">
            <label>
              Patient <span className="required">*</span>
              <select required value={form.patientId} onChange={(e) => set('patientId', e.target.value)}>
                <option value="">— select patient —</option>
                {data.patients.filter((p) => p.clinicId !== null).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>

            <label>
              Clinic
              <select value={form.clinicId} onChange={(e) => set('clinicId', e.target.value)}>
                {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <label>
              Therapy type <span className="required">*</span>
              <TherapyTypeSelect required value={form.therapyType} onChange={(v) => set('therapyType', v)} />
            </label>

            <div className="home-no-clinic-note">
              <Stethoscope size={15} />
              Clinic walk-in session
            </div>
          </div>

          {/* Right column */}
          <div className="form-col">
            <label>
              Date
              <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
            </label>
            <TimeInput label="Time" value={sessionTime} onChange={setSessionTime} />

            <label>
              Status
              <div className="toggle-row">
                {(['completed', 'scheduled', 'cancelled', 'no_show'] as SessionStatus[]).map((s) => (
                  <button
                    key={s} type="button"
                    className={`toggle-btn status-${s} ${form.status === s ? 'active' : ''}`}
                    onClick={() => set('status', s)}
                  >
                    {statusLabel(s)}
                  </button>
                ))}
              </div>
            </label>

            <label>
              Amount collected (₹)
              <input
                type="number" min="0" step="0.01"
                value={form.amountCollected}
                onChange={(e) => set('amountCollected', e.target.value)}
                placeholder="0"
              />
            </label>

            <label>
              Treatment notes
              <textarea
                rows={3}
                value={form.treatmentNotes}
                onChange={(e) => set('treatmentNotes', e.target.value)}
                placeholder="Describe treatment performed, exercises, patient response…"
              />
            </label>
          </div>
        </div>

        <div className="modal-footer">
          <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
          <button className="primary-button" type="submit"><Check size={14} /> Save session</button>
        </div>
      </form>
    </div>
  );
}

function ScheduleNewPage({
  data, staff, currentUser, preset, onAddSessions, onBack, onClearPreset,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  staff: Profile[];
  currentUser: Profile;
  preset: SchedulePreset;
  onAddSessions: (sessions: Omit<TherapySession, 'id'>[]) => Promise<boolean>;
  onBack: () => void;
  onClearPreset: () => void;
}) {
  const activeClinics = data.clinics.filter((clinic) => clinic.active);
  const templateSession = preset.templateSessionId
    ? data.therapySessions.find((session) => session.id === preset.templateSessionId)
    : undefined;
  const [patientId, setPatientId] = useState(preset.patientId ?? templateSession?.patientId ?? data.patients[0]?.id ?? '');
  const sessionType: SessionType = 'clinic';
  const [defaultLocation, setDefaultLocation] = useState(() => templateSession
    ? sessionLocationValue(templateSession)
    : preset.sessionType === 'home' ? 'home' : data.patients.find((patient) => patient.id === patientId)?.clinicId ?? 'home');
  const [locationOverrides, setLocationOverrides] = useState<Record<string, string>>({});
  const [therapyType, setTherapyType] = useState(templateSession?.therapyType ?? '');
  const [scheduleMode, setScheduleMode] = useState<HomeScheduleMode>('single');
  const [sameEntries, setSameEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry(), newHomeScheduleEntry()]);
  const [differentEntries, setDifferentEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry('09:00'), newHomeScheduleEntry('11:00')]);
  const [scheduleError, setScheduleError] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState(templateSession?.assignedStaffId || currentUser.id);
  const [notes, setNotes] = useState(templateSession?.notes ?? '');
  const [amountPerSession, setAmountPerSession] = useState(templateSession?.amountCollected != null ? amountInputValue(templateSession.amountCollected) : '');

  // Scheduling config
  const [mode, setMode] = useState<ScheduleMode>('count');
  const [startDate, setStartDate] = useState(templateSession ? sessionDateKey(templateSession.scheduledAt) : todayStr);
  const [startTime, setStartTime] = useState(templateSession ? sessionTimeKey(templateSession.scheduledAt) : '09:00');
  const [countConfig, setCountConfig] = useState({ count: 1, freqValue: 1, freqUnit: 'days' as FrequencyUnit });
  const [rangeConfig, setRangeConfig] = useState({ endDate: '', freqValue: 1, freqUnit: 'days' as FrequencyUnit });

  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successCount, setSuccessCount] = useState(0);
  const selectedPatient = data.patients.find((p) => p.id === patientId);
  const selectedPatientDoctorName = patientDoctorName(selectedPatient, staff);
  const entries = scheduleMode === 'same' ? sameEntries : differentEntries;
  const setEntries = scheduleMode === 'same' ? setSameEntries : setDifferentEntries;
  const updateEntry = (id: string, updates: Partial<HomeScheduleEntry>) =>
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...updates } : entry));
  const addEntry = () => setEntries((current) => [...current, newHomeScheduleEntry('')]);

  useEffect(() => {
    const location = templateSession && templateSession.patientId === selectedPatient?.id
      ? sessionLocationValue(templateSession)
      : preset.patientId === selectedPatient?.id && preset.sessionType === 'home'
        ? 'home'
        : selectedPatient?.clinicId ?? 'home';
    setDefaultLocation(location);
    setLocationOverrides({});
  }, [selectedPatient?.id, selectedPatient?.clinicId, templateSession, preset.patientId, preset.sessionType]);

  const finishScheduling = useCallback(() => {
    setConfirmed(false);
    setSuccessCount(0);
    onBack();
  }, [onBack]);

  useEffect(() => {
    if (!confirmed) return;
    const timer = window.setTimeout(finishScheduling, 3500);
    return () => clearTimeout(timer);
  }, [confirmed, finishScheduling]);

  // Sync preset
  useEffect(() => {
    if (preset.patientId) setPatientId(preset.patientId);
  }, [preset.patientId]);

  useEffect(() => {
    if (!templateSession) return;
    setPatientId(templateSession.patientId);
    setTherapyType(templateSession.therapyType);
    setAssignedStaffId(templateSession.assignedStaffId || currentUser.id);
    setNotes(templateSession.notes ?? '');
    setAmountPerSession(templateSession.amountCollected != null ? amountInputValue(templateSession.amountCollected) : '');
    setStartDate(sessionDateKey(templateSession.scheduledAt));
    setStartTime(sessionTimeKey(templateSession.scheduledAt));
    setScheduleMode('single');
  }, [currentUser.id, templateSession]);

  useEffect(() => {
    if (templateSession?.assignedStaffId) {
      setAssignedStaffId(templateSession.assignedStaffId);
    } else if (selectedPatient?.primaryDoctorId) {
      setAssignedStaffId(selectedPatient.primaryDoctorId);
    } else {
      setAssignedStaffId(currentUser.id);
    }
  }, [currentUser.id, selectedPatient?.primaryDoctorId, templateSession?.assignedStaffId]);

  const previewDates = useMemo(
    () => generateDates(mode, startDate, scheduleMode === 'different' ? '09:00' : startTime, countConfig, rangeConfig),
    [mode, startDate, startTime, countConfig, rangeConfig, scheduleMode]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleError('');
    if (!selectedPatient || previewDates.length === 0) {
      setScheduleError('Select a patient and valid schedule.');
      return;
    }
    if (scheduleMode === 'single' && !therapyType.trim()) {
      setScheduleError('Select a therapy.');
      return;
    }
    let combinedTherapies: CombinedTherapies | undefined;
    if (scheduleMode === 'same') {
      try {
        combinedTherapies = parseCombinedTherapies(entries.map((entry) => ({
          problem: entry.problem, therapyType: entry.therapyType, fee: entry.fee === '' ? NaN : Number(entry.fee),
        })));
      } catch (error) {
        setScheduleError(error instanceof Error ? error.message : 'Unable to schedule combined therapies.');
        return;
      }
    }
    if (scheduleMode === 'different') {
      if (entries.length < 2) {
        setScheduleError('Add at least two sessions, or switch to single-session scheduling.');
        return;
      }
      if (entries.some((entry) => !entry.problem.trim() || !splitTherapyTypes(entry.therapyType).length ||
        entry.fee === '' || !Number.isFinite(Number(entry.fee)) || Number(entry.fee) < 0 ||
        Number(entry.fee) > 99999999 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time))) {
        setScheduleError('Enter a condition, therapy, valid time and nonnegative fee for each session.');
        return;
      }
      if (new Set(entries.map((entry) => entry.time)).size !== entries.length) {
        setScheduleError('Choose a different time for each session.');
        return;
      }
    }

    const clinicId = selectedPatient.clinicId;
    const amount = amountPerSession ? parseFloat(amountPerSession) : null;
    const base = { patientId, clinicId, sessionType, assignedStaffId, notes, status: 'scheduled' as const, completedAt: null, treatmentNotes: '', amountCollected: amount };

    const drafts = previewDates.flatMap((scheduledAt): Omit<TherapySession, 'id'>[] => {
      if (scheduleMode === 'different') {
        return entries.map((entry) => ({
          ...base, scheduledAt: withLocalTime(scheduledAt, entry.time), problem: entry.problem.trim(),
          therapyType: entry.therapyType.trim(), therapyLevel: inferredTherapyLevel(entry.therapyType),
          amountCollected: Number(entry.fee),
        }));
      }
      const selectedTherapy = combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType.trim();
      return [{ ...base, scheduledAt, therapyType: selectedTherapy, therapyLevel: inferredTherapyLevel(selectedTherapy),
        ...(combinedTherapies ? { combinedTherapies, amountCollected: combinedTherapyTotal(combinedTherapies) } : {}) }];
    });
    let sessions: Omit<TherapySession, 'id'>[];
    try {
      sessions = applySessionLocations(drafts, defaultLocation, locationOverrides, data.clinics, selectedPatient.clinicId);
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Check the session locations.');
      return;
    }
    const homeCount = sessions.filter((session) => session.sessionType === 'home').length;
    if (!window.confirm(`Schedule ${sessions.length} sessions for ${patientDisplayName(selectedPatient)} (${sessions.length - homeCount} clinic, ${homeCount} home)?`)) return;
    setSubmitting(true);
    const saved = await onAddSessions(sessions);
    setSubmitting(false);
    if (!saved) {
      setScheduleError('Unable to schedule sessions. Check the error notice and try again.');
      return;
    }
    setSuccessCount(sessions.length);
    setConfirmed(true);
    onClearPreset();
  };

  return (
    <div className="content-stack">
      <div className="back-row">
        <button className="ghost-button" type="button" onClick={onBack}>
          <ChevronLeft size={16} /> Back to sessions
        </button>
        {preset.patientId && (
          <div className="preset-notice">
            Scheduling more for {selectedPatient ? patientDisplayName(selectedPatient) : 'patient'}.
            {templateSession
              ? ` Copied ${formatTherapyTypeDisplay(templateSession.therapyType)} from ${formatDateTime(templateSession.scheduledAt)}.`
              : ' Add another slot or future sessions.'}{' '}
            <button type="button" className="ghost-link" onClick={() => { onClearPreset(); setPatientId(data.patients[0]?.id ?? ''); }}>
              Clear
            </button>
          </div>
        )}
      </div>

      {confirmed && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) finishScheduling(); }}>
          <div className="modal-panel schedule-success-modal" style={{ maxWidth: 440 }}>
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Check size={18} /></div>
              <div>
                <h3 className="modal-title">Sessions scheduled</h3>
                <p className="modal-sub">
                  {successCount} session{successCount > 1 ? 's' : ''} created
                  {selectedPatient ? ` for ${selectedPatient.name}` : ''}
                </p>
              </div>
            </div>
            <div className="modal-body">
              <p className="schedule-success-msg">
                Your sessions are saved. Clinic sessions appear in Sessions and home visits appear in Home Visits.
              </p>
            </div>
            <div className="modal-footer">
              <button className="primary-button" type="button" onClick={finishScheduling}>
                <CalendarDays size={14} /> View sessions
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="schedule-new-layout">
        {/* Left: form */}
        <form className="panel form-grid" onSubmit={handleSubmit}>
          <PanelTitle title="Schedule sessions" subtitle="Set up single or bulk recurring sessions" />

          {/* Patient */}
          <label>
            Patient
            <select required value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              {data.patients.map((p) => <option key={p.id} value={p.id}>{patientDisplayName(p)}</option>)}
            </select>
            {selectedPatient && (
              <small className="form-hint">
                Doctor / therapist: {selectedPatientDoctorName || profileDisplayName(staff, assignedStaffId) || currentUser.name}
              </small>
            )}
          </label>

          <label>
            Default session location
            <select required value={defaultLocation} onChange={(e) => {
              setDefaultLocation(e.target.value);
              setLocationOverrides({});
            }}>
              <option value="">Select a clinic or home visit</option>
              {activeClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
              <option value="home">Home visit</option>
            </select>
            <small className="form-hint">
              Choose a different location for any session in Preview. Changing the default resets those choices.
              Home visits use 30-minute slots from 9:00 AM to 10:00 PM. The patient&apos;s registered clinic stays unchanged.
            </small>
          </label>

          <div className="dual-therapy-block">
            <div className="dual-therapy-header home-therapy-header">
              <span className="dual-therapy-label">Therapy / treatment type</span>
              <div className="home-therapy-mode-actions" role="group" aria-label="Multiple session options">
                {([['same', 'Same time'], ['different', 'Different times']] as const).map(([choice, label]) => (
                  <button key={choice} type="button" className={`toggle-btn${scheduleMode === choice ? ' active' : ''}`}
                    aria-pressed={scheduleMode === choice} disabled={submitting}
                    onClick={() => { setScheduleMode((current) => current === choice ? 'single' : choice); setScheduleError(''); }}>
                    <Plus size={13} /> {label}
                  </button>
                ))}
              </div>
            </div>
            {scheduleMode === 'single' && <TherapyTypeSelect ariaLabel="Therapy / treatment type" value={therapyType} onChange={setTherapyType} />}
          </div>

          {scheduleMode !== 'single' && (
            <div className="home-schedule-entry-list">
              <div className="home-schedule-entry-heading">
                <div>
                  <strong>{scheduleMode === 'same' ? 'Therapies in one session' : 'Separate sessions'}</strong>
                  <p>{scheduleMode === 'same'
                    ? 'All entries share one time, status and payment. Fees are fixed after scheduling.'
                    : 'Each session has its own time, status, payment and editable fee. Fees are rounded to whole rupees for billing.'}</p>
                </div>
                <button type="button" className="secondary-button" onClick={addEntry} disabled={submitting}>
                  <Plus size={14} /> Add {scheduleMode === 'same' ? 'therapy' : 'session'}
                </button>
              </div>
              {entries.map((entry, index) => (
                <div key={entry.id} className="home-schedule-entry">
                  <div className="home-schedule-entry-header">
                    <strong>{scheduleMode === 'same' ? 'Therapy' : 'Session'} {index + 1}</strong>
                    <button type="button" className="ghost-button" disabled={submitting || entries.length <= 1}
                      aria-label={`Remove ${scheduleMode === 'same' ? 'therapy' : 'session'} ${index + 1}`}
                      onClick={() => { setEntries((current) => current.filter((item) => item.id !== entry.id)); setScheduleError(''); }}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div className="home-schedule-entry-fields">
                    <label>Condition {index + 1}
                      <input required value={entry.problem} onChange={(e) => updateEntry(entry.id, { problem: e.target.value })} placeholder="e.g. Knee pain" />
                    </label>
                    <div><label>Therapy {index + 1}</label>
                      <TherapyTypeSelect ariaLabel={`Therapy ${index + 1}`} value={entry.therapyType} onChange={(value) => updateEntry(entry.id, { therapyType: value })} />
                    </div>
                    {scheduleMode === 'different' && (
                      <TimeInput label={`Time ${index + 1}`} required value={entry.time}
                        onChange={(value) => updateEntry(entry.id, { time: value })} />
                    )}
                    <label>Fee {index + 1} (₹)
                      <input type="number" min="0" max="99999999" step={scheduleMode === 'same' ? '1' : '0.01'} required
                        value={entry.fee} onChange={(e) => updateEntry(entry.id, { fee: e.target.value })} placeholder="0" />
                    </label>
                  </div>
                </div>
              ))}
              {entries.length === 1 && <small className="form-hint">
                Add another {scheduleMode === 'same' ? 'therapy' : 'session'} to schedule, or select the active option above to return to a single session.
              </small>}
              <small className="form-hint">
                {entries.length} {scheduleMode === 'same' ? 'therapies in one session' : 'sessions'} per visit day
                {entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee))) &&
                  ` · Total: ${formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0))}`}
              </small>
            </div>
          )}

          {/* Therapist */}
          <label>
            Therapist
            <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)}>
              {staff.filter((p) => p.status === 'active').map((p) => (
                <option key={p.id} value={p.id}>{p.name} — {p.title}</option>
              ))}
            </select>
          </label>

          {/* Amount */}
          {scheduleMode === 'single' && <label>
            Amount per session (₹)
            <input
              type="number" min="0" step="0.01"
              value={amountPerSession}
              onChange={(e) => setAmountPerSession(e.target.value)}
              placeholder="Leave blank to record later"
            />
          </label>}

          {/* ── Scheduling assistant ── */}
          <div className="form-section">
            <h3 className="form-section-title"><Sparkles size={15} /> Scheduling assistant</h3>
            <p className="form-hint">Pick a preset to auto-fill the schedule below.</p>
            <div className="assistant-grid">
              {[
                { label: 'Post-surgery intensive', desc: '5× / week · 3 wks', count: 15, freq: 1, unit: 'days' as FrequencyUnit },
                { label: 'Standard rehab', desc: '3× / week · 6 wks', count: 18, freq: 2, unit: 'days' as FrequencyUnit },
                { label: 'Twice weekly', desc: '2× / week · 4 wks', count: 8, freq: 3, unit: 'days' as FrequencyUnit },
                { label: 'Acute daily', desc: 'Daily · 1 wk', count: 7, freq: 1, unit: 'days' as FrequencyUnit },
                { label: 'Weekly follow-up', desc: '1× / week · 8 wks', count: 8, freq: 1, unit: 'weeks' as FrequencyUnit },
                { label: 'Monthly check-in', desc: '1× / month · 6 mo', count: 6, freq: 1, unit: 'months' as FrequencyUnit },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  className="assistant-card"
                  onClick={() => {
                    setMode('count');
                    setCountConfig({ count: t.count, freqValue: t.freq, freqUnit: t.unit });
                  }}
                >
                  <strong>{t.label}</strong>
                  <small>{t.desc}</small>
                </button>
              ))}
            </div>
          </div>

          {/* Scheduling mode */}
          <div className="form-section">
            <h3 className="form-section-title"><CalendarDays size={15} /> Schedule details</h3>

            <div className="mode-tabs">
              <button type="button" className={`mode-tab ${mode === 'count' ? 'active' : ''}`} onClick={() => setMode('count')}>
                By session count
              </button>
              <button type="button" className={`mode-tab ${mode === 'range' ? 'active' : ''}`} onClick={() => setMode('range')}>
                By date range
              </button>
            </div>

            <div className="form-two-col" style={{ marginTop: '10px' }}>
              <label>
                Start date
                <input type="date" required min={MIN_SCHEDULE_DATE} max={MAX_SCHEDULE_DATE} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              {scheduleMode !== 'different' && (
                <TimeInput label="Start time" required value={startTime} onChange={setStartTime} />
              )}
            </div>

            {mode === 'count' ? (
              <div className="form-two-col" style={{ marginTop: '10px' }}>
                <label>
                  {scheduleMode === 'different' ? 'Number of days' : 'Number of sessions'}
                  <input
                    type="number" min="1" max="60" required
                    value={countConfig.count}
                    onChange={(e) => setCountConfig({ ...countConfig, count: parseInt(e.target.value) })}
                  />
                      
                </label>
                <label>
                  Repeat every
                  <div className="freq-row">
                    <input
                      type="number" min="1" max="90"
                      value={countConfig.freqValue}
                      onChange={(e) => setCountConfig({ ...countConfig, freqValue: parseInt(e.target.value) || 1 })}
                    />
                    <select
                      value={countConfig.freqUnit}
                      onChange={(e) => setCountConfig({ ...countConfig, freqUnit: e.target.value as FrequencyUnit })}
                    >
                      <option value="days">days</option>
                      <option value="weeks">weeks</option>
                      <option value="months">months</option>
                    </select>
                  </div>
                </label>
              </div>
            ) : (
              <div className="form-two-col" style={{ marginTop: '10px' }}>
                <label>
                  End date
                  <input
                    type="date" required
                    value={rangeConfig.endDate}
                    min={startDate}
                    max={MAX_SCHEDULE_DATE}
                    onChange={(e) => setRangeConfig({ ...rangeConfig, endDate: e.target.value })}
                  />
                </label>
                <label>
                  Repeat every
                  <div className="freq-row">
                    <input
                      type="number" min="1" max="90"
                      value={rangeConfig.freqValue}
                      onChange={(e) => setRangeConfig({ ...rangeConfig, freqValue: parseInt(e.target.value) || 1 })}
                    />
                    <select
                      value={rangeConfig.freqUnit}
                      onChange={(e) => setRangeConfig({ ...rangeConfig, freqUnit: e.target.value as FrequencyUnit })}
                    >
                      <option value="days">days</option>
                      <option value="weeks">weeks</option>
                      <option value="months">months</option>
                    </select>
                  </div>
                </label>
              </div>
            )}
          </div>

          {/* Notes */}
          <label>
            Notes (applied to all sessions)
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes for all sessions…" />
          </label>

          {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
          <button
            className="primary-button"
            type="submit"
            disabled={previewDates.length === 0 || submitting}
          >
            <CalendarDays size={16} />
            {previewDates.length > 0
              ? `Confirm & schedule ${previewDates.length * (scheduleMode === 'different' ? entries.length : 1)} session${previewDates.length * (scheduleMode === 'different' ? entries.length : 1) !== 1 ? 's' : ''}`
              : 'Fill in scheduling details'}
          </button>
        </form>

        {/* Right: preview */}
        <section className="panel">
          <PanelTitle
            title="Preview"
            subtitle={previewDates.length > 0 ? `${previewDates.length * (scheduleMode === 'different' ? entries.length : 1)} sessions will be created. Choose each session's location below.` : 'Fill in the form to see a preview'}
          />

          {previewDates.length === 0 ? (
            <EmptyState message="Adjust dates and frequency to generate a preview" />
          ) : (
            <>
              <div className="preview-summary">
                <span className="badge badge-teal">
                  <Stethoscope size={12} />
                  {defaultLocation === 'home' ? 'Home visit' : clinicName(data.clinics, defaultLocation)} (default)
                </span>
                {selectedPatient && <span className="badge badge-slate">{patientDisplayName(selectedPatient)}</span>}
                {(profileDisplayName(staff, assignedStaffId) || selectedPatientDoctorName) && (
                  <span className="badge badge-slate">
                    <UserCheck size={12} />
                    {profileDisplayName(staff, assignedStaffId) || selectedPatientDoctorName}
                  </span>
                )}
                {scheduleMode === 'single' && therapyType && <span className="badge badge-blue">{formatTherapyTypeDisplay(therapyType)}</span>}
                {scheduleMode === 'single' && amountPerSession && (
                  <span className="badge badge-green">₹{amountPerSession} / session</span>
                )}
              </div>

              <div className="preview-total">
                <strong>Total estimated cost:</strong>{' '}
                {scheduleMode === 'single'
                  ? amountPerSession ? formatCurrency(parseFloat(amountPerSession) * previewDates.length) : '—'
                  : entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee)))
                    ? formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0) * previewDates.length)
                    : '—'}
              </div>

              <div className="preview-list">
                {(() => {
                  const byDate = new Map<string, Array<{ scheduledAt: string; time: string; label: string }>>();
                  previewDates.forEach((dt) => {
                    const dateKey = sessionDateKey(dt);
                    if (!byDate.has(dateKey)) byDate.set(dateKey, []);
                    if (scheduleMode === 'different') {
                      entries.forEach((entry, index) => byDate.get(dateKey)!.push({
                        scheduledAt: withLocalTime(dt, entry.time),
                        time: entry.time, label: `${entry.problem || `Condition ${index + 1}`} · ${formatTherapyTypeDisplay(entry.therapyType) || `Therapy ${index + 1}`}`,
                      }));
                    } else {
                      byDate.get(dateKey)!.push({
                        scheduledAt: dt,
                        time: sessionTimeKey(dt),
                        label: scheduleMode === 'same'
                          ? entries.map((entry, index) => entry.problem || `Condition ${index + 1}`).join(' + ')
                          : formatTherapyTypeDisplay(therapyType) || 'Session',
                      });
                    }
                  });
                  let sessionNum = 0;
                  return Array.from(byDate.entries()).map(([dateKey, slots]) => {
                    const dateLabel = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(dateKey + 'T12:00'));
                    return (
                      <div key={dateKey} className="preview-date-group">
                        <div className="preview-date-header">{dateLabel}</div>
                        {slots.map((slot, si) => {
                          sessionNum++;
                          return (
                            <div key={`${slot.time}-${si}`} className="preview-item">
                              <span className="preview-num">{sessionNum}</span>
                              <span className="preview-time">{formatVisitSlotLabel(slot.time)}</span>
                              <span className="preview-label">{slot.label}</span>
                              <label className="preview-location">
                                Location
                                <select
                                  aria-label={`Location for session ${sessionNum}`}
                                  value={locationOverrides[slot.scheduledAt] ?? defaultLocation}
                                  disabled={submitting || confirmed}
                                  onChange={(e) => setLocationOverrides((current) => ({
                                    ...current, [slot.scheduledAt]: e.target.value,
                                  }))}
                                >
                                  <option value="">Select location</option>
                                  {activeClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
                                  <option value="home">Home visit</option>
                                </select>
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    );
                  });
                })()}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ─── Calendar View ────────────────────────────────────────────────────────────

const CLINIC_DAY_SLOTS = CLINIC_VISIT_SLOTS;

function CalendarView({
  data, allClinics, currentUser, intent, onOpenPatient, onAddSession, onUpdateSession, onDeleteSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  allClinics: Clinic[];
  currentUser: Profile;
  intent?: NavIntent;
  onOpenPatient: (patientId: string) => void;
  onAddSession: (session: Omit<TherapySession, 'id'>) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const now = new Date();
  const [view, setView]         = useState<'month' | 'day'>('day');
  const [year, setYear]         = useState(now.getFullYear());
  const [month, setMonth]       = useState(now.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedClinicId, setSelectedClinicId] = useState(
    currentUser.role === 'staff' && currentUser.clinicId ? currentUser.clinicId : intent?.clinicId ?? 'all'
  );
  const [popover, setPopover]   = useState<TherapySession | null>(null);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);

  // Quick-schedule booking state
  const [booking, setBooking]   = useState<{ date: string; time: string; type: SessionType; clinicId: string } | null>(null);
  const [bkPatient, setBkPatient]       = useState('');
  const [bkPatients, setBkPatients]     = useState<string[]>([]);
  const [bkMulti, setBkMulti]           = useState(false);
  const [bkTherapy, setBkTherapy]       = useState('');
  const [bkClinic, setBkClinic]         = useState('');

  const clinicsForSelector = currentUser.role === 'admin' ? allClinics : data.clinics;

  // ── Month navigation ──
  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); };
  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month));

  // ── Day navigation ──
  const shiftDay = (delta: number) => {
    const d = new Date(selectedDate + 'T12:00');
    d.setDate(d.getDate() + delta);
    setSelectedDate(formatLocalDateFromDate(d));
  };
  const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(selectedDate + 'T12:00'));

  // ── Grid cells ──
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells  = Math.ceil((firstDayOfMonth + daysInMonth) / 7) * 7;
  const cells: Array<{ date: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDayOfMonth + 1;
    if (dayNum < 1 || dayNum > daysInMonth) { cells.push({ date: null, dateStr: null }); }
    else {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(dayNum).padStart(2, '0');
      cells.push({ date: dayNum, dateStr: `${year}-${mm}-${dd}` });
    }
  }

  const filteredSessions = data.therapySessions.filter((s) =>
    s.sessionType === 'clinic' && (selectedClinicId === 'all' || s.clinicId === selectedClinicId)
  );
  const sessionsByDate  = (ds: string) => filteredSessions.filter((s) => sessionOnDate(s.scheduledAt, ds));
  const daySessions     = filteredSessions.filter((s) => sessionOnDate(s.scheduledAt, selectedDate));
  const sessionsAt      = (time: string, type: SessionType) =>
    daySessions.filter((s) => sessionTimeKey(s.scheduledAt) === time && s.sessionType === type);
  const todayDateStr    = todayStr;

  const bookablePatients = useMemo(() => {
    return data.patients.filter((p) => (bkClinic ? p.clinicId === bkClinic : p.clinicId !== null));
  }, [data.patients, bkClinic]);

  const pruneBkPatients = (validIds: Set<string>) => {
    setBkPatients((prev) => prev.filter((id) => validIds.has(id)));
  };

  const toggleBkPatient = (patientId: string) => {
    setBkPatients((prev) =>
      prev.includes(patientId) ? prev.filter((id) => id !== patientId) : [...prev, patientId]
    );
  };

  // Monthly stats
  const monthStr       = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthSessions  = filteredSessions.filter((s) => sessionInMonth(s.scheduledAt, monthStr));
  const monthScheduled = monthSessions.filter((s) => s.status === 'scheduled').length;
  const monthCompleted = monthSessions.filter((s) => s.status === 'completed').length;
  const monthRevenue   = monthSessions.filter((s) => s.status === 'completed' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);

  // ── Open quick-booking for a slot ──
  const handleBookSlot = (time: string) => {
    const cId = selectedClinicId !== 'all'
      ? selectedClinicId
      : (data.clinics[0]?.id ?? '');
    setBkClinic(cId);
    setBkMulti(false);
    setBkPatients([]);
    setBkPatient(data.patients.find((p) => p.clinicId === cId)?.id ?? '');
    setBkTherapy('');
    setBooking({ date: selectedDate, time, type: 'clinic', clinicId: cId });
  };

  const submitBooking = (e: FormEvent) => {
    e.preventDefault();
    const patientIds = bkMulti ? bkPatients : (bkPatient ? [bkPatient] : []);
    if (!booking || patientIds.length === 0 || !bkTherapy.trim()) return;

    const base = {
      clinicId:        bkClinic || booking.clinicId,
      scheduledAt:     buildLocalDateTime(booking.date, booking.time),
      therapyType:     bkTherapy.trim(),
      sessionType:     'clinic' as const,
      therapyLevel:    inferredTherapyLevel(bkTherapy),
      assignedStaffId: currentUser.id,
      status:          'scheduled' as const,
      completedAt:     null,
      notes:           '',
      treatmentNotes:  '',
      amountCollected: null,
    };

    patientIds.forEach((patientId) => onAddSession({ ...base, patientId }));
    setBooking(null);
  };

  // ── Shared session detail popover renderer ──
  const renderPopover = () => {
    if (!popover) return null;
    const patient  = data.patients.find((p) => p.id === popover.patientId);
    const clinic   = allClinics.find((c) => c.id === popover.clinicId);
    const isHome   = popover.sessionType === 'home';
    const time     = formatSessionTime(popover.scheduledAt);
    const dateDisp = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(parseScheduledAt(popover.scheduledAt));
    return (
      <div className="modal-backdrop" onClick={() => setPopover(null)}>
        <div className="cal-popover" onClick={(e) => e.stopPropagation()}>
          <div className={`cal-popover-header ${isHome ? 'home' : 'clinic'} status-${popover.status}`}>
            <div className="cal-popover-title-row">
              <span className="cal-popover-icon">{isHome ? <Home size={16} /> : <Stethoscope size={16} />}</span>
              <div>
                <TherapyTypeSummary value={popover.therapyType} />
                <p className="cal-popover-sub">{dateDisp} · {time}</p>
              </div>
            </div>
            <button className="cal-popover-close" onClick={() => setPopover(null)}><X size={16} /></button>
          </div>
          <div className="cal-popover-badges">
            <span className={`status ${popover.status}`}>{statusLabel(popover.status)}</span>
            <span className={`therapy-level-badge ${popover.therapyLevel ?? 'basic'}`}>{popover.therapyLevel ?? 'basic'}</span>
            <span className={`badge ${isHome ? 'badge-amber' : 'badge-teal'}`}>
              {isHome ? <Home size={10} /> : <Stethoscope size={10} />}{isHome ? 'Home visit' : 'Clinic'}
            </span>
          </div>
          <div className="cal-popover-rows">
            {popover.problem && (
              <div className="cal-popover-row"><Activity size={14} /><div>
                <span className="cal-row-label">Condition</span><span className="cal-row-value">{popover.problem}</span>
              </div></div>
            )}
            {popover.combinedTherapies && (
              <div className="cal-popover-row"><Activity size={14} /><div>
                <span className="cal-row-label">Combined therapies</span>
                <CombinedTherapySummary parts={popover.combinedTherapies} />
              </div></div>
            )}
            <div className="cal-popover-row"><Users size={14} /><div>
              <span className="cal-row-label">Patient</span>
              <button className="ghost-link cal-row-value" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
                {patient ? patientDisplayName(patient) : 'Unknown'} ↗
              </button>
            </div></div>
            <div className="cal-popover-row"><Building2 size={14} /><div>
              <span className="cal-row-label">Clinic</span>
              <span className="cal-row-value">{clinic?.name ?? '—'}</span>
            </div></div>
            <div className="cal-popover-row"><Clock size={14} /><div>
              <span className="cal-row-label">Date &amp; time</span>
              <span className="cal-row-value">{dateDisp} at {time}</span>
            </div></div>
            {popover.amountCollected !== null && (
              <div className="cal-popover-row"><DollarSign size={14} /><div>
                <span className="cal-row-label">Amount</span>
                <span className="cal-row-value">{formatCurrency(popover.amountCollected)}</span>
              </div></div>
            )}
            {popover.treatmentNotes && (
              <div className="cal-popover-row"><FileText size={14} /><div>
                <span className="cal-row-label">Treatment notes</span>
                <span className="cal-row-value">{popover.treatmentNotes}</span>
              </div></div>
            )}
          </div>
          <div className="cal-popover-actions">
            <button
              className="secondary-button"
              onClick={() => { setEditingSession(popover); setPopover(null); }}
            >
              <ClipboardList size={14} /> {editSessionTitle(popover.status)}
            </button>
            {popover.status === 'scheduled' && (
              <>
                <button
                  className="danger-button"
                  onClick={() => { void onDeleteSession(popover.id); setPopover(null); }}
                >
                  <Trash2 size={14} /> Delete session
                </button>
              </>
            )}
            <button className="primary-button" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
              <Users size={14} /> View patient
            </button>
            <button className="ghost-button" onClick={() => setPopover(null)}>Close</button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="content-stack">
      {renderPopover()}

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {/* ── Quick-schedule modal ── */}
      {booking && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setBooking(null); }}>
          <form className="modal-panel bk-modal" onSubmit={submitBooking}>
            <div className="modal-accent modal-accent-teal" />
            <div className="modal-header">
              <div className="modal-header-icon">
                <Stethoscope size={18} />
              </div>
              <div>
                <h3 className="modal-title">Book clinic slot</h3>
                <p className="modal-sub">
                  {new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(booking.date + 'T12:00'))}
                  {' · '}{formatVisitSlotLabel(booking.time)}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setBooking(null)}><X size={18} /></button>
            </div>

            <div className="bk-modal-body">
              {currentUser.role === 'admin' && (
                <div className="bk-field">
                  <span className="bk-label">Clinic</span>
                  <select value={bkClinic} onChange={(e) => {
                    const cId = e.target.value;
                    setBkClinic(cId);
                    const next = data.patients.filter((p) => p.clinicId === cId);
                    setBkPatient(next[0]?.id ?? '');
                    pruneBkPatients(new Set(next.map((p) => p.id)));
                  }}>
                    {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}

              <div className="bk-field">
                <span className="bk-label">Patients <span className="required">*</span></span>
                <div className="toggle-row bk-patient-mode">
                  <button
                    type="button"
                    className={`toggle-btn${!bkMulti ? ' active' : ''}`}
                    onClick={() => {
                      setBkMulti(false);
                      if (!bkPatient && bkPatients.length) setBkPatient(bkPatients[0]);
                    }}
                  ><User size={13} /> Single</button>
                  <button
                    type="button"
                    className={`toggle-btn${bkMulti ? ' active' : ''}`}
                    onClick={() => {
                      setBkMulti(true);
                      setBkPatients(bkPatient ? [bkPatient] : []);
                    }}
                  ><Users size={13} /> Multiple</button>
                </div>

                {!bkMulti ? (
                  <select required={!bkMulti} value={bkPatient} onChange={(e) => setBkPatient(e.target.value)}>
                    <option value="">— select patient —</option>
                    {bookablePatients.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                ) : bookablePatients.length === 0 ? (
                  <p className="bk-empty-patients">No patients available for this session type.</p>
                ) : (
                  <>
                    <div className="multi-patient-toolbar">
                      <span>{bkPatients.length} selected</span>
                      <button type="button" className="ghost-link" onClick={() => setBkPatients(bookablePatients.map((p) => p.id))}>
                        Select all
                      </button>
                      <button type="button" className="ghost-link" onClick={() => setBkPatients([])}>
                        Clear
                      </button>
                    </div>
                    <div className="multi-patient-picker">
                      {bookablePatients.map((p) => (
                        <label key={p.id} className="multi-patient-option">
                          <input
                            type="checkbox"
                            checked={bkPatients.includes(p.id)}
                            onChange={() => toggleBkPatient(p.id)}
                          />
                          <span>{p.name}</span>
                          <span className="patient-clinic-tag">{patientCaseSummary(p).slice(0, 28)}{patientCaseSummary(p).length > 28 ? '…' : ''}</span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="bk-field">
                <span className="bk-label">Therapy type <span className="required">*</span></span>
                <TherapyTypeSelect required value={bkTherapy} onChange={setBkTherapy} />
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="ghost-button" onClick={() => setBooking(null)}>Cancel</button>
              <button
                type="submit"
                className="primary-button"
                disabled={!bkTherapy.trim() || (bkMulti ? bkPatients.length === 0 : !bkPatient)}
              >
                <CalendarDays size={14} />
                {bkMulti && bkPatients.length > 1
                  ? `Schedule ${bkPatients.length} sessions`
                  : 'Schedule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Toolbar ── */}
      <div className="calendar-toolbar">
        {/* Left: view toggle + nav — always on same row */}
        <div className="cal-nav-group">
          <div className="view-toggle">
            <button
              className={`view-toggle-btn${view === 'day' ? ' active' : ''}`}
              onClick={() => setView('day')}
            ><Clock size={14} /> Day</button>
            <button
              className={`view-toggle-btn${view === 'month' ? ' active' : ''}`}
              onClick={() => setView('month')}
            ><CalendarDays size={14} /> Month</button>
          </div>

          {view === 'month' ? (
            <>
              <button className="ghost-button icon-only" onClick={prevMonth}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{monthName}</h2>
              <button className="ghost-button icon-only" onClick={nextMonth}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn"
                onClick={() => { setMonth(now.getMonth()); setYear(now.getFullYear()); }}>Today</button>
            </>
          ) : (
            <>
              <button className="ghost-button icon-only" onClick={() => shiftDay(-1)}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{dayLabel}</h2>
              <button className="ghost-button icon-only" onClick={() => shiftDay(1)}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn"
                onClick={() => setSelectedDate(todayStr)}>Today</button>
            </>
          )}
        </div>

        {/* Right: stats + clinic filter */}
        <div className="cal-toolbar-right">
          <div className="cal-month-stats">
            <span className="cal-stat scheduled"><Activity size={11} />{monthScheduled} scheduled</span>
            <span className="cal-stat completed"><Check size={11} />{monthCompleted} done</span>
            {monthRevenue > 0 && <span className="cal-stat revenue"><DollarSign size={11} />{formatCurrency(monthRevenue)}</span>}
          </div>
          <select className="clinic-selector" value={selectedClinicId}
            onChange={(e) => setSelectedClinicId(e.target.value)}>
            {currentUser.role === 'admin' && <option value="all">All clinics</option>}
            {clinicsForSelector.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {/* ══ MONTH VIEW ══ */}
      {view === 'month' && (
        <>
          <section className="calendar-grid-wrapper panel">
            <div className="calendar-header-row">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, di) => (
                <div key={d} className={`calendar-dow ${di === 0 || di === 6 ? 'weekend' : ''}`}>{d}</div>
              ))}
            </div>
            <div className="calendar-grid">
              {cells.map((cell, i) => {
                const sessions   = cell.dateStr ? sessionsByDate(cell.dateStr) : [];
                const isToday    = cell.dateStr === todayDateStr;
                const isWeekend  = i % 7 === 0 || i % 7 === 6;
                const hasSessions = sessions.length > 0;
                return (
                  <div key={i}
                    className={`calendar-cell${!cell.date ? ' empty' : ''}${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}${hasSessions ? ' has-sessions' : ''}`}
                  >
                    {cell.date !== null && (
                      <>
                        <div className="calendar-date-row">
                          <span className="calendar-date">{cell.date}</span>
                          {cell.dateStr && (
                            <button className="day-view-link" title="Open day view"
                              onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                              <Clock size={11} />
                            </button>
                          )}
                        </div>
                        <div className="calendar-sessions">
                          {sessions.slice(0, 3).map((s) => (
                            <button key={s.id}
                              className={`cal-session-chip ${s.sessionType === 'home' ? 'home' : 'clinic'} level-${s.therapyLevel ?? 'basic'} status-${s.status}`}
                              onClick={() => setPopover(s)}
                              title={`${formatTherapyTypeDisplay(s.therapyType)} · ${formatSessionTime(s.scheduledAt)} [${s.therapyLevel ?? 'basic'}]`}
                            >
                              {s.sessionType === 'home' ? <Home size={9} /> : <Stethoscope size={9} />}
                              <span className="chip-time">{formatSessionTime(s.scheduledAt)}</span>
                              <span className="chip-label">{formatTherapyTypeDisplay(s.therapyType).slice(0, 16)}</span>
                            </button>
                          ))}
                          {sessions.length > 3 && (
                            <button className="cal-more"
                              onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                              +{sessions.length - 3} more
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="calendar-legend">
            <span className="legend-item"><span className="legend-dot teal" />Clinic · scheduled</span>
            <span className="legend-item"><span className="legend-dot green" />Completed</span>
            <span className="legend-item"><span className="legend-dot coral" />Cancelled / No-show</span>
            <span className="legend-item"><span className="legend-bar rehab" />Rehab level</span>
            <span className="legend-item"><span className="legend-bar advance" />Advance level</span>
          </div>
        </>
      )}

      {/* ══ DAY VIEW ══ */}
      {view === 'day' && (
        <div className="panel day-view-panel">
          {/* Column headers */}
          <div className="day-view-header clinic-only">
            <div className="day-time-gutter" />
            <div className="day-col-header clinic-col">
              <Stethoscope size={14} />
              <span>Clinic Sessions</span>
              <small>9:00 AM – 9:00 PM</small>
            </div>
          </div>

          {/* Time slot rows */}
          <div className="day-view-grid">
            {CLINIC_DAY_SLOTS.map((time) => {
              const clinicSessions = sessionsAt(time, 'clinic');
              const isHour        = time.endsWith(':00');
              return (
                <div key={time} className={`day-slot-row clinic-only${isHour ? ' hour-boundary' : ''}`}>
                  {/* Time label */}
                  <div className="day-time-label">
                    {isHour && (
                      <span>{formatVisitSlotLabel(time)}</span>
                    )}
                  </div>

                  {/* Clinic column */}
                  <div className="day-slot">
                    {clinicSessions.length === 0 ? (
                      <button className="day-slot-empty" onClick={() => handleBookSlot(time)}>
                        <Plus size={12} /><span>Add</span>
                      </button>
                    ) : (
                      <div className="day-slot-stack">
                        {clinicSessions.map((clinicSession) => (
                          <button
                            key={clinicSession.id}
                            className={`day-slot-booked clinic compact level-${clinicSession.therapyLevel ?? 'basic'} status-${clinicSession.status}`}
                            onClick={() => setPopover(clinicSession)}
                          >
                            <div className="slot-booked-top">
                              <span className="slot-patient">{data.patients.find((p) => p.id === clinicSession.patientId)?.name ?? '—'}</span>
                              <span className={`therapy-level-badge sm ${clinicSession.therapyLevel ?? 'basic'}`}>{clinicSession.therapyLevel ?? 'basic'}</span>
                            </div>
                            <div className="slot-booked-bottom">
                              <TherapyTypeSummary value={clinicSession.therapyType} compact />
                              <span className={`status sm ${clinicSession.status}`}>{statusLabel(clinicSession.status)}</span>
                            </div>
                          </button>
                        ))}
                        <button type="button" className="day-slot-add-more" onClick={() => handleBookSlot(time)}>
                          <Plus size={10} /> Add patient
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Home Visit Calendar View ────────────────────────────────────────────────

function HomeVisitCalendarView({
  data, staff, onOpenPatient, onCompleteSession, onUpdateSession, onChangeStatus, onDeleteSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  staff: Profile[];
  onOpenPatient: (patientId: string) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const now = new Date();
  const [view, setView] = useState<'month' | 'day'>('day');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedPatientId, setSelectedPatientId] = useState('all');
  const [popover, setPopover] = useState<TherapySession | null>(null);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);

  const homeSessions = data.therapySessions.filter((session) => session.sessionType === 'home');
  const homePatientIds = new Set(homeSessions.map((session) => session.patientId));
  const homePatients = data.patients
    .filter((patient) => patient.homeVisitDetails || homePatientIds.has(patient.id))
    .sort((a, b) => patientDisplayName(a).localeCompare(patientDisplayName(b)));
  const filteredSessions = homeSessions.filter((session) =>
    selectedPatientId === 'all' || session.patientId === selectedPatientId
  );
  const sessionsByDate = (date: string) => filteredSessions.filter((session) => sessionOnDate(session.scheduledAt, date));
  const daySessions = filteredSessions.filter((session) => sessionOnDate(session.scheduledAt, selectedDate));
  const sessionsAt = (time: string) => daySessions.filter((session) => sessionTimeKey(session.scheduledAt) === time);

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((value) => value - 1); } else setMonth((value) => value - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((value) => value + 1); } else setMonth((value) => value + 1); };
  const shiftDay = (delta: number) => {
    const date = new Date(`${selectedDate}T12:00`);
    date.setDate(date.getDate() + delta);
    setSelectedDate(formatLocalDateFromDate(date));
  };

  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month));
  const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${selectedDate}T12:00`));
  const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthSessions = filteredSessions.filter((session) => sessionInMonth(session.scheduledAt, monthStr));
  const monthScheduled = monthSessions.filter((session) => session.status === 'scheduled').length;
  const monthCompleted = monthSessions.filter((session) => session.status === 'completed').length;
  const monthMissed = monthSessions.filter((session) => session.status === 'cancelled' || session.status === 'no_show').length;

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstDayOfMonth + daysInMonth) / 7) * 7;
  const cells: Array<{ date: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dayNum = i - firstDayOfMonth + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      cells.push({ date: null, dateStr: null });
    } else {
      cells.push({
        date: dayNum,
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`,
      });
    }
  }

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const startCompletion = (session: TherapySession) => {
    setPopover(null);
    setCompletingId(session.id);
    setCompletionData(completionFormFromSession(session, data.therapySessions));
  };

  const renderPopover = () => {
    if (!popover) return null;
    const patient = data.patients.find((item) => item.id === popover.patientId);
    const therapistName = sessionDoctorName(popover, patient, staff);
    const dateDisp = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(parseScheduledAt(popover.scheduledAt));
    return (
      <div className="modal-backdrop" onClick={() => setPopover(null)}>
        <div className="cal-popover" onClick={(e) => e.stopPropagation()}>
          <div className={`cal-popover-header home status-${popover.status}`}>
            <div className="cal-popover-title-row">
              <span className="cal-popover-icon"><Home size={16} /></span>
              <div>
                <TherapyTypeSummary value={popover.therapyType} />
                <p className="cal-popover-sub">{dateDisp} · {formatSessionTime(popover.scheduledAt)}</p>
              </div>
            </div>
            <button className="cal-popover-close" onClick={() => setPopover(null)}><X size={16} /></button>
          </div>
          <div className="cal-popover-badges">
            <span className={`status ${popover.status}`}>{statusLabel(popover.status)}</span>
            <span className={`therapy-level-badge ${popover.therapyLevel ?? 'basic'}`}>{popover.therapyLevel ?? 'basic'}</span>
            <span className="badge badge-amber"><Home size={10} />Home visit</span>
          </div>
          <div className="cal-popover-rows">
            {popover.problem && (
              <div className="cal-popover-row"><Activity size={14} /><div>
                <span className="cal-row-label">Condition</span><span className="cal-row-value">{popover.problem}</span>
              </div></div>
            )}
            {popover.combinedTherapies && (
              <div className="cal-popover-row"><Activity size={14} /><div>
                <span className="cal-row-label">Combined therapies</span>
                <CombinedTherapySummary parts={popover.combinedTherapies} />
              </div></div>
            )}
            <div className="cal-popover-row"><Users size={14} /><div>
              <span className="cal-row-label">Patient</span>
              <button className="ghost-link cal-row-value" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
                {patient ? patientDisplayName(patient) : 'Unknown'} ↗
              </button>
            </div></div>
            <div className="cal-popover-row"><UserCheck size={14} /><div>
              <span className="cal-row-label">Doctor / therapist</span>
              <span className="cal-row-value">{therapistName || '—'}</span>
            </div></div>
            <div className="cal-popover-row"><Clock size={14} /><div>
              <span className="cal-row-label">Date &amp; time</span>
              <span className="cal-row-value">{dateDisp} at {formatSessionTime(popover.scheduledAt)}</span>
            </div></div>
            {popover.amountCollected !== null && (
              <div className="cal-popover-row"><DollarSign size={14} /><div>
                <span className="cal-row-label">{popover.status === 'completed' ? 'Fee' : 'Estimated amount'}</span>
                <span className="cal-row-value">{formatCurrency(popover.amountCollected)}</span>
              </div></div>
            )}
            {popover.notes && (
              <div className="cal-popover-row"><FileText size={14} /><div>
                <span className="cal-row-label">Notes</span>
                <span className="cal-row-value">{popover.notes}</span>
              </div></div>
            )}
          </div>
          <div className="cal-popover-actions">
            <button className="secondary-button" onClick={() => { setEditingSession(popover); setPopover(null); }}>
              <ClipboardList size={14} /> {editSessionTitle(popover.status)}
            </button>
            {popover.status === 'scheduled' && (
              <>
                <button className="primary-button" onClick={() => startCompletion(popover)}>
                  <Check size={14} /> Mark completed
                </button>
                <button className="ghost-button" onClick={() => { onChangeStatus(popover.id, 'no_show'); setPopover(null); }}>
                  No show
                </button>
                <button className="ghost-button" onClick={() => { onChangeStatus(popover.id, 'cancelled'); setPopover(null); }}>
                  <X size={14} /> Cancel
                </button>
                <button className="danger-button" onClick={() => { void onDeleteSession(popover.id); setPopover(null); }}>
                  <Trash2 size={14} /> Delete
                </button>
              </>
            )}
            <button className="primary-button" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
              <Users size={14} /> View patient
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="content-stack home-visit-calendar-page">
      {renderPopover()}
      {completingId && (
        <CompleteSessionModal
          title="Complete home visit"
          subtitle="Record therapy, treatment notes and amount collected"
          accentClass="modal-accent-teal"
          icon={<Home size={18} />}
          data={completionData}
          onChange={(updates) => setCompletionData((prev) => ({ ...prev, ...updates }))}
          onSubmit={submitCompletion}
          onClose={() => { setCompletingId(null); setCompletionData(emptyCompletionForm()); }}
        />
      )}
      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      <div className="calendar-toolbar">
        <div className="cal-nav-group">
          <div className="view-toggle">
            <button className={`view-toggle-btn${view === 'day' ? ' active' : ''}`} onClick={() => setView('day')}>
              <Clock size={14} /> Day
            </button>
            <button className={`view-toggle-btn${view === 'month' ? ' active' : ''}`} onClick={() => setView('month')}>
              <CalendarDays size={14} /> Month
            </button>
          </div>
          {view === 'month' ? (
            <>
              <button className="ghost-button icon-only" onClick={prevMonth}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{monthName}</h2>
              <button className="ghost-button icon-only" onClick={nextMonth}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn" onClick={() => { setMonth(now.getMonth()); setYear(now.getFullYear()); }}>Today</button>
            </>
          ) : (
            <>
              <button className="ghost-button icon-only" onClick={() => shiftDay(-1)}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{dayLabel}</h2>
              <button className="ghost-button icon-only" onClick={() => shiftDay(1)}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn" onClick={() => setSelectedDate(todayStr)}>Today</button>
            </>
          )}
        </div>
        <div className="cal-toolbar-right">
          <div className="cal-month-stats">
            <span className="cal-stat home"><Home size={11} />{monthSessions.length} visits</span>
            <span className="cal-stat scheduled"><Activity size={11} />{monthScheduled} scheduled</span>
            <span className="cal-stat completed"><Check size={11} />{monthCompleted} done</span>
            {monthMissed > 0 && <span className="cal-stat cancelled"><X size={11} />{monthMissed} missed</span>}
          </div>
          <select className="clinic-selector" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
            <option value="all">All home visit patients</option>
            {homePatients.map((patient) => (
              <option key={patient.id} value={patient.id}>{patientDisplayName(patient)}</option>
            ))}
          </select>
        </div>
      </div>

      {view === 'month' && (
        <>
          <section className="calendar-grid-wrapper panel">
            <div className="calendar-header-row">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, index) => (
                <div key={day} className={`calendar-dow ${index === 0 || index === 6 ? 'weekend' : ''}`}>{day}</div>
              ))}
            </div>
            <div className="calendar-grid">
              {cells.map((cell, index) => {
                const sessions = cell.dateStr ? sessionsByDate(cell.dateStr) : [];
                const isToday = cell.dateStr === todayStr;
                const isWeekend = index % 7 === 0 || index % 7 === 6;
                return (
                  <div
                    key={index}
                    className={`calendar-cell${!cell.date ? ' empty' : ''}${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}${sessions.length > 0 ? ' has-sessions' : ''}`}
                  >
                    {cell.date !== null && (
                      <>
                        <div className="calendar-date-row">
                          <span className="calendar-date">{cell.date}</span>
                          {cell.dateStr && (
                            <button className="day-view-link" title="Open day view" onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                              <Clock size={11} />
                            </button>
                          )}
                        </div>
                        <div className="calendar-sessions">
                          {sessions.slice(0, 2).map((session) => {
                            const patient = data.patients.find((item) => item.id === session.patientId);
                            return (
                              <button
                                key={session.id}
                                className={`cal-session-chip home level-${session.therapyLevel ?? 'basic'} status-${session.status}`}
                                onClick={() => setPopover(session)}
                                title={`${patient ? patientDisplayName(patient) : 'Unknown'} · ${formatSessionTime(session.scheduledAt)} [${session.therapyLevel ?? 'basic'}]`}
                              >
                                <Home size={9} />
                                <span className="chip-time">{formatSessionTime(session.scheduledAt)}</span>
                                <span className="chip-label">{patient ? patientDisplayName(patient).slice(0, 16) : 'Unknown'}</span>
                              </button>
                            );
                          })}
                          {sessions.length > 2 && (
                            <button className="cal-more" onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                              +{sessions.length - 2} more
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <div className="calendar-legend">
            <span className="legend-item"><span className="legend-dot home" />Home visit · scheduled</span>
            <span className="legend-item"><span className="legend-dot completed" />Completed</span>
            <span className="legend-item"><span className="legend-dot cancelled" />Cancelled / No-show</span>
            <span className="legend-item"><span className="legend-bar rehab" />Rehab level</span>
            <span className="legend-item"><span className="legend-bar advance" />Advance level</span>
          </div>
        </>
      )}

      {view === 'day' && (
        <div className="panel day-view-panel">
          <div className="day-view-header home-only">
            <div className="day-time-gutter" />
            <div className="day-col-header home-col">
              <Home size={14} />
              <span>Home visits</span>
              <small>9:00 AM – 6:00 PM</small>
            </div>
          </div>
          <div className="day-view-grid">
            {HOME_VISIT_SLOTS.map((time) => {
              const sessions = sessionsAt(time);
              const isHour = time.endsWith(':00');
              return (
                <div key={time} className={`day-slot-row home-only${isHour ? ' hour-boundary' : ''}`}>
                  <div className="day-time-label">
                    {isHour && <span>{formatVisitSlotLabel(time)}</span>}
                  </div>
                  <div className="day-slot">
                    {sessions.length === 0 ? (
                      <div className="day-slot-empty disabled"><span>No visit</span></div>
                    ) : (
                      <div className="day-slot-stack">
                        {sessions.map((session) => {
                          const patient = data.patients.find((item) => item.id === session.patientId);
                          return (
                            <button
                              key={session.id}
                              className={`day-slot-booked home compact level-${session.therapyLevel ?? 'basic'} status-${session.status}`}
                              onClick={() => setPopover(session)}
                            >
                              <div className="slot-booked-top">
                                <span className="slot-patient">{patient ? patientDisplayName(patient) : 'Unknown'}</span>
                                <span className={`therapy-level-badge sm ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                              </div>
                              <div className="slot-booked-bottom">
                                <TherapyTypeSummary value={session.therapyType} compact />
                                <span className={`status sm ${session.status}`}>{statusLabel(session.status)}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Clinics View ─────────────────────────────────────────────────────────────

function ClinicsView({
  clinics, profiles, onSaveClinic, onToggleClinic, onDeleteClinic, onUpdateProfile,
}: {
  clinics: Clinic[];
  profiles: Profile[];
  onSaveClinic: (clinic: ClinicDraft, editingId: string | null) => void;
  onToggleClinic: (clinicId: string) => void;
  onDeleteClinic: (clinicId: string) => void;
  onUpdateProfile: (profile: Profile) => void;
}) {
  const [draft, setDraft] = useState<ClinicDraft>(emptyClinic);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [staffForNewClinic, setStaffForNewClinic] = useState<string[]>([]);

  const openAdd = () => {
    setEditingId(null);
    setDraft(emptyClinic);
    setStaffForNewClinic([]);
    setShowModal(true);
  };

  const startEdit = (clinic: Clinic) => {
    setEditingId(clinic.id);
    setDraft({ name: clinic.name, address: clinic.address, phone: clinic.phone });
    setStaffForNewClinic(profiles.filter((p) => p.clinicId === clinic.id).map((p) => p.id));
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingId(null); setDraft(emptyClinic); setStaffForNewClinic([]); };

  const toggleStaffSelection = (staffId: string) => {
    setStaffForNewClinic((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const savedId = editingId ?? createId('clinic');
    onSaveClinic(draft, editingId);
    profiles
      .filter((p) => p.role !== 'admin')
      .forEach((p) => {
        const shouldBelong    = staffForNewClinic.includes(p.id);
        const currentlyBelongs = p.clinicId === (editingId ?? savedId);
        if (shouldBelong && !currentlyBelongs)  onUpdateProfile({ ...p, clinicId: editingId ?? savedId });
        else if (!shouldBelong && currentlyBelongs) onUpdateProfile({ ...p, clinicId: null });
      });
    closeModal();
  };

  const staffForClinic  = (clinicId: string) => profiles.filter((p) => p.clinicId === clinicId);
  const unassignedStaff = profiles.filter((p) => p.role !== 'admin' && !p.clinicId);

  return (
    <div className="content-stack">

      {/* ── Add / Edit modal ── */}
      {showModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <form className="modal-panel clinic-modal" onSubmit={submit}>
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Building2 size={18} /></div>
              <div>
                <h3 className="modal-title">{editingId ? 'Edit clinic' : 'Add new clinic'}</h3>
                <p className="modal-sub">{editingId ? 'Update clinic details and staff assignment' : 'Register a new clinic location'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={closeModal}><X size={18} /></button>
            </div>

            <label>Clinic name <span className="required">*</span>
              <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. North Spine & Rehab" />
            </label>
            <label>Address <span className="required">*</span>
              <input required value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Full street address" />
            </label>
            <label>Phone
              <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="+91 98765 43210" type="tel" />
            </label>

            {/* Staff assignment */}
            {profiles.filter((p) => p.role !== 'admin').length > 0 && (
              <div className="form-section">
                <h3 className="form-section-title"><UserCheck size={14} /> Assign staff</h3>
                <div className="staff-assign-list">
                  {profiles.filter((p) => p.role !== 'admin').map((p) => (
                    <label key={p.id} className={`staff-assign-row ${staffForNewClinic.includes(p.id) ? 'selected' : ''}`}>
                      <input type="checkbox" checked={staffForNewClinic.includes(p.id)} onChange={() => toggleStaffSelection(p.id)} />
                      <span className="staff-chip-avatar sm">{p.name.charAt(0)}</span>
                      <div className="staff-assign-info">
                        <strong>{p.name}</strong>
                        <small>{p.title}</small>
                      </div>
                      {p.clinicId && p.clinicId !== editingId && (
                        <small className="staff-currently-at">→ {clinics.find((c) => c.id === p.clinicId)?.name ?? 'other'}</small>
                      )}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="modal-footer">
              <button className="ghost-button" type="button" onClick={closeModal}><X size={14} /> Cancel</button>
              <button className="primary-button" type="submit">
                {editingId ? <><Check size={14} /> Save changes</> : <><Plus size={14} /> Add clinic</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Page header ── */}
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Clinics" subtitle={`${clinics.length} clinic${clinics.length !== 1 ? 's' : ''} registered`} />
          <div className="toolbar-right">
            <button className="primary-button" type="button" onClick={openAdd}>
              <Plus size={16} /> Add clinic
            </button>
          </div>
        </div>

        {clinics.length === 0 ? (
          <EmptyState message="No clinics yet — click Add clinic to register one" />
        ) : (
          <div className="clinic-cards-list">
            {clinics.map((clinic) => {
              const members = staffForClinic(clinic.id);
              return (
                <div key={clinic.id} className={`clinic-detail-card ${!clinic.active ? 'inactive' : ''}`}>
                  <div className="clinic-detail-header">
                    <div className="clinic-detail-title">
                      <span className={`dot ${clinic.active ? 'green' : 'muted'}`} />
                      <div>
                        <strong>{clinic.name}</strong>
                        <small>{clinic.address}</small>
                      </div>
                    </div>
                    <div className="clinic-detail-actions">
                      <button className="secondary-button" onClick={() => startEdit(clinic)}><FileText size={13} /> Edit</button>
                      <button className="ghost-button" onClick={() => onToggleClinic(clinic.id)}>
                        {clinic.active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button className="danger-button icon-only" onClick={() => onDeleteClinic(clinic.id)} title="Delete clinic">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {clinic.phone && (
                    <div className="clinic-detail-meta">
                      <a href={`tel:${clinic.phone}`} className="caregiver-phone">{clinic.phone}</a>
                    </div>
                  )}
                  <div className="clinic-staff-list">
                    {members.length === 0 ? (
                      <span className="clinic-no-staff">No staff assigned</span>
                    ) : (
                      members.map((p) => (
                        <div key={p.id} className="clinic-staff-chip">
                          <span className="staff-chip-avatar">{p.name.charAt(0)}</span>
                          <div>
                            <strong>{p.name}</strong>
                            <small>{p.title}</small>
                          </div>
                          <span className={`status ${p.status}`}>{p.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {unassignedStaff.length > 0 && (
          <div className="unassigned-notice">
            <strong>{unassignedStaff.length} unassigned staff</strong>
            <div className="clinic-staff-list" style={{ marginTop: 8 }}>
              {unassignedStaff.map((p) => (
                <div key={p.id} className="clinic-staff-chip muted">
                  <span className="staff-chip-avatar muted">{p.name.charAt(0)}</span>
                  <div><strong>{p.name}</strong><small>{p.title}</small></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ─── Staff View ───────────────────────────────────────────────────────────────

type StaffDraft = { name: string; email: string; password: string; phone: string; title: string; clinicId: string; role: Role; status: StaffStatus };
const emptyStaff = (): StaffDraft => ({ name: '', email: '', password: '', phone: '', title: '', clinicId: '', role: 'staff', status: 'active' });

const JOB_TITLES = [
  'Consultant Physiotherapist',
  'Assistant Physiotherapist',
  'Intern',
];

function StaffView({
  profiles, clinics, onUpdateProfile, onAddProfile, onDeleteProfile,
}: {
  profiles: Profile[];
  clinics: Clinic[];
  onUpdateProfile: (profile: Profile) => void;
  onAddProfile: (profile: Omit<Profile, 'id'> & { password: string }) => void;
  onDeleteProfile: (profileId: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<StaffDraft>(emptyStaff);
  const [showPassword, setShowPassword] = useState(false);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [customTitle, setCustomTitle] = useState(false);

  const generatePassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#';
    const pw = Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setDraft((d) => ({ ...d, password: pw }));
  };

  const startEdit = (p: Profile) => {
    setEditingProfile(p);
    const isPreset = JOB_TITLES.includes(p.title);
    setCustomTitle(!isPreset && !!p.title);
    setDraft({ name: p.name, email: p.email, password: '', phone: p.phone, title: p.title, clinicId: p.clinicId ?? '', role: p.role, status: p.status });
    setShowForm(true);
  };

  const openAdd = () => {
    setEditingProfile(null);
    setCustomTitle(false);
    setDraft(emptyStaff());
    setShowForm(true);
  };

  const cancelForm = () => { setShowForm(false); setDraft(emptyStaff()); setEditingProfile(null); setCustomTitle(false); };

  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    if (editingProfile) {
      onUpdateProfile({ ...editingProfile, name: draft.name, email: draft.email, phone: draft.phone, title: draft.title, clinicId: draft.clinicId || null, role: draft.role, status: draft.status });
    } else {
      onAddProfile({ name: draft.name, email: draft.email, password: draft.password, phone: draft.phone, title: draft.title, clinicId: draft.clinicId || null, role: draft.role, status: draft.status });
    }
    cancelForm();
  };

  const pending  = profiles.filter((p) => p.status === 'pending');
  const active   = profiles.filter((p) => p.status === 'active');
  const inactive = profiles.filter((p) => p.status === 'inactive');

  return (
    <div className="content-stack">
      {/* ── Staff modal ── */}
      {showForm && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) cancelForm(); }}>
          <form className="modal-panel staff-modal" onSubmit={submitForm}>
            {/* Coloured accent strip */}
            <div className="staff-modal-accent" />

            {/* Header */}
            <div className="staff-modal-header">
              <div className="staff-modal-avatar-wrap">
                <div className="staff-modal-avatar">
                  {draft.name ? draft.name.charAt(0).toUpperCase() : <UserCheck size={20} />}
                </div>
              </div>
              <div className="staff-modal-titles">
                <h3>{editingProfile ? 'Edit staff member' : 'Add new staff'}</h3>
                <p>{editingProfile ? 'Update account details and access' : 'Create a login and set up clinic access'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={cancelForm}><X size={18} /></button>
            </div>

            {/* Section: Personal info */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Personal info</span>
              <div className="form-two-col">
                <label style={{ gridColumn: '1 / -1' }}>Full name <span className="required">*</span>
                  <input required value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Dr. Priya Sharma" />
                </label>
                <label>Job title <span className="required">*</span>
                  {customTitle ? (
                    <div className="staff-title-custom-row">
                      <input required value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="Custom job title" />
                      <button type="button" className="ghost-button"
                        onClick={() => { setCustomTitle(false); setDraft((d) => ({ ...d, title: '' })); }}>
                        <ChevronRight size={13} style={{ transform: 'rotate(180deg)' }} /> Preset
                      </button>
                    </div>
                  ) : (
                    <div className="staff-title-select-row">
                      <select required value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}>
                        <option value="">— Select title —</option>
                        {JOB_TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <button type="button" className="ghost-button"
                        onClick={() => { setCustomTitle(true); setDraft((d) => ({ ...d, title: '' })); }}>
                        Custom
                      </button>
                    </div>
                  )}
                </label>
                <label>Phone
                  <input type="tel" value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    placeholder="+91 98765 00000" />
                </label>
              </div>
            </div>

            {/* Section: Login credentials */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Login credentials</span>
              <div className="form-two-col">
                <label style={{ gridColumn: '1 / -1' }}>Email <span className="required">*</span>
                  <input required type="email" value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="staff@clinic.com" />
                </label>
                {!editingProfile && (
                  <label style={{ gridColumn: '1 / -1' }}>Password <span className="required">*</span>
                    <div className="password-field-row">
                      <div className="password-input-wrap">
                        <input required
                          type={showPassword ? 'text' : 'password'}
                          value={draft.password}
                          onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                          placeholder="Set a login password"
                          autoComplete="new-password" />
                        <button type="button" className="pw-toggle"
                          onClick={() => setShowPassword((v) => !v)}>
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <button type="button" className="ghost-button" onClick={generatePassword}>
                        Generate
                      </button>
                    </div>
                    {draft.password && (
                      <small className="pw-strength">✓ Password set — share securely with the staff member</small>
                    )}
                  </label>
                )}
              </div>
            </div>

            {/* Section: Access & clinic */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Access &amp; clinic</span>
              <div className="form-two-col">
                <label>Role
                  <div className="staff-role-toggle">
                    {(['staff', 'admin'] as Role[]).map((r) => (
                      <button key={r} type="button"
                        className={`staff-role-btn${draft.role === r ? ' active' : ''}`}
                        onClick={() => setDraft({ ...draft, role: r })}>
                        {r === 'admin' ? '🔑 Admin' : '👤 Staff'}
                      </button>
                    ))}
                  </div>
                </label>
                <label>Status
                  <select value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as StaffStatus })}>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label style={{ gridColumn: '1 / -1' }}>Clinic assignment
                  <select value={draft.clinicId}
                    onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                    <option value="">— All clinics (admin scope) —</option>
                    {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {/* Footer actions */}
            <div className="staff-modal-footer modal-footer" style={{ position: 'sticky', bottom: 0 }}>
              <button type="button" className="ghost-button" onClick={cancelForm}><X size={14} /> Cancel</button>
              <button type="submit" className="primary-button">
                {editingProfile ? <><Check size={14} /> Save changes</> : <><Plus size={14} /> Create account</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Pending section ── */}
      {pending.length > 0 && (
        <section className="panel">
          <PanelTitle title="Pending approval" subtitle="These accounts are waiting to be activated" />
          <div className="staff-cards">
            {pending.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
          </div>
        </section>
      )}

      {/* ── All staff ── */}
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="All staff" subtitle={`${profiles.length} account${profiles.length !== 1 ? 's' : ''}`} />
          <button className="primary-button" onClick={openAdd}>
            <Plus size={15} /> Add new staff
          </button>
        </div>
        {active.length > 0 && (
          <>
            <p className="staff-section-label">Active</p>
            <div className="staff-cards">
              {active.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
            </div>
          </>
        )}
        {inactive.length > 0 && (
          <>
            <p className="staff-section-label muted">Inactive</p>
            <div className="staff-cards">
              {inactive.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
            </div>
          </>
        )}
        {profiles.length === 0 && (
          <EmptyState message="No staff accounts yet. Click 'Add new staff' to create one." />
        )}
      </section>
    </div>
  );
}

function StaffCard({
  profile, clinics, onUpdate, onEdit, onDelete,
}: {
  profile: Profile;
  clinics: Clinic[];
  onUpdate: (p: Profile) => void;
  onEdit: (p: Profile) => void;
  onDelete: (id: string) => void;
}) {
  const clinic = clinics.find((c) => c.id === profile.clinicId);
  const isAdmin = profile.role === 'admin';
  return (
    <div className={`staff-card ${profile.status}`}>
      <div className="staff-card-avatar">{profile.name.charAt(0)}</div>
      <div className="staff-card-info">
        <strong>{profile.name}</strong>
        <span className="staff-card-title">{profile.title}</span>
        <small>{profile.email}</small>
        {profile.phone && <small>{profile.phone}</small>}
        <div className="badge-row" style={{ marginTop: 4 }}>
          <span className={`role-pill ${profile.role}`}>{profile.role}</span>
          <span className={`status ${profile.status}`}>{profile.status}</span>
          {clinic && <span className="badge badge-teal">{clinic.name}</span>}
          {!clinic && !isAdmin && <span className="badge badge-muted">Unassigned</span>}
        </div>
      </div>
      <div className="staff-card-actions">
        {!isAdmin && profile.status === 'pending' && (
          <button className="primary-button" onClick={() => onUpdate({ ...profile, status: 'active' })}>
            <Check size={14} /> Approve
          </button>
        )}
        {!isAdmin && profile.status === 'active' && (
          <button className="ghost-button" onClick={() => onUpdate({ ...profile, status: 'inactive' })}>
            Deactivate
          </button>
        )}
        {!isAdmin && profile.status === 'inactive' && (
          <button className="ghost-button" onClick={() => onUpdate({ ...profile, status: 'active' })}>
            Reactivate
          </button>
        )}
        <button className="secondary-button" onClick={() => onEdit(profile)}>Edit</button>
        {!isAdmin && (
          <button className="danger-button" onClick={() => onDelete(profile.id)} title="Remove staff">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Staff Attendance View ───────────────────────────────────────────────────

const ATTENDANCE_SLOTS: Array<{ value: AttendanceSlot; label: string }> = [
  { value: 'morning', label: 'Morning' },
  { value: 'evening', label: 'Evening' },
];
const ABSENCE_NOTE_OPTIONS = ['Sick', 'Personal', 'Medical', 'Emergency', 'Family', 'Travel'] as const;
const CUSTOM_ABSENCE_NOTE = '__custom__';

function attendanceKey(staffId: string, date: string, slot: AttendanceSlot) {
  return `${staffId}:${date}:${slot}`;
}

function absenceNoteSelectValue(note: string) {
  if (!note) return '';
  return ABSENCE_NOTE_OPTIONS.includes(note as typeof ABSENCE_NOTE_OPTIONS[number]) ? note : CUSTOM_ABSENCE_NOTE;
}

function editSessionTitle(status: SessionStatus) {
  if (status === 'completed') return 'Edit completed session';
  if (status === 'cancelled') return 'Edit cancelled session';
  if (status === 'no_show') return 'Edit no-show session';
  return 'Edit scheduled session';
}

function shiftDate(value: string, days: number) {
  const date = parseAppDate(value);
  date.setDate(date.getDate() + days);
  return formatLocalDateFromDate(date);
}

function workingDaysInMonth(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return 0;
  const date = new Date(year, month - 1, 1);
  let count = 0;
  while (date.getMonth() === month - 1) {
    if (date.getDay() !== 0) count += 1;
    date.setDate(date.getDate() + 1);
  }
  return count;
}

function isWorkingDate(value: string) {
  return parseAppDate(value).getDay() !== 0;
}

function StaffAttendanceView({
  profiles,
  clinics,
  attendance,
  onSetAttendance,
}: {
  profiles: Profile[];
  clinics: Clinic[];
  attendance: StaffAttendanceRecord[];
  onSetAttendance: (staff: Profile, date: string, slot: AttendanceSlot, absent: boolean, notes: string) => Promise<void>;
}) {
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [clinicFilter, setClinicFilter] = useState('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [customNoteKeys, setCustomNoteKeys] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const monthKey = selectedDate.slice(0, 7);

  const activeStaff = profiles
    .filter((profile) => profile.role === 'staff' && profile.status === 'active')
    .filter((profile) => clinicFilter === 'all' || profile.clinicId === clinicFilter)
    .sort((a, b) => (a.clinicId ?? '').localeCompare(b.clinicId ?? '') || a.name.localeCompare(b.name));

  const attendanceMap = useMemo(() => {
    const map = new Map<string, StaffAttendanceRecord>();
    attendance.forEach((record) => {
      map.set(attendanceKey(record.staffId, record.date, record.slot), record);
    });
    return map;
  }, [attendance]);

  const dayAbsent = activeStaff.reduce((sum, staff) => (
    sum + ATTENDANCE_SLOTS.filter((slot) =>
      attendanceMap.get(attendanceKey(staff.id, selectedDate, slot.value))?.status === 'absent'
    ).length
  ), 0);
  const dayTotalSlots = activeStaff.length * ATTENDANCE_SLOTS.length;
  const dayPresent = Math.max(0, dayTotalSlots - dayAbsent);
  const dayRate = dayTotalSlots > 0 ? Math.round((dayPresent / dayTotalSlots) * 100) : 0;

  const visibleStaffIds = new Set(activeStaff.map((staff) => staff.id));
  const monthAbsent = attendance.filter((record) =>
    record.status === 'absent' &&
    record.date.startsWith(monthKey) &&
    isWorkingDate(record.date) &&
    visibleStaffIds.has(record.staffId)
  ).length;
  const monthTotalSlots = activeStaff.length * ATTENDANCE_SLOTS.length * workingDaysInMonth(monthKey);
  const monthPresent = Math.max(0, monthTotalSlots - monthAbsent);
  const monthRate = monthTotalSlots > 0 ? Math.round((monthPresent / monthTotalSlots) * 100) : 0;
  const selectedStaff = selectedStaffId ? activeStaff.find((staff) => staff.id === selectedStaffId) ?? null : null;
  const selectedStaffClinic = selectedStaff ? clinics.find((clinic) => clinic.id === selectedStaff.clinicId) : null;
  const selectedStaffMonthAbsent = selectedStaff
    ? attendance.filter((record) =>
      record.staffId === selectedStaff.id &&
      record.status === 'absent' &&
      record.date.startsWith(monthKey) &&
      isWorkingDate(record.date)
    ).length
    : 0;
  const selectedStaffMonthTotal = selectedStaff ? ATTENDANCE_SLOTS.length * workingDaysInMonth(monthKey) : 0;
  const selectedStaffMonthPresent = Math.max(0, selectedStaffMonthTotal - selectedStaffMonthAbsent);
  const selectedStaffMonthRate = selectedStaffMonthTotal > 0 ? Math.round((selectedStaffMonthPresent / selectedStaffMonthTotal) * 100) : 0;
  const selectedStaffAbsences = selectedStaff
    ? attendance
      .filter((record) => record.staffId === selectedStaff.id && record.status === 'absent')
      .sort((a, b) => b.date.localeCompare(a.date) || a.slot.localeCompare(b.slot))
    : [];

  const saveSlot = async (staff: Profile, slot: AttendanceSlot, absent: boolean) => {
    const key = attendanceKey(staff.id, selectedDate, slot);
    const record = attendanceMap.get(key);
    const notes = noteDrafts[key] ?? record?.notes ?? '';
    setSavingKey(key);
    try {
      await onSetAttendance(staff, selectedDate, slot, absent, absent ? notes : '');
      if (!absent) {
        setNoteDrafts((drafts) => {
          const next = { ...drafts };
          delete next[key];
          return next;
        });
        setCustomNoteKeys((drafts) => {
          const next = { ...drafts };
          delete next[key];
          return next;
        });
      }
    } finally {
      setSavingKey('');
    }
  };

  const saveAbsentNote = async (staff: Profile, slot: AttendanceSlot, key: string, notes: string) => {
    setNoteDrafts((drafts) => ({ ...drafts, [key]: notes }));
    setSavingKey(key);
    try {
      await onSetAttendance(staff, selectedDate, slot, true, notes);
    } finally {
      setSavingKey('');
    }
  };

  return (
    <div className="content-stack staff-attendance-page">
      {selectedStaff && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setSelectedStaffId(null); }}>
          <div className="modal-panel attendance-modal attendance-history-modal" style={{ maxWidth: 760 }}>
            <div className="modal-accent modal-accent-teal" />
            <div className="modal-header">
              <div className="modal-header-icon"><UserRoundCheck size={18} /></div>
              <div>
                <h3 className="modal-title">{selectedStaff.name}</h3>
                <p className="modal-sub">{selectedStaff.title} · {selectedStaffClinic?.name ?? 'Unassigned'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedStaffId(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="metric-grid attendance-metrics">
                <MetricCard icon={Check} label="Month present" value={selectedStaffMonthPresent.toString()} accent="green" sub={`${selectedStaffMonthRate}% attendance`} />
                <MetricCard icon={X} label="Month absent" value={selectedStaffMonthAbsent.toString()} accent="amber" sub={monthKey} />
                <MetricCard icon={TrendingUp} label="Month total" value={selectedStaffMonthTotal.toString()} accent="blue" sub="Morning + evening" />
              </div>
              <div className="attendance-history-list">
                <div className="section-heading">Recorded absences</div>
                {selectedStaffAbsences.length === 0 ? (
                  <EmptyState message="No absences recorded for this staff member." />
                ) : (
                  selectedStaffAbsences.map((record) => (
                    <div key={record.id} className="attendance-history-row">
                      <div>
                        <strong>{formatDate(record.date)}</strong>
                        <small>{ATTENDANCE_SLOTS.find((slot) => slot.value === record.slot)?.label ?? record.slot}</small>
                      </div>
                      <span>{record.notes || 'No note'}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="primary-button" type="button" onClick={() => setSelectedStaffId(null)}><Check size={14} /> Done</button>
            </div>
          </div>
        </div>
      )}
      <section className="panel">
        <div className="toolbar attendance-toolbar">
          <PanelTitle title="Staff attendance" subtitle="Morning and evening slots" />
          <div className="attendance-controls">
            <div className="attendance-date-control">
              <button className="secondary-button icon-only" type="button" title="Previous day" onClick={() => setSelectedDate((date) => shiftDate(date, -1))}>
                <ChevronLeft size={15} />
              </button>
              <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value || todayStr)} />
              <button className="secondary-button icon-only" type="button" title="Next day" onClick={() => setSelectedDate((date) => shiftDate(date, 1))}>
                <ChevronRight size={15} />
              </button>
            </div>
            <select value={clinicFilter} onChange={(e) => setClinicFilter(e.target.value)}>
              <option value="all">All clinics</option>
              {clinics.filter((clinic) => clinic.active).map((clinic) => (
                <option key={clinic.id} value={clinic.id}>{clinic.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="metric-grid attendance-metrics">
          <MetricCard icon={Users} label="Staff" value={activeStaff.length.toString()} accent="teal" sub={`${dayTotalSlots} slots today`} />
          <MetricCard icon={Check} label="Present today" value={dayPresent.toString()} accent="green" sub={`${dayRate}% attendance`} />
          <MetricCard icon={X} label="Absent today" value={dayAbsent.toString()} accent="amber" sub="Morning + evening" />
          <MetricCard icon={TrendingUp} label="Month rate" value={`${monthRate}%`} accent="blue" sub={`${monthPresent}/${monthTotalSlots} slots present`} />
        </div>
      </section>

      <section className="panel">
        <div className="section-heading">Mark attendance for {formatDate(selectedDate)}</div>
        {activeStaff.length === 0 ? (
          <EmptyState message="No active staff found for this clinic." />
        ) : (
          <div className="attendance-table">
            <div className="attendance-table-head">
              <span>Staff</span>
              {ATTENDANCE_SLOTS.map((slot) => <span key={slot.value}>{slot.label}</span>)}
              <span>Overall</span>
            </div>
            {activeStaff.map((staff) => {
              const clinic = clinics.find((item) => item.id === staff.clinicId);
              return (
                <div key={staff.id} className="attendance-row">
                  <div className="attendance-staff">
                    <div className="staff-card-avatar">{staff.name.charAt(0)}</div>
                    <div>
                      <strong>{staff.name}</strong>
                      <small>{staff.title}</small>
                      <span className="badge badge-teal">{clinic?.name ?? 'Unassigned'}</span>
                    </div>
                  </div>
                  {ATTENDANCE_SLOTS.map((slot) => {
                    const key = attendanceKey(staff.id, selectedDate, slot.value);
                    const record = attendanceMap.get(key);
                    const absent = record?.status === 'absent';
                    const notes = noteDrafts[key] ?? record?.notes ?? '';
                    const useCustomNote = customNoteKeys[key] || absenceNoteSelectValue(notes) === CUSTOM_ABSENCE_NOTE;
                    return (
                      <div key={slot.value} className={`attendance-slot-cell ${absent ? 'absent' : 'present'}`}>
                        <div className="attendance-slot-label">{slot.label}</div>
                        <div className="attendance-status-switch">
                          <button
                            type="button"
                            className={!absent ? 'active present' : ''}
                            disabled={savingKey === key}
                            onClick={() => void saveSlot(staff, slot.value, false)}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            className={absent ? 'active absent' : ''}
                            disabled={savingKey === key}
                            onClick={() => void saveSlot(staff, slot.value, true)}
                          >
                            Absent
                          </button>
                        </div>
                        {absent && (
                          <div className="attendance-note-fields">
                            <select
                              value={useCustomNote ? CUSTOM_ABSENCE_NOTE : absenceNoteSelectValue(notes)}
                              disabled={savingKey === key}
                              onChange={(e) => {
                                const next = e.target.value;
                                if (next === CUSTOM_ABSENCE_NOTE) {
                                  setCustomNoteKeys((drafts) => ({ ...drafts, [key]: true }));
                                  return;
                                }
                                setCustomNoteKeys((drafts) => {
                                  const updated = { ...drafts };
                                  delete updated[key];
                                  return updated;
                                });
                                void saveAbsentNote(staff, slot.value, key, next);
                              }}
                            >
                              <option value="">Reason</option>
                              {ABSENCE_NOTE_OPTIONS.map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                              <option value={CUSTOM_ABSENCE_NOTE}>Other / custom</option>
                            </select>
                            {useCustomNote && (
                              <input
                                value={notes}
                                onChange={(e) => setNoteDrafts((drafts) => ({ ...drafts, [key]: e.target.value }))}
                                onBlur={() => void saveSlot(staff, slot.value, true)}
                                placeholder="Custom reason"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="attendance-actions-cell">
                    <button className="secondary-button" type="button" onClick={() => setSelectedStaffId(staff.id)}>
                      <UserRoundCheck size={14} /> View attendance
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ─── Shared Components ────────────────────────────────────────────────────────

function MetricCard({
  icon: Icon, label, value, accent, sub, onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  accent: 'teal' | 'blue' | 'amber' | 'green';
  sub?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="metric-icon-wrap"><Icon size={20} /></div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {sub && <span className="metric-sub">{sub}</span>}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`metric-card metric-card-button accent-${accent}`} onClick={onClick}>
        {content}
      </button>
    );
  }
  return (
    <div className={`metric-card accent-${accent}`}>
      {content}
    </div>
  );
}

const DEFAULT_REMINDER_GLOBAL: ReminderSettings = { clinicId: null, enabled: false, leadHours: 2, includeLocation: true };

function clampLeadHours(value: string | number): number {
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(parsed)) return 2;
  return Math.min(12, Math.max(0.5, parsed));
}

function formatLeadHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded} hr${rounded === 1 ? '' : 's'}`;
}

function ReminderSettingsEditor({ value, onSave }: {
  value: ReminderSettings;
  onSave: (settings: ReminderSettings) => void;
}) {
  const [draft, setDraft] = useState<ReminderSettings>(value);
  const dirty =
    draft.enabled !== value.enabled ||
    draft.leadHours !== value.leadHours ||
    draft.includeLocation !== value.includeLocation;

  return (
    <div className="reminder-form">
      <div className="reminder-field">
        <span className="reminder-field-label">Reminders</span>
        <div className="toggle-row">
          <button type="button" className={`toggle-btn ${draft.enabled ? 'active' : ''}`} onClick={() => setDraft({ ...draft, enabled: true })}>On</button>
          <button type="button" className={`toggle-btn ${!draft.enabled ? 'active' : ''}`} onClick={() => setDraft({ ...draft, enabled: false })}>Off</button>
        </div>
      </div>

      <label className="reminder-field">
        <span className="reminder-field-label">Send this many hours before the session</span>
        <input
          type="number"
          min={0.5}
          max={12}
          step={0.5}
          value={draft.leadHours}
          disabled={!draft.enabled}
          onChange={(e) => setDraft({ ...draft, leadHours: clampLeadHours(e.target.value) })}
        />
        <small className="form-hint">Recommended 1–2 hours. Times are treated as IST.</small>
      </label>

      <div className="reminder-field">
        <span className="reminder-field-label">Include clinic location</span>
        <div className="toggle-row">
          <button type="button" className={`toggle-btn ${draft.includeLocation ? 'active' : ''}`} disabled={!draft.enabled} onClick={() => setDraft({ ...draft, includeLocation: true })}>Yes</button>
          <button type="button" className={`toggle-btn ${!draft.includeLocation ? 'active' : ''}`} disabled={!draft.enabled} onClick={() => setDraft({ ...draft, includeLocation: false })}>No</button>
        </div>
      </div>

      <div className="reminder-actions">
        <button type="button" className="primary-button" disabled={!dirty} onClick={() => onSave({ ...draft, leadHours: clampLeadHours(draft.leadHours) })}>
          <Check size={14} /> Save
        </button>
      </div>
    </div>
  );
}

function ClinicReminderRow({ clinic, global, override, onSave, onReset }: {
  clinic: Clinic;
  global: ReminderSettings;
  override: ReminderSettings | undefined;
  onSave: (settings: ReminderSettings) => void;
  onReset: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const effective = override ?? global;
  const hasOverride = Boolean(override);

  return (
    <div className="reminder-clinic-item">
      <div className="reminder-clinic-head">
        <div className="reminder-clinic-info">
          <strong>{clinic.name}</strong>
          <small>{hasOverride ? 'Custom schedule' : 'Following global defaults'}</small>
        </div>
        <div className="reminder-clinic-summary">
          <span className={`badge ${effective.enabled ? 'badge-green' : 'badge-muted'}`}>{effective.enabled ? 'On' : 'Off'}</span>
          {effective.enabled && <span className="badge badge-slate">{formatLeadHours(effective.leadHours)} before</span>}
          {effective.enabled && <span className="badge badge-slate">{effective.includeLocation ? 'With location' : 'No location'}</span>}
          <button type="button" className="ghost-button" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Close' : hasOverride ? 'Edit' : 'Override'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="reminder-clinic-body">
          <ReminderSettingsEditor
            value={override ?? { ...global, clinicId: clinic.id }}
            onSave={(next) => { onSave(next); setExpanded(false); }}
          />
          {hasOverride && (
            <button type="button" className="ghost-button" onClick={() => { onReset(); setExpanded(false); }}>
              <Trash2 size={14} /> Remove override (use global)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function RemindersView({ clinics, reminderSettings, onSaveSettings, onResetClinicOverride }: {
  clinics: Clinic[];
  reminderSettings: ReminderSettings[];
  onSaveSettings: (settings: ReminderSettings) => void;
  onResetClinicOverride: (clinicId: string) => void;
}) {
  const global = reminderSettings.find((s) => s.clinicId === null) ?? DEFAULT_REMINDER_GLOBAL;
  const activeClinics = clinics.filter((c) => c.active);

  return (
    <div className="content-stack">
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Global defaults" subtitle="Applied to every clinic unless overridden below" />
        </div>
        <ReminderSettingsEditor
          key={`global-${global.enabled}-${global.leadHours}-${global.includeLocation}`}
          value={global}
          onSave={(next) => onSaveSettings({ ...next, clinicId: null })}
        />
      </section>

      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Per-clinic overrides" subtitle="Override the global schedule for individual clinics" />
        </div>
        {activeClinics.length === 0 ? (
          <EmptyState message="No active clinics to configure." />
        ) : (
          <div className="reminder-clinic-list">
            {activeClinics.map((clinic) => (
              <ClinicReminderRow
                key={clinic.id}
                clinic={clinic}
                global={global}
                override={reminderSettings.find((s) => s.clinicId === clinic.id)}
                onSave={(next) => onSaveSettings({ ...next, clinicId: clinic.id })}
                onReset={() => onResetClinicOverride(clinic.id)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="How reminders are sent" subtitle="WhatsApp delivery runs from a scheduled Cloudflare Worker" />
        </div>
        <ul className="reminder-help-list">
          <li>Reminders are sent to patients about <strong>lead hours</strong> before each <strong>clinic</strong> session. Home visits are skipped.</li>
          <li>Session times are treated as <strong>Asia/Kolkata (IST)</strong>.</li>
          <li>Live delivery requires deploying <code>workers/whatsapp-reminders</code> with Meta WhatsApp credentials — see its README.</li>
          <li>These settings control behavior only; no API credentials are stored here.</li>
        </ul>
      </section>
    </div>
  );
}

function PanelTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="panel-title">
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="empty-state"><ClipboardList size={22} /><span>{message}</span></div>;
}

function SessionRow({
  session, data, actions, compact, showTreatmentNotes, showAmount,
}: {
  session: TherapySession;
  data: Pick<AppData, 'patients' | 'clinics'>;
  actions?: ReactNode;
  compact?: boolean;
  showTreatmentNotes?: boolean;
  showAmount?: boolean;
}) {
  const patient = data.patients.find((p) => p.id === session.patientId);
  return (
    <div className={`list-row session-row ${compact ? 'compact' : ''}`}>
      <div className="session-info">
        <div className="session-type-badge">
          {session.sessionType === 'home'
            ? <span className="badge badge-amber"><Home size={11} /> Home</span>
            : <span className="badge badge-teal"><Stethoscope size={11} /> Clinic</span>}
          <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>
            {session.therapyLevel ?? 'basic'}
          </span>
        </div>
        <TherapyTypeSummary value={session.therapyType} compact />
        <small>{patient ? patientDisplayName(patient) : 'Unknown patient'}{patient?.gender ? ` · ${patient.gender}` : ''} · {clinicName(data.clinics, session.clinicId)}</small>
      </div>
      <div className="session-meta">
        <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
        <small>{formatDateTime(session.scheduledAt)}</small>
        {showAmount && session.amountCollected !== null && (
          <span className="revenue-badge">{formatCurrency(session.amountCollected)}</span>
        )}
      </div>
      {showTreatmentNotes && session.treatmentNotes && (
        <p className="clinical-note treatment-note">{session.treatmentNotes}</p>
      )}
      {actions}
    </div>
  );
}

function PaymentBadge({ session, payments }: { session: TherapySession; payments: PaymentRecord[] }) {
  if (session.status !== 'completed') return null;
  const status = sessionPaymentStatus(session, payments);
  const paid = paidForSession(session.id, payments);
  const fee = sessionFee(session);
  const balance = sessionBalance(session, payments);
  const label =
    status === 'paid' ? 'Paid'
      : status === 'partial' ? `Partial ${formatCurrency(paid)} / ${formatCurrency(fee)}`
      : status === 'due' ? `Due ${formatCurrency(balance)}`
      : 'No charge';
  return <span className={`payment-status-badge ${status}`}>{label}</span>;
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function clinicName(clinics: Clinic[], clinicId: string | null | undefined) {
  if (!clinicId) return 'Home only';
  return clinics.find((c) => c.id === clinicId)?.name ?? 'Unknown clinic';
}

function isHomeOnlyPatient(p: { clinicId: string | null; homeVisitDetails?: HomeVisitDetails }) {
  return p.clinicId === null || Boolean(p.homeVisitDetails);
}

function patientCaseSummary(patient: Patient | PatientDraft) {
  return patientCaseCondition(patient) || patient.diagnosis || 'Case / condition not set';
}

// ─── Therapy type multi-select ────────────────────────────────────────────────

type CompletionResult = { saved: true } | { saved: false; message: string };

type PaymentChanges = Pick<PaymentRecord, 'amount' | 'paidAt' | 'method' | 'notes'>;

type ExtraTherapy = { id: string; therapyType: string; fee: string };

type CompletionFormData = {
  treatmentNotes: string;
  amountCollected: string;
  paymentReceived: string;
  receivePayment: boolean;
  therapyType: string;
  combinedTherapies?: CombinedTherapies;
  extras: ExtraTherapy[];
};

const emptyCompletionForm = (): CompletionFormData => ({
  treatmentNotes: '',
  amountCollected: '',
  paymentReceived: '',
  receivePayment: true,
  therapyType: '',
  extras: [],
});

const newExtraTherapy = (): ExtraTherapy => ({ id: createId('extra'), therapyType: '', fee: '' });

function extraTherapyFee(extra: ExtraTherapy) {
  const fee = Number(extra.fee);
  return extra.fee.trim() !== '' && Number.isFinite(fee) && fee >= 0 ? Math.round(fee) : null;
}

// Fee for the visit as it will be billed: the scheduled fee plus any therapies added at completion.
function completionTotalFee(form: CompletionFormData): number | null {
  const extras = form.extras.map(extraTherapyFee);
  if (extras.some((fee) => fee === null)) return null;
  const extraTotal = extras.reduce<number>((sum, fee) => sum + (fee ?? 0), 0);
  if (form.combinedTherapies) return completedTherapyTotal(form.combinedTherapies) + extraTotal;
  if (form.amountCollected === '' && form.extras.length === 0) return null;
  const base = form.amountCollected === '' ? 0 : Number(form.amountCollected);
  return Number.isFinite(base) ? base + extraTotal : null;
}

function prepareCompletion(form: CompletionFormData): { updates: Partial<TherapySession>; payment: CompletionPayment } {
  if (form.extras.some((extra) => !splitTherapyTypes(extra.therapyType).length || extraTherapyFee(extra) === null)) {
    throw new Error('Select a therapy and enter a fee (whole rupees, zero or more) for each additional therapy.');
  }
  const extras = form.extras.map((extra) => ({ therapyType: extra.therapyType.trim(), fee: extraTherapyFee(extra) as number }));
  const updates: Partial<TherapySession> = {
    status: 'completed',
    completedAt: nowWallClockTimestamp(),
    treatmentNotes: form.treatmentNotes,
  };
  if (form.combinedTherapies) {
    const used = new Set(form.combinedTherapies.map((part) => part.problem.replace(/\s+/g, ' ').toLowerCase()));
    const additional = extras.map((extra) => {
      let n = 1;
      while (used.has(`additional therapy ${n}`)) n += 1;
      used.add(`additional therapy ${n}`);
      return { problem: `Additional therapy ${n}`, therapyType: extra.therapyType, fee: extra.fee, completed: true, adhoc: true };
    });
    updates.combinedTherapies = [...form.combinedTherapies, ...additional];
  } else {
    const therapyType = Array.from(new Set([
      ...splitTherapyTypes(form.therapyType.trim()),
      ...extras.flatMap((extra) => splitTherapyTypes(extra.therapyType)),
    ])).join(THERAPY_SEPARATOR);
    updates.therapyType = therapyType;
    if (extras.length > 0) updates.therapyLevel = inferredTherapyLevel(therapyType);
    const total = completionTotalFee(form);
    updates.amountCollected = total;
  }
  const total = completionTotalFee(form);
  return { updates, payment: completionPayment(form.receivePayment, form.paymentReceived, total) };
}

function amountInputValue(amount: number | null | undefined) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '';
  return String(Math.round(amount));
}

const HOME_VISIT_THERAPY_PLACEHOLDER = 'Home Visit';

function therapyTypeForCompletion(session: TherapySession, previous?: TherapySession) {
  const therapyType = session.sessionType === 'home' && session.therapyType === HOME_VISIT_THERAPY_PLACEHOLDER
    ? previous?.therapyType
    : session.therapyType;

  return therapyType === HOME_VISIT_THERAPY_PLACEHOLDER ? '' : therapyType || '';
}

function completionFormFromSession(session: TherapySession, sessions: TherapySession[]): CompletionFormData {
  const previous = sessions
    .filter((s) =>
      s.id !== session.id &&
      s.patientId === session.patientId &&
      s.status === 'completed' &&
      s.therapyType !== HOME_VISIT_THERAPY_PLACEHOLDER
    )
    .sort((a, b) => {
      const aTime = a.completedAt ?? a.scheduledAt;
      const bTime = b.completedAt ?? b.scheduledAt;
      return bTime.localeCompare(aTime);
    })[0];

  return {
    therapyType: therapyTypeForCompletion(session, previous),
    treatmentNotes: session.treatmentNotes || '',
    amountCollected: session.combinedTherapies
      ? String(combinedTherapyTotal(session.combinedTherapies))
      : session.amountCollected != null
      ? amountInputValue(session.amountCollected)
      : amountInputValue(previous?.amountCollected),
    paymentReceived: '',
    receivePayment: true,
    combinedTherapies: session.combinedTherapies?.map((part) => ({ ...part, completed: true })),
    extras: [],
  };
}

function PaymentReceivedControl({ receive, amount, total, onChange }: {
  receive: boolean;
  amount: string;
  total: number | null;
  onChange: (updates: { receivePayment?: boolean; paymentReceived?: string }) => void;
}) {
  return (
    <div className="completion-payment">
      <button type="button" className="completion-payment-switch"
        role="switch" aria-checked={receive}
        onClick={() => onChange({ receivePayment: !receive, paymentReceived: '' })}>
        <span>Payment received</span>
        <span className="completion-payment-track" aria-hidden="true">
          <span className="completion-payment-thumb" />
        </span>
      </button>
      {receive ? (
        <label>
          Amount received (₹) (optional)
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => onChange({ paymentReceived: e.target.value })}
            placeholder="Partial amount received"
          />
          <small className="form-hint">
            Leave blank to count the full fee{total !== null ? ` (${formatCurrency(total)})` : ''} as received, after any credit already on the account.
            Enter a smaller amount for a partial payment; the balance stays due.
          </small>
        </label>
      ) : (
        <small className="form-hint">No payment will be recorded, so the fee stays due unless the patient has credit.</small>
      )}
    </div>
  );
}

function CompleteSessionModal({
  title,
  subtitle,
  accentClass,
  icon,
  data,
  onChange,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle: string;
  accentClass: string;
  icon: ReactNode;
  data: CompletionFormData;
  onChange: (updates: Partial<CompletionFormData>) => void;
  onSubmit: () => Promise<CompletionResult>;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await onSubmit();
      if (result.saved) onClose();
      else setError(result.message);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to complete the session. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={(e) => { if (!saving && e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel" style={{ maxWidth: 460 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${accentClass}`} />
        <div className="modal-header">
          <div className="modal-header-icon">{icon}</div>
          <div>
            <h3 className="modal-title">{title}</h3>
            <p className="modal-sub">{subtitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving}><X size={18} /></button>
        </div>
        <fieldset className="modal-body completion-fields" disabled={saving}>
          {data.combinedTherapies ? (
            <fieldset className="completion-therapies">
              <legend>Therapies completed</legend>
              <p>Select the conditions treated. Only selected therapy fees will be charged.</p>
              {data.combinedTherapies.map((part, index) => (
                <label key={index} className="completion-therapy-option">
                  <input type="checkbox" checked={part.completed !== false}
                    onChange={(e) => {
                      const combinedTherapies = data.combinedTherapies!.map((item, i) =>
                        i === index ? { ...item, completed: e.target.checked } : item);
                      onChange({ combinedTherapies, amountCollected: String(completedTherapyTotal(combinedTherapies)) });
                    }} />
                  <span><strong>{part.problem}</strong><br />{formatTherapyTypeDisplay(part.therapyType)} · {formatCurrency(part.fee)}</span>
                </label>
              ))}
              {!data.combinedTherapies.some((part) => part.completed !== false) &&
                <small className="form-error" role="alert">Select at least one completed therapy.</small>}
            </fieldset>
          ) : (
            <label>
              Therapy performed
              <TherapyTypeSelect
                required
                value={data.therapyType}
                onChange={(therapyType) => onChange({ therapyType })}
              />
            </label>
          )}
          <label>
            Treatment notes
            <textarea
              rows={3}
              value={data.treatmentNotes}
              onChange={(e) => onChange({ treatmentNotes: e.target.value })}
              placeholder="Describe treatment performed, exercises, patient response…"
            />
          </label>
          <label>
            Session fee (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={data.amountCollected}
              onChange={(e) => onChange({ amountCollected: e.target.value })}
              readOnly={Boolean(data.combinedTherapies)}
              placeholder="0"
            />
            {data.combinedTherapies && <small className="form-hint">Only the fixed fees for selected therapies are included.</small>}
          </label>
          <div className="completion-extras">
            <div className="completion-extras-header">
              <div>
                <strong>Additional therapies</strong>
                <small className="form-hint">Optional. Add any extra therapy done during this visit; its fee is added to the total.</small>
              </div>
              <button type="button" className="secondary-button"
                onClick={() => onChange({ extras: [...data.extras, newExtraTherapy()] })}>
                <Plus size={14} /> Add therapy
              </button>
            </div>
            {data.extras.map((extra, index) => (
              <div key={extra.id} className="home-schedule-entry">
                <div className="home-schedule-entry-header">
                  <strong>Additional therapy {index + 1}</strong>
                  <button type="button" className="ghost-button" aria-label={`Remove additional therapy ${index + 1}`}
                    onClick={() => onChange({ extras: data.extras.filter((item) => item.id !== extra.id) })}>
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
                <div className="home-schedule-entry-fields">
                  <div>
                    <TherapyTypeSelect ariaLabel={`Additional therapy ${index + 1}`} value={extra.therapyType}
                      onChange={(therapyType) => onChange({ extras: data.extras.map((item) => item.id === extra.id ? { ...item, therapyType } : item) })} />
                  </div>
                  <label>Fee {index + 1} (₹)
                    <input type="number" min="0" step="1" required value={extra.fee} placeholder="0"
                      onChange={(e) => onChange({ extras: data.extras.map((item) => item.id === extra.id ? { ...item, fee: e.target.value } : item) })} />
                  </label>
                </div>
              </div>
            ))}
            {data.extras.length > 0 && completionTotalFee(data) !== null && (
              <small className="form-hint">Total fee for this visit: {formatCurrency(completionTotalFee(data) as number)}</small>
            )}
          </div>
          <PaymentReceivedControl
            receive={data.receivePayment}
            amount={data.paymentReceived}
            total={completionTotalFee(data)}
            onChange={onChange}
          />
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button className="ghost-button" type="button" onClick={onClose} disabled={saving}><X size={14} /> Cancel</button>
          <button className="primary-button" type="submit"
            disabled={saving || Boolean(data.combinedTherapies && data.extras.length === 0 && !data.combinedTherapies.some((part) => part.completed !== false))}>
            <Check size={14} /> {saving ? 'Saving…' : 'Mark complete'}
          </button>
        </div>
      </form>
    </div>
  );
}

function CombinedTherapySummary({ parts }: { parts: CombinedTherapies }) {
  return (
    <div>
      {parts.map((part, index) => (
        <div key={index}>
          <strong>{part.problem}</strong>: {formatTherapyTypeDisplay(part.therapyType)} · {formatCurrency(part.fee)}
          {part.completed === false && ' · Not completed'}
        </div>
      ))}
    </div>
  );
}

function TherapyTypeSelect({
  value,
  onChange,
  required,
  ariaLabel,
  placeholder = 'Select therapy type(s)',
}: {
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeGroupLabel, setActiveGroupLabel] = useState<string>(THERAPY_GROUPS[0]?.label ?? '');
  const wrapRef = useRef<HTMLDivElement>(null);
  const selected = splitTherapyTypes(value);
  const selectedSet = new Set(selected);
  const activeGroup = THERAPY_GROUPS.find((group) => group.label === activeGroupLabel) ?? THERAPY_GROUPS[0];

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const toggle = (option: string, checked: boolean) => {
    const next = checked
      ? [...selected.filter((s) => s !== option), option]
      : selected.filter((s) => s !== option);
    onChange(next.join(THERAPY_SEPARATOR));
  };

  const removeItem = (option: string) => {
    onChange(selected.filter((s) => s !== option).join(THERAPY_SEPARATOR));
  };

  const groupSelectedCount = (options: readonly string[]) =>
    options.filter((option) => selectedSet.has(option)).length;

  return (
    <div className="therapy-multiselect" ref={wrapRef}>
      {/* Trigger button */}
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        className={`therapy-select-trigger${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        {selected.length > 0 ? (
          <span className="therapy-trigger-chips">
            {selected.map((item) => (
              <span key={item} className="therapy-trigger-chip">
                {item}
                <span
                  role="button"
                  tabIndex={-1}
                  className="therapy-chip-x"
                  onClick={(e) => { e.stopPropagation(); removeItem(item); }}
                >
                  <X size={11} />
                </span>
              </span>
            ))}
          </span>
        ) : (
          <span className="therapy-trigger-placeholder">{placeholder}</span>
        )}
        <ChevronRight size={14} className={`therapy-trigger-caret${open ? ' rotate-down' : ''}`} />
      </button>

      {/* Hidden required-validation proxy */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        className="therapy-required-shadow"
        required={required}
        value={selected.length > 0 ? 'ok' : ''}
        onChange={() => undefined}
      />

      {/* Dropdown menu */}
      {open && (
        <div className="therapy-dropdown-menu">
          <div className="therapy-group-tabs" role="tablist" aria-label="Therapy categories">
            {THERAPY_GROUPS.map((group) => {
              const count = groupSelectedCount(group.options);
              return (
                <button
                  key={group.label}
                  type="button"
                  role="tab"
                  aria-selected={activeGroup.label === group.label}
                  className={`therapy-group-tab ${activeGroup.label === group.label ? 'active' : ''}`}
                  onClick={() => setActiveGroupLabel(group.label)}
                >
                  {group.label}
                  {count > 0 && <span>{count}</span>}
                </button>
              );
            })}
          </div>
          <div className="therapy-dropdown-group">
            <span className="therapy-dropdown-title">{activeGroup.label}</span>
            <div className="therapy-dropdown-options">
              {activeGroup.options.map((option) => (
                <label key={option} className="therapy-check-option">
                  <input
                    type="checkbox"
                    checked={selectedSet.has(option)}
                    onChange={(e) => toggle(option, e.target.checked)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="therapy-dropdown-actions">
            <button type="button" className="ghost-button" onClick={() => onChange('')}>Clear</button>
            <button type="button" className="primary-button" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

function TherapyTypeSummary({ value, compact = false }: { value: string; compact?: boolean }) {
  const groups = groupedTherapyTypes(value);
  if (groups.length === 0) return null;
  return (
    <div className={`therapy-summary${compact ? ' compact' : ''}`}>
      {groups.map((group) => (
        <div key={group.label} className="therapy-summary-group">
          <span className="therapy-summary-parent">{group.label}</span>
          <span className="therapy-summary-children">{group.options.join(', ')}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Expenses & Equipment View ────────────────────────────────────────────────

const EXPENSE_CATEGORIES: ExpenseCategory[] = ['Rent', 'Electricity', 'Cleaning', 'Salaries', 'Maintenance', 'Other'];
const EXPENSE_RECURRENCES: ExpenseRecurrence[] = ['one-time', 'monthly', 'annual'];
const EQUIPMENT_CATEGORIES: EquipmentCategory[] = ['Machine', 'Hand tool', 'Consumable', 'Furniture', 'Other'];
const EQUIPMENT_CONDITIONS: EquipmentCondition[] = ['Good', 'Fair', 'Needs service', 'Retired'];

/** Clinic-specific consumables preset list */
const CLINIC_CONSUMABLES: { name: string; emoji: string }[] = [
  { name: 'US Gel Bottles',            emoji: '🫙' },
  { name: 'Tissue Rolls',              emoji: '🧻' },
  { name: 'Adhesive Pads Packet',      emoji: '🩹' },
  { name: 'Sanitizer',                 emoji: '🧴' },
  { name: 'Disposable Cups',           emoji: '🥤' },
  { name: 'Dry Needles Box (25mm)',     emoji: '💉' },
  { name: 'Dry Needles Box (40mm)',     emoji: '💉' },
  { name: 'Dry Needles Box (50mm)',     emoji: '💉' },
  { name: 'Dry Needles Box (60mm)',     emoji: '💉' },
  { name: 'Cotton Roll',               emoji: '☁️' },
  { name: 'Sumo Gel',                  emoji: '🫧' },
  { name: 'Micropore Tape',            emoji: '🩻' },
  { name: 'Surgical Blades / Needles', emoji: '🔪' },
];

const emptyExpense = (clinicId: string): Omit<ClinicExpense, 'id'> => ({
  clinicId, category: 'Maintenance', amount: 0, date: todayStr, recurrence: 'one-time', notes: '',
});
const emptyEquipment = (clinicId: string): Omit<Equipment, 'id'> => ({
  clinicId, name: '', category: 'Machine', purchaseDate: todayStr, purchaseCost: null,
  quantity: 1, unitPrice: null, minimumQuantity: 0, details: '',
  condition: 'Good', serialNumber: '', notes: '',
});

function ExpensesView({
  clinics, expenses, equipment,
  onAddExpense, onUpdateExpense, onDeleteExpense,
  onAddEquipment, onUpdateEquipment, onDeleteEquipment,
}: {
  clinics: Clinic[];
  expenses: ClinicExpense[];
  equipment: Equipment[];
  onAddExpense: (e: Omit<ClinicExpense, 'id'>) => void | Promise<void>;
  onUpdateExpense: (e: ClinicExpense) => void | Promise<void>;
  onDeleteExpense: (id: string) => void | Promise<void>;
  onAddEquipment: (e: Omit<Equipment, 'id'>) => void | Promise<void>;
  onUpdateEquipment: (e: Equipment) => void | Promise<void>;
  onDeleteEquipment: (id: string) => void | Promise<void>;
}) {
  const [tab, setTab] = useState<'expenses' | 'equipment'>('expenses');

  // ── Expense state ──
  const [expModal, setExpModal]   = useState(false);
  const [expEditing, setExpEditing] = useState<ClinicExpense | null>(null);
  const [expDraft, setExpDraft]   = useState<Omit<ClinicExpense, 'id'>>(emptyExpense(clinics[0]?.id ?? ''));
  const [expFilterClinic, setExpFilterClinic] = useState('all');
  const [expFilterCat, setExpFilterCat]       = useState<ExpenseCategory | 'all'>('all');
  const [expSearch, setExpSearch] = useState('');

  // ── Equipment state ──
  const [eqModal, setEqModal]     = useState(false);
  const [eqEditing, setEqEditing] = useState<Equipment | null>(null);
  const [eqDraft, setEqDraft]     = useState<Omit<Equipment, 'id'>>(emptyEquipment(clinics[0]?.id ?? ''));
  const [eqFilterClinic, setEqFilterClinic] = useState('all');
  const [eqFilterCat, setEqFilterCat]       = useState<EquipmentCategory | 'all'>('all');
  const [eqFilterCond, setEqFilterCond]     = useState<EquipmentCondition | 'all'>('all');
  const [eqSearch, setEqSearch]   = useState('');
  const [eqQtyDrafts, setEqQtyDrafts] = useState<Record<string, string>>({});
  const [eqQtySavingId, setEqQtySavingId] = useState<string | null>(null);
  const [expSaving, setExpSaving]   = useState(false);
  const [eqSaving, setEqSaving]     = useState(false);
  const normalizedEquipment = equipment.map(normalizeEquipment);

  // ── Helpers ──
  const clinicName = (id: string) => clinics.find((c) => c.id === id)?.name ?? '—';
  const thisMonth = todayStr.slice(0, 7);
  const thisYear  = todayStr.slice(0, 4);

  // ── Expense derived ──
  const filteredExp = expenses.filter((e) => {
    if (expFilterClinic !== 'all' && e.clinicId !== expFilterClinic) return false;
    if (expFilterCat !== 'all' && e.category !== expFilterCat) return false;
    if (expSearch) {
      const q = expSearch.toLowerCase();
      if (!e.notes.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
    }
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date));

  const totalThisMonth = expenses.filter((e) => e.date.startsWith(thisMonth)).reduce((s, e) => s + e.amount, 0);
  const totalThisYear  = expenses.filter((e) => e.date.startsWith(thisYear)).reduce((s, e) => s + e.amount, 0);
  const byCategory = EXPENSE_CATEGORIES.map((cat) => ({
    cat, total: expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0),
  })).filter((r) => r.total > 0);

  // ── Equipment derived ──
  const filteredEq = equipment.filter((e) => {
    const item = normalizeEquipment(e);
    if (eqFilterClinic !== 'all' && e.clinicId !== eqFilterClinic) return false;
    if (eqFilterCat !== 'all' && e.category !== eqFilterCat) return false;
    if (eqFilterCond !== 'all' && e.condition !== eqFilterCond) return false;
    if (eqSearch) {
      const q = eqSearch.toLowerCase();
      const haystack = [item.name, item.serialNumber, item.details, item.notes, item.category].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  }).map(normalizeEquipment).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));

  const totalItems  = normalizedEquipment.length;
  const totalUnits = normalizedEquipment.reduce((s, e) => s + e.quantity, 0);
  const totalValue  = normalizedEquipment.reduce((s, e) => s + equipmentTotalValue(e), 0);
  const lowStockItems = normalizedEquipment.filter(isLowStockEquipment);

  // ── Expense handlers ──
  const openAddExp = () => { setExpEditing(null); setExpDraft(emptyExpense(clinics[0]?.id ?? '')); setExpModal(true); };
  const openEditExp = (e: ClinicExpense) => {
    setExpEditing(e);
    setExpDraft({ clinicId: e.clinicId, category: e.category, amount: e.amount, date: e.date, recurrence: e.recurrence, notes: e.notes });
    setExpModal(true);
  };
  const submitExp = async (ev: FormEvent) => {
    ev.preventDefault();
    setExpSaving(true);
    try {
      if (expEditing) await onUpdateExpense({ ...expDraft, id: expEditing.id });
      else await onAddExpense(expDraft);
      setExpModal(false);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setExpSaving(false);
    }
  };

  // ── Equipment handlers ──
  const openAddEq = () => { setEqEditing(null); setEqDraft(emptyEquipment(clinics[0]?.id ?? '')); setEqModal(true); };
  const openEditEq = (e: Equipment) => {
    const item = normalizeEquipment(e);
    setEqEditing(item);
    setEqDraft({
      clinicId: item.clinicId,
      name: item.name,
      category: item.category,
      purchaseDate: item.purchaseDate,
      purchaseCost: item.purchaseCost,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      minimumQuantity: item.minimumQuantity,
      details: item.details,
      condition: item.condition,
      serialNumber: item.serialNumber,
      notes: item.notes,
    });
    setEqModal(true);
  };
  const submitEq = async (ev: FormEvent) => {
    ev.preventDefault();
    setEqSaving(true);
    try {
      const normalizedDraft = normalizeEquipmentInput(eqDraft);
      if (eqEditing) await onUpdateEquipment({ ...normalizedDraft, id: eqEditing.id });
      else await onAddEquipment(normalizedDraft);
      setEqModal(false);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setEqSaving(false);
    }
  };

  const pickConsumable = (name: string) => {
    setEqDraft((d) => ({ ...d, name, category: 'Consumable' }));
  };
  const eqDraftTotal = equipmentTotalValue(eqDraft);

  const quantityDraftValue = (item: Equipment) => eqQtyDrafts[item.id] ?? String(item.quantity);
  const parseQuantityDraft = (value: string, fallback: number) => {
    if (value.trim() === '') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : fallback;
  };
  const setQuantityDraft = (id: string, value: string) => {
    if (/^\d*$/.test(value)) setEqQtyDrafts((drafts) => ({ ...drafts, [id]: value }));
  };
  const resetQuantityDraft = (id: string) => {
    setEqQtyDrafts((drafts) => {
      const { [id]: _removed, ...rest } = drafts;
      void _removed;
      return rest;
    });
  };
  const saveQuantity = async (item: Equipment, nextQuantity?: number) => {
    if (nextQuantity === undefined && quantityDraftValue(item).trim() === '') {
      resetQuantityDraft(item.id);
      return;
    }
    const quantity = nextQuantity ?? parseQuantityDraft(quantityDraftValue(item), item.quantity);
    if (quantity === item.quantity) {
      resetQuantityDraft(item.id);
      return;
    }
    setEqQtySavingId(item.id);
    try {
      await onUpdateEquipment({ ...item, quantity });
      resetQuantityDraft(item.id);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setEqQtySavingId(null);
    }
  };
  const bumpQuantity = (item: Equipment, delta: number) => {
    const current = parseQuantityDraft(quantityDraftValue(item), item.quantity);
    void saveQuantity(item, Math.max(0, current + delta));
  };

  return (
    <div className="content-stack">

      {/* ── Page header ── */}
      <div className="exp-page-header">
        <div>
          <h2 className="exp-page-title">Expenses &amp; Equipment</h2>
          <p className="exp-page-sub">Track clinic costs and manage inventory — admin only</p>
        </div>
        <div className="exp-page-actions">
          {tab === 'expenses'
            ? <button className="primary-button" onClick={openAddExp}><Plus size={14} /> Add expense</button>
            : <button className="primary-button" onClick={openAddEq}><Plus size={14} /> Add equipment</button>
          }
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div className="exp-tab-bar">
        <button className={`exp-tab${tab === 'expenses' ? ' active' : ''}`} onClick={() => setTab('expenses')}>
          <Receipt size={15} /> Clinic Expenses
        </button>
        <button className={`exp-tab${tab === 'equipment' ? ' active' : ''}`} onClick={() => setTab('equipment')}>
          <Sparkles size={15} /> Equipment &amp; Tools
          {lowStockItems.length > 0 && <span className="tab-alert-dot" title={`${lowStockItems.length} low-stock item${lowStockItems.length === 1 ? '' : 's'}`} />}
        </button>
      </div>

      {/* ══════════════════════ EXPENSES TAB ══════════════════════ */}
      {tab === 'expenses' && (
        <>
          {/* Expense modal */}
          {expModal && (
            <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setExpModal(false); }}>
              <form className="modal-panel exp-modal" onSubmit={submitExp}>
                <div className="modal-accent modal-accent-violet" />
                <div className="modal-header">
                  <div className="modal-header-icon"><Receipt size={18} /></div>
                  <div>
                    <h3 className="modal-title">{expEditing ? 'Edit expense' : 'Record expense'}</h3>
                    <p className="modal-sub">Capture a clinic cost with category &amp; recurrence</p>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setExpModal(false)}><X size={18} /></button>
                </div>

                <div className="form-two-col">
                  <label>Clinic <span className="required">*</span>
                    <select required value={expDraft.clinicId} onChange={(e) => setExpDraft({ ...expDraft, clinicId: e.target.value })}>
                      {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label>Category <span className="required">*</span>
                    <select required value={expDraft.category} onChange={(e) => setExpDraft({ ...expDraft, category: e.target.value as ExpenseCategory })}>
                      {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Amount (₹) <span className="required">*</span>
                    <input type="number" required min="0" step="0.01" value={expDraft.amount || ''}
                      onChange={(e) => setExpDraft({ ...expDraft, amount: parseFloat(e.target.value) || 0 })} />
                  </label>
                  <label>Date <span className="required">*</span>
                    <input type="date" required value={expDraft.date}
                      onChange={(e) => setExpDraft({ ...expDraft, date: e.target.value })} />
                  </label>
                  <label style={{ gridColumn: '1 / -1' }}>Recurrence
                    <div className="exp-recur-toggle">
                      {EXPENSE_RECURRENCES.map((r) => (
                        <button key={r} type="button"
                          className={`exp-recur-btn${expDraft.recurrence === r ? ' active' : ''}`}
                          onClick={() => setExpDraft({ ...expDraft, recurrence: r })}>
                          {r === 'one-time' ? '⚡ One-time' : r === 'monthly' ? '📅 Monthly' : '🗓 Annual'}
                        </button>
                      ))}
                    </div>
                  </label>
                  <label style={{ gridColumn: '1 / -1' }}>Notes
                    <textarea rows={2} value={expDraft.notes} onChange={(e) => setExpDraft({ ...expDraft, notes: e.target.value })} placeholder="Optional description…" />
                  </label>
                </div>

                <div className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setExpModal(false)}><X size={14} /> Cancel</button>
                  <button type="submit" className="primary-button" disabled={expSaving}>
                    {expSaving ? <Loader2 size={14} className="icon-spin" /> : <Check size={14} />}
                    {expSaving ? 'Saving…' : expEditing ? 'Save changes' : 'Add expense'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Summary strip */}
          <div className="exp-summary-grid">
            <div className="exp-metric-card exp-card-blue">
              <span className="exp-metric-icon">📅</span>
              <div>
                <span className="exp-metric-label">This month</span>
                <span className="exp-metric-value">{formatCurrency(totalThisMonth)}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-purple">
              <span className="exp-metric-icon">📊</span>
              <div>
                <span className="exp-metric-label">This year</span>
                <span className="exp-metric-value">{formatCurrency(totalThisYear)}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-slate">
              <span className="exp-metric-icon">🗂</span>
              <div>
                <span className="exp-metric-label">Total records</span>
                <span className="exp-metric-value">{expenses.length}</span>
              </div>
            </div>
            {byCategory.length > 0 && (
              <div className="exp-metric-card exp-card-breakdown">
                <span className="exp-metric-label" style={{ marginBottom: 8 }}>By category</span>
                <div className="exp-cat-bars">
                  {byCategory.map(({ cat, total }) => (
                    <div key={cat} className="exp-cat-bar-row">
                      <span className={`exp-cat-badge cat-${cat.toLowerCase().replace(/\s+/g, '-')}`}>{cat}</span>
                      <span className="exp-cat-amount">{formatCurrency(total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter bar */}
          <div className="exp-filter-bar">
            <div className="exp-filter-left">
              <div className="search-field">
                <Search size={15} />
                <input placeholder="Search notes or category…" value={expSearch} onChange={(e) => setExpSearch(e.target.value)} />
              </div>
              <select value={expFilterClinic} onChange={(e) => setExpFilterClinic(e.target.value)}>
                <option value="all">All clinics</option>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={expFilterCat} onChange={(e) => setExpFilterCat(e.target.value as ExpenseCategory | 'all')}>
                <option value="all">All categories</option>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <span className="exp-result-count">{filteredExp.length} record{filteredExp.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Table */}
          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredExp.length === 0 ? (
              <div className="empty-state"><Receipt size={32} /><p>No expenses yet. Click <strong>Add expense</strong> to get started.</p></div>
            ) : (
              <table className="exp-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Clinic</th>
                    <th>Category</th>
                    <th>Recurrence</th>
                    <th>Amount</th>
                    <th>Notes</th>
                    <th style={{ width: 72 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExp.map((e) => (
                    <tr key={e.id}>
                      <td className="exp-td-date">{e.date}</td>
                      <td className="exp-td-clinic">{clinicName(e.clinicId)}</td>
                      <td><span className={`exp-cat-badge cat-${e.category.toLowerCase().replace(/\s+/g, '-')}`}>{e.category}</span></td>
                      <td><span className={`exp-recur-badge recur-${e.recurrence}`}>{e.recurrence}</span></td>
                      <td className="exp-td-amount">{formatCurrency(e.amount)}</td>
                      <td className="exp-td-notes">{e.notes || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                      <td>
                        <div className="exp-row-actions">
                          <button className="exp-action-btn" title="Edit" onClick={() => openEditExp(e)}><ClipboardList size={13} /></button>
                          <button className="exp-action-btn exp-action-delete" title="Delete" onClick={() => onDeleteExpense(e.id)}><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════ EQUIPMENT TAB ══════════════════════ */}
      {tab === 'equipment' && (
        <>
          {/* Equipment modal */}
          {eqModal && (
            <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setEqModal(false); }}>
              <form className="modal-panel exp-modal" style={{ maxWidth: 560 }} onSubmit={submitEq}>
                <div className="modal-accent modal-accent-green" />
                <div className="modal-header">
                  <div className="modal-header-icon"><Sparkles size={18} /></div>
                  <div>
                    <h3 className="modal-title">{eqEditing ? 'Edit item' : 'Add equipment / consumable'}</h3>
                    <p className="modal-sub">Record a tool, machine or clinic consumable</p>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setEqModal(false)}><X size={18} /></button>
                </div>

                {/* Quick-pick consumables */}
                {!eqEditing && (
                  <div className="eq-quickpick">
                    <span className="eq-quickpick-label">Quick pick consumable:</span>
                    <div className="eq-quickpick-chips">
                      {CLINIC_CONSUMABLES.map((item) => (
                        <button key={item.name} type="button"
                          className={`eq-qchip${eqDraft.name === item.name ? ' selected' : ''}`}
                          onClick={() => pickConsumable(item.name)}>
                          {item.emoji} {item.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="form-two-col">
                  <label style={{ gridColumn: '1 / -1' }}>Item name <span className="required">*</span>
                    <input required value={eqDraft.name}
                      onChange={(e) => setEqDraft({ ...eqDraft, name: e.target.value })}
                      placeholder="Type custom name or pick from above…" />
                  </label>
                  <label>Clinic <span className="required">*</span>
                    <select required value={eqDraft.clinicId} onChange={(e) => setEqDraft({ ...eqDraft, clinicId: e.target.value })}>
                      {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label>Quantity <span className="required">*</span>
                    <input type="number" required min="0" step="1" value={eqDraft.quantity}
                      onChange={(e) => setEqDraft({ ...eqDraft, quantity: Math.max(0, parseInt(e.target.value, 10) ?? 0) })} />
                  </label>
                  <label>Minimum required quantity
                    <input type="number" min="0" step="1" value={eqDraft.minimumQuantity || ''}
                      onChange={(e) => setEqDraft({ ...eqDraft, minimumQuantity: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
                  </label>
                  <label>Price per unit (₹)
                    <input type="number" min="0" step="0.01"
                      value={eqDraft.unitPrice ?? ''}
                      onChange={(e) => setEqDraft({ ...eqDraft, unitPrice: e.target.value ? parseFloat(e.target.value) : null })} />
                  </label>
                  <label>Total price/value
                    <div className="eq-total-preview">{eqDraftTotal > 0 ? formatCurrency(eqDraftTotal) : '—'}</div>
                  </label>
                  <label>Purchase date
                    <input type="date" value={eqDraft.purchaseDate} onChange={(e) => setEqDraft({ ...eqDraft, purchaseDate: e.target.value })} />
                  </label>
                  <label style={{ gridColumn: '1 / -1' }}>Details
                    <textarea rows={2} value={eqDraft.details} onChange={(e) => setEqDraft({ ...eqDraft, details: e.target.value })} placeholder="Size, pack details, usage, supplier, or other item details…" />
                  </label>
                  <label style={{ gridColumn: '1 / -1' }}>Notes
                    <textarea rows={2} value={eqDraft.notes} onChange={(e) => setEqDraft({ ...eqDraft, notes: e.target.value })} placeholder="Optional notes…" />
                  </label>
                </div>

                <div className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setEqModal(false)}><X size={14} /> Cancel</button>
                  <button type="submit" className="primary-button" disabled={eqSaving}>
                    {eqSaving ? <Loader2 size={14} className="icon-spin" /> : <Check size={14} />}
                    {eqSaving ? 'Saving…' : eqEditing ? 'Save changes' : 'Add item'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Summary strip */}
          <div className="exp-summary-grid">
            <div className="exp-metric-card exp-card-green">
              <span className="exp-metric-icon">📦</span>
              <div>
                <span className="exp-metric-label">Item types</span>
                <span className="exp-metric-value">{totalItems}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-blue">
              <span className="exp-metric-icon">#</span>
              <div>
                <span className="exp-metric-label">Units in stock</span>
                <span className="exp-metric-value">{totalUnits}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-purple">
              <span className="exp-metric-icon">💰</span>
              <div>
                <span className="exp-metric-label">Inventory value</span>
                <span className="exp-metric-value">{formatCurrency(totalValue)}</span>
              </div>
            </div>
            <div className={`exp-metric-card${lowStockItems.length > 0 ? ' exp-card-red' : ' exp-card-slate'}`}>
              <span className="exp-metric-icon">!</span>
              <div>
                <span className="exp-metric-label">Low stock</span>
                <span className="exp-metric-value">{lowStockItems.length}</span>
              </div>
            </div>
          </div>

          {/* Filter bar */}
          <div className="exp-filter-bar">
            <div className="exp-filter-left">
              <div className="search-field">
                <Search size={15} />
                <input placeholder="Search name, serial, details…" value={eqSearch} onChange={(e) => setEqSearch(e.target.value)} />
              </div>
              <select value={eqFilterClinic} onChange={(e) => setEqFilterClinic(e.target.value)}>
                <option value="all">All clinics</option>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={eqFilterCat} onChange={(e) => setEqFilterCat(e.target.value as EquipmentCategory | 'all')}>
                <option value="all">All categories</option>
                {EQUIPMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={eqFilterCond} onChange={(e) => setEqFilterCond(e.target.value as EquipmentCondition | 'all')}>
                <option value="all">All conditions</option>
                {EQUIPMENT_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <span className="exp-result-count">{filteredEq.length} item{filteredEq.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Table */}
          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredEq.length === 0 ? (
              <div className="empty-state"><Sparkles size={32} /><p>No equipment yet. Click <strong>Add equipment</strong> to start your inventory.</p></div>
            ) : (
              <table className="exp-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Clinic</th>
                    <th>Category</th>
                    <th>Qty</th>
                    <th>Min</th>
                    <th>Unit price</th>
                    <th>Total</th>
                    <th>Condition</th>
                    <th>Serial #</th>
                    <th style={{ width: 72 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEq.map((e) => {
                    const lowStock = isLowStockEquipment(e);
                    const total = equipmentTotalValue(e);
                    const quantityDraft = quantityDraftValue(e);
                    const parsedQuantityDraft = parseQuantityDraft(quantityDraft, e.quantity);
                    const quantityChanged = parsedQuantityDraft !== e.quantity || (eqQtyDrafts[e.id] !== undefined && quantityDraft.trim() === '');
                    const quantitySaving = eqQtySavingId === e.id;
                    return (
                      <tr key={e.id} className={lowStock ? 'eq-low-stock-row' : undefined}>
                        <td className="eq-td-name">
                          <span className="eq-item-name">{e.name}</span>
                          <span className="eq-item-meta">
                            {e.purchaseDate || 'No purchase date'}
                            {lowStock && <span className="eq-low-stock-badge">Low stock</span>}
                          </span>
                          {e.details && <span className="eq-item-details">{e.details}</span>}
                          {e.notes && <span className="eq-item-notes">{e.notes}</span>}
                        </td>
                        <td className="exp-td-clinic">{clinicName(e.clinicId)}</td>
                        <td><span className={`exp-cat-badge cat-${e.category.toLowerCase().replace(/\s+/g, '-')}`}>{e.category}</span></td>
                        <td className="eq-stock-cell">
                          <div className="eq-qty-control" aria-label={`Update quantity for ${e.name}`}>
                            <button
                              type="button"
                              className="eq-qty-btn"
                              title="Reduce quantity"
                              disabled={quantitySaving || parsedQuantityDraft <= 0}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => bumpQuantity(e, -1)}
                            >
                              <Minus size={12} />
                            </button>
                            <input
                              aria-label={`Quantity for ${e.name}`}
                              inputMode="numeric"
                              value={quantityDraft}
                              disabled={quantitySaving}
                              onChange={(event) => setQuantityDraft(e.id, event.target.value)}
                              onBlur={() => { if (quantityChanged) void saveQuantity(e); }}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.currentTarget.blur();
                                }
                                if (event.key === 'Escape') {
                                  resetQuantityDraft(e.id);
                                  event.currentTarget.blur();
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="eq-qty-btn"
                              title="Increase quantity"
                              disabled={quantitySaving}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => bumpQuantity(e, 1)}
                            >
                              <Plus size={12} />
                            </button>
                            {quantityChanged && (
                              <button
                                type="button"
                                className="eq-qty-save"
                                title="Save quantity"
                                disabled={quantitySaving}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => void saveQuantity(e)}
                              >
                                {quantitySaving ? <Loader2 size={12} className="icon-spin" /> : <Check size={12} />}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="eq-stock-cell">{e.minimumQuantity > 0 ? e.minimumQuantity : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                        <td className="exp-td-amount">{e.unitPrice !== null ? formatCurrency(e.unitPrice) : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                        <td className="exp-td-amount">{total > 0 ? formatCurrency(total) : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                        <td><span className={`eq-cond-badge cond-${e.condition.toLowerCase().replace(/\s+/g, '-')}`}>{e.condition}</span></td>
                        <td className="exp-td-notes">{e.serialNumber || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                        <td>
                          <div className="exp-row-actions">
                            <button className="exp-action-btn" title="Edit" onClick={() => openEditEq(e)}><ClipboardList size={13} /></button>
                            <button className="exp-action-btn exp-action-delete" title="Delete" onClick={() => onDeleteEquipment(e.id)}><Trash2 size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function pageTitle(page: Page) {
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
