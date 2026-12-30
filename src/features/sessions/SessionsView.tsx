import { Activity, Check, ClipboardList, DollarSign, Plus, Search, TrendingUp, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { NavIntent } from '../../app/navigation';
import { InvoiceModal } from '../../components/InvoiceModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { MetricCard } from '../../components/ui/MetricCard';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { formatCurrency } from '../../lib/formatting';
import type { InvoiceMode } from '../../lib/invoice';
import { paginateItems } from '../../lib/pagination';
import { type CompletionPayment, normalizeMoney } from '../../lib/payments';
import { type SessionStatusFilter, matchesSessionStatus } from '../../lib/sessionFilters';
import type { AppData, Clinic, Profile, SessionStatus, TherapyLevel, TherapySession } from '../../types';
import { patientDoctorName, sessionDoctorName } from '../patients/patientSelectors';
import { type CompletionFormData, emptyCompletionForm, prepareCompletion } from './completion/completion';
import { PatientSessionGroup } from './components/PatientSessionGroup';
import { SESSION_PATIENT_PAGE_SIZE, SessionPagination } from './components/SessionPagination';
import { BulkEditSessionsModal } from './dialogs/BulkEditSessionsModal';
import { CompleteSessionModal } from './dialogs/CompleteSessionModal';
import { EditSessionModal } from './dialogs/EditSessionModal';
import { RecordSessionModal } from './dialogs/RecordSessionModal';
import { selectPatientGroups } from './sessionSelectors';
import type { BulkEditTarget, CompletionResult } from './types';

export function SessionsView({
  data, allClinics, profiles, intent, onOpenPatient, onUpdateSession, onCompleteSession, onBulkUpdateSessions, onBulkDeleteSessions, onChangeStatus, onDeleteSession, onScheduleNew, onScheduleFromSession, onRecordSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  allClinics: Clinic[];
  profiles: Profile[];
  intent?: NavIntent;
  onOpenPatient: (patientId: string) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onBulkUpdateSessions: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment?: boolean) => void;
  onBulkDeleteSessions: (sessionIds: string[]) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
  onScheduleNew: () => void;
  onScheduleFromSession: (session: TherapySession) => void;
  onRecordSession: (session: Omit<TherapySession, 'id'>) => void;
}) {
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [bulkEditTarget, setBulkEditTarget] = useState<BulkEditTarget | null>(null);
  const [filterStatus, setFilterStatus] = useState<SessionStatusFilter>(intent?.status ?? 'all');
  const [filterLevel, setFilterLevel] = useState<'all' | TherapyLevel>('all');
  const [filterClinic, setFilterClinic] = useState(intent?.clinicId ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionPage, setSessionPage] = useState(1);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [expandedPatients, setExpandedPatients] = useState<Set<string>>(new Set());
  const [invoiceModal, setInvoiceModal] = useState<{
    patientId: string;
    mode?: InvoiceMode;
    sessionId?: string;
  } | null>(null);

  const togglePatient = (patientId: string) =>
    setExpandedPatients((prev) => {
      const next = new Set(prev);
      next.has(patientId) ? next.delete(patientId) : next.add(patientId);
      return next;
    });

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const filteredSessions = data.therapySessions
    .filter((s) => s.sessionType === 'clinic')
    .filter((s) => matchesSessionStatus(s.status, filterStatus))
    .filter((s) => filterLevel === 'all' || s.therapyLevel === filterLevel)
    .filter((s) => !filterClinic || s.clinicId === filterClinic)
    .filter((s) => {
      if (!searchQuery) return true;
      const patient = data.patients.find((p) => p.id === s.patientId);
      return [s.therapyType, patient?.name ?? ''].join(' ').toLowerCase().includes(searchQuery.toLowerCase());
    });

  // Group by patient
  const patientGroups = useMemo(() => selectPatientGroups({ data, filteredSessions }), [filteredSessions, data.patients, data.therapySessions]);
  const clinicPage = paginateItems(patientGroups, sessionPage, SESSION_PATIENT_PAGE_SIZE);
  useEffect(() => {
    if (sessionPage !== clinicPage.page) setSessionPage(clinicPage.page);
  }, [sessionPage, clinicPage.page]);

  const totalScheduled = filteredSessions.filter((s) => s.status === 'scheduled').length;
  const totalCompleted = filteredSessions.filter((s) => s.status === 'completed').length;
  const visiblePatientIds = new Set(filteredSessions.map((s) => s.patientId));
  const totalRevenue = data.payments
    .filter((payment) => visiblePatientIds.has(payment.patientId))
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const estimatedRevenue = filteredSessions
    .filter((s) => s.status === 'scheduled' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);

  const invoicePatient = invoiceModal
    ? data.patients.find((p) => p.id === invoiceModal.patientId)
    : undefined;

  return (
    <>
      {/* Complete session modal */}
      {completingId && (
        <CompleteSessionModal
          title="Complete session"
          subtitle="Record therapy, treatment notes and payment"
          accentClass="modal-accent-green"
          icon="🏁"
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

      {/* Edit session modal */}
      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {/* Record walk-in modal */}
      {showRecordModal && (
        <RecordSessionModal
          data={data}
          onSave={(session) => { onRecordSession(session); setShowRecordModal(false); }}
          onClose={() => setShowRecordModal(false)}
        />
      )}

      {invoiceModal && invoicePatient && (
        <InvoiceModal
          patient={invoicePatient}
          sessions={data.therapySessions}
          payments={data.payments}
          clinics={allClinics}
          profiles={profiles}
          initialMode={invoiceModal.mode}
          initialSessionId={invoiceModal.sessionId}
          onClose={() => setInvoiceModal(null)}
        />
      )}

      <div className="content-stack">
        {/* Summary metrics */}
        <section className="metric-grid metric-grid-5">
          <MetricCard icon={Users} label="Patients" value={patientGroups.length.toString()} accent="teal" />
          <MetricCard icon={Activity} label="Scheduled" value={totalScheduled.toString()} accent="blue" />
          <MetricCard icon={Check} label="Completed" value={totalCompleted.toString()} accent="green" />
          <MetricCard icon={DollarSign} label="Actual revenue" value={formatCurrency(totalRevenue)} accent="green"
            sub="Completed with payment" />
          <MetricCard icon={TrendingUp} label="Estimated revenue" value={estimatedRevenue > 0 ? formatCurrency(estimatedRevenue) : '—'}
            accent="blue" sub="Scheduled (pre-set amount)" />
        </section>

        <section className="panel">
          <div className="sessions-toolbar">
            <PanelTitle title="Clinic sessions by patient" subtitle="Home visits are managed in the Home Visits tab" />
            <div className="toolbar-actions">
              <button className="ghost-button accent" onClick={() => setShowRecordModal(true)}>
                <ClipboardList size={16} /> Record walk-in
              </button>
              <button className="primary-button" onClick={onScheduleNew}>
                <Plus size={16} /> Schedule sessions
              </button>
            </div>
          </div>

          <div className="sessions-filters">
            <div className="search-field">
              <Search size={15} />
              <input
                placeholder="Search patient or therapy…"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSessionPage(1); }}
              />
            </div>
            <select value={filterClinic} onChange={(e) => { setFilterClinic(e.target.value); setSessionPage(1); }}>
              <option value="">All clinics</option>
              {allClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
            </select>
            <select value={filterLevel} onChange={(e) => { setFilterLevel(e.target.value as typeof filterLevel); setSessionPage(1); }}>
              <option value="all">All levels</option>
              <option value="basic">Basic</option>
              <option value="rehab">Rehab</option>
              <option value="advance">Advance</option>
            </select>
            <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value as typeof filterStatus); setSessionPage(1); }}>
              <option value="all">All statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No show</option>
              <option value="missed">Cancelled + no show</option>
            </select>
          </div>

          {patientGroups.length === 0 ? (
            <EmptyState message="No sessions match your filters" />
          ) : (
            <div className="patient-session-groups">
              {clinicPage.items.map((group) => {
                const { patient, patientId, sessions, total, scheduled, completed, cancelled, revenue, next } = group;
                const isExpanded = expandedPatients.has(patientId);
                const doctorName = patientDoctorName(patient, profiles) || sessionDoctorName(next ?? sessions[0], patient, profiles);
                const scheduleTemplate = next ?? [...sessions]
                  .filter((session) => session.status === 'scheduled' || session.status === 'completed')
                  .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
                const bulkEditableSessions = group.sessions;
                return (
                  <PatientSessionGroup
                    patientId={patientId}
                    togglePatient={togglePatient}
                    patient={patient}
                    onOpenPatient={onOpenPatient}
                    sessions={sessions}
                    allClinics={allClinics}
                    doctorName={doctorName}
                    next={next}
                    isExpanded={isExpanded}
                    total={total}
                    scheduled={scheduled}
                    completed={completed}
                    cancelled={cancelled}
                    revenue={revenue}
                    setInvoiceModal={setInvoiceModal}
                    scheduleTemplate={scheduleTemplate}
                    onScheduleFromSession={onScheduleFromSession}
                    bulkEditableSessions={bulkEditableSessions}
                    setBulkEditTarget={setBulkEditTarget}
                    profiles={profiles}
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
          <SessionPagination {...clinicPage} onPageChange={setSessionPage} />
        </section>
      </div>
    </>
  );
}
