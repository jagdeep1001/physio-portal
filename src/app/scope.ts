import type { AppData, Profile } from '../types';

export function visibleClinics(data: AppData, user: Profile | null): string[] {
  if (!user) return [];
  if (user.role === 'admin') return data.clinics.map((clinic) => clinic.id);
  return user.clinicId ? [user.clinicId] : [];
}

export function scopePortalData(data: AppData, user: Profile | null, clinicIds = visibleClinics(data, user)): AppData {
  return {
    clinics: data.clinics.filter((clinic) => clinicIds.includes(clinic.id)),
    profiles: user?.role === 'admin'
      ? data.profiles
      : data.profiles.filter((profile) => !profile.clinicId || clinicIds.includes(profile.clinicId)),
    patients: data.patients.filter((patient) => patient.clinicId === null || clinicIds.includes(patient.clinicId)),
    therapySessions: data.therapySessions.filter((session) => session.clinicId === null || clinicIds.includes(session.clinicId)),
    payments: data.payments,
    expenses: data.expenses,
    equipment: data.equipment,
    reminderSettings: data.reminderSettings,
    staffAttendance: data.staffAttendance ?? [],
  };
}

export function defaultClinic(data: AppData, user: Profile | null) {
  return user?.role === 'staff' && user.clinicId
    ? user.clinicId
    : data.clinics.find((clinic) => clinic.active)?.id ?? data.clinics[0]?.id ?? '';
}
