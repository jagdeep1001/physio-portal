import { type ClinicExpenseRow, type ClinicRow, type EquipmentRow, type PatientRow, type PaymentRow, type ProfileRow, type ReminderSettingsRow, type StaffAttendanceRow, type TherapySessionRow, mapClinic, mapClinicExpense, mapEquipment, mapPatient, mapPayment, mapProfile, mapReminderSettings, mapStaffAttendance, mapTherapySession, toClinicExpenseRow, toEquipmentRow, toReminderSettingsRow, toStaffAttendanceRow } from '../data/persistence/rows';
export { mapClinic, mapClinicExpense, mapEquipment, mapPatient, mapPayment, mapProfile, mapReminderSettings, mapStaffAttendance, mapTherapySession, toClinicExpenseRow, toEquipmentRow, toPatientRow, toPaymentRow, toProfileRow, toReminderSettingsRow, toStaffAttendanceRow, toTherapySessionRow } from '../data/persistence/rows';

import { createClient } from '@supabase/supabase-js';

import { withLegacyPayments } from './payments';

import { loadAllRows } from './pagination';

import type { AppData, ClinicExpense, Equipment, Profile, ReminderSettings, StaffAttendanceRecord } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;

const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

function isMissingTableError(error: unknown, tableName: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: unknown; message?: unknown; details?: unknown };
  const haystack = [value.code, value.message, value.details].map(String).join(' ').toLowerCase();
  return haystack.includes(tableName.toLowerCase()) &&
    (haystack.includes('does not exist') || haystack.includes('could not find') || haystack.includes('pgrst205'));
}

export async function loginWithProfiles(email: string, password: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', email.trim().toLowerCase())
    .eq('password', password)
    .single();
  if (error || !data) return null;
  return mapProfile(data as ProfileRow);
}

export async function loadRemoteData(): Promise<AppData> {
  const client = supabase;
  if (!client) throw new Error('Supabase is not configured.');

  const [clinics, profiles, patients, therapySessions, payments, expenses, equipment, reminderSettings, staffAttendance] = await Promise.all([
    loadAllRows((from, to) => client.from('clinics').select('*').order('name').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('profiles').select('*').order('name').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('patients').select('*').order('name').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('therapy_sessions').select('*').order('scheduled_at').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('patient_payments').select('*').order('paid_at').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('clinic_expenses').select('*').order('date', { ascending: false }).order('id').range(from, to)),
    loadAllRows((from, to) => client.from('equipment').select('*').order('name').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('reminder_settings').select('*').order('id').range(from, to)),
    loadAllRows((from, to) => client.from('staff_attendance').select('*').order('attendance_date', { ascending: false }).order('id').range(from, to)),
  ]);

  const paymentsTableMissing = isMissingTableError(payments.error, 'patient_payments');
  const reminderSettingsMissing = isMissingTableError(reminderSettings.error, 'reminder_settings');
  const staffAttendanceMissing = isMissingTableError(staffAttendance.error, 'staff_attendance');
  const error = clinics.error ?? profiles.error ?? patients.error ?? therapySessions.error
    ?? (paymentsTableMissing ? null : payments.error)
    ?? expenses.error ?? equipment.error
    ?? (reminderSettingsMissing ? null : reminderSettings.error)
    ?? (staffAttendanceMissing ? null : staffAttendance.error);
  if (error) throw error;

  const mappedSessions = (therapySessions.data ?? []).map((row) => mapTherapySession(row as TherapySessionRow));
  const mappedPayments = paymentsTableMissing
    ? []
    : (payments.data ?? []).map((row) => mapPayment(row as PaymentRow));

  return {
    clinics: (clinics.data ?? []).map((row) => mapClinic(row as ClinicRow)),
    profiles: (profiles.data ?? []).map((row) => mapProfile(row as ProfileRow)),
    patients: (patients.data ?? []).map((row) => mapPatient(row as PatientRow)),
    therapySessions: mappedSessions,
    payments: withLegacyPayments(mappedSessions, mappedPayments),
    expenses: (expenses.data ?? []).map((row) => mapClinicExpense(row as ClinicExpenseRow)),
    equipment: (equipment.data ?? []).map((row) => mapEquipment(row as EquipmentRow)),
    reminderSettings: reminderSettingsMissing
      ? []
      : (reminderSettings.data ?? []).map((row) => mapReminderSettings(row as ReminderSettingsRow)),
    staffAttendance: staffAttendanceMissing
      ? []
      : (staffAttendance.data ?? []).map((row) => mapStaffAttendance(row as StaffAttendanceRow)),
  };
}

export async function insertClinicExpense(expense: Omit<ClinicExpense, 'id'>, id: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('clinic_expenses')
    .insert({ ...toClinicExpenseRow(expense), id })
    .select('id')
    .single();
  if (error) throw error;
  if (!data) throw new Error('Expense could not be saved.');
  return data.id as string;
}

export async function updateClinicExpenseRecord(expense: ClinicExpense) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { id, ...rest } = expense;
  const { data, error } = await supabase
    .from('clinic_expenses')
    .update(toClinicExpenseRow(rest))
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Expense not found or could not be updated.');
}

export async function deleteClinicExpenseRecord(id: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error, count } = await supabase
    .from('clinic_expenses')
    .delete({ count: 'exact' })
    .eq('id', id);
  if (error) throw error;
  if (!count) throw new Error('Expense not found or could not be deleted.');
}

export async function insertEquipmentRecord(item: Omit<Equipment, 'id'>, id: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('equipment')
    .insert({ ...toEquipmentRow(item), id })
    .select('id')
    .single();
  if (error) throw error;
  if (!data) throw new Error('Equipment could not be saved.');
  return data.id as string;
}

export async function updateEquipmentRecord(item: Equipment) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { id, ...rest } = item;
  const { data, error } = await supabase
    .from('equipment')
    .update(toEquipmentRow(rest))
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Equipment not found or could not be updated.');
}

export async function deleteEquipmentRecord(id: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error, count } = await supabase
    .from('equipment')
    .delete({ count: 'exact' })
    .eq('id', id);
  if (error) throw error;
  if (!count) throw new Error('Equipment not found or could not be deleted.');
}

export async function saveReminderSettingsRecord(settings: ReminderSettings) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const row = toReminderSettingsRow(settings);
  const match = supabase.from('reminder_settings').select('id');
  const { data: existing, error: selectError } = await (settings.clinicId
    ? match.eq('clinic_id', settings.clinicId)
    : match.is('clinic_id', null)
  ).maybeSingle();
  if (selectError) throw selectError;

  if (existing) {
    const { error } = await supabase
      .from('reminder_settings')
      .update(row)
      .eq('id', (existing as { id: string }).id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('reminder_settings').insert(row);
    if (error) throw error;
  }
}

export async function deleteReminderSettingsRecord(clinicId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('reminder_settings')
    .delete()
    .eq('clinic_id', clinicId);
  if (error) throw error;
}

export async function upsertStaffAttendanceRecord(record: StaffAttendanceRecord) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { id, ...rest } = record;
  const { error } = await supabase
    .from('staff_attendance')
    .upsert({ ...toStaffAttendanceRow(rest), id }, { onConflict: 'staff_id,attendance_date,slot' });
  if (error) throw error;
}

export async function deleteStaffAttendanceRecord(staffId: string, date: string, slot: StaffAttendanceRecord['slot']) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('staff_attendance')
    .delete()
    .eq('staff_id', staffId)
    .eq('attendance_date', date)
    .eq('slot', slot);
  if (error) throw error;
}
