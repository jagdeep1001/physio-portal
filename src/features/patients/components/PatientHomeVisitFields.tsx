import { Home, Plus, X } from 'lucide-react';
import type { Clinic } from '../../../types';
import { emptyHomeVisitDetails } from '../patientDefaults';
import { PatientFormSection } from '../PatientFormSection';
import type { PatientDraft } from '../types';

export function PatientHomeVisitFields({ isEntry, draft, setDraft, clinics }: {
  isEntry: boolean;
  draft: PatientDraft;
  setDraft: (d: PatientDraft) => void;
  clinics: Clinic[];
}) {
  return (
    <PatientFormSection
      entry={isEntry}
      step={4}
      title="Home visit details"
      subtitle="Caregiver and visit schedule information"
      icon={Home}
    >
      {!isEntry ? (
        <div className="form-section">
          <div className="form-section-header">
            <h3 className="form-section-title"><Home size={15} /> Home visit details</h3>
            {!draft.homeVisitDetails ? (
              <button
                type="button" className="ghost-button"
                onClick={() => setDraft({ ...draft, clinicId: null, homeVisitDetails: emptyHomeVisitDetails() })}
              >
                <Plus size={14} /> Enable
              </button>
            ) : (
              <button
                type="button" className="ghost-button"
                onClick={() => setDraft({ ...draft, clinicId: clinics[0]?.id ?? '', homeVisitDetails: undefined })}
              >
                <X size={14} /> Remove
              </button>
            )}
          </div>
          {draft.homeVisitDetails && (
            <div className="form-two-col">
              <label>
                Caregiver name
                <input
                  value={draft.homeVisitDetails.caregiverName}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverName: e.target.value } })}
                  placeholder="Name of the primary caregiver"
                />
              </label>
              <label>
                Relation to patient
                <input
                  value={draft.homeVisitDetails.caregiverRelation}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverRelation: e.target.value } })}
                  placeholder="e.g. Son, Spouse, Parent…"
                />
              </label>
              <label>
                Caregiver phone
                <input
                  type="tel"
                  value={draft.homeVisitDetails.caregiverPhone ?? ''}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverPhone: e.target.value } })}
                  placeholder="Caregiver contact number"
                />
              </label>
              <label>
                Home visit started
                <input
                  type="date"
                  value={draft.homeVisitDetails.homeVisitStartDate ?? ''}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, homeVisitStartDate: e.target.value } })}
                />
              </label>
              <label>
                Discharge date
                <input
                  type="date"
                  value={draft.homeVisitDetails.dischargeDate}
                  onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, dischargeDate: e.target.value } })}
                />
              </label>
            </div>
          )}
        </div>
      ) : (
        <div className="form-two-col">
          <label>
            Caregiver name
            <input
              value={draft.homeVisitDetails!.caregiverName}
              onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverName: e.target.value } })}
              placeholder="Name of the primary caregiver"
            />
          </label>
          <label>
            Relation to patient
            <input
              value={draft.homeVisitDetails!.caregiverRelation}
              onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverRelation: e.target.value } })}
              placeholder="e.g. Son, Spouse, Parent…"
            />
          </label>
          <label>
            Caregiver phone
            <input
              type="tel"
              value={draft.homeVisitDetails!.caregiverPhone ?? ''}
              onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, caregiverPhone: e.target.value } })}
              placeholder="Caregiver contact number"
            />
          </label>
          <label>
            Home visit started
            <input
              type="date"
              value={draft.homeVisitDetails!.homeVisitStartDate ?? ''}
              onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, homeVisitStartDate: e.target.value } })}
            />
          </label>
          <label>
            Discharge date
            <input
              type="date"
              value={draft.homeVisitDetails!.dischargeDate}
              onChange={(e) => setDraft({ ...draft, homeVisitDetails: { ...draft.homeVisitDetails!, dischargeDate: e.target.value } })}
            />
          </label>
        </div>
      )}
    </PatientFormSection>
  );
}
