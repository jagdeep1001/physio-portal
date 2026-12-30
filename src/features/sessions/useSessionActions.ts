import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { toTherapySessionRow } from '../../data/persistence/rows';
import { combinedSessionUpdates } from '../../lib/combinedSessions';
import { nowWallClockTimestamp, toDbScheduledAt } from '../../lib/datetime';
import { formatDateTime } from '../../lib/formatting';
import { createDbId, createId } from '../../lib/ids';
import { type CompletionPayment, settleSessionPayments } from '../../lib/payments';
import type { AppData, PaymentRecord, SessionStatus, TherapySession } from '../../types';
import { paymentsAfterCompletion, reallocatePatients } from './sessionTransitions';
import type { CompletionResult } from './types';

export function useSessionActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist, data, savePatientPayments }: {
  repository: RemotePortal['sessions'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
  data: AppData;
  savePatientPayments: (patientId: string, payments: PaymentRecord[]) => Promise<void>;
}) {
  const addSession = async (session: Omit<TherapySession, 'id'>) => {
    if (repository) {
      try {
        const insert = await repository.insert(toTherapySessionRow(session));
        if (insert.error) throw insert.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      therapySessions: [...draftData.therapySessions, { ...session, createdAt: new Date().toISOString(), id: createId('session') }],
    }));
  };

  const addSessions = async (sessions: Omit<TherapySession, 'id'>[]): Promise<boolean> => {
    if (sessions.length === 0) return false;
    if (repository) {
      try {
        const insert = await repository.insert(sessions.map(toTherapySessionRow));
        if (insert.error) throw insert.error;
      } catch (error) {
        reportRemoteError(error);
        return false;
      }
      try {
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) {
        reportRemoteError(new Error(`Visits were saved, but refreshing failed: ${error instanceof Error ? error.message : String(error)}`));
      }
      return true;
    }
    const createdAt = new Date().toISOString();
    persist((draftData) => ({
      ...draftData,
      therapySessions: [...draftData.therapySessions, ...sessions.map((session) => ({ ...session, createdAt, id: createId('session') }))],
    }));
    return true;
  };

  const updateSession = async (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => {
    const existingSession = data.therapySessions.find((s) => s.id === sessionId);
    if (existingSession) {
      try {
        updates = combinedSessionUpdates(existingSession, updates);
      } catch (error) { reportRemoteError(error); return; }
    }
    // A session newly marked completed counts its fee as received unless the user opted out.
    const newlyCompleted = Boolean(existingSession && existingSession.status !== 'completed' && updates.status === 'completed');
    if (newlyCompleted) updates = { ...updates, paymentTracked: true };
    const paymentsFor = (sessions: TherapySession[], payments: PaymentRecord[], existing: TherapySession) =>
      newlyCompleted
        ? paymentsAfterCompletion(sessions, payments, { ...existing, ...updates } as TherapySession, payment ?? { mode: 'none' })
        : reallocatePatients([existing.patientId], sessions, payments);
    const shouldReallocate = 'status' in updates || 'amountCollected' in updates;
    if (repository) {
      try {
        const row: Record<string, unknown> = {};
        if ('status' in updates) row.status = updates.status;
        if ('completedAt' in updates) row.completed_at = updates.completedAt;
        if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
        if ('treatmentNotes' in updates) row.treatment_notes = updates.treatmentNotes;
        if ('therapyType' in updates) row.therapy_type = updates.therapyType;
        if ('sessionType' in updates) row.session_type = updates.sessionType;
        if ('clinicId' in updates) row.clinic_id = updates.clinicId;
        if ('therapyLevel' in updates) row.therapy_level = updates.therapyLevel;
        if ('scheduledAt' in updates) row.scheduled_at = toDbScheduledAt(updates.scheduledAt!);
        if ('notes' in updates) row.notes = updates.notes;
        if ('problem' in updates) row.problem = updates.problem;
        if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
        if (newlyCompleted) row.payment_tracked = true;
        const update = await repository.update(row, sessionId);
        if (update.error) throw update.error;
        if (existingSession && shouldReallocate) {
          const nextSessions = data.therapySessions.map((s) =>
            s.id === sessionId ? { ...s, ...updates } : s
          );
          const nextPayments = paymentsFor(nextSessions, data.payments, existingSession);
          await savePatientPayments(existingSession.patientId, nextPayments);
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const draftExisting = draftData.therapySessions.find((s) => s.id === sessionId);
      const therapySessions = draftData.therapySessions.map((s) =>
        s.id === sessionId ? { ...s, ...updates } : s
      );
      return {
        ...draftData,
        therapySessions,
        payments: draftExisting && shouldReallocate
          ? paymentsFor(therapySessions, draftData.payments, draftExisting)
          : draftData.payments,
      };
    });
  };

  const completeSession = async (
    sessionId: string,
    updates: Partial<TherapySession>,
    payment: CompletionPayment,
  ): Promise<CompletionResult> => {
    const session = data.therapySessions.find((s) => s.id === sessionId);
    if (!session) return { saved: false, message: 'Session not found. Refresh the page and try again.' };
    try {
      updates = { ...combinedSessionUpdates(session, updates), paymentTracked: true };
    } catch (error) {
      return { saved: false, message: reportRemoteError(error) };
    }
    const completedSession = { ...session, ...updates } as TherapySession;
    const nextSessions = data.therapySessions.map((s) => (s.id === sessionId ? completedSession : s));
    const nextPayments = paymentsAfterCompletion(nextSessions, data.payments, completedSession, payment);

    if (repository) {
      try {
        const row: Record<string, unknown> = {};
        if ('status' in updates) row.status = updates.status;
        if ('completedAt' in updates) row.completed_at = updates.completedAt;
        if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
        if ('treatmentNotes' in updates) row.treatment_notes = updates.treatmentNotes;
        if ('therapyType' in updates) row.therapy_type = updates.therapyType;
        if ('therapyLevel' in updates) row.therapy_level = updates.therapyLevel;
        if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
        row.payment_tracked = true;
        const update = await repository.complete(row, sessionId);
        if (update.error) throw update.error;
        if (update.data.length !== 1) throw new Error('The session was not updated. Check your permissions and refresh the page.');
      } catch (error) {
        const message = reportRemoteError(error);
        return {
          saved: false, message: message.includes('payment_tracked')
            ? 'The database is missing payment tracking. Run supabase/add-session-payment-tracking.sql in Supabase, then try again.'
            : message
        };
      }
      let warning = '';
      try {
        await savePatientPayments(session.patientId, nextPayments);
      } catch (error) {
        const detail = reportRemoteError(error);
        warning = `Session was marked complete, but payment saving failed: ${detail}. Check payments before recording it again.`;
      }
      try {
        await refreshRemoteData();
      } catch (error) {
        const detail = reportRemoteError(error);
        warning = `${warning ? `${warning} ` : 'Session was marked complete, but '}Refresh failed: ${detail}. Reload the page.`;
      }
      setSystemNotice(warning);
      return { saved: true };
    }

    persist((draftData) => {
      const draftSessions = draftData.therapySessions.map((s) =>
        s.id === sessionId ? { ...s, ...updates } : s
      );
      return {
        ...draftData,
        therapySessions: draftSessions,
        payments: paymentsAfterCompletion(draftSessions, draftData.payments, { ...session, ...updates } as TherapySession, payment),
      };
    });
    return { saved: true };
  };

  const bulkUpdateSessions = async (
    items: { sessionId: string; updates: Partial<TherapySession> }[],
    receivePayment = true,
  ) => {
    if (items.length === 0) return;
    try {
      items = items.map((item) => {
        const session = data.therapySessions.find((s) => s.id === item.sessionId);
        if (!session) return item;
        const updates = combinedSessionUpdates(session, item.updates);
        // Sessions newly completed here count their fee as received unless the user opted out.
        return session.status !== 'completed' && updates.status === 'completed'
          ? { ...item, updates: { ...updates, paymentTracked: true } }
          : { ...item, updates };
      });
    } catch (error) { reportRemoteError(error); return; }
    const newlyCompletedIds = items.filter((item) => item.updates.paymentTracked === true).map((item) => item.sessionId);
    const paymentsFor = (sessions: TherapySession[], payments: PaymentRecord[], patientIds: string[]) => {
      const reallocated = reallocatePatients(patientIds, sessions, payments);
      return receivePayment && newlyCompletedIds.length > 0
        ? settleSessionPayments(newlyCompletedIds, sessions, reallocated, createDbId)
        : reallocated;
    };
    const itemMap = new Map(items.map((item) => [item.sessionId, item.updates]));
    const shouldReallocate = items.some((item) => 'status' in item.updates || 'amountCollected' in item.updates);
    const affectedPatientIds = data.therapySessions
      .filter((session) => itemMap.has(session.id))
      .map((session) => session.patientId);
    if (repository) {
      try {
        for (const { sessionId, updates } of items) {
          const row: Record<string, unknown> = {};
          if ('clinicId' in updates) row.clinic_id = updates.clinicId;
          if ('status' in updates) row.status = updates.status;
          if ('completedAt' in updates) row.completed_at = updates.completedAt;
          if ('amountCollected' in updates) row.amount_collected = updates.amountCollected;
          if ('treatmentNotes' in updates) row.treatment_notes = updates.treatmentNotes;
          if ('therapyType' in updates) row.therapy_type = updates.therapyType;
          if ('sessionType' in updates) row.session_type = updates.sessionType;
          if ('therapyLevel' in updates) row.therapy_level = updates.therapyLevel;
          if ('scheduledAt' in updates) row.scheduled_at = toDbScheduledAt(updates.scheduledAt!);
          if ('notes' in updates) row.notes = updates.notes;
          if ('problem' in updates) row.problem = updates.problem;
          if ('combinedTherapies' in updates) row.combined_therapies = updates.combinedTherapies;
          if (updates.paymentTracked) row.payment_tracked = true;
          const update = await repository.update(row, sessionId);
          if (update.error) throw update.error;
        }
        if (shouldReallocate && affectedPatientIds.length > 0) {
          const nextSessions = data.therapySessions.map((session) => {
            const updates = itemMap.get(session.id);
            return updates ? { ...session, ...updates } : session;
          });
          const nextPayments = paymentsFor(nextSessions, data.payments, affectedPatientIds);
          for (const patientId of Array.from(new Set(affectedPatientIds))) {
            await savePatientPayments(patientId, nextPayments);
          }
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const draftItemMap = new Map(items.map((item) => [item.sessionId, item.updates]));
      const draftAffectedPatientIds = draftData.therapySessions
        .filter((session) => draftItemMap.has(session.id))
        .map((session) => session.patientId);
      const therapySessions = draftData.therapySessions.map((s) => {
        const updates = draftItemMap.get(s.id);
        return updates ? { ...s, ...updates } : s;
      });
      return {
        ...draftData,
        therapySessions,
        payments: shouldReallocate
          ? paymentsFor(therapySessions, draftData.payments, draftAffectedPatientIds)
          : draftData.payments,
      };
    });
  };

  const changeSessionStatus = (sessionId: string, status: SessionStatus) => {
    const completedAt = status === 'completed' ? nowWallClockTimestamp() : null;
    void updateSession(sessionId, {
      status,
      completedAt,
      ...(status === 'cancelled' || status === 'no_show' ? { amountCollected: null } : {}),
    });
  };

  const deleteSession = async (sessionId: string) => {
    const session = data.therapySessions.find((s) => s.id === sessionId);
    const visitLabel = session?.sessionType === 'home' ? 'home visit' : 'clinic session';
    const when = session ? formatDateTime(session.scheduledAt) : 'this session';
    if (!window.confirm(`Delete scheduled ${visitLabel} on ${when}? This cannot be undone.`)) return;
    if (repository) {
      try {
        if (session) {
          const nextSessions = data.therapySessions.filter((s) => s.id !== sessionId);
          const clearedPayments = data.payments.map((payment) => ({
            ...payment,
            allocations: payment.allocations.filter((allocation) => allocation.sessionId !== sessionId),
          }));
          const nextPayments = reallocatePatients([session.patientId], nextSessions, clearedPayments);
          await savePatientPayments(session.patientId, nextPayments);
        }
        const d = await repository.remove(sessionId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const deletedSession = draftData.therapySessions.find((s) => s.id === sessionId);
      const therapySessions = draftData.therapySessions.filter((s) => s.id !== sessionId);
      const clearedPayments = draftData.payments.map((payment) => ({
        ...payment,
        allocations: payment.allocations.filter((allocation) => allocation.sessionId !== sessionId),
      }));
      return {
        ...draftData,
        therapySessions,
        payments: deletedSession
          ? reallocatePatients([deletedSession.patientId], therapySessions, clearedPayments)
          : clearedPayments,
      };
    });
  };

  const bulkDeleteSessions = async (sessionIds: string[]) => {
    if (sessionIds.length === 0) return;
    const idSet = new Set(sessionIds);
    const label = sessionIds.length === 1
      ? 'this scheduled session'
      : `${sessionIds.length} scheduled sessions`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    if (repository) {
      try {
        const affectedPatientIds = data.therapySessions
          .filter((session) => idSet.has(session.id))
          .map((session) => session.patientId);
        const nextSessions = data.therapySessions.filter((s) => !idSet.has(s.id));
        const clearedPayments = data.payments.map((payment) => ({
          ...payment,
          allocations: payment.allocations.filter((allocation) => !idSet.has(allocation.sessionId)),
        }));
        const nextPayments = reallocatePatients(affectedPatientIds, nextSessions, clearedPayments);
        for (const patientId of Array.from(new Set(affectedPatientIds))) {
          await savePatientPayments(patientId, nextPayments);
        }
        const d = await repository.removeMany(sessionIds);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const affectedPatientIds = draftData.therapySessions
        .filter((session) => idSet.has(session.id))
        .map((session) => session.patientId);
      const therapySessions = draftData.therapySessions.filter((s) => !idSet.has(s.id));
      const clearedPayments = draftData.payments.map((payment) => ({
        ...payment,
        allocations: payment.allocations.filter((allocation) => !idSet.has(allocation.sessionId)),
      }));
      return {
        ...draftData,
        therapySessions,
        payments: reallocatePatients(affectedPatientIds, therapySessions, clearedPayments),
      };
    });
  };
  return { addSession, addSessions, updateSession, completeSession, bulkUpdateSessions, changeSessionStatus, deleteSession, bulkDeleteSessions };
}
