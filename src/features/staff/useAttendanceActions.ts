import type { Dispatch, SetStateAction } from 'react';
import type { RemotePortal } from '../../data/persistence/contracts';
import { createDbId, createId } from '../../lib/ids';
import type { AppData, AttendanceSlot, Profile, StaffAttendanceRecord } from '../../types';

export function useAttendanceActions({ repository, currentUser, refreshRemoteData, setSystemNotice, reportRemoteError, persist }: {
  repository: RemotePortal['attendance'] | null;
  currentUser: Profile | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  reportRemoteError: (error: unknown) => string;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const setStaffAttendance = async (
    staff: Profile,
    date: string,
    slot: AttendanceSlot,
    absent: boolean,
    notes: string,
  ) => {
    const nextRecord: StaffAttendanceRecord = {
      id: createDbId(),
      staffId: staff.id,
      clinicId: staff.clinicId,
      date,
      slot,
      status: 'absent',
      notes,
      updatedBy: currentUser?.id ?? '',
      updatedAt: new Date().toISOString(),
    };

    if (repository) {
      try {
        if (absent) {
          await repository.save(nextRecord);
        } else {
          await repository.remove(staff.id, date, slot);
        }
        await refreshRemoteData(); setSystemNotice('');
      } catch (error) { reportRemoteError(error); throw error; }
      return;
    }

    persist((draftData) => {
      const existing = (draftData.staffAttendance ?? []).filter(
        (record) => !(record.staffId === staff.id && record.date === date && record.slot === slot)
      );
      return {
        ...draftData,
        staffAttendance: absent ? [...existing, { ...nextRecord, id: createId('attendance') }] : existing,
      };
    });
  };
  return { setStaffAttendance };
}
