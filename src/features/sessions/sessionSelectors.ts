import { todayStr } from '../../lib/displayDate';
import { comparePatientsByLatestSession, latestSessionAddedByPatient } from '../../lib/sessionOrdering';
import type { AppData, TherapySession } from '../../types';

export function selectPatientGroups({ data, filteredSessions }: {
  data: Pick<AppData, "clinics" | "patients" | "therapySessions" | "payments">;
  filteredSessions: TherapySession[];
}) {
  const map = new Map<string, TherapySession[]>();
  const latestSession = latestSessionAddedByPatient(data.therapySessions.filter((s) => s.sessionType === 'clinic'));
  filteredSessions.forEach((s) => {
    if (!map.has(s.patientId)) map.set(s.patientId, []);
    map.get(s.patientId)!.push(s);
  });
  return Array.from(map.entries())
    .map(([patientId, sessions]) => {
      const patient = data.patients.find((p) => p.id === patientId);
      const sorted = [...sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
      return {
        patient,
        patientId,
        sessions: sorted,
        total: sessions.length,
        scheduled: sessions.filter((s) => s.status === 'scheduled').length,
        completed: sessions.filter((s) => s.status === 'completed').length,
        cancelled: sessions.filter((s) => s.status === 'cancelled' || s.status === 'no_show').length,
        revenue: data.payments.filter((p) => p.patientId === patientId)
          .reduce((sum, p) => sum + p.amount, 0),
        next: sorted.find((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr),
      };
    })
    .sort((a, b) => comparePatientsByLatestSession(
      { patientId: a.patientId, name: a.patient?.name ?? '' },
      { patientId: b.patientId, name: b.patient?.name ?? '' },
      latestSession,
    ));
}
