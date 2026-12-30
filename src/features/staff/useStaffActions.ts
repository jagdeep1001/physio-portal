import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { toProfileRow } from '../../data/persistence/rows';
import { createId } from '../../lib/ids';
import { capitalizeName } from '../../lib/names';
import type { AppData, Profile } from '../../types';

export function useStaffActions({ repository, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['staff'] | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const addProfile = async (profile: Omit<Profile, 'id'> & { password: string }) => {
    profile = { ...profile, name: capitalizeName(profile.name) };
    if (repository) {
      try {
        const ins = await repository.insert(toProfileRow(profile));
        if (ins.error) throw ins.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    const { password: _pw, ...profileData } = profile;
    void _pw;
    persist((draftData) => ({
      ...draftData,
      profiles: [...draftData.profiles, { ...profileData, id: createId('staff') }],
    }));
  };

  const deleteProfile = async (profileId: string) => {
    if (!window.confirm('Remove this staff member? This cannot be undone.')) return;
    if (repository) {
      try {
        const d = await repository.remove(profileId);
        if (d.error) throw d.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      profiles: draftData.profiles.filter((p) => p.id !== profileId),
    }));
  };

  const updateProfile = async (profile: Profile) => {
    profile = { ...profile, name: capitalizeName(profile.name) };
    if (repository) {
      try {
        const u = await repository.update(toProfileRow(profile), profile.id);
        if (u.error) throw u.error;
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }
    persist((draftData) => ({
      ...draftData,
      profiles: draftData.profiles.map((item) => (item.id === profile.id ? profile : item)),
    }));
  };
  return { addProfile, deleteProfile, updateProfile };
}
