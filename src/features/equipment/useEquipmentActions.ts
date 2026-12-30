import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { createDbId, createId } from '../../lib/ids';
import type { AppData, Equipment } from '../../types';
import { normalizeEquipmentInput } from './equipment';

export function useEquipmentActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['equipment'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const addEquipment = async (item: Omit<Equipment, 'id'>) => {
    const normalizedItem = normalizeEquipmentInput(item);
    if (repository) {
      try {
        await repository.insert(normalizedItem, createDbId());
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: [...(d.equipment ?? []), { ...normalizedItem, id: createId('equip') }] }));
  };

  const updateEquipment = async (item: Equipment) => {
    const normalizedItem = { ...normalizeEquipmentInput(item), id: item.id };
    if (repository) {
      try {
        await repository.update(normalizedItem);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: (d.equipment ?? []).map((e) => (e.id === item.id ? normalizedItem : e)) }));
  };

  const deleteEquipment = async (id: string) => {
    if (!window.confirm('Delete this equipment record?')) return;
    if (repository) {
      try {
        await repository.remove(id);
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }
    persist((d) => ({ ...d, equipment: (d.equipment ?? []).filter((e) => e.id !== id) }));
  };
  return { addEquipment, updateEquipment, deleteEquipment };
}
