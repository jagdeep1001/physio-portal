import { Building2, FileText, Home, Loader2, MapPin, Sparkles, Trash2, Upload, User, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { ACCEPTED_REPORT_TYPES, reportRepository } from '../../data/persistence/reportRepository';
import { formatPatientAge as patientAgeValue } from '../../lib/age';
import { formatDate } from '../../lib/formatting';
import type { PatientDuplicateMatch } from '../../lib/patientDuplicates';
import type { Clinic, Patient, Profile } from '../../types';
import { PatientClinicalFields } from './components/PatientClinicalFields';
import { PatientHomeVisitFields } from './components/PatientHomeVisitFields';
import { PatientPersonalFields } from './components/PatientPersonalFields';
import { emptyHomeVisitDetails, REFERRAL_SOURCE_OPTIONS } from './patientDefaults';
import { PatientFormSection } from './PatientFormSection';
import { isHomeOnlyPatient, patientCaseCondition } from './patientSelectors';
import type { PatientDraft } from './types';
import { usePatientReports } from './usePatientReports';

export function PatientForm({
  title, draft, setDraft, clinics, staff, currentUser, storagePatientId, onSubmit, onCancel, editing,
  mode = 'compact', duplicateMatches = [], onOpenPatient, saving = false, saveError = '',
}: {
  title: string;
  draft: PatientDraft;
  setDraft: (d: PatientDraft) => void;
  clinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  storagePatientId: string;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  editing: boolean;
  mode?: 'entry' | 'compact';
  duplicateMatches?: PatientDuplicateMatch[];
  onOpenPatient?: (patientId: string) => void;
  saving?: boolean;
  saveError?: string;
}) {
  const isEntry = mode === 'entry';
  const hasDuplicates = !editing && duplicateMatches.length > 0;
  const duplicateNoticeId = `patient-duplicates-${storagePatientId}`;
  const { newReport, setNewReport, selectedFile, setSelectedFile, uploadingReport, reportError, fileInputRef, addReport, removeReport } = usePatientReports({ storagePatientId, setDraft, draft });

  const [referralMode, setReferralMode] = useState<'preset' | 'custom'>(
    draft.referralSource && !REFERRAL_SOURCE_OPTIONS.includes(draft.referralSource) ? 'custom' : 'preset'
  );

  const isCustomReferralSource = referralMode === 'custom';

  useEffect(() => {
    if (draft.referralSource && !REFERRAL_SOURCE_OPTIONS.includes(draft.referralSource)) {
      setReferralMode('custom');
    }
  }, [draft.referralSource]);

  const completion = useMemo(() => {
    const checks = [
      Boolean(draft.name.trim()),
      Boolean(draft.phone.trim()),
      isHomeOnlyPatient(draft) ? true : Boolean(draft.clinicId),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [draft]);

  const previewInitials = useMemo(() => {
    const parts = draft.name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
  }, [draft.name]);

  const setClinicPatient = () => {
    setDraft({
      ...draft,
      clinicId: draft.clinicId ?? clinics[0]?.id ?? '',
      homeVisitDetails: undefined,
    });
  };

  const setHomePatient = () => {
    setDraft({
      ...draft,
      clinicId: null,
      homeVisitDetails: draft.homeVisitDetails ?? emptyHomeVisitDetails(),
    });
  };

  const genderOptions: Patient['gender'][] = ['Female', 'Male', 'Other'];
  const activeStaff = staff.filter((profile) => profile.status === 'active');
  const doctorOptions = activeStaff.some((profile) => profile.id === currentUser.id)
    ? activeStaff
    : [currentUser, ...activeStaff];
  const caseListId = `case-options-${storagePatientId}`;

  const reportsBlock = (
    <>
      {!reportRepository.configured && (
        <p className="report-upload-hint">
          Connect Cloudflare R2 to upload PDFs and images. Reports can still be saved with title and notes only.
        </p>
      )}
      {(draft.reports ?? []).length > 0 && (
        <div className={isEntry ? 'pe-reports-list' : 'list'}>
          {(draft.reports ?? []).map((report) => (
            <div key={report.id} className={isEntry ? 'pe-report-chip' : 'list-row compact report-row'}>
              <span>
                <strong>{report.title}</strong>
                <small>{formatDate(report.date)}</small>
                {report.fileName && <small className="report-file-name">{report.fileName}</small>}
              </span>
              <button className="ghost-button icon-only" type="button" onClick={() => removeReport(report.id)} title="Remove">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className={isEntry ? 'pe-add-report' : 'add-report-form'}>
        <input
          placeholder="Report title"
          value={newReport.title}
          onChange={(e) => setNewReport({ ...newReport, title: e.target.value })}
        />
        <input
          type="date"
          value={newReport.date}
          onChange={(e) => setNewReport({ ...newReport, date: e.target.value })}
        />
        <label className="file-upload-field">
          <span>Upload report file (optional)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_REPORT_TYPES}
            disabled={!reportRepository.configured || uploadingReport}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
          {selectedFile && <small className="report-file-name">{selectedFile.name}</small>}
        </label>
        <textarea
          placeholder="Notes (optional)"
          value={newReport.notes}
          onChange={(e) => setNewReport({ ...newReport, notes: e.target.value })}
        />
        {reportError && <p className="report-upload-error">{reportError}</p>}
        <button className="secondary-button" type="button" onClick={() => void addReport()} disabled={uploadingReport}>
          {uploadingReport ? <Loader2 size={14} className="icon-spin" /> : <Upload size={14} />}
          {uploadingReport ? 'Uploading…' : 'Add report'}
        </button>
      </div>
    </>
  );

  return (
    <form
      className={
        isEntry ? 'pe-form'
          : editing ? 'modal-panel patient-edit-modal form-grid'
            : 'panel form-grid'
      }
      onSubmit={onSubmit}
      aria-busy={saving}
    >
      <fieldset disabled={saving} className="patient-form-fields">
        {isEntry ? (
          <>
            <div className="pe-hero">
              <div className="pe-hero-accent" />
              <div className="pe-hero-body">
                <div className="pe-hero-preview">
                  <div className="pe-avatar">{previewInitials}</div>
                  <div>
                    <h1 className="pe-hero-title">{draft.name.trim() || 'New patient'}</h1>
                    <p className="pe-hero-sub">
                      {(patientCaseCondition(draft) || draft.diagnosis).trim() || 'Fill in details below to create the clinical record'}
                    </p>
                    <div className="pe-hero-badges">
                      {draft.homeVisitDetails ? (
                        <span className="pe-hero-badge home"><Home size={12} /> Home only</span>
                      ) : (
                        <span className="pe-hero-badge clinic"><Building2 size={12} /> Clinic patient</span>
                      )}
                      {patientAgeValue(draft) && (
                        <span className="pe-hero-badge">{patientAgeValue(draft)}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="pe-progress-wrap">
                  <div className="pe-progress-label">
                    <span>Profile completion</span>
                    <strong>{completion}%</strong>
                  </div>
                  <div className="pe-progress-track">
                    <div className="pe-progress-fill" style={{ width: `${completion}%` }} />
                  </div>
                </div>
              </div>
            </div>

            <PatientFormSection
              entry
              step={1}
              title="Patient type"
              subtitle="Clinic patients visit a location; home only patients are treated at home"
              icon={MapPin}
            >
              <div className="pe-type-cards">
                <button
                  type="button"
                  className={`pe-type-card${!draft.homeVisitDetails ? ' active' : ''}`}
                  onClick={setClinicPatient}
                >
                  <Building2 size={22} />
                  <strong>Clinic patient</strong>
                  <span>Assigned to a clinic location</span>
                </button>
                <button
                  type="button"
                  className={`pe-type-card${draft.homeVisitDetails ? ' active' : ''}`}
                  onClick={setHomePatient}
                >
                  <Home size={22} />
                  <strong>Home only</strong>
                  <span>No clinic — physiotherapy at home</span>
                </button>
              </div>
              {!draft.homeVisitDetails && (
                <label className="pe-clinic-select">
                  Clinic <span className="required">*</span>
                  <select required value={draft.clinicId ?? ''} onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                    {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              )}
            </PatientFormSection>
          </>
        ) : editing ? (
          <>
            <div className="modal-accent modal-accent-teal" />
            <div className="modal-header">
              <div className="modal-header-icon"><User size={18} /></div>
              <div>
                <h3 className="modal-title">{title}</h3>
                <p className="modal-sub">Update clinical record, home visit details and reports</p>
              </div>
              <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close"><X size={18} /></button>
            </div>
          </>
        ) : (
          <PanelTitle title={title} subtitle="Clinical record details" />
        )}

        <div className={!isEntry && editing ? 'modal-body' : undefined}>
          {editing && !isEntry && (
            <div className="pf-type-row">
              <span className="pf-type-label">Patient type</span>
              <div className="pe-type-cards">
                <button
                  type="button"
                  className={`pe-type-card compact${!draft.homeVisitDetails ? ' active' : ''}`}
                  onClick={setClinicPatient}
                >
                  <Building2 size={18} />
                  <strong>Clinic</strong>
                </button>
                <button
                  type="button"
                  className={`pe-type-card compact${draft.homeVisitDetails ? ' active' : ''}`}
                  onClick={setHomePatient}
                >
                  <Home size={18} />
                  <strong>Home only</strong>
                </button>
              </div>
            </div>
          )}
          <PatientPersonalFields
            isEntry={isEntry}
            editing={editing}
            duplicateNoticeId={duplicateNoticeId}
            hasDuplicates={hasDuplicates}
            draft={draft}
            duplicateMatches={duplicateMatches}
            clinics={clinics}
            onOpenPatient={onOpenPatient}
            setDraft={setDraft}
            genderOptions={genderOptions}
            currentUser={currentUser}
            doctorOptions={doctorOptions}
            isCustomReferralSource={isCustomReferralSource}
            setReferralMode={setReferralMode}
          />

          <PatientClinicalFields isEntry={isEntry} caseListId={caseListId} draft={draft} setDraft={setDraft} />

          {(draft.homeVisitDetails || !isEntry) && (
            <PatientHomeVisitFields isEntry={isEntry} draft={draft} setDraft={setDraft} clinics={clinics} />
          )}

          <PatientFormSection
            entry={isEntry}
            step={draft.homeVisitDetails ? 5 : 4}
            title="Reports"
            subtitle="Upload scans, prescriptions or assessment documents"
            icon={FileText}
          >
            {!isEntry ? (
              <div className="form-section">
                <h3 className="form-section-title"><FileText size={15} /> Reports</h3>
                {reportsBlock}
              </div>
            ) : (
              reportsBlock
            )}
          </PatientFormSection>
        </div>

        {saveError && <p className="patient-save-error" role="alert">{saveError}</p>}
        <div className={isEntry ? 'pe-footer' : editing ? 'modal-footer' : 'button-row'}>
          {isEntry && (
            <div className="pe-footer-meta">
              <Sparkles size={15} />
              <span>{saving ? 'Checking and saving patient...' : hasDuplicates ? 'Existing patient found - open their profile or change the details' : completion === 100 ? 'Ready to save' : `${completion}% complete — fill required fields to save`}</span>
            </div>
          )}
          <div className={isEntry ? 'pe-footer-actions' : undefined}>
            {(isEntry || editing) && (
              <button className="ghost-button" type="button" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button className="primary-button" type="submit" disabled={saving || hasDuplicates}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add patient'}
            </button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
