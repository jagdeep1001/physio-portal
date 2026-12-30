import { useState, useSyncExternalStore } from 'react';
import { createPortalStore } from '../data/persistence/localStore';

export function usePortalData() {
  const [store] = useState(() => createPortalStore());
  const data = useSyncExternalStore(store.subscribe, store.getSnapshot);

  const [systemNotice, setSystemNotice] = useState('');

  const reportRemoteError = (error: unknown) => {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Something went wrong while saving data.';
    setSystemNotice(message);
    return message;
  };

  const persist: typeof store.persist = (updater) => {
    try {
      store.persist(updater);
    } catch (error) {
      reportRemoteError(error);
      throw error;
    }
  };
  return { data, setData: store.setData, systemNotice, setSystemNotice, reportRemoteError, persist };
}
