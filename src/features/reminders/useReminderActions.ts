import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import type { AppData, ReminderSettings } from '../../types';

export function useReminderActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['reminders'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const saveReminderSettings = async (settings: ReminderSettings) => {
    if (repository) {
      try {
        await repository.save(settings);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => {
      const existing = draftData.reminderSettings ?? [];
      const found = existing.some((s) => s.clinicId === settings.clinicId);
      return {
        ...draftData,
        reminderSettings: found
          ? existing.map((s) => (s.clinicId === settings.clinicId ? settings : s))
          : [...existing, settings],
      };
    });
  };

  const resetClinicReminderOverride = async (clinicId: string) => {
    if (repository) {
      try {
        await repository.remove(clinicId);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      reminderSettings: (draftData.reminderSettings ?? []).filter((s) => s.clinicId !== clinicId),
    }));
  };
  return { saveReminderSettings, resetClinicReminderOverride };
}
