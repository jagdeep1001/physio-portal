import { Stethoscope } from 'lucide-react';
import { CASE_OPTIONS } from '../patientDefaults';
import { PatientFormSection } from '../PatientFormSection';
import type { PatientDraft } from '../types';

export function PatientClinicalFields({ isEntry, caseListId, draft, setDraft }: {
  isEntry: boolean;
  caseListId: string;
  draft: PatientDraft;
  setDraft: (d: PatientDraft) => void;
}) {
  return (
    <PatientFormSection
      entry={isEntry}
      step={3}
      title="Clinical overview"
      subtitle="History, case / condition, signs and diagnosis"
      icon={Stethoscope}
    >
      <datalist id={caseListId}>
        {CASE_OPTIONS.map((option) => <option key={option} value={option} />)}
      </datalist>

      <label>
        Patient history
        <textarea
          value={draft.patientHistory ?? ''}
          onChange={(e) => setDraft({ ...draft, patientHistory: e.target.value })}
          placeholder="Relevant medical, lifestyle or injury history"
          rows={3}
        />
      </label>

      <label>
        Case / condition
        <input
          list={caseListId}
          value={draft.caseType ?? ''}
          onChange={(e) => setDraft({ ...draft, caseType: e.target.value, condition: '' })}
          placeholder="Choose or type case / condition"
        />
      </label>

      <label>
        Diagnosis
        <textarea value={draft.diagnosis} onChange={(e) => setDraft({ ...draft, diagnosis: e.target.value })} placeholder="Primary diagnosis" />
      </label>

      <div className="form-two-col">
        <label>
          Signs
          <textarea
            value={draft.signs ?? ''}
            onChange={(e) => setDraft({ ...draft, signs: e.target.value })}
            placeholder="Observable clinical signs (e.g. swelling, tenderness, reduced ROM)"
            rows={3}
          />
        </label>
        <label>
          Symptoms
          <textarea
            value={draft.symptoms ?? ''}
            onChange={(e) => setDraft({ ...draft, symptoms: e.target.value })}
            placeholder="Patient-reported symptoms (e.g. pain, stiffness, weakness)"
            rows={3}
          />
        </label>
      </div>

      <div className="form-two-col">
        <label>
          Complications (if any)
          <textarea
            rows={2}
            placeholder="e.g. Diabetes, hypertension, neuropathy…"
            value={draft.complications ?? ''}
            onChange={(e) => setDraft({ ...draft, complications: e.target.value })}
          />
        </label>
        <label>
          Surgeries (if any)
          <textarea
            rows={2}
            placeholder="e.g. ACL reconstruction March 2026, L4/L5 discectomy 2023…"
            value={draft.surgeries ?? ''}
            onChange={(e) => setDraft({ ...draft, surgeries: e.target.value })}
          />
        </label>
      </div>

      <label>
        Notes
        <textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Additional clinical notes" />
      </label>
    </PatientFormSection>
  );
}
