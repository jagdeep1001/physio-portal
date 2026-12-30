import { parseCombinedTherapies } from '../../lib/combinedSessions';
import { fromDbScheduledAt, toDbScheduledAt } from '../../lib/datetime';
import { splitSalutation } from '../../lib/patientDuplicates';
import { normalizeMoney } from '../../lib/payments';
import type { Clinic, ClinicExpense, Equipment, HomeVisitDetails, Patient, PatientReport, PaymentAllocation, PaymentMethod, PaymentRecord, Profile, ReminderSettings, Salutation, StaffAttendanceRecord, TherapySession } from '../../types';

export type ClinicRow = {
  id: string;
  name: string;
  address: string;
  phone: string;
  active: boolean;
};

export type ProfileRow = {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  role: Profile['role'];
  title: string;
  clinic_id: string | null;
  status: Profile['status'];
};

export type PatientRow = {
  id: string;
  clinic_id: string | null;
  salutation: Salutation | null;
  primary_doctor_id: string | null;
  created_by_staff_id: string | null;
  name: string;
  phone: string;
  date_of_birth: string;
  age: string | number | null;
  age_months?: number | null;
  occupation: string | null;
  gender: Patient['gender'];
  address: string;
  signs: string | null;
  symptoms: string | null;
  patient_history: string | null;
  case_type: string | null;
  condition: string | null;
  diagnosis: string;
  referral_source: string;
  emergency_contact: string;
  notes: string;
  complications: string | null;
  surgeries: string | null;
  active: boolean;
  created_at: string | null;
  reports: PatientReport[] | null;
  home_visit_details: HomeVisitDetails | null;
};

export type TherapySessionRow = {
  id: string;
  patient_id: string;
  clinic_id: string | null;
  scheduled_at: string;
  created_at?: string | null;
  therapy_type: string;
  session_type: TherapySession['sessionType'];
  therapy_level: TherapySession['therapyLevel'] | null;
  assigned_staff_id: string | null;   // nullable uuid in DB
  status: TherapySession['status'];
  completed_at: string | null;
  notes: string | null;
  treatment_notes: string | null;
  amount_collected: number | null;
  payment_tracked?: boolean | null;
  combined_therapies?: unknown;
  problem?: string | null;
};

export type PaymentRow = {
  id: string;
  patient_id: string;
  clinic_id: string | null;
  paid_at: string;
  amount: number;
  method: PaymentMethod;
  notes: string | null;
  allocations: PaymentAllocation[] | null;
  created_at: string;
};

export type ClinicExpenseRow = {
  id: string;
  clinic_id: string;
  category: string;
  amount: number;
  date: string;
  recurrence: string;
  notes: string;
};

export type EquipmentRow = {
  id: string;
  clinic_id: string;
  name: string;
  category: string;
  purchase_date: string | null;
  purchase_cost: number | null;
  quantity: number | null;
  unit_price: number | null;
  minimum_quantity: number | null;
  details: string | null;
  condition: string;
  serial_number: string;
  notes: string;
};

export type ReminderSettingsRow = {
  id: string;
  clinic_id: string | null;
  enabled: boolean;
  lead_hours: number | string | null;
  include_location: boolean;
};

export type StaffAttendanceRow = {
  id: string;
  staff_id: string;
  clinic_id: string | null;
  attendance_date: string;
  slot: StaffAttendanceRecord['slot'];
  status: StaffAttendanceRecord['status'];
  notes: string | null;
  updated_by: string | null;
  updated_at: string;
};

export function mapClinic(row: ClinicRow): Clinic {
  return row;
}

export function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    title: row.title,
    clinicId: row.clinic_id,
    status: row.status,
  };
}

export function mapPatient(row: PatientRow): Patient {
  const nameParts = splitSalutation(row.name, row.salutation);
  return {
    id: row.id,
    clinicId: row.clinic_id,
    salutation: nameParts.salutation,
    primaryDoctorId: row.primary_doctor_id ?? '',
    createdByStaffId: row.created_by_staff_id ?? '',
    name: nameParts.name,
    phone: row.phone,
    dateOfBirth: row.date_of_birth ?? '',
    age: row.age != null ? String(row.age) : '',
    ageMonths: row.age_months != null ? String(row.age_months) : '',
    occupation: row.occupation ?? '',
    gender: row.gender,
    address: row.address ?? '',
    signs: row.signs ?? '',
    symptoms: row.symptoms ?? '',
    patientHistory: row.patient_history ?? '',
    caseType: row.case_type ?? '',
    condition: row.condition ?? row.home_visit_details?.condition ?? '',
    diagnosis: row.diagnosis ?? '',
    referralSource: row.referral_source ?? '',
    emergencyContact: row.emergency_contact ?? '',
    notes: row.notes ?? '',
    complications: row.complications ?? '',
    surgeries: row.surgeries ?? '',
    active: row.active,
    createdAt: row.created_at ?? '',
    reports: row.reports ?? [],
    homeVisitDetails: row.home_visit_details
      ? {
        ...row.home_visit_details,
        caregiverPhone: row.home_visit_details.caregiverPhone ?? '',
        homeVisitStartDate: row.home_visit_details.homeVisitStartDate ?? '',
        homeSessionLog: row.home_visit_details.homeSessionLog ?? [],
        homeSessionNotes: row.home_visit_details.homeSessionNotes ?? {},
      }
      : undefined,
  };
}

export function mapTherapySession(row: TherapySessionRow): TherapySession {
  return {
    id: row.id,
    patientId: row.patient_id,
    clinicId: row.clinic_id,
    scheduledAt: fromDbScheduledAt(row.scheduled_at),
    ...(row.created_at ? { createdAt: row.created_at } : {}),
    therapyType: row.therapy_type,
    sessionType: row.session_type ?? 'clinic',
    therapyLevel: row.therapy_level ?? 'basic',
    assignedStaffId: row.assigned_staff_id ?? '',  // DB may store null; frontend uses ''
    status: row.status,
    completedAt: row.completed_at ?? null,
    notes: row.notes ?? '',
    treatmentNotes: row.treatment_notes ?? '',
    amountCollected: row.amount_collected ?? null,
    ...(row.payment_tracked != null ? { paymentTracked: row.payment_tracked } : {}),
    ...(row.problem != null ? { problem: row.problem } : {}),
    ...(row.combined_therapies != null ? { combinedTherapies: parseCombinedTherapies(row.combined_therapies) } : {}),
  };
}

export function mapPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    patientId: row.patient_id,
    clinicId: row.clinic_id,
    paidAt: row.paid_at,
    amount: normalizeMoney(Number(row.amount)),
    method: row.method ?? 'Cash',
    notes: row.notes ?? '',
    allocations: (row.allocations ?? []).map((allocation) => ({
      ...allocation,
      amount: normalizeMoney(allocation.amount),
    })),
    createdAt: row.created_at,
  };
}

export function mapClinicExpense(row: ClinicExpenseRow): ClinicExpense {
  return {
    id: row.id,
    clinicId: row.clinic_id,
    category: row.category as ClinicExpense['category'],
    amount: Number(row.amount),
    date: row.date,
    recurrence: row.recurrence as ClinicExpense['recurrence'],
    notes: row.notes ?? '',
  };
}

export function mapEquipment(row: EquipmentRow): Equipment {
  const legacyCost = row.purchase_cost != null ? Number(row.purchase_cost) : null;
  const quantity = row.quantity != null ? Number(row.quantity) : 1;
  const unitPrice = row.unit_price != null ? Number(row.unit_price) : legacyCost;
  return {
    id: row.id,
    clinicId: row.clinic_id,
    name: row.name,
    category: row.category as Equipment['category'],
    purchaseDate: row.purchase_date ?? '',
    purchaseCost: legacyCost,
    quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 1,
    unitPrice: unitPrice != null && Number.isFinite(unitPrice) ? unitPrice : null,
    minimumQuantity: row.minimum_quantity != null && Number.isFinite(Number(row.minimum_quantity)) ? Math.max(0, Number(row.minimum_quantity)) : 0,
    details: row.details ?? '',
    condition: row.condition as Equipment['condition'],
    serialNumber: row.serial_number ?? '',
    notes: row.notes ?? '',
  };
}

export function mapReminderSettings(row: ReminderSettingsRow): ReminderSettings {
  const lead = row.lead_hours != null ? Number(row.lead_hours) : 2;
  return {
    clinicId: row.clinic_id,
    enabled: Boolean(row.enabled),
    leadHours: Number.isFinite(lead) && lead > 0 ? lead : 2,
    includeLocation: Boolean(row.include_location),
  };
}

export function mapStaffAttendance(row: StaffAttendanceRow): StaffAttendanceRecord {
  return {
    id: row.id,
    staffId: row.staff_id,
    clinicId: row.clinic_id,
    date: row.attendance_date,
    slot: row.slot,
    status: row.status,
    notes: row.notes ?? '',
    updatedBy: row.updated_by ?? '',
    updatedAt: row.updated_at,
  };
}

export const toPatientRow = (patient: Omit<Patient, 'id' | 'active'>) => ({
  clinic_id: patient.clinicId || null,
  salutation: patient.salutation || '',
  primary_doctor_id: patient.primaryDoctorId || null,
  created_by_staff_id: patient.createdByStaffId || null,
  name: patient.name.trim(),
  phone: patient.phone,
  date_of_birth: patient.dateOfBirth || null,
  age: patient.age ? parseInt(patient.age, 10) : null,
  age_months: patient.ageMonths ? Number(patient.ageMonths) : null,
  occupation: patient.occupation ?? '',
  gender: patient.gender,
  address: patient.address,
  signs: patient.signs ?? '',
  symptoms: patient.symptoms ?? '',
  patient_history: patient.patientHistory ?? '',
  case_type: patient.caseType ?? '',
  condition: patient.condition ?? '',
  diagnosis: patient.diagnosis,
  referral_source: patient.referralSource,
  emergency_contact: patient.emergencyContact,
  notes: patient.notes,
  complications: patient.complications ?? '',
  surgeries: patient.surgeries ?? '',
  reports: (patient.reports ?? []).map(({ id, title, date, notes, fileUrl, fileName }) => ({
    id,
    title,
    date,
    notes,
    ...(fileUrl ? { fileUrl } : {}),
    ...(fileName ? { fileName } : {}),
  })),
  home_visit_details: patient.homeVisitDetails ?? null,
});

export const toProfileRow = (profile: Omit<Profile, 'id'> & { password?: string }) => ({
  name: profile.name,
  email: profile.email,
  password: profile.password ?? '',
  phone: profile.phone,
  role: profile.role,
  title: profile.title,
  clinic_id: profile.clinicId,
  status: profile.status,
});

export const toTherapySessionRow = (session: Omit<TherapySession, 'id'>) => ({
  patient_id: session.patientId,
  clinic_id: session.clinicId || null,
  scheduled_at: toDbScheduledAt(session.scheduledAt),
  therapy_type: session.therapyType,
  session_type: session.sessionType,
  therapy_level: session.therapyLevel,
  // Convert empty string to null — assigned_staff_id is a uuid column, '' is invalid
  assigned_staff_id: session.assignedStaffId || null,
  status: session.status,
  completed_at: session.completedAt || null,
  notes: session.notes,
  treatment_notes: session.treatmentNotes,
  amount_collected: session.amountCollected,
  ...(session.paymentTracked !== undefined ? { payment_tracked: session.paymentTracked } : {}),
  ...(session.combinedTherapies ? { combined_therapies: parseCombinedTherapies(session.combinedTherapies) } : {}),
  ...(session.problem !== undefined ? { problem: session.problem } : {}),
});

export const toPaymentRow = (payment: Omit<PaymentRecord, 'id'>) => ({
  patient_id: payment.patientId,
  clinic_id: payment.clinicId || null,
  paid_at: payment.paidAt,
  amount: normalizeMoney(payment.amount),
  method: payment.method,
  notes: payment.notes,
  allocations: payment.allocations.map((allocation) => ({
    ...allocation,
    amount: normalizeMoney(allocation.amount),
  })),
  created_at: payment.createdAt,
});

export const toStaffAttendanceRow = (record: Omit<StaffAttendanceRecord, 'id'>) => ({
  staff_id: record.staffId,
  clinic_id: record.clinicId,
  attendance_date: record.date,
  slot: record.slot,
  status: record.status,
  notes: record.notes ?? '',
  updated_by: record.updatedBy || null,
  updated_at: record.updatedAt,
});

export const toClinicExpenseRow = (expense: Omit<ClinicExpense, 'id'>) => ({
  clinic_id: expense.clinicId,
  category: expense.category,
  amount: Number(expense.amount),
  date: expense.date,
  recurrence: expense.recurrence,
  notes: expense.notes ?? '',
});

export const toEquipmentRow = (item: Omit<Equipment, 'id'>) => ({
  clinic_id: item.clinicId,
  name: item.name,
  category: item.category,
  purchase_date: item.purchaseDate || null,
  purchase_cost: item.purchaseCost,
  quantity: Number(item.quantity) || 0,
  unit_price: item.unitPrice,
  minimum_quantity: Number(item.minimumQuantity) || 0,
  details: item.details ?? '',
  condition: item.condition,
  serial_number: item.serialNumber ?? '',
  notes: item.notes ?? '',
});

export const toReminderSettingsRow = (settings: ReminderSettings) => ({
  clinic_id: settings.clinicId,
  enabled: settings.enabled,
  lead_hours: settings.leadHours,
  include_location: settings.includeLocation,
  updated_at: new Date().toISOString(),
});
