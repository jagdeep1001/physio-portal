import { combinedTherapyTotal, combinedTherapyType } from '../../lib/combinedSessions';
import { withLocalTime } from '../../lib/datetime';
import { inferredTherapyLevel } from '../../lib/therapy';
import type { CombinedTherapies, Patient, TherapySession } from '../../types';
import type { HomeScheduleEntry, HomeScheduleMode } from './types';

export function buildScheduledSessions({ patientId, sessionType, assignedStaffId, notes, selectedPatient, amountPerSession, previewDates, scheduleMode, entries, combinedTherapies, therapyType }: Pick<TherapySession, 'patientId' | 'sessionType' | 'assignedStaffId' | 'notes'> & {
  selectedPatient: Patient;
  amountPerSession: string;
  previewDates: string[];
  scheduleMode: HomeScheduleMode;
  entries: HomeScheduleEntry[];
  combinedTherapies: CombinedTherapies | undefined;
  therapyType: string;
}) {
  const clinicId = selectedPatient.clinicId;

  const amount = amountPerSession ? parseFloat(amountPerSession) : null;

  const base = { patientId, clinicId, sessionType, assignedStaffId, notes, status: 'scheduled' as const, completedAt: null, treatmentNotes: '', amountCollected: amount };

  const drafts = previewDates.flatMap((scheduledAt): Omit<TherapySession, 'id'>[] => {
    if (scheduleMode === 'different') {
      return entries.map((entry) => ({
        ...base, scheduledAt: withLocalTime(scheduledAt, entry.time), problem: entry.problem.trim(),
        therapyType: entry.therapyType.trim(), therapyLevel: inferredTherapyLevel(entry.therapyType),
        amountCollected: Number(entry.fee),
      }));
    }
    const selectedTherapy = combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType.trim();
    return [{
      ...base, scheduledAt, therapyType: selectedTherapy, therapyLevel: inferredTherapyLevel(selectedTherapy),
      ...(combinedTherapies ? { combinedTherapies, amountCollected: combinedTherapyTotal(combinedTherapies) } : {})
    }];
  });
  return { drafts };
}
