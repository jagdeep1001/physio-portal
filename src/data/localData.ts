import { normalizeEquipment } from '../features/equipment/equipment';
import { patientCaseCondition } from '../features/patients/patientSelectors';
import { splitSalutation } from '../lib/patientDuplicates';
import { withLegacyPayments } from '../lib/payments';
import type { AppData, ClinicExpense, Equipment, Patient, PaymentRecord, ReminderSettings, SessionType, StaffAttendanceRecord, TherapyLevel, TherapySession } from '../types';
import { initialData } from './mockData';

export const storageKey = 'physio-care-demo-data';

export function loadInitialData(storage: Pick<Storage, 'getItem'> = localStorage): AppData {
  const saved = storage.getItem(storageKey);
  if (!saved) return initialData;
  try {
    const parsed = JSON.parse(saved) as AppData & { visits?: unknown[] };
    // strip legacy visits if present, patch missing fields
    const { visits: _v, ...rest } = parsed as typeof parsed & { visits?: unknown[] };
    void _v;
    const therapySessions = (rest.therapySessions ?? []).map((s) => ({
      ...s,
      sessionType: (s as TherapySession).sessionType ?? ('clinic' as SessionType),
      therapyLevel: (s as TherapySession).therapyLevel ?? ('basic' as TherapyLevel),
      treatmentNotes: (s as TherapySession).treatmentNotes ?? '',
      amountCollected: (s as TherapySession).amountCollected ?? null,
    }));
    return {
      ...rest,
      patients: (rest.patients ?? []).map((p) => {
        const hvd = (p as Patient).homeVisitDetails;
        const nameParts = splitSalutation((p as Patient).name, (p as Patient).salutation);
        return {
          ...p,
          salutation: nameParts.salutation,
          name: nameParts.name,
          primaryDoctorId: (p as Patient).primaryDoctorId ?? therapySessions.find((s) => s.patientId === (p as Patient).id)?.assignedStaffId ?? '',
          createdByStaffId: (p as Patient).createdByStaffId ?? '',
          createdAt: (p as Patient).createdAt ?? '',
          age: (p as Patient).age ?? '',
          ageMonths: p.ageMonths ?? '',
          occupation: (p as Patient).occupation ?? '',
          reports: (p as Patient).reports ?? [],
          signs: (p as Patient).signs ?? '',
          symptoms: (p as Patient).symptoms ?? '',
          patientHistory: (p as Patient).patientHistory ?? '',
          caseType: patientCaseCondition(p as Patient) || (hvd?.condition ?? ''),
          condition: '',
          complications: (p as Patient).complications ?? '',
          surgeries: (p as Patient).surgeries ?? '',
          homeVisitDetails: hvd
            ? { ...hvd, caregiverPhone: hvd.caregiverPhone ?? '', homeVisitStartDate: hvd.homeVisitStartDate ?? '', homeSessionLog: hvd.homeSessionLog ?? [], homeSessionNotes: hvd.homeSessionNotes ?? {} }
            : undefined,
        };
      }),
      therapySessions,
      payments: withLegacyPayments(therapySessions, (rest.payments ?? []) as PaymentRecord[]),
      expenses: (rest.expenses ?? []) as ClinicExpense[],
      equipment: ((rest.equipment ?? []) as Equipment[]).map(normalizeEquipment),
      reminderSettings: (rest.reminderSettings ?? initialData.reminderSettings) as ReminderSettings[],
      staffAttendance: (rest.staffAttendance ?? []) as StaffAttendanceRecord[],
    };
  } catch {
    return initialData;
  }
}

export function saveData(data: AppData, storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(storageKey, JSON.stringify(data));
}
