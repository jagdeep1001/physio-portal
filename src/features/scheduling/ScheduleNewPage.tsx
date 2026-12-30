import { CalendarDays, Check, ChevronLeft } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { SchedulePreset } from '../../app/navigation';
import { parseCombinedTherapies } from '../../lib/combinedSessions';
import { sessionDateKey, sessionTimeKey } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatDateTime } from '../../lib/formatting';
import { applySessionLocations, sessionLocationValue } from '../../lib/sessionLocations';
import { formatTherapyTypeDisplay, splitTherapyTypes } from '../../lib/therapy';
import type { AppData, CombinedTherapies, Profile, SessionType, TherapySession } from '../../types';
import { patientDisplayName, patientDoctorName } from '../patients/patientSelectors';
import { amountInputValue } from '../sessions/completion/completion';
import { buildScheduledSessions } from './buildScheduledSessions';
import { generateDates } from './generateDates';
import { ScheduleConfigurationForm } from './ScheduleConfigurationForm';
import { newHomeScheduleEntry } from './scheduleDefaults';
import { SchedulePreview } from './SchedulePreview';
import type { FrequencyUnit, HomeScheduleEntry, HomeScheduleMode, ScheduleMode } from './types';

export function ScheduleNewPage({
  data, staff, currentUser, preset, onAddSessions, onBack, onClearPreset,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  staff: Profile[];
  currentUser: Profile;
  preset: SchedulePreset;
  onAddSessions: (sessions: Omit<TherapySession, 'id'>[]) => Promise<boolean>;
  onBack: () => void;
  onClearPreset: () => void;
}) {
  const activeClinics = data.clinics.filter((clinic) => clinic.active);
  const templateSession = preset.templateSessionId
    ? data.therapySessions.find((session) => session.id === preset.templateSessionId)
    : undefined;
  const [patientId, setPatientId] = useState(preset.patientId ?? templateSession?.patientId ?? data.patients[0]?.id ?? '');
  const sessionType: SessionType = 'clinic';
  const [defaultLocation, setDefaultLocation] = useState(() => templateSession
    ? sessionLocationValue(templateSession)
    : preset.sessionType === 'home' ? 'home' : data.patients.find((patient) => patient.id === patientId)?.clinicId ?? 'home');
  const [locationOverrides, setLocationOverrides] = useState<Record<string, string>>({});
  const [therapyType, setTherapyType] = useState(templateSession?.therapyType ?? '');
  const [scheduleMode, setScheduleMode] = useState<HomeScheduleMode>('single');
  const [sameEntries, setSameEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry(), newHomeScheduleEntry()]);
  const [differentEntries, setDifferentEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry('09:00'), newHomeScheduleEntry('11:00')]);
  const [scheduleError, setScheduleError] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState(templateSession?.assignedStaffId || currentUser.id);
  const [notes, setNotes] = useState(templateSession?.notes ?? '');
  const [amountPerSession, setAmountPerSession] = useState(templateSession?.amountCollected != null ? amountInputValue(templateSession.amountCollected) : '');

  // Scheduling config
  const [mode, setMode] = useState<ScheduleMode>('count');
  const [startDate, setStartDate] = useState(templateSession ? sessionDateKey(templateSession.scheduledAt) : todayStr);
  const [startTime, setStartTime] = useState(templateSession ? sessionTimeKey(templateSession.scheduledAt) : '09:00');
  const [countConfig, setCountConfig] = useState({ count: 1, freqValue: 1, freqUnit: 'days' as FrequencyUnit });
  const [rangeConfig, setRangeConfig] = useState({ endDate: '', freqValue: 1, freqUnit: 'days' as FrequencyUnit });

  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successCount, setSuccessCount] = useState(0);
  const selectedPatient = data.patients.find((p) => p.id === patientId);
  const selectedPatientDoctorName = patientDoctorName(selectedPatient, staff);
  const entries = scheduleMode === 'same' ? sameEntries : differentEntries;
  const setEntries = scheduleMode === 'same' ? setSameEntries : setDifferentEntries;
  const updateEntry = (id: string, updates: Partial<HomeScheduleEntry>) =>
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...updates } : entry));
  const addEntry = () => setEntries((current) => [...current, newHomeScheduleEntry('')]);

  useEffect(() => {
    const location = templateSession && templateSession.patientId === selectedPatient?.id
      ? sessionLocationValue(templateSession)
      : preset.patientId === selectedPatient?.id && preset.sessionType === 'home'
        ? 'home'
        : selectedPatient?.clinicId ?? 'home';
    setDefaultLocation(location);
    setLocationOverrides({});
  }, [selectedPatient?.id, selectedPatient?.clinicId, templateSession, preset.patientId, preset.sessionType]);

  const finishScheduling = useCallback(() => {
    setConfirmed(false);
    setSuccessCount(0);
    onBack();
  }, [onBack]);

  useEffect(() => {
    if (!confirmed) return;
    const timer = window.setTimeout(finishScheduling, 3500);
    return () => clearTimeout(timer);
  }, [confirmed, finishScheduling]);

  // Sync preset
  useEffect(() => {
    if (preset.patientId) setPatientId(preset.patientId);
  }, [preset.patientId]);

  useEffect(() => {
    if (!templateSession) return;
    setPatientId(templateSession.patientId);
    setTherapyType(templateSession.therapyType);
    setAssignedStaffId(templateSession.assignedStaffId || currentUser.id);
    setNotes(templateSession.notes ?? '');
    setAmountPerSession(templateSession.amountCollected != null ? amountInputValue(templateSession.amountCollected) : '');
    setStartDate(sessionDateKey(templateSession.scheduledAt));
    setStartTime(sessionTimeKey(templateSession.scheduledAt));
    setScheduleMode('single');
  }, [currentUser.id, templateSession]);

  useEffect(() => {
    if (templateSession?.assignedStaffId) {
      setAssignedStaffId(templateSession.assignedStaffId);
    } else if (selectedPatient?.primaryDoctorId) {
      setAssignedStaffId(selectedPatient.primaryDoctorId);
    } else {
      setAssignedStaffId(currentUser.id);
    }
  }, [currentUser.id, selectedPatient?.primaryDoctorId, templateSession?.assignedStaffId]);

  const previewDates = useMemo(
    () => generateDates(mode, startDate, scheduleMode === 'different' ? '09:00' : startTime, countConfig, rangeConfig),
    [mode, startDate, startTime, countConfig, rangeConfig, scheduleMode]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleError('');
    if (!selectedPatient || previewDates.length === 0) {
      setScheduleError('Select a patient and valid schedule.');
      return;
    }
    if (scheduleMode === 'single' && !therapyType.trim()) {
      setScheduleError('Select a therapy.');
      return;
    }
    let combinedTherapies: CombinedTherapies | undefined;
    if (scheduleMode === 'same') {
      try {
        combinedTherapies = parseCombinedTherapies(entries.map((entry) => ({
          problem: entry.problem, therapyType: entry.therapyType, fee: entry.fee === '' ? NaN : Number(entry.fee),
        })));
      } catch (error) {
        setScheduleError(error instanceof Error ? error.message : 'Unable to schedule combined therapies.');
        return;
      }
    }
    if (scheduleMode === 'different') {
      if (entries.length < 2) {
        setScheduleError('Add at least two sessions, or switch to single-session scheduling.');
        return;
      }
      if (entries.some((entry) => !entry.problem.trim() || !splitTherapyTypes(entry.therapyType).length ||
        entry.fee === '' || !Number.isFinite(Number(entry.fee)) || Number(entry.fee) < 0 ||
        Number(entry.fee) > 99999999 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time))) {
        setScheduleError('Enter a condition, therapy, valid time and nonnegative fee for each session.');
        return;
      }
      if (new Set(entries.map((entry) => entry.time)).size !== entries.length) {
        setScheduleError('Choose a different time for each session.');
        return;
      }
    }

    const { drafts } = buildScheduledSessions({ patientId, sessionType, assignedStaffId, notes, selectedPatient, amountPerSession, previewDates, scheduleMode, entries, combinedTherapies, therapyType });

    let sessions: Omit<TherapySession, 'id'>[];
    try {
      sessions = applySessionLocations(drafts, defaultLocation, locationOverrides, data.clinics, selectedPatient.clinicId);
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Check the session locations.');
      return;
    }
    const homeCount = sessions.filter((session) => session.sessionType === 'home').length;
    if (!window.confirm(`Schedule ${sessions.length} sessions for ${patientDisplayName(selectedPatient)} (${sessions.length - homeCount} clinic, ${homeCount} home)?`)) return;
    setSubmitting(true);
    const saved = await onAddSessions(sessions);
    setSubmitting(false);
    if (!saved) {
      setScheduleError('Unable to schedule sessions. Check the error notice and try again.');
      return;
    }
    setSuccessCount(sessions.length);
    setConfirmed(true);
    onClearPreset();
  };

  return (
    <div className="content-stack">
      <div className="back-row">
        <button className="ghost-button" type="button" onClick={onBack}>
          <ChevronLeft size={16} /> Back to sessions
        </button>
        {preset.patientId && (
          <div className="preset-notice">
            Scheduling more for {selectedPatient ? patientDisplayName(selectedPatient) : 'patient'}.
            {templateSession
              ? ` Copied ${formatTherapyTypeDisplay(templateSession.therapyType)} from ${formatDateTime(templateSession.scheduledAt)}.`
              : ' Add another slot or future sessions.'}{' '}
            <button type="button" className="ghost-link" onClick={() => { onClearPreset(); setPatientId(data.patients[0]?.id ?? ''); }}>
              Clear
            </button>
          </div>
        )}
      </div>

      {confirmed && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) finishScheduling(); }}>
          <div className="modal-panel schedule-success-modal" style={{ maxWidth: 440 }}>
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Check size={18} /></div>
              <div>
                <h3 className="modal-title">Sessions scheduled</h3>
                <p className="modal-sub">
                  {successCount} session{successCount > 1 ? 's' : ''} created
                  {selectedPatient ? ` for ${selectedPatient.name}` : ''}
                </p>
              </div>
            </div>
            <div className="modal-body">
              <p className="schedule-success-msg">
                Your sessions are saved. Clinic sessions appear in Sessions and home visits appear in Home Visits.
              </p>
            </div>
            <div className="modal-footer">
              <button className="primary-button" type="button" onClick={finishScheduling}>
                <CalendarDays size={14} /> View sessions
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="schedule-new-layout">
        {/* Left: form */}
        <ScheduleConfigurationForm
          handleSubmit={handleSubmit}
          patientId={patientId}
          setPatientId={setPatientId}
          data={data}
          selectedPatient={selectedPatient}
          selectedPatientDoctorName={selectedPatientDoctorName}
          staff={staff}
          assignedStaffId={assignedStaffId}
          currentUser={currentUser}
          defaultLocation={defaultLocation}
          setDefaultLocation={setDefaultLocation}
          setLocationOverrides={setLocationOverrides}
          activeClinics={activeClinics}
          scheduleMode={scheduleMode}
          submitting={submitting}
          setScheduleMode={setScheduleMode}
          setScheduleError={setScheduleError}
          therapyType={therapyType}
          setTherapyType={setTherapyType}
          addEntry={addEntry}
          entries={entries}
          setEntries={setEntries}
          updateEntry={updateEntry}
          setAssignedStaffId={setAssignedStaffId}
          amountPerSession={amountPerSession}
          setAmountPerSession={setAmountPerSession}
          setMode={setMode}
          setCountConfig={setCountConfig}
          mode={mode}
          startDate={startDate}
          setStartDate={setStartDate}
          startTime={startTime}
          setStartTime={setStartTime}
          countConfig={countConfig}
          rangeConfig={rangeConfig}
          setRangeConfig={setRangeConfig}
          notes={notes}
          setNotes={setNotes}
          scheduleError={scheduleError}
          previewDates={previewDates}
        />

        {/* Right: preview */}
        <SchedulePreview
          previewDates={previewDates}
          scheduleMode={scheduleMode}
          entries={entries}
          defaultLocation={defaultLocation}
          data={data}
          selectedPatient={selectedPatient}
          staff={staff}
          assignedStaffId={assignedStaffId}
          selectedPatientDoctorName={selectedPatientDoctorName}
          therapyType={therapyType}
          amountPerSession={amountPerSession}
          locationOverrides={locationOverrides}
          submitting={submitting}
          confirmed={confirmed}
          setLocationOverrides={setLocationOverrides}
          activeClinics={activeClinics}
        />
      </div>
    </div>
  );
}
