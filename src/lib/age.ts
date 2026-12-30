import type { Patient } from '../types';

export function ageFromDateOfBirth(dateOfBirth: string, today = new Date()) {
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  if (!dateOfBirth || Number.isNaN(birth.getTime()) || birth > today) {
    return { years: '', months: '' };
  }
  let totalMonths = (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth();
  if (today.getDate() < birth.getDate()) totalMonths -= 1;
  return { years: String(Math.floor(totalMonths / 12)), months: String(totalMonths % 12) };
}

export function formatPatientAge(patient: Pick<Patient, 'dateOfBirth' | 'age' | 'ageMonths'>) {
  const { years, months } = patient.dateOfBirth
    ? ageFromDateOfBirth(patient.dateOfBirth)
    : { years: patient.age?.trim() ?? '', months: patient.ageMonths?.trim() ?? '' };
  if (!years && !months) return '';
  const parts: string[] = [];
  if (years && (Number(years) > 0 || !months || Number(months) === 0)) parts.push(`${years} yrs`);
  if (months && (Number(months) > 0 || !years)) parts.push(`${months} mo`);
  return parts.join(' ');
}
