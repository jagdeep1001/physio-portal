import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { createId } from '../../lib/ids';
import type { AppData } from '../../types';
import type { ClinicDraft } from './types';

export function useClinicActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist, data }: {
  repository: RemotePortal['clinics'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
  data: AppData;
}) {
  const saveClinic = async (clinic: ClinicDraft, editingId: string | null) => {
    if (repository) {
      try {
        const q = editingId
          ? await repository.update(clinic, editingId)
          : await repository.insert({ ...clinic, active: true });
        if (q.error) throw q.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: editingId
        ? draftData.clinics.map((item) => (item.id === editingId ? { ...item, ...clinic } : item))
        : [...draftData.clinics, { ...clinic, id: createId('clinic'), active: true }],
    }));
  };

  const toggleClinic = async (clinicId: string) => {
    const clinic = data.clinics.find((c) => c.id === clinicId);
    if (!clinic) return;
    if (repository) {
      try {
        const u = await repository.update({ active: !clinic.active }, clinicId);
        if (u.error) throw u.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: draftData.clinics.map((c) => (c.id === clinicId ? { ...c, active: !c.active } : c)),
    }));
  };

  const deleteClinic = async (clinicId: string) => {
    if (!window.confirm('Delete this clinic? This cannot be undone.')) return;
    if (repository) {
      try {
        const d = await repository.remove(clinicId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      clinics: draftData.clinics.filter((c) => c.id !== clinicId),
    }));
  };
  return { saveClinic, toggleClinic, deleteClinic };
}
