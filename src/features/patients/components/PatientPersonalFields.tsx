import { ExternalLink, Home, User } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { ageFromDateOfBirth, formatPatientAge as patientAgeValue } from '../../../lib/age';
import { todayStr } from '../../../lib/displayDate';
import { clinicName } from '../../../lib/formatting';
import type { PatientDuplicateMatch } from '../../../lib/patientDuplicates';
import type { Clinic, Gender, Patient, Profile, Salutation } from '../../../types';
import { CUSTOM_REFERRAL_SOURCE, REFERRAL_SOURCE_OPTIONS, SALUTATION_OPTIONS } from '../patientDefaults';
import { PatientFormSection } from '../PatientFormSection';
import { patientDisplayName } from '../patientSelectors';
import type { PatientDraft } from '../types';

export function PatientPersonalFields({ isEntry, editing, duplicateNoticeId, hasDuplicates, draft, duplicateMatches, clinics, onOpenPatient, setDraft, genderOptions, currentUser, doctorOptions, isCustomReferralSource, setReferralMode }: {
  isEntry: boolean;
  editing: boolean;
  duplicateNoticeId: string;
  hasDuplicates: boolean;
  draft: PatientDraft;
  duplicateMatches: PatientDuplicateMatch[];
  clinics: Clinic[];
  onOpenPatient: ((patientId: string) => void) | undefined;
  setDraft: (d: PatientDraft) => void;
  genderOptions: Gender[];
  currentUser: Profile;
  doctorOptions: Profile[];
  isCustomReferralSource: boolean;
  setReferralMode: Dispatch<SetStateAction<"preset" | "custom">>;
}) {
  return (
    <PatientFormSection
      entry={isEntry}
      step={2}
      title="Personal details"
      subtitle="Contact information and demographics"
      icon={User}
    >
      {!editing && (
        <div className="patient-duplicate-region" aria-live="polite" aria-atomic="true" id={duplicateNoticeId}>
          {hasDuplicates && (
            <section className="patient-duplicate-notice" aria-label="Existing patient matches">
              <strong>Patient already exists</strong>
              <p>A patient with this name or phone already exists {draft.clinicId === null ? 'among home-only patients' : 'in this clinic'}. Open their profile or change the details before adding.</p>
              {duplicateMatches.map(({ patient, nameMatches, phoneMatches }) => (
                <div className="patient-duplicate-card" key={patient.id}>
                  <div className="patient-duplicate-details">
                    <strong>{patientDisplayName(patient)}</strong>
                    <span>{patient.phone || 'No phone recorded'}</span>
                    <small>
                      {patient.clinicId === null ? 'Home only' : clinicName(clinics, patient.clinicId)}
                      {patientAgeValue(patient) ? ` / ${patientAgeValue(patient)}` : ''}
                      {patient.gender ? ` / ${patient.gender}` : ''}
                      {!patient.active ? ' / Inactive' : ''}
                    </small>
                    <span className="patient-duplicate-reason">
                      {nameMatches && phoneMatches ? 'Name and phone match' : nameMatches ? 'Name matches' : 'Phone matches'}
                    </span>
                  </div>
                  {onOpenPatient && (
                    <button className="secondary-button" type="button" onClick={() => onOpenPatient(patient.id)}>
                      <ExternalLink size={14} /> Open profile
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}
        </div>
      )}
      {!isEntry && (
        <div className="form-two-col">
          {!draft.homeVisitDetails ? (
            <label>
              Clinic <span className="required">*</span>
              <select required value={draft.clinicId ?? ''} onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          ) : (
            <div className="home-no-clinic-note">
              <Home size={15} />
              Home only patient — no clinic assignment required
            </div>
          )}
          <label>
            Gender
            <select value={draft.gender} onChange={(e) => setDraft({ ...draft, gender: e.target.value as Patient['gender'] })}>
              {genderOptions.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
        </div>
      )}

      {isEntry && (
        <div className="pe-field-block">
          <span className="pe-field-label">Gender</span>
          <div className="pe-gender-pills">
            {genderOptions.map((g) => (
              <button
                key={g}
                type="button"
                className={`pe-gender-pill${draft.gender === g ? ' active' : ''}`}
                onClick={() => setDraft({ ...draft, gender: g })}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="form-two-col">
        <label>
          Salutation <span className="required">*</span>
          <select required value={draft.salutation ?? ''} onChange={(e) => setDraft({ ...draft, salutation: e.target.value as Salutation })}>
            {SALUTATION_OPTIONS.map((value) => <option key={value || 'blank'} value={value}>{value || 'Select salutation'}</option>)}
          </select>
        </label>
        <label>
          Full name <span className="required">*</span>
          <input required value={draft.name} aria-invalid={!editing && duplicateMatches.some((match) => match.nameMatches)} aria-describedby={hasDuplicates ? duplicateNoticeId : undefined} onChange={(e) => {
            setDraft({ ...draft, name: e.target.value });
          }} placeholder="Patient full name" />
        </label>
        <label>
          Doctor / therapist <span className="required">*</span>
          <select
            required
            value={draft.primaryDoctorId || currentUser.id}
            onChange={(e) => setDraft({ ...draft, primaryDoctorId: e.target.value })}
          >
            {doctorOptions.map((profile) => (
              <option key={profile.id} value={profile.id}>{profile.name} — {profile.title}</option>
            ))}
          </select>
        </label>
        <label>
          Phone <span className="required">*</span>
          <input
            required
            type="tel"
            value={draft.phone}
            aria-invalid={!editing && duplicateMatches.some((match) => match.phoneMatches)}
            aria-describedby={hasDuplicates ? duplicateNoticeId : undefined}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            placeholder="+91 …"
          />
        </label>
        <div className="patient-age-fields" role="group" aria-label="Age">
          <label>
            Age (years)
            <input
              type="number"
              min="0"
              max="130"
              step="1"
              value={draft.dateOfBirth ? ageFromDateOfBirth(draft.dateOfBirth).years : draft.age ?? ''}
              onChange={(e) => setDraft({ ...draft, age: e.target.value, dateOfBirth: '' })}
              placeholder="Years"
              disabled={Boolean(draft.dateOfBirth)}
            />
          </label>
          <label>
            Age (months)
            <input
              type="number"
              min="0"
              max="11"
              step="1"
              value={draft.dateOfBirth ? ageFromDateOfBirth(draft.dateOfBirth).months : draft.ageMonths ?? ''}
              onChange={(e) => setDraft({ ...draft, ageMonths: e.target.value, dateOfBirth: '' })}
              placeholder="Months"
              disabled={Boolean(draft.dateOfBirth)}
            />
          </label>
        </div>
        <label>
          Date of birth
          <input
            type="date"
            max={todayStr}
            value={draft.dateOfBirth}
            onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value, age: e.target.value ? '' : draft.age, ageMonths: e.target.value ? '' : draft.ageMonths })}
          />
          {draft.dateOfBirth && (
            <span className="dob-age-hint">Age: <strong>{patientAgeValue(draft)}</strong></span>
          )}
        </label>
        <label>
          Occupation
          <input value={draft.occupation ?? ''} onChange={(e) => setDraft({ ...draft, occupation: e.target.value })} placeholder="Occupation / work" />
        </label>
        <label>
          Address
          <input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Street, city, pin code" />
        </label>
        <label>
          Referral source
          <select
            value={isCustomReferralSource ? CUSTOM_REFERRAL_SOURCE : draft.referralSource}
            onChange={(e) => {
              if (e.target.value === CUSTOM_REFERRAL_SOURCE) {
                setReferralMode('custom');
                setDraft({ ...draft, referralSource: '' });
                return;
              }
              setReferralMode('preset');
              setDraft({ ...draft, referralSource: e.target.value });
            }}
          >
            <option value="">Select referral source</option>
            {REFERRAL_SOURCE_OPTIONS.map((source) => <option key={source} value={source}>{source}</option>)}
            <option value={CUSTOM_REFERRAL_SOURCE}>Enter manually</option>
          </select>
          {isCustomReferralSource && (
            <input
              value={draft.referralSource}
              onChange={(e) => setDraft({ ...draft, referralSource: e.target.value })}
              placeholder="Enter referral source"
              style={{ marginTop: 8 }}
            />
          )}
        </label>
        <label>
          Emergency contact
          <input value={draft.emergencyContact} onChange={(e) => setDraft({ ...draft, emergencyContact: e.target.value })} placeholder="Name and phone" />
        </label>
      </div>
    </PatientFormSection>
  );
}
