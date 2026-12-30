import type { AppData } from '../../types';
import { loadInitialData, saveData } from '../localData';

type SnapshotUpdate = AppData | ((data: AppData) => AppData);
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;

export function createPortalStore(storage: StoragePort = localStorage) {
  let snapshot = loadInitialData(storage);
  const listeners = new Set<() => void>();
  const setData = (update: SnapshotUpdate) => {
    snapshot = typeof update === 'function' ? update(snapshot) : update;
    listeners.forEach((listener) => listener());
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setData,
    persist(updater: (data: AppData) => AppData) {
      const next = updater(snapshot);
      saveData(next, storage);
      setData(next);
    },
  };
}
