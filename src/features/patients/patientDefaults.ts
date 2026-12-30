import type { HomeVisitDetails, Salutation } from '../../types';
import type { PatientDraft } from './types';

export const CASE_OPTIONS = [
  'Post-operative rehab',
  'Sports injury',
  'Neurological rehab',
  'Chronic pain',
  'Geriatric mobility',
  'Pediatric physiotherapy',
  'Posture correction',
  'Home care',
];

export const SALUTATION_OPTIONS: Salutation[] = ['', 'Mr', 'Mrs', 'Ms', 'Master', 'Dr'];

export const REFERRAL_SOURCE_OPTIONS = ['Dr. Naveen Sahu', 'Dr. G.S. Goyal', 'Dr. Saheb Jangra'];

export const CUSTOM_REFERRAL_SOURCE = '__custom_referral__';

export const emptyHomeVisitDetails = (): HomeVisitDetails => ({
  caregiverName: '',
  caregiverRelation: '',
  caregiverPhone: '',
  condition: '',
  homeVisitStartDate: '',
  dischargeDate: '',
  homeSessionLog: [],
  homeSessionNotes: {},
});

export const emptyPatient = (clinicId: string | null): PatientDraft => ({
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
