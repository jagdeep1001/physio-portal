import { splitSalutation } from '../../lib/patientDuplicates';
import type { HomeVisitDetails, Patient, Profile, TherapySession } from '../../types';
import type { PatientDraft } from './types';

export function patientDisplayName(patient: Pick<Patient, 'name'> & Partial<Pick<Patient, 'salutation'>>) {
  const split = splitSalutation(patient.name, patient.salutation);
  return [split.salutation, split.name].filter(Boolean).join('. ') || patient.name;
}

export function patientCaseCondition(patient: Pick<Patient, 'caseType' | 'condition'> | Pick<PatientDraft, 'caseType' | 'condition'>) {
  const caseType = patient.caseType?.trim() ?? '';
  const condition = patient.condition?.trim() ?? '';
  if (caseType && condition && caseType !== condition) return `${caseType} / ${condition}`;
  return caseType || condition;
}

export function profileDisplayName(profiles: Profile[], id: string | undefined | null) {
  if (!id) return '';
  return profiles.find((profile) => profile.id === id)?.name ?? '';
}

export function patientDoctorName(patient: Patient | undefined | null, profiles: Profile[]) {
  return profileDisplayName(profiles, patient?.primaryDoctorId);
}

export function sessionDoctorName(session: TherapySession | undefined | null, patient: Patient | undefined | null, profiles: Profile[]) {
  return profileDisplayName(profiles, session?.assignedStaffId) || patientDoctorName(patient, profiles);
}

export function isHomeOnlyPatient(p: { clinicId: string | null; homeVisitDetails?: HomeVisitDetails }) {
  return p.clinicId === null || Boolean(p.homeVisitDetails);
}

export function patientCaseSummary(patient: Patient | PatientDraft) {
  return patientCaseCondition(patient) || patient.diagnosis || 'Case / condition not set';
}
