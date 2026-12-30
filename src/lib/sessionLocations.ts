import { isHomeVisitSlot, sessionTimeKey } from './datetime';
import type { Clinic, TherapySession } from '../types';

type SessionLocation = Pick<TherapySession, 'sessionType' | 'clinicId'>;

export function sessionLocationValue(session: SessionLocation): string {
  return session.sessionType === 'home' ? 'home' : session.clinicId ?? '';
}

export function sessionLocationFields(
  location: string,
  clinics: Clinic[],
  homeClinicId: string | null,
  existingClinicId?: string | null,
): SessionLocation {
  // Home visits retain their clinic association for access control and reporting.
  if (location === 'home') return { sessionType: 'home', clinicId: homeClinicId };
  const clinic = clinics.find((item) => item.id === location);
  if (!clinic || (!clinic.active && clinic.id !== existingClinicId)) {
    throw new Error('Select an active clinic or Home visit for each session.');
  }
  return { sessionType: 'clinic', clinicId: clinic.id };
}

export function applySessionLocations(
  sessions: Omit<TherapySession, 'id'>[],
  defaultLocation: string,
  overrides: Readonly<Record<string, string>>,
  clinics: Clinic[],
  homeClinicId: string | null,
): Omit<TherapySession, 'id'>[] {
  return sessions.map((session) => {
    const location = sessionLocationFields(overrides[session.scheduledAt] ?? defaultLocation, clinics, homeClinicId);
    if (location.sessionType === 'home' && !isHomeVisitSlot(sessionTimeKey(session.scheduledAt))) {
      throw new Error('Home visits need a 30-minute time slot between 9:00 AM and 10:00 PM. Adjust the session time or location.');
    }
    return { ...session, ...location };
  });
}
