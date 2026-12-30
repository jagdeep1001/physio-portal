import type { PaymentRecord, SessionStatus, SessionType, TherapyLevel, TherapySession } from '../../types';

export type BulkEditTarget = {
  patientName: string;
  sessionType: SessionType;
  sessions: TherapySession[];
};

export type BulkEditForm = {
  location: string;
  status: '' | SessionStatus;
  shiftDays: string;
  newTime: string;
  therapyType: string;
  therapyLevel: '' | TherapyLevel;
  amountCollected: string;
  treatmentNotes: string;
  notes: string;
};

export type CompletionResult = { saved: true } | { saved: false; message: string };

export type PaymentChanges = Pick<PaymentRecord, 'amount' | 'paidAt' | 'method' | 'notes'>;
