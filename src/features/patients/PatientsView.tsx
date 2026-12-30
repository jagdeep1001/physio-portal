import { Home, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import type { NavIntent } from '../../app/navigation';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { clinicName, nameInitial, statusLabel } from '../../lib/formatting';
import type { AppData, Clinic, Profile } from '../../types';
import { isHomeOnlyPatient, patientCaseSummary, patientDisplayName, patientDoctorName, sessionDoctorName } from './patientSelectors';

export function PatientsView({
  data, allClinics, profiles, intent, onGoToAddPatient, onOpenPatient,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  allClinics: Clinic[];
  profiles: Profile[];
  intent?: NavIntent;
  onGoToAddPatient: () => void;
  onOpenPatient: (patientId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [clinicFilter, setClinicFilter] = useState(intent?.patientScope ?? intent?.clinicId ?? 'all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>(intent?.patientActive ?? 'all');
  const homeVisitPatientIds = new Set(data.therapySessions.filter((s) => s.sessionType === 'home').map((s) => s.patientId));

  const filtered = data.patients
    .filter((p) => {
      if (clinicFilter === 'all') return true;
      if (clinicFilter === 'home') return isHomeOnlyPatient(p);
      if (clinicFilter === 'clinics') return p.clinicId !== null;
      if (clinicFilter === 'home-patients') return Boolean(p.homeVisitDetails) || homeVisitPatientIds.has(p.id);
      return p.clinicId === clinicFilter;
    })
    .filter((p) => activeFilter === 'all' || (activeFilter === 'active' ? p.active : !p.active))
    .filter((p) => [p.name, p.phone, p.caseType, p.condition, p.diagnosis, p.patientHistory].join(' ').toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const aTime = a.createdAt ? Date.parse(a.createdAt) : NaN;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : NaN;
      // Newest patients first; records without a creation date go last.
      return (Number.isFinite(bTime) ? bTime : -Infinity) - (Number.isFinite(aTime) ? aTime : -Infinity)
        || patientDisplayName(a).localeCompare(patientDisplayName(b))
        || a.id.localeCompare(b.id);
    });

  return (
    <section className="panel">
      <div className="toolbar">
        <PanelTitle title="All patients" subtitle={`${filtered.length} of ${data.patients.length} records`} />
        <div className="toolbar-right">
          <div className="search-field">
            <Search size={16} />
            <input placeholder="Search patients…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select
            className="clinic-filter-select"
            value={clinicFilter}
            onChange={(e) => setClinicFilter(e.target.value)}
          >
            <option value="all">All clinics</option>
            <option value="clinics">All clinic patients</option>
            <option value="home">Home only patients</option>
            <option value="home-patients">Home visit patients</option>
            {allClinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            className="clinic-filter-select"
            aria-label="Patient status"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as typeof activeFilter)}
          >
            <option value="all">All patients</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button className="primary-button" type="button" onClick={onGoToAddPatient}>
            <Plus size={16} /> Add patient
          </button>
        </div>
      </div>
      <div className="table">
        {filtered.length === 0 ? (
          <EmptyState message="No patients found" />
        ) : (
          filtered.map((patient) => {
            const sessions = data.therapySessions.filter((s) => s.patientId === patient.id);
            const lastSession = sessions.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
            const homeOnly = isHomeOnlyPatient(patient);
            const hasHomeSessions = sessions.some((s) => s.sessionType === 'home');
            const doctorName = patientDoctorName(patient, profiles) || sessionDoctorName(lastSession, patient, profiles);
            return (
              <button key={patient.id} className="table-row patient-row" onClick={() => onOpenPatient(patient.id)}>
                <span className={`patient-avatar${homeOnly ? ' patient-avatar-home' : ''}`}>{nameInitial(patient.name)}</span>
                <span>
                  <strong className="patient-name-row">
                    {patientDisplayName(patient)}
                    <span className="patient-gender-chip">{patient.gender}</span>
                    {homeOnly && <span className="home-badge-sm" title="Home only patient"><Home size={10} /></span>}
                  </strong>
                  <small>{patientCaseSummary(patient)}{doctorName ? ` · Doctor: ${doctorName}` : ''}</small>
                </span>
                <span>
                  {homeOnly ? (
                    <span className="home-only-label"><Home size={11} /> Home only</span>
                  ) : (
                    <>
                      {clinicName(allClinics, patient.clinicId)}
                      {hasHomeSessions && <span className="home-badge-sm" title="Has home visits"><Home size={10} /></span>}
                    </>
                  )}
                </span>
                <span>{patient.phone}</span>
                <span>
                  {lastSession ? (
                    <span className={`status ${lastSession.status}`}>{statusLabel(lastSession.status)}</span>
                  ) : (
                    <small>No sessions</small>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
