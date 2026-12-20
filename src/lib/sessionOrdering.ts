import type { TherapySession } from '../types';

export function latestSessionAddedByPatient(sessions: TherapySession[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const session of sessions) {
    const created = session.createdAt ? Date.parse(session.createdAt) : NaN;
    const timestamp = Number.isFinite(created) ? created : Date.parse(session.scheduledAt);
    if (!Number.isFinite(timestamp)) continue;
    const previous = latest.get(session.patientId);
    if (previous === undefined || timestamp > previous) latest.set(session.patientId, timestamp);
  }
  return latest;
}

export function comparePatientsByLatestSession(
  a: { patientId: string; name: string },
  b: { patientId: string; name: string },
  latest: ReadonlyMap<string, number>,
): number {
  const aTime = latest.get(a.patientId);
  const bTime = latest.get(b.patientId);
  if (aTime === undefined && bTime !== undefined) return 1;
  if (bTime === undefined && aTime !== undefined) return -1;
  return (bTime ?? 0) - (aTime ?? 0) || a.name.localeCompare(b.name) || a.patientId.localeCompare(b.patientId);
}
