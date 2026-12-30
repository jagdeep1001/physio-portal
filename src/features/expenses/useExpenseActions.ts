import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { createDbId, createId } from '../../lib/ids';
import type { AppData, ClinicExpense } from '../../types';

export function useExpenseActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['expenses'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const addExpense = async (expense: Omit<ClinicExpense, 'id'>) => {
    if (repository) {
      try {
        await repository.insert(expense, createDbId());
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: [...(d.expenses ?? []), { ...expense, id: createId('exp') }] }));
  };

  const updateExpense = async (expense: ClinicExpense) => {
    if (repository) {
      try {
        await repository.update(expense);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: (d.expenses ?? []).map((e) => (e.id === expense.id ? expense : e)) }));
  };

  const deleteExpense = async (id: string) => {
    if (!window.confirm('Delete this expense record?')) return;
    if (repository) {
      try {
        await repository.remove(id);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, expenses: (d.expenses ?? []).filter((e) => e.id !== id) }));
  };
  return { addExpense, updateExpense, deleteExpense };
}
