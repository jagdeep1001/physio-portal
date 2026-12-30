import type { TherapySession } from '../types';

// Ranks sessions with no recorded added date below every dated one, even if booked far ahead.
const UNDATED_OFFSET = 1e14;

function sessionAddedTime(session: TherapySession): number {
  const created = session.createdAt ? Date.parse(session.createdAt) : NaN;
  return Number.isFinite(created) ? created : Date.parse(session.scheduledAt) - UNDATED_OFFSET;
}

/** Latest added first; sessions added together stay in schedule order. */
export function compareSessionsByLatestAdded(a: TherapySession, b: TherapySession): number {
  return (sessionAddedTime(b) || 0) - (sessionAddedTime(a) || 0) || a.scheduledAt.localeCompare(b.scheduledAt);
}

export function latestSessionAddedByPatient(sessions: TherapySession[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const session of sessions) {
    const timestamp = sessionAddedTime(session);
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
