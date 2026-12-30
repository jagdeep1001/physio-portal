import { nowWallClockTimestamp, sessionDateKey } from './datetime';
import type { PaymentAllocation, PaymentMethod, PaymentRecord, TherapySession } from '../types';

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'];

export type PaymentStatus = 'paid' | 'partial' | 'due' | 'credit' | 'no_charge';

export function normalizeMoney(amount: number | null | undefined): number {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 0;
  return Math.round(amount);
}

export type CompletionPayment =
  | { mode: 'none' }
  | { mode: 'full' }
  | { mode: 'amount'; amount: number };

// The payment is always optional. Blank means the session fee was received in full.
export function completionPayment(receivePayment: boolean, value: string, fee: number | null): CompletionPayment {
  if (!receivePayment) return { mode: 'none' };
  if (value.trim() === '') return { mode: 'full' };
  if (fee === null || !Number.isFinite(fee) || fee < 0) {
    throw new Error('Enter the session fee before recording a payment.');
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > fee) {
    throw new Error('Enter an amount received between zero and the session fee.');
  }
  const received = normalizeMoney(amount);
  return received > 0 ? { mode: 'amount', amount: received } : { mode: 'none' };
}

export function sessionFee(session: TherapySession): number {
  return normalizeMoney(session.amountCollected);
}

export function paidForSession(sessionId: string, payments: PaymentRecord[]): number {
  return payments.reduce((sum, payment) => (
    sum + payment.allocations
      .filter((allocation) => allocation.sessionId === sessionId)
      .reduce((inner, allocation) => inner + normalizeMoney(allocation.amount), 0)
  ), 0);
}

export function allocatedTotal(payment: PaymentRecord): number {
  return payment.allocations.reduce((sum, allocation) => sum + normalizeMoney(allocation.amount), 0);
}

export function patientCredit(patientId: string, payments: PaymentRecord[]): number {
  const credit = payments
    .filter((payment) => payment.patientId === patientId)
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount) - allocatedTotal(payment), 0);
  return Math.max(0, credit);
}

export function sessionBalance(session: TherapySession, payments: PaymentRecord[]): number {
  return Math.max(0, sessionFee(session) - paidForSession(session.id, payments));
}

export function sessionPaymentStatus(session: TherapySession, payments: PaymentRecord[]): PaymentStatus {
  const fee = sessionFee(session);
  if (fee <= 0) return 'no_charge';
  if (session.status !== 'completed') return 'credit';
  const paid = paidForSession(session.id, payments);
  if (paid >= fee) return 'paid';
  if (paid > 0) return 'partial';
  return 'due';
}

export function patientDue(patientId: string, sessions: TherapySession[], payments: PaymentRecord[]): number {
  return sessions
    .filter((session) => session.patientId === patientId && session.status === 'completed')
    .reduce((sum, session) => sum + sessionBalance(session, payments), 0);
}

export function paymentStatusLabel(session: TherapySession, payments: PaymentRecord[]): string {
  const fee = sessionFee(session);
  const paid = paidForSession(session.id, payments);
  const balance = Math.max(0, fee - paid);
  if (fee <= 0) return 'No charge';
  if (paid >= fee) return 'Paid';
  if (paid > 0) return `Partial ${paid}/${fee}`;
  return session.status === 'completed' ? `Due ${balance}` : `Fee ${fee}`;
}

export function allocatePatientCredit(
  patientId: string,
  sessions: TherapySession[],
  payments: PaymentRecord[],
): PaymentRecord[] {
  const orderedSessions = sessions
    .filter((session) => session.patientId === patientId && session.status === 'completed' && sessionFee(session) > 0)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  const nextPayments = payments.map((payment) => ({
    ...payment,
    amount: normalizeMoney(payment.amount),
    allocations: payment.patientId === patientId
      ? payment.allocations.filter((allocation) => allocation.priority)
        .map((allocation) => ({ ...allocation, amount: 0 }))
      : payment.allocations.map((allocation) => ({ ...allocation, amount: normalizeMoney(allocation.amount) })),
  }));

  const patientPayments = nextPayments
    .filter((payment) => payment.patientId === patientId)
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt));

  for (const payment of patientPayments) {
    let remaining = normalizeMoney(payment.amount);
    for (const allocation of payment.allocations) {
      const session = orderedSessions.find((item) => item.id === allocation.sessionId);
      if (!session || remaining <= 0) continue;
      const balance = Math.max(0, sessionFee(session) - paidForSession(session.id, nextPayments));
      allocation.amount = Math.min(balance, remaining);
      remaining -= allocation.amount;
    }
  }

  for (const payment of patientPayments) {
    // Legacy payments only ever cover their own session; spreading them would hide real dues.
    if (payment.id.startsWith('legacy-payment-')) continue;
    let remaining = normalizeMoney(payment.amount) - allocatedTotal(payment);
    if (remaining <= 0) continue;

    for (const session of orderedSessions) {
      const alreadyPaid = paidForSession(session.id, nextPayments);
      const balance = Math.max(0, sessionFee(session) - alreadyPaid);
      if (balance <= 0) continue;
      const applied = normalizeMoney(Math.min(balance, remaining));
      payment.allocations = mergeAllocations(payment.allocations, { sessionId: session.id, amount: applied });
      remaining -= applied;
      if (remaining <= 0) break;
    }
  }

  return nextPayments;
}

export function mergeAllocations(
  allocations: PaymentAllocation[],
  next: PaymentAllocation,
): PaymentAllocation[] {
  const existing = allocations.find((allocation) => allocation.sessionId === next.sessionId);
  if (!existing) return [...allocations, next];
  return allocations.map((allocation) =>
    allocation.sessionId === next.sessionId
      ? { ...allocation, amount: normalizeMoney(allocation.amount + next.amount) }
      : allocation
  );
}

export function buildLegacyPayments(sessions: TherapySession[]): PaymentRecord[] {
  return sessions
    .filter((session) => !session.paymentTracked && !session.combinedTherapies && session.problem === undefined && session.status === 'completed' && session.amountCollected !== null && session.amountCollected > 0)
    .map((session) => ({
      id: `legacy-payment-${session.id}`,
      patientId: session.patientId,
      clinicId: session.clinicId,
      paidAt: session.completedAt ?? session.scheduledAt,
      method: 'Cash' as PaymentMethod,
      notes: 'Legacy session payment',
      amount: sessionFee(session),
      // Pinned: legacy payments are synthesized in memory and never saved, so they must not
      // be reallocated to other sessions (that would mask real dues until the next reload).
      allocations: [{ sessionId: session.id, amount: sessionFee(session), priority: true }],
      createdAt: session.completedAt ?? session.scheduledAt,
    }));
}

export function withLegacyPayments(
  sessions: TherapySession[],
  payments: PaymentRecord[],
): PaymentRecord[] {
  const allocatedSessionIds = new Set(
    payments.flatMap((payment) => payment.allocations.map((allocation) => allocation.sessionId))
  );
  return [
    ...payments,
    ...buildLegacyPayments(sessions).filter((payment) => !allocatedSessionIds.has(payment.allocations[0]?.sessionId ?? '')),
  ];
}

export function paymentDateLabel(value: string): string {
  return sessionDateKey(value);
}

// Records payments so each newly completed session's fee counts as received, after any
// credit the patient already holds. The payment stays with that session ahead of older balances.
export function settleSessionPayments(
  sessionIds: Iterable<string>,
  sessions: TherapySession[],
  payments: PaymentRecord[],
  makeId: () => string,
  now: string = nowWallClockTimestamp(),
): PaymentRecord[] {
  const ids = new Set(sessionIds);
  const targets = sessions
    .filter((session) => ids.has(session.id) && session.status === 'completed' && sessionFee(session) > 0)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  let next = payments;
  for (const session of targets) {
    next = allocatePatientCredit(session.patientId, sessions, next);
    const due = sessionBalance(session, next);
    if (due <= 0) continue;
    next = allocatePatientCredit(session.patientId, sessions, [...next, {
      id: makeId(),
      patientId: session.patientId,
      clinicId: session.clinicId,
      paidAt: now,
      amount: due,
      method: 'Cash',
      notes: 'Payment received at completion',
      allocations: [{ sessionId: session.id, amount: 0, priority: true }],
      createdAt: now,
    }]);
  }
  return next;
}
