import type { Dispatch, SetStateAction } from 'react';
import { type Page } from '../../app/navigation';
import type { RemotePortal } from '../../data/persistence/contracts';
import { reportRepository, type ReportRepository } from '../../data/persistence/reportRepository';
import { toPatientRow, toTherapySessionRow } from '../../data/persistence/rows';
import { createDbId, createId } from '../../lib/ids';
import { capitalizeName } from '../../lib/names';
import { findPatientDuplicates } from '../../lib/patientDuplicates';
import type { AppData, Clinic, ClinicExpense, Equipment, Patient, PaymentRecord, Profile, ReminderSettings, StaffAttendanceRecord, TherapySession } from '../../types';
import { applyHomeVisitSync } from '../sessions/sessionTransitions';
import { missingPatientColumn, patientRowWithoutMissingColumn } from './patientCompatibility';
import { patientCaseCondition } from './patientSelectors';
import type { HomeVisitSync, PatientDraft, SavePatient } from './types';

export function usePatientActions({ repository, reports = reportRepository, data, currentUser, refreshRemoteData, visibleClinicIds, reportRemoteError, setData, setSystemNotice, scoped, setSelectedPatientId, setPage, persist, savePatientPayments }: {
  reports?: ReportRepository;
  repository: Pick<RemotePortal, 'patients' | 'sessions'> | null;
  data: AppData;
  currentUser: Profile | null;
  refreshRemoteData: (userId?: string | undefined) => Promise<AppData | null>;
  visibleClinicIds: string[];
  reportRemoteError: (error: unknown) => string;
  setData: Dispatch<SetStateAction<AppData>>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  scoped: { clinics: Clinic[]; profiles: Profile[]; patients: Patient[]; therapySessions: TherapySession[]; payments: PaymentRecord[]; expenses: ClinicExpense[]; equipment: Equipment[]; reminderSettings: ReminderSettings[]; staffAttendance: StaffAttendanceRecord[]; };
  setSelectedPatientId: Dispatch<SetStateAction<string>>;
  setPage: Dispatch<SetStateAction<Page>>;
  persist: (updater: (draft: AppData) => AppData) => void;
  savePatientPayments: (patientId: string, payments: PaymentRecord[]) => Promise<void>;
}) {
  const savePatient: SavePatient = async (patient, editingId, newPatientId) => {
    const existing = editingId ? data.patients.find((p) => p.id === editingId) : null;
    const patientToSave: PatientDraft = {
      ...patient,
      name: capitalizeName(patient.name),
      caseType: patientCaseCondition(patient).trim(),
      condition: '',
      primaryDoctorId: patient.primaryDoctorId || existing?.primaryDoctorId || currentUser?.id || '',
      createdByStaffId: editingId
        ? patient.createdByStaffId || existing?.createdByStaffId || currentUser?.id || ''
        : patient.createdByStaffId || currentUser?.id || '',
    };
    const patientId = editingId ?? newPatientId ?? (repository ? createDbId() : createId('patient'));
    const updatePatientData = (current: AppData): AppData => ({
      ...current,
      patients: editingId
        ? current.patients.map((item) => item.id === editingId ? { ...item, ...patientToSave } : item)
        : [...current.patients, { ...patientToSave, id: patientId, active: true, createdAt: new Date().toISOString() }],
    });
    if (repository) {
      try {
        if (!editingId) {
          const remote = await refreshRemoteData();
          if (!remote) throw new Error('Could not check existing patients. Please try again.');
          const accessiblePatients = remote.patients.filter((p) => p.clinicId === null || visibleClinicIds.includes(p.clinicId));
          const matches = findPatientDuplicates(accessiblePatients, patientToSave);
          if (matches.length) return { status: 'duplicate', matches };
        }
        const row = toPatientRow(patientToSave);
        let q = editingId
          ? await repository.patients.update(row, editingId)
          : await repository.patients.insert({ ...row, id: patientId, active: true });
        const missingColumn = q.error ? missingPatientColumn(q.error) : '';
        if (missingColumn === 'age_months' && patientToSave.ageMonths !== '' && patientToSave.ageMonths != null) {
          throw new Error('Age months could not be saved. Apply supabase/add-patient-age-months.sql to your Supabase database and try again.');
        }
        if (q.error && missingColumn) {
          const fallbackRow = patientRowWithoutMissingColumn(row, missingColumn);
          q = editingId
            ? await repository.patients.update(fallbackRow, editingId)
            : await repository.patients.insert({ ...fallbackRow, id: patientId, active: true });
        }
        if (q.error) throw q.error;
      } catch (error) {
        return { status: 'error', message: reportRemoteError(error) };
      }
      setData(updatePatientData);
      try {
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) {
        const message = reportRemoteError(error);
        setSystemNotice(`Patient saved, but refreshing data failed: ${message}`);
      }
      return { status: 'saved' };
    }
    const matches = editingId ? [] : findPatientDuplicates(scoped.patients, patientToSave);
    if (matches.length) return { status: 'duplicate', matches };
    try {
      persist(updatePatientData);
      return { status: 'saved' };
    } catch (error) {
      return { status: 'error', message: reportRemoteError(error) };
    }
  };

  const deletePatient = async (patientId: string) => {
    const patient = data.patients.find((p) => p.id === patientId);
    if (!patient) return;

    const sessionCount = data.therapySessions.filter((s) => s.patientId === patientId).length;
    const storedReportCount = (patient.reports ?? []).filter((r) => reports.isStored(r.fileUrl)).length;
    const confirmLines = [
      `Delete ${patient.name} and all related data?`,
      sessionCount > 0 ? `• ${sessionCount} therapy session(s)` : null,
      storedReportCount > 0 ? `• ${storedReportCount} uploaded report file(s)` : null,
      'This cannot be undone.',
    ].filter(Boolean);

    if (!window.confirm(confirmLines.join('\n'))) return;

    if (reports.configured) {
      try {
        await reports.removePatient(patientId);
      } catch (error) {
        reportRemoteError(error);
        if (!window.confirm('Could not delete report files from storage. Delete the patient record anyway?')) return;
      }
    }

    if (repository) {
      try {
        const d = await repository.patients.remove(patientId);
        if (d.error) throw d.error;
        await refreshRemoteData();
        setSystemNotice('');
        setSelectedPatientId('');
        setPage('patients');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    persist((draftData) => ({
      ...draftData,
      patients: draftData.patients.filter((p) => p.id !== patientId),
      therapySessions: draftData.therapySessions.filter((s) => s.patientId !== patientId),
      payments: draftData.payments.filter((payment) => payment.patientId !== patientId),
    }));
    setSelectedPatientId('');
    setPage('patients');
  };

  const syncHomeVisitLog = async (
    patientId: string,
    updatedPatient: PatientDraft,
    requestedSync: HomeVisitSync,
  ) => {
    if (repository) {
      const newSessionId = createDbId();
      const applied = applyHomeVisitSync(data.therapySessions, data.payments, patientId, requestedSync, newSessionId);
      const sync = applied.sync;
      try {
        // 1. Save patient homeVisitDetails
        const row = toPatientRow(updatedPatient);
        let pr = await repository.patients.update(row, patientId);
        const missingColumn = pr.error ? missingPatientColumn(pr.error) : '';
        if (pr.error && missingColumn) {
          pr = await repository.patients.update(patientRowWithoutMissingColumn(row, missingColumn), patientId);
        }
        if (pr.error) throw pr.error;

        // 2. Create or update session
        if (sync.action === 'create') {
          const sr = await repository.sessions.insert({ ...toTherapySessionRow(sync.session), id: newSessionId });
          if (sr.error) throw sr.error;
        } else if (sync.action === 'update') {
          const row: Record<string, unknown> = {};
          const u = sync.updates;
          if ('status' in u) row.status = u.status;
          if ('completedAt' in u) row.completed_at = u.completedAt ?? null;
          if ('amountCollected' in u) row.amount_collected = u.amountCollected;
          if ('treatmentNotes' in u) row.treatment_notes = u.treatmentNotes;
          if (u.paymentTracked) row.payment_tracked = true;
          const sr = await repository.sessions.update(row, sync.sessionId);
          if (sr.error) throw sr.error;
        }
        if (sync.action !== 'none') await savePatientPayments(patientId, applied.payments);

        // 3. Single refresh — all writes are committed before this runs
        await refreshRemoteData();
        setSystemNotice('');
      } catch (error) { reportRemoteError(error); }
      return;
    }

    // localStorage / demo mode
    persist((d) => {
      const patients = d.patients.map((p) =>
        p.id === patientId ? { ...p, ...updatedPatient } : p
      );
      const applied = applyHomeVisitSync(d.therapySessions, d.payments, patientId, requestedSync, createId('session'));
      return { ...d, patients, therapySessions: applied.sessions, payments: applied.payments };
    });
  };
  return { savePatient, deletePatient, syncHomeVisitLog };
}
