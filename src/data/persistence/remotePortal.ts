import {
  deleteClinicExpenseRecord,
  deleteEquipmentRecord,
  deleteReminderSettingsRecord,
  deleteStaffAttendanceRecord,
  insertClinicExpense,
  insertEquipmentRecord,
  loadRemoteData,
  loginWithProfiles,
  saveReminderSettingsRecord,
  supabase,
  updateClinicExpenseRecord,
  updateEquipmentRecord,
  upsertStaffAttendanceRecord,
} from '../../lib/supabase';
import type { RemotePortal } from './contracts';

type Client = NonNullable<typeof supabase>;
type Row = Record<string, unknown>;

export function createRemotePortal(client: Client): RemotePortal {
  const profiles = {
    findByEmail: (email: string) => client.from('profiles').select('id').eq('email', email).maybeSingle(),
    insert: (row: Row) => client.from('profiles').insert(row),
    update: (row: Row, id: string) => client.from('profiles').update(row).eq('id', id),
    remove: (id: string) => client.from('profiles').delete().eq('id', id),
  };
  return {
    auth: { load: loadRemoteData, login: loginWithProfiles, ...profiles },
    patients: {
      insert: (row: Row) => client.from('patients').insert(row),
      update: (row: Row, id: string) => client.from('patients').update(row).eq('id', id),
      remove: (id: string) => client.from('patients').delete().eq('id', id),
    },
    sessions: {
      insert: (rows: Row | Row[]) => client.from('therapy_sessions').insert(rows),
      update: (row: Row, id: string) => client.from('therapy_sessions').update(row).eq('id', id),
      complete: (row: Row, id: string) => client.from('therapy_sessions').update(row).eq('id', id).select('id'),
      remove: (id: string) => client.from('therapy_sessions').delete().eq('id', id),
      removeMany: (ids: string[]) => client.from('therapy_sessions').delete().in('id', ids),
    },
    payments: {
      upsert: (row: Row) => client.from('patient_payments').upsert(row),
      remove: (id: string) => client.from('patient_payments').delete().eq('id', id),
    },
    clinics: {
      insert: (row: Row) => client.from('clinics').insert(row),
      update: (row: Row, id: string) => client.from('clinics').update(row).eq('id', id),
      remove: (id: string) => client.from('clinics').delete().eq('id', id),
    },
    staff: profiles,
    attendance: { save: upsertStaffAttendanceRecord, remove: deleteStaffAttendanceRecord },
    expenses: { insert: insertClinicExpense, update: updateClinicExpenseRecord, remove: deleteClinicExpenseRecord },
    equipment: { insert: insertEquipmentRecord, update: updateEquipmentRecord, remove: deleteEquipmentRecord },
    reminders: { save: saveReminderSettingsRecord, remove: deleteReminderSettingsRecord },
  };
}

export type { RemotePortal } from './contracts';

export const portalRemote = supabase ? createRemotePortal(supabase) : null;
