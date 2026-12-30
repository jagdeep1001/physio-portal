import type { AppData, AttendanceSlot, ClinicExpense, Equipment, Profile, ReminderSettings, StaffAttendanceRecord } from '../../types';

type Row = Record<string, unknown>;
type DataError = { message: string };
type WriteResult = { error: DataError | null };
type VerifiedWrite = { error: null; data: { id: string }[] } | { error: DataError; data: null };

export interface PatientRepository {
  insert(row: Row): PromiseLike<WriteResult>;
  update(row: Row, id: string): PromiseLike<WriteResult>;
  remove(id: string): PromiseLike<WriteResult>;
}

export interface SessionRepository {
  insert(rows: Row | Row[]): PromiseLike<WriteResult>;
  update(row: Row, id: string): PromiseLike<WriteResult>;
  complete(row: Row, id: string): PromiseLike<VerifiedWrite>;
  remove(id: string): PromiseLike<WriteResult>;
  removeMany(ids: string[]): PromiseLike<WriteResult>;
}

export interface ProfileRepository {
  findByEmail(email: string): PromiseLike<{ data: { id: string } | null; error: DataError | null }>;
  insert(row: Row): PromiseLike<WriteResult>;
  update(row: Row, id: string): PromiseLike<WriteResult>;
  remove(id: string): PromiseLike<WriteResult>;
}

export interface AuthRepository extends Pick<ProfileRepository, 'findByEmail' | 'insert'> {
  load(): Promise<AppData>;
  login(email: string, password: string): Promise<Profile | null>;
}

export interface RemotePortal {
  auth: AuthRepository;
  patients: PatientRepository;
  sessions: SessionRepository;
  payments: {
    upsert(row: Row): PromiseLike<WriteResult>;
    remove(id: string): PromiseLike<WriteResult>;
  };
  clinics: {
    insert(row: Row): PromiseLike<WriteResult>;
    update(row: Row, id: string): PromiseLike<WriteResult>;
    remove(id: string): PromiseLike<WriteResult>;
  };
  staff: ProfileRepository;
  attendance: {
    save(record: StaffAttendanceRecord): Promise<void>;
    remove(staffId: string, date: string, slot: AttendanceSlot): Promise<void>;
  };
  expenses: {
    insert(expense: Omit<ClinicExpense, 'id'>, id: string): Promise<string>;
    update(expense: ClinicExpense): Promise<void>;
    remove(id: string): Promise<void>;
  };
  equipment: {
    insert(item: Omit<Equipment, 'id'>, id: string): Promise<string>;
    update(item: Equipment): Promise<void>;
    remove(id: string): Promise<void>;
  };
  reminders: {
    save(settings: ReminderSettings): Promise<void>;
    remove(clinicId: string): Promise<void>;
  };
}
