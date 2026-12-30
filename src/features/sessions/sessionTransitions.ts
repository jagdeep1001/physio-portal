import { nowWallClockTimestamp } from '../../lib/datetime';
import { createDbId } from '../../lib/ids';
import { type CompletionPayment, allocatePatientCredit, normalizeMoney, settleSessionPayments } from '../../lib/payments';
import type { PaymentRecord, TherapySession } from '../../types';
import type { HomeVisitSync } from '../patients/types';

export const reallocatePatients = (patientIds: string[], sessions: TherapySession[], payments: PaymentRecord[]) => {
  const uniqueIds = Array.from(new Set(patientIds.filter(Boolean)));
  return uniqueIds.reduce(
    (nextPayments, patientId) => allocatePatientCredit(patientId, sessions, nextPayments),
    payments
  );
};

export const paymentsAfterCompletion = (
  sessions: TherapySession[],
  payments: PaymentRecord[],
  completedSession: TherapySession,
  payment: CompletionPayment,
): PaymentRecord[] => {
  if (payment.mode === 'full') return settleSessionPayments([completedSession.id], sessions, payments, createDbId);
  const now = nowWallClockTimestamp();
  const created: PaymentRecord[] = payment.mode === 'amount'
    ? [{
      id: createDbId(),
      patientId: completedSession.patientId,
      clinicId: completedSession.clinicId,
      paidAt: now,
      amount: normalizeMoney(payment.amount),
      method: 'Cash',
      notes: 'Payment received at completion',
      allocations: [{ sessionId: completedSession.id, amount: 0, priority: true }],
      createdAt: now,
    }]
    : [];
  return allocatePatientCredit(completedSession.patientId, sessions, [...payments, ...created]);
};

export const applyHomeVisitSync = (
  sessions: TherapySession[],
  payments: PaymentRecord[],
  patientId: string,
  sync: HomeVisitSync,
  newSessionId: string,
): { sessions: TherapySession[]; payments: PaymentRecord[]; sync: HomeVisitSync } => {
  if (sync.action === 'create') {
    const created = { ...sync.session, id: newSessionId, createdAt: new Date().toISOString(), paymentTracked: true } as TherapySession;
    const nextSessions = [...sessions, created];
    return {
      sessions: nextSessions,
      payments: created.status === 'completed'
        ? paymentsAfterCompletion(nextSessions, payments, created, { mode: 'full' })
        : reallocatePatients([patientId], nextSessions, payments),
      sync: { action: 'create', session: { ...sync.session, paymentTracked: true } },
    };
  }
  if (sync.action === 'update') {
    const existing = sessions.find((s) => s.id === sync.sessionId);
    if (!existing) return { sessions, payments, sync };
    const newlyCompleted = existing.status !== 'completed' && sync.updates.status === 'completed';
    const updates = newlyCompleted ? { ...sync.updates, paymentTracked: true } : sync.updates;
    const updated = { ...existing, ...updates } as TherapySession;
    const nextSessions = sessions.map((s) => (s.id === existing.id ? updated : s));
    return {
      sessions: nextSessions,
      payments: newlyCompleted
        ? paymentsAfterCompletion(nextSessions, payments, updated, { mode: 'full' })
        : reallocatePatients([existing.patientId], nextSessions, payments),
      sync: { ...sync, updates },
    };
  }
  return { sessions, payments, sync };
};
