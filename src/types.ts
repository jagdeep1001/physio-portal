export type Role = 'admin' | 'staff';
export type StaffStatus = 'pending' | 'active' | 'inactive';
export type SessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type SessionType = 'clinic' | 'home';
export type TherapyLevel = 'basic' | 'rehab' | 'advance';
export type AttendanceSlot = 'morning' | 'evening';
export type AttendanceStatus = 'present' | 'absent';
export type Gender = 'Female' | 'Male' | 'Other';
export type Salutation = '' | 'Mr' | 'Mrs' | 'Ms' | 'Miss' | 'Master' | 'Dr';

export interface Clinic {
  id: string;
  name: string;
  address: string;
  phone: string;
  active: boolean;
}

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  title: string;
  clinicId: string | null;
  status: StaffStatus;
}

export interface PatientReport {
  id: string;
  title: string;
  date: string;
  notes: string;
  /** R2 object key (patients/...) or legacy external URL */
  fileUrl?: string;
  fileName?: string;
}

export interface HomeSessionRecord {
  notes: string;
  amount: number | null;
}

export interface HomeVisitDetails {
  caregiverName: string;
  caregiverRelation: string;
  caregiverPhone: string;
  condition: string;
  homeVisitStartDate: string;
  dischargeDate: string;
  homeSessionLog: string[]; // ISO date strings of sessions marked done
  homeSessionNotes: Record<string, HomeSessionRecord>; // per-day notes + amount
}

export interface Patient {
  id: string;
  clinicId: string | null;
  salutation?: Salutation;
  primaryDoctorId?: string;
  createdByStaffId?: string;
  name: string;
  phone: string;
  dateOfBirth: string;
  age: string;
  ageMonths?: string;
  occupation?: string;
  gender: Gender;
  address: string;
  signs: string;
  symptoms: string;
  patientHistory: string;
  caseType: string;
  condition: string;
  diagnosis: string;
  referralSource: string;
  emergencyContact: string;
  notes: string;
  complications: string;
  surgeries: string;
  active: boolean;
  createdAt?: string;
  reports: PatientReport[];
  homeVisitDetails?: HomeVisitDetails;
}

export interface CombinedTherapyPart {
  problem: string;
  therapyType: string;
  fee: number;
  completed?: boolean;
  adhoc?: boolean;
}

export type CombinedTherapies = CombinedTherapyPart[];

export interface TherapySession {
  id: string;
  patientId: string;
  clinicId: string | null;
  scheduledAt: string;
  createdAt?: string;
  therapyType: string;
  sessionType: SessionType;
  therapyLevel: TherapyLevel;
  assignedStaffId: string;
  status: SessionStatus;
  completedAt: string | null;
  notes: string;
  treatmentNotes: string;
  amountCollected: number | null;
  paymentTracked?: boolean;
  problem?: string;
  combinedTherapies?: CombinedTherapies;
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank transfer' | 'Other';

export interface PaymentAllocation {
  sessionId: string;
  amount: number;
  priority?: boolean;
}

export interface PaymentRecord {
  id: string;
  patientId: string;
  clinicId: string | null;
  paidAt: string;
  amount: number;
  method: PaymentMethod;
  notes: string;
  allocations: PaymentAllocation[];
  createdAt: string;
}

export type ExpenseCategory = 'Rent' | 'Electricity' | 'Cleaning' | 'Salaries' | 'Maintenance' | 'Other';
export type ExpenseRecurrence = 'one-time' | 'monthly' | 'annual';

export interface ClinicExpense {
  id: string;
  clinicId: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  recurrence: ExpenseRecurrence;
  notes: string;
}

export type EquipmentCondition = 'Good' | 'Fair' | 'Needs service' | 'Retired';
export type EquipmentCategory = 'Machine' | 'Hand tool' | 'Consumable' | 'Furniture' | 'Other';

export interface Equipment {
  id: string;
  clinicId: string;
  name: string;
  category: EquipmentCategory;
  purchaseDate: string;
  purchaseCost: number | null;
  quantity: number;
  unitPrice: number | null;
  minimumQuantity: number;
  details: string;
  condition: EquipmentCondition;
  serialNumber: string;
  notes: string;
}

export interface ReminderSettings {
  clinicId: string | null;
  enabled: boolean;
  leadHours: number;
  includeLocation: boolean;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  clinicId: string | null;
  date: string;
  slot: AttendanceSlot;
  status: AttendanceStatus;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface SignupForm {
  name: string;
  email: string;
  password: string;
  phone: string;
  title: string;
  clinicId: string;
}

export interface AppData {
  clinics: Clinic[];
  profiles: Profile[];
  patients: Patient[];
  therapySessions: TherapySession[];
  payments: PaymentRecord[];
  expenses: ClinicExpense[];
  equipment: Equipment[];
  reminderSettings: ReminderSettings[];
  staffAttendance: StaffAttendanceRecord[];
}
