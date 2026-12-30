import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { toPaymentRow } from '../../data/persistence/rows';
import { createDbId } from '../../lib/ids';
import { allocatePatientCredit, normalizeMoney } from '../../lib/payments';
import type { AppData, PaymentRecord, TherapySession } from '../../types';
import type { PaymentChanges } from './types';

export function usePaymentActions({ repository, data, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['payments'] | null;
  data: AppData;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const savePatientPayments = async (patientId: string, payments: PaymentRecord[]) => {
    const patientPayments = payments.filter((payment) => payment.patientId === patientId);
    if (repository) {
      for (const payment of patientPayments.filter((payment) => !payment.id.startsWith('legacy-payment-'))) {
        const { id, ...rest } = payment;
        const upsert = await repository.upsert({ ...toPaymentRow(rest), id });
        if (upsert.error) throw upsert.error;
      }
      return;
    }
  };

  const recordPayment = async (payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'allocations'>) => {
    const created: PaymentRecord = {
      ...payment,
      amount: normalizeMoney(payment.amount),
      id: createDbId(),
      createdAt: new Date().toISOString(),
      allocations: [],
    };
    const nextPayments = allocatePatientCredit(payment.patientId, data.therapySessions, [...data.payments, created]);

    if (repository) {
      try {
        await savePatientPayments(payment.patientId, nextPayments);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    persist((draftData) => ({
      ...draftData,
      payments: allocatePatientCredit(payment.patientId, draftData.therapySessions, [...draftData.payments, created]),
    }));
  };

  const updatePayment = async (paymentId: string, changes: PaymentChanges) => {
    const existing = data.payments.find((payment) => payment.id === paymentId);
    if (!existing || paymentId.startsWith('legacy-payment-')) return;
    const applyChange = (sessions: TherapySession[], payments: PaymentRecord[]) =>
      allocatePatientCredit(existing.patientId, sessions, payments.map((payment) =>
        payment.id === paymentId ? { ...payment, ...changes, amount: normalizeMoney(changes.amount) } : payment
      ));
    if (repository) {
      try {
        await savePatientPayments(existing.patientId, applyChange(data.therapySessions, data.payments));
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({ ...draftData, payments: applyChange(draftData.therapySessions, draftData.payments) }));
  };

  const deletePayment = async (paymentId: string) => {
    const existing = data.payments.find((payment) => payment.id === paymentId);
    if (!existing || paymentId.startsWith('legacy-payment-')) return;
    const applyDelete = (sessions: TherapySession[], payments: PaymentRecord[]) =>
      allocatePatientCredit(existing.patientId, sessions, payments.filter((payment) => payment.id !== paymentId));
    if (repository) {
      try {
        const d = await repository.remove(paymentId);
        if (d.error) throw d.error;
        await savePatientPayments(existing.patientId, applyDelete(data.therapySessions, data.payments));
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({ ...draftData, payments: applyDelete(draftData.therapySessions, draftData.payments) }));
  };
  return { savePatientPayments, recordPayment, updatePayment, deletePayment };
}
