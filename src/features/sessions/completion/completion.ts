import { combinedTherapyTotal, completedTherapyTotal } from '../../../lib/combinedSessions';
import { nowWallClockTimestamp } from '../../../lib/datetime';
import { createId } from '../../../lib/ids';
import { type CompletionPayment, completionPayment } from '../../../lib/payments';
import { inferredTherapyLevel, splitTherapyTypes, THERAPY_SEPARATOR } from '../../../lib/therapy';
import type { CombinedTherapies, TherapySession } from '../../../types';

export type ExtraTherapy = { id: string; therapyType: string; fee: string };

export type CompletionFormData = {
  treatmentNotes: string;
  amountCollected: string;
  paymentReceived: string;
  receivePayment: boolean;
  therapyType: string;
  combinedTherapies?: CombinedTherapies;
  extras: ExtraTherapy[];
};

export const emptyCompletionForm = (): CompletionFormData => ({
  treatmentNotes: '',
  amountCollected: '',
  paymentReceived: '',
  receivePayment: true,
  therapyType: '',
  extras: [],
});

export const newExtraTherapy = (): ExtraTherapy => ({ id: createId('extra'), therapyType: '', fee: '' });

export function extraTherapyFee(extra: ExtraTherapy) {
  const fee = Number(extra.fee);
  return extra.fee.trim() !== '' && Number.isFinite(fee) && fee >= 0 ? Math.round(fee) : null;
}

export function completionTotalFee(form: CompletionFormData): number | null {
  const extras = form.extras.map(extraTherapyFee);
  if (extras.some((fee) => fee === null)) return null;
  const extraTotal = extras.reduce<number>((sum, fee) => sum + (fee ?? 0), 0);
  if (form.combinedTherapies) return completedTherapyTotal(form.combinedTherapies) + extraTotal;
  if (form.amountCollected === '' && form.extras.length === 0) return null;
  const base = form.amountCollected === '' ? 0 : Number(form.amountCollected);
  return Number.isFinite(base) ? base + extraTotal : null;
}

export function prepareCompletion(form: CompletionFormData): { updates: Partial<TherapySession>; payment: CompletionPayment } {
  if (form.extras.some((extra) => !splitTherapyTypes(extra.therapyType).length || extraTherapyFee(extra) === null)) {
    throw new Error('Select a therapy and enter a fee (whole rupees, zero or more) for each additional therapy.');
  }
  const extras = form.extras.map((extra) => ({ therapyType: extra.therapyType.trim(), fee: extraTherapyFee(extra) as number }));
  const updates: Partial<TherapySession> = {
    status: 'completed',
    completedAt: nowWallClockTimestamp(),
    treatmentNotes: form.treatmentNotes,
  };
  if (form.combinedTherapies) {
    const used = new Set(form.combinedTherapies.map((part) => part.problem.replace(/\s+/g, ' ').toLowerCase()));
    const additional = extras.map((extra) => {
      let n = 1;
      while (used.has(`additional therapy ${n}`)) n += 1;
      used.add(`additional therapy ${n}`);
      return { problem: `Additional therapy ${n}`, therapyType: extra.therapyType, fee: extra.fee, completed: true, adhoc: true };
    });
    updates.combinedTherapies = [...form.combinedTherapies, ...additional];
  } else {
    const therapyType = Array.from(new Set([
      ...splitTherapyTypes(form.therapyType.trim()),
      ...extras.flatMap((extra) => splitTherapyTypes(extra.therapyType)),
    ])).join(THERAPY_SEPARATOR);
    updates.therapyType = therapyType;
    if (extras.length > 0) updates.therapyLevel = inferredTherapyLevel(therapyType);
    const total = completionTotalFee(form);
    updates.amountCollected = total;
  }
  const total = completionTotalFee(form);
  return { updates, payment: completionPayment(form.receivePayment, form.paymentReceived, total) };
}

export function amountInputValue(amount: number | null | undefined) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '';
  return String(Math.round(amount));
}

export const HOME_VISIT_THERAPY_PLACEHOLDER = 'Home Visit';

export function therapyTypeForCompletion(session: TherapySession, previous?: TherapySession) {
  const therapyType = session.sessionType === 'home' && session.therapyType === HOME_VISIT_THERAPY_PLACEHOLDER
    ? previous?.therapyType
    : session.therapyType;

  return therapyType === HOME_VISIT_THERAPY_PLACEHOLDER ? '' : therapyType || '';
}

export function completionFormFromSession(session: TherapySession, sessions: TherapySession[]): CompletionFormData {
  const previous = sessions
    .filter((s) =>
      s.id !== session.id &&
      s.patientId === session.patientId &&
      s.status === 'completed' &&
      s.therapyType !== HOME_VISIT_THERAPY_PLACEHOLDER
    )
    .sort((a, b) => {
      const aTime = a.completedAt ?? a.scheduledAt;
      const bTime = b.completedAt ?? b.scheduledAt;
      return bTime.localeCompare(aTime);
    })[0];

  return {
    therapyType: therapyTypeForCompletion(session, previous),
    treatmentNotes: session.treatmentNotes || '',
    amountCollected: session.combinedTherapies
      ? String(combinedTherapyTotal(session.combinedTherapies))
      : session.amountCollected != null
        ? amountInputValue(session.amountCollected)
        : amountInputValue(previous?.amountCollected),
    paymentReceived: '',
    receivePayment: true,
    combinedTherapies: session.combinedTherapies?.map((part) => ({ ...part, completed: true })),
    extras: [],
  };
}
