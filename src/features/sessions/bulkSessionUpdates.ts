import { buildLocalDateTime, formatLocalDateTimeFromDate, isHomeVisitSlot, nowWallClockTimestamp, parseScheduledAt, sessionDateKey, sessionTimeKey } from '../../lib/datetime';
import { sessionLocationFields } from '../../lib/sessionLocations';
import type { Clinic, SessionStatus, TherapySession } from '../../types';
import type { BulkEditForm } from './types';

export const emptyBulkEditForm = (): BulkEditForm => ({
  location: '',
  status: '',
  shiftDays: '',
  newTime: '',
  therapyType: '',
  therapyLevel: '',
  amountCollected: '',
  treatmentNotes: '',
  notes: '',
});

export function buildBulkSessionUpdates(session: TherapySession, form: BulkEditForm, clinics: Clinic[]): Partial<TherapySession> {
  const updates: Partial<TherapySession> = {};
  if (form.status) {
    updates.status = form.status;
    updates.completedAt = form.status === 'completed' ? session.completedAt ?? nowWallClockTimestamp() : null;
  }
  let scheduledAt = session.scheduledAt;

  if (form.shiftDays !== '' && form.shiftDays !== '0') {
    const d = parseScheduledAt(scheduledAt);
    d.setDate(d.getDate() + parseInt(form.shiftDays, 10));
    scheduledAt = formatLocalDateTimeFromDate(d, sessionTimeKey(scheduledAt));
  }
  if (form.newTime) {
    scheduledAt = buildLocalDateTime(sessionDateKey(scheduledAt), form.newTime);
  }
  if ((form.shiftDays !== '' && form.shiftDays !== '0') || form.newTime) {
    updates.scheduledAt = scheduledAt;
  }
  if (form.location) {
    Object.assign(updates, sessionLocationFields(form.location, clinics, session.clinicId));
    if (updates.sessionType === 'home' && !isHomeVisitSlot(sessionTimeKey(scheduledAt))) {
      throw new Error('Home visits need a 30-minute time slot between 9:00 AM and 10:00 PM. Choose a valid Set time slot before applying.');
    }
  }
  if (form.therapyType.trim()) updates.therapyType = form.therapyType.trim();
  if (form.therapyLevel) updates.therapyLevel = form.therapyLevel;
  if (form.amountCollected !== '') updates.amountCollected = parseFloat(form.amountCollected);
  // Missed sessions carry no fee, matching single-session status changes.
  if (form.status === 'cancelled' || form.status === 'no_show') updates.amountCollected = null;
  if (form.treatmentNotes !== '') updates.treatmentNotes = form.treatmentNotes;
  if (form.notes !== '') updates.notes = form.notes;
  return updates;
}

export function editSessionTitle(status: SessionStatus) {
  if (status === 'completed') return 'Edit completed session';
  if (status === 'cancelled') return 'Edit cancelled session';
  if (status === 'no_show') return 'Edit no-show session';
  return 'Edit scheduled session';
}
