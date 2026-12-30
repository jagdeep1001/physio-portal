import { ChevronLeft } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { createDbId } from '../../lib/ids';
import { findPatientDuplicates, type PatientDuplicateMatch } from '../../lib/patientDuplicates';
import type { Clinic, Patient, Profile } from '../../types';
import { emptyPatient } from './patientDefaults';
import { PatientForm } from './PatientForm';
import type { PatientDraft, SavePatient } from './types';

export function PatientEntryView({
  patients, clinics, staff, currentUser, defaultClinicId, onSavePatient, onOpenPatient, onBack,
}: {
  patients: Patient[];
  clinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  defaultClinicId: string;
  onSavePatient: SavePatient;
  onOpenPatient: (patientId: string) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState<PatientDraft>(() => ({
    ...emptyPatient(defaultClinicId),
    primaryDoctorId: currentUser.id,
    createdByStaffId: currentUser.id,
  }));
  const newPatientId = useRef(createDbId()).current;
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveConflict, setSaveConflict] = useState<{ draft: PatientDraft; matches: PatientDuplicateMatch[] } | null>(null);
  const duplicateMatches = useMemo(
    () => saveConflict?.draft === draft ? saveConflict.matches : findPatientDuplicates(patients, draft),
    [patients, draft, saveConflict],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingRef.current || duplicateMatches.length) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const result = await onSavePatient(draft, null, newPatientId);
      if (result.status === 'saved') onBack();
      else if (result.status === 'duplicate') setSaveConflict({ draft, matches: result.matches });
      else setSaveError(result.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="content-stack patient-entry-page">
      <div className="pe-topbar">
        <button className="ghost-button pe-back-btn" type="button" onClick={onBack} disabled={saving}>
          <ChevronLeft size={16} /> Patients
        </button>
      </div>
      <PatientForm
        title="Add new patient"
        draft={draft}
        setDraft={(next) => {
          setDraft(next);
          setSaveError('');
          setSaveConflict(null);
        }}
        clinics={clinics}
        staff={staff}
        currentUser={currentUser}
        storagePatientId={newPatientId}
        onSubmit={submit}
        onCancel={onBack}
        editing={false}
        mode="entry"
        duplicateMatches={duplicateMatches}
        onOpenPatient={onOpenPatient}
        saving={saving}
        saveError={saveError}
      />
    </div>
  );
}
