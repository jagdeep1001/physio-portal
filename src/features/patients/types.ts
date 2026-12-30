import type { PatientDuplicateMatch } from '../../lib/patientDuplicates';
import type { Patient, TherapySession } from '../../types';

export type PatientDraft = Omit<Patient, 'id' | 'active'>;

export type PatientSaveResult =
  | { status: 'saved' }
  | { status: 'duplicate'; matches: PatientDuplicateMatch[] }
  | { status: 'error'; message: string };

export type SavePatient = (patient: PatientDraft, editingId: string | null, newPatientId?: string) => Promise<PatientSaveResult>;

export type HomeVisitSync =
  | { action: 'create'; session: Omit<TherapySession, 'id'> }
  | { action: 'update'; sessionId: string; updates: Partial<TherapySession> }
  | { action: 'none' };
