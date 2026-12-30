import type { Patient, Salutation } from '../types';

export const SALUTATION_PATTERN = /^(mr|mrs|ms|miss|master|dr)\.?\s+/i;

export function splitSalutation(rawName: string, storedSalutation?: Salutation | null) {
  const cleanName = (rawName ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (storedSalutation !== undefined && storedSalutation !== null) {
    return { salutation: storedSalutation, name: cleanName.replace(SALUTATION_PATTERN, '').trim() };
  }
  const match = cleanName.match(SALUTATION_PATTERN);
  if (!match) return { salutation: '' as Salutation, name: cleanName };
  const raw = match[1].toLowerCase();
  const salutation: Salutation = raw === 'mr' ? 'Mr' : raw === 'mrs' ? 'Mrs' : raw === 'ms' ? 'Ms'
    : raw === 'miss' ? 'Miss' : raw === 'master' ? 'Master' : 'Dr';
  return { salutation, name: cleanName.replace(SALUTATION_PATTERN, '').trim() };
}

export function normalizePatientName(name: string): string {
  return splitSalutation(name).name.replace(/\s+/g, ' ').toLowerCase();
}

export function normalizePatientPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 14 && digits.startsWith('0091')) return digits.slice(4);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}

export type PatientDuplicateMatch = {
  patient: Patient;
  nameMatches: boolean;
  phoneMatches: boolean;
};

export function findPatientDuplicates(
  patients: readonly Patient[],
  draft: Pick<Patient, 'name' | 'phone' | 'clinicId'>,
): PatientDuplicateMatch[] {
  const name = normalizePatientName(draft.name);
  const phone = normalizePatientPhone(draft.phone);
  return patients.flatMap((patient) => {
    if (patient.clinicId !== draft.clinicId) return [];
    const nameMatches = Boolean(name) && normalizePatientName(patient.name) === name;
    const phoneMatches = Boolean(phone) && normalizePatientPhone(patient.phone) === phone;
    return nameMatches || phoneMatches ? [{ patient, nameMatches, phoneMatches }] : [];
  });
}
