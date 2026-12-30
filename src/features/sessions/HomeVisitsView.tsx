import { Check, Home } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { NavIntent, SchedulePreset } from '../../app/navigation';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { formatPatientAge as patientAgeValue } from '../../lib/age';
import { combinedTherapyTotal, combinedTherapyType, parseCombinedTherapies } from '../../lib/combinedSessions';
import { formatLocalDateTimeFromDate, formatVisitSlotLabel, HOME_VISIT_SLOTS, isHomeVisitSlot, isSchedulableDate } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency, formatDate } from '../../lib/formatting';
import { paginateItems } from '../../lib/pagination';
import { type CompletionPayment } from '../../lib/payments';
import { type SessionStatusFilter, matchesSessionStatus } from '../../lib/sessionFilters';
import { comparePatientsByLatestSession, latestSessionAddedByPatient } from '../../lib/sessionOrdering';
import { formatTherapyTypeDisplay, inferredTherapyLevel, splitTherapyTypes } from '../../lib/therapy';
import type { AppData, CombinedTherapies, Profile, SessionStatus, TherapySession } from '../../types';
import { patientDisplayName, patientDoctorName, sessionDoctorName } from '../patients/patientSelectors';
import { HomeVisitScheduleForm } from '../scheduling/HomeVisitScheduleForm';
import { newHomeScheduleEntry } from '../scheduling/scheduleDefaults';
import type { HomeScheduleEntry, HomeScheduleMode } from '../scheduling/types';
import { type CompletionFormData, emptyCompletionForm, prepareCompletion } from './completion/completion';
import { HomeVisitPatientCard } from './components/HomeVisitPatientCard';
import { SESSION_PATIENT_PAGE_SIZE, SessionPagination } from './components/SessionPagination';
import { BulkEditSessionsModal } from './dialogs/BulkEditSessionsModal';
import { CompleteSessionModal } from './dialogs/CompleteSessionModal';
import { EditSessionModal } from './dialogs/EditSessionModal';
import type { BulkEditTarget, CompletionResult } from './types';

export function HomeVisitsView({
  data, staff, currentUser, preset, intent, onAddSessions, onUpdateSession, onCompleteSession, onBulkUpdateSessions, onBulkDeleteSessions, onChangeStatus, onDeleteSession, onOpenPatient, onClearPreset, onScheduleMixed,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  staff: Profile[];
  currentUser: Profile;
  preset: SchedulePreset;
  intent?: NavIntent;
  onAddSessions: (sessions: Omit<TherapySession, 'id'>[]) => Promise<boolean>;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onBulkUpdateSessions: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment?: boolean) => void;
  onBulkDeleteSessions: (sessionIds: string[]) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenPatient: (patientId: string) => void;
  onClearPreset: () => void;
  onScheduleMixed: (patientId: string) => void;
}) {
  const homeSessions = data.therapySessions.filter((s) => s.sessionType === 'home');
  const homePatientIds = new Set(homeSessions.map((s) => s.patientId));
  const homePatients = data.patients.filter((p) => p.homeVisitDetails || homePatientIds.has(p.id) || p.id === preset.patientId);
  const [patientId, setPatientId] = useState(preset.patientId ?? homePatients[0]?.id ?? '');
  const [therapyType, setTherapyType] = useState('');
  const [scheduleMode, setScheduleMode] = useState<HomeScheduleMode>('single');
  const [sameEntries, setSameEntries] = useState<HomeScheduleEntry[]>(() => [newHomeScheduleEntry(), newHomeScheduleEntry()]);
  const [differentEntries, setDifferentEntries] = useState<HomeScheduleEntry[]>(() => [
    newHomeScheduleEntry(HOME_VISIT_SLOTS[0]), newHomeScheduleEntry(HOME_VISIT_SLOTS[1]),
  ]);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleSuccess, setScheduleSuccess] = useState('');
  const [showScheduleSuccess, setShowScheduleSuccess] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [startDate, setStartDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [visitCount, setVisitCount] = useState<number | ''>(1);
  const [freqDays, setFreqDays] = useState(1);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [bulkEditTarget, setBulkEditTarget] = useState<BulkEditTarget | null>(null);
  const [sessionPage, setSessionPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<SessionStatusFilter>(intent?.status ?? 'all');
  const selectedPatient = data.patients.find((p) => p.id === patientId);
  const assignedStaffId = selectedPatient?.primaryDoctorId || currentUser.id;
  const entries = scheduleMode === 'same' ? sameEntries : differentEntries;
  const setEntries = scheduleMode === 'same' ? setSameEntries : setDifferentEntries;
  const updateEntry = (id: string, updates: Partial<HomeScheduleEntry>) => {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...updates } : entry));
  };
  const addEntry = () => {
    const availableTime = HOME_VISIT_SLOTS.find((slot) => !entries.some((entry) => entry.time === slot));
    if (scheduleMode === 'different' && !availableTime) return;
    setEntries((current) => [...current, newHomeScheduleEntry(availableTime)]);
  };

  useEffect(() => {
    if (preset.patientId) {
      setPatientId(preset.patientId);
      return;
    }
    if (!patientId && homePatients[0]) setPatientId(homePatients[0].id);
  }, [homePatients, patientId, preset.patientId]);

  const submitSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleError('');
    setScheduleSuccess('');
    if (!isSchedulableDate(startDate)) {
      setScheduleError('Enter a valid start date.');
      return;
    }
    if (!patientId || !isHomeVisitSlot(startTime)) {
      setScheduleError('Select a patient and a valid time slot.');
      return;
    }
    let combinedTherapies: CombinedTherapies | undefined;
    if (scheduleMode === 'same') {
      try {
        combinedTherapies = parseCombinedTherapies(entries.map((entry) => ({
          problem: entry.problem, therapyType: entry.therapyType, fee: entry.fee === '' ? NaN : Number(entry.fee),
        })));
      } catch (error) {
        setScheduleError(error instanceof Error ? error.message : 'Unable to schedule the combined session.');
        return;
      }
    }
    if (scheduleMode === 'single' && !therapyType.trim()) {
      setScheduleError('Select a therapy.');
      return;
    }
    if (scheduleMode === 'different') {
      if (entries.length < 2) {
        setScheduleError('Add at least two sessions, or switch to single-visit scheduling.');
        return;
      }
      if (entries.some((entry) =>
        !entry.problem.trim() || !splitTherapyTypes(entry.therapyType).length ||
        entry.fee === '' || !Number.isFinite(Number(entry.fee)) || Number(entry.fee) < 0 ||
        Number(entry.fee) > 99999999 || !isHomeVisitSlot(entry.time)
      )) {
        setScheduleError('Enter a condition, therapy, valid time and nonnegative fee for each session.');
        return;
      }
      if (new Set(entries.map((entry) => entry.time)).size !== entries.length) {
        setScheduleError('Choose a different time for each session.');
        return;
      }
    }

    const count = Math.max(1, Math.min(visitCount === '' ? 1 : visitCount, 60));
    const gap = Math.max(1, freqDays);
    const parsedAmount = amount ? parseFloat(amount) : null;
    const selectedPatient = data.patients.find((p) => p.id === patientId);
    const doctorName = patientDoctorName(selectedPatient, staff) || currentUser.name;
    const totalSessions = scheduleMode === 'different' ? count * entries.length : count;
    const confirmLines = [
      `Schedule ${totalSessions} home visit${totalSessions !== 1 ? 's' : ''}${selectedPatient ? ` for ${selectedPatient.name}` : ''}?`,
      `Doctor / therapist: ${doctorName}`,
      `Start: ${formatDate(startDate)}${scheduleMode === 'different' ? '' : ` at ${formatVisitSlotLabel(startTime)}`}`,
      scheduleMode === 'different' ? `Sessions each day:\n${entries.map((entry) => `${formatVisitSlotLabel(entry.time)} — ${entry.problem.trim()}: ${formatTherapyTypeDisplay(entry.therapyType)} (${formatCurrency(Number(entry.fee))})`).join('\n')}` : null,
      combinedTherapies ? `Same-time therapies: ${combinedTherapies.map((part) => `${part.problem}: ${formatTherapyTypeDisplay(part.therapyType)} (${formatCurrency(part.fee)})`).join('; ')}\nTotal per visit: ${formatCurrency(combinedTherapyTotal(combinedTherapies))}` : null,
      count > 1 ? `Repeat every ${gap} day${gap !== 1 ? 's' : ''} for ${count} visit day${count !== 1 ? 's' : ''}.` : null,
    ].filter(Boolean);
    if (!window.confirm(confirmLines.join('\n'))) return;

    const base = {
      patientId,
      clinicId: null,
      sessionType: 'home' as const,
      assignedStaffId,
      status: 'scheduled' as const,
      completedAt: null,
      notes,
      treatmentNotes: '',
      amountCollected: parsedAmount,
    };

    const sessions: Omit<TherapySession, 'id'>[] = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(`${startDate}T${startTime}`);
      d.setDate(d.getDate() + i * gap);
      if (scheduleMode === 'different') {
        for (const entry of entries) sessions.push({
          ...base,
          scheduledAt: formatLocalDateTimeFromDate(d, entry.time),
          problem: entry.problem.trim(),
          therapyType: entry.therapyType.trim(),
          therapyLevel: inferredTherapyLevel(entry.therapyType),
          amountCollected: Number(entry.fee),
        });
      } else {
        sessions.push({
          ...base,
          scheduledAt: formatLocalDateTimeFromDate(d, startTime),
          therapyType: combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType.trim(),
          therapyLevel: inferredTherapyLevel(combinedTherapies ? combinedTherapyType(combinedTherapies) : therapyType),
          ...(combinedTherapies ? { combinedTherapies, amountCollected: combinedTherapyTotal(combinedTherapies) } : {}),
        });
      }
    }
    setScheduling(true);
    const saved = await onAddSessions(sessions);
    setScheduling(false);
    if (!saved) setScheduleError('Unable to schedule visits. Check the error notice and try again.');
    else {
      setScheduleSuccess(`Scheduled ${totalSessions} home session${totalSessions === 1 ? '' : 's'}${selectedPatient ? ` for ${patientDisplayName(selectedPatient)}` : ''}.`);
      setShowScheduleSuccess(true);
    }
  };

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const latestHomeSession = latestSessionAddedByPatient(homeSessions);
  const patientHomeSessions = (id: string) => homeSessions.filter((s) => s.patientId === id);
  const visibleHomeSessions = homeSessions.filter((s) => matchesSessionStatus(s.status, filterStatus));
  const groups = Array.from(
    visibleHomeSessions.reduce((map, session) => {
      if (!map.has(session.patientId)) map.set(session.patientId, []);
      map.get(session.patientId)!.push(session);
      return map;
    }, new Map<string, TherapySession[]>())
  ).map(([id, sessions]) => {
    const patient = data.patients.find((p) => p.id === id);
    const sorted = [...sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return {
      patient,
      patientId: id,
      sessions: sorted,
      total: sessions.length,
      scheduled: sessions.filter((s) => s.status === 'scheduled').length,
      completed: sessions.filter((s) => s.status === 'completed').length,
      missed: sessions.filter((s) => s.status === 'cancelled' || s.status === 'no_show').length,
      // The completed/next indicators describe the patient overall, not just the filtered sessions.
      allCompleted: patientHomeSessions(id).every((s) => s.status !== 'scheduled'),
      next: patientHomeSessions(id)
        .filter((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr)
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0],
    };
  }).sort((a, b) => comparePatientsByLatestSession(
    { patientId: a.patientId, name: a.patient?.name ?? '' },
    { patientId: b.patientId, name: b.patient?.name ?? '' },
    latestHomeSession,
  ));
  const homePage = paginateItems(groups, sessionPage, SESSION_PATIENT_PAGE_SIZE);
  useEffect(() => {
    if (sessionPage !== homePage.page) setSessionPage(homePage.page);
  }, [sessionPage, homePage.page]);

  // Which patient cards are expanded to show sessions
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const scheduleMoreForPatient = (nextPatientId: string) => {
    setPatientId(nextPatientId);
    setVisitCount(1);
    setStartDate(todayStr);
    setStartTime('09:00');
    requestAnimationFrame(() => {
      document.querySelector('.home-visit-scheduler')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="content-stack">
      {showScheduleSuccess && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowScheduleSuccess(false); }}>
          <div
            className="modal-panel schedule-success-modal"
            style={{ maxWidth: 440 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-schedule-success-title"
            aria-describedby="home-schedule-success-message"
            onKeyDown={(e) => { if (e.key === 'Escape') setShowScheduleSuccess(false); }}
          >
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Check size={18} /></div>
              <h3 className="modal-title" id="home-schedule-success-title">Sessions scheduled</h3>
            </div>
            <div className="modal-body">
              <p className="schedule-success-msg" id="home-schedule-success-message">{scheduleSuccess}</p>
            </div>
            <div className="modal-footer">
              <button className="primary-button" type="button" autoFocus onClick={() => setShowScheduleSuccess(false)}>
                <Check size={14} /> Done
              </button>
            </div>
          </div>
        </div>
      )}
      {completingId && (
        <CompleteSessionModal
          title="Complete home visit"
          subtitle="Record therapy, treatment notes and amount collected"
          accentClass="modal-accent-teal"
          icon={<Home size={18} />}
          data={completionData}
          onChange={(updates) => setCompletionData((prev) => ({ ...prev, ...updates }))}
          onSubmit={submitCompletion}
          onClose={() => { setCompletingId(null); setCompletionData(emptyCompletionForm()); }}
        />
      )}

      {bulkEditTarget && (
        <BulkEditSessionsModal
          target={bulkEditTarget}
          clinics={data.clinics}
          onApply={(items, receivePayment) => { void onBulkUpdateSessions(items, receivePayment); setBulkEditTarget(null); }}
          onDeleteAll={(ids) => { void onBulkDeleteSessions(ids); setBulkEditTarget(null); }}
          onClose={() => setBulkEditTarget(null)}
        />
      )}

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      <HomeVisitScheduleForm
        onScheduleMixed={onScheduleMixed}
        patientId={patientId}
        preset={preset}
        onClearPreset={onClearPreset}
        homePatients={homePatients}
        submitSchedule={submitSchedule}
        setPatientId={setPatientId}
        selectedPatient={selectedPatient}
        staff={staff}
        currentUser={currentUser}
        scheduleMode={scheduleMode}
        scheduling={scheduling}
        setScheduleMode={setScheduleMode}
        setScheduleError={setScheduleError}
        setScheduleSuccess={setScheduleSuccess}
        therapyType={therapyType}
        setTherapyType={setTherapyType}
        addEntry={addEntry}
        entries={entries}
        setEntries={setEntries}
        updateEntry={updateEntry}
        startDate={startDate}
        setStartDate={setStartDate}
        startTime={startTime}
        setStartTime={setStartTime}
        visitCount={visitCount}
        setVisitCount={setVisitCount}
        freqDays={freqDays}
        setFreqDays={setFreqDays}
        amount={amount}
        setAmount={setAmount}
        notes={notes}
        setNotes={setNotes}
        scheduleError={scheduleError}
        scheduleSuccess={scheduleSuccess}
      />

      <section className="panel">
        <div className="sessions-toolbar">
          <PanelTitle
            title="Home visit patients"
            subtitle={`${groups.length} patient${groups.length !== 1 ? 's' : ''} · ${visibleHomeSessions.length} ${filterStatus === 'all' ? 'total' : 'matching'} visits`}
          />
          <select
            className="clinic-filter-select"
            aria-label="Filter home visits by status"
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value as SessionStatusFilter); setSessionPage(1); }}
          >
            <option value="all">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No show</option>
            <option value="missed">Cancelled + no show</option>
          </select>
        </div>
        {groups.length === 0 ? (
          <EmptyState message={homeSessions.length === 0 ? 'No home visits scheduled yet' : 'No home visits match this status'} />
        ) : (
          <div className="hv-patient-list">
            {homePage.items.map((group) => {
              const { patient, patientId: gpId, sessions, total, scheduled, completed, missed, allCompleted, next } = group;
              const isOpen = expandedIds.has(gpId);
              const hvd = patient?.homeVisitDetails;
              const age = patient ? patientAgeValue(patient) : '';
              const doctorName = patientDoctorName(patient, staff) || sessionDoctorName(next ?? sessions[0], patient, staff);
              const bulkEditableSessions = group.sessions;

              return (
                <HomeVisitPatientCard
                  gpId={gpId}
                  isOpen={isOpen}
                  allCompleted={allCompleted}
                  toggleExpand={toggleExpand}
                  patient={patient}
                  onOpenPatient={onOpenPatient}
                  age={age}
                  hvd={hvd}
                  doctorName={doctorName}
                  next={next}
                  total={total}
                  scheduled={scheduled}
                  completed={completed}
                  missed={missed}
                  scheduleMoreForPatient={scheduleMoreForPatient}
                  bulkEditableSessions={bulkEditableSessions}
                  setBulkEditTarget={setBulkEditTarget}
                  sessions={sessions}
                  staff={staff}
                  data={data}
                  setEditingSession={setEditingSession}
                  setCompletingId={setCompletingId}
                  setCompletionData={setCompletionData}
                  onChangeStatus={onChangeStatus}
                  onDeleteSession={onDeleteSession}
                />
              );
            })}
          </div>
        )}
        <SessionPagination {...homePage} onPageChange={setSessionPage} />
      </section>
    </div>
  );
}
