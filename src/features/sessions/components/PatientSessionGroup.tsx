import { Activity, Building2, Calendar, CalendarDays, Check, ChevronRight, ClipboardList, Clock, DollarSign, FileText, Home, Plus, Receipt, Stethoscope, Trash2, UserCheck, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatSessionTime, sessionDateKey } from '../../../lib/datetime';
import { clinicName, formatCurrency, formatDateTime, nameInitial, statusLabel } from '../../../lib/formatting';
import type { InvoiceMode } from '../../../lib/invoice';
import { formatTherapyTypeDisplay } from '../../../lib/therapy';
import type { AppData, Clinic, Patient, Profile, SessionStatus, TherapySession } from '../../../types';
import { patientDisplayName, sessionDoctorName } from '../../patients/patientSelectors';
import { CombinedTherapySummary } from '../../therapy/CombinedTherapySummary';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';
import { editSessionTitle } from '../bulkSessionUpdates';
import { type CompletionFormData, completionFormFromSession } from '../completion/completion';
import type { BulkEditTarget } from '../types';
import { PaymentBadge } from './PaymentBadge';

export function PatientSessionGroup({ patientId, togglePatient, patient, onOpenPatient, sessions, allClinics, doctorName, next, isExpanded, total, scheduled, completed, cancelled, revenue, setInvoiceModal, scheduleTemplate, onScheduleFromSession, bulkEditableSessions, setBulkEditTarget, profiles, data, setEditingSession, setCompletingId, setCompletionData, onChangeStatus, onDeleteSession }: {
  patientId: string;
  togglePatient: (patientId: string) => void;
  patient: Patient | undefined;
  onOpenPatient: (patientId: string) => void;
  sessions: TherapySession[];
  allClinics: Clinic[];
  doctorName: string;
  next: TherapySession | undefined;
  isExpanded: boolean;
  total: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  revenue: number;
  setInvoiceModal: Dispatch<SetStateAction<{ patientId: string; mode?: InvoiceMode | undefined; sessionId?: string | undefined; } | null>>;
  scheduleTemplate: TherapySession;
  onScheduleFromSession: (session: TherapySession) => void;
  bulkEditableSessions: TherapySession[];
  setBulkEditTarget: Dispatch<SetStateAction<BulkEditTarget | null>>;
  profiles: Profile[];
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "payments">;
  setEditingSession: Dispatch<SetStateAction<TherapySession | null>>;
  setCompletingId: Dispatch<SetStateAction<string | null>>;
  setCompletionData: Dispatch<SetStateAction<CompletionFormData>>;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <div key={patientId} className="patient-session-group">
      <div className="patient-group-header">
        <div
          className="patient-group-header-main"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('button')) return;
            togglePatient(patientId);
          }}
        >
          <button
            className="patient-group-avatar"
            type="button"
            title="Open patient profile"
            aria-label={`Open patient profile for ${patient ? patientDisplayName(patient) : 'unknown patient'}`}
            disabled={!patient}
            onClick={() => patient && onOpenPatient(patient.id)}
          >
            {nameInitial(patient?.name)}
          </button>
          <div className="patient-group-info">
            <strong>
              {patient ? (
                <button
                  className="patient-group-name"
                  type="button"
                  title="Open patient profile"
                  onClick={() => onOpenPatient(patient.id)}
                >
                  {patientDisplayName(patient)}
                </button>
              ) : 'Unknown patient'}
              {patient?.gender && <span className="patient-gender-chip">{patient.gender}</span>}
            </strong>
            <span className="patient-group-clinic">
              <Building2 size={11} />
              {[...new Set(sessions.map((session) => clinicName(allClinics, session.clinicId)))].join(' · ')}
            </span>
            {doctorName && (
              <small><UserCheck size={11} /> Doctor: {doctorName}</small>
            )}
            {next && <small>Next: {formatDateTime(next.scheduledAt)} · {formatTherapyTypeDisplay(next.therapyType)}</small>}
          </div>
          <button
            className="patient-group-expand"
            type="button"
            aria-label={`${isExpanded ? 'Hide' : 'Show'} sessions for ${patient ? patientDisplayName(patient) : 'unknown patient'}`}
            aria-expanded={isExpanded}
            aria-controls={`patient-sessions-${patientId}`}
            onClick={() => togglePatient(patientId)}
          >
            <span className="patient-group-stats">
              <span className="pg-stat total"><CalendarDays size={12} />{total}</span>
              <span className="pg-stat scheduled"><Activity size={12} />{scheduled}</span>
              <span className="pg-stat completed"><Check size={12} />{completed}</span>
              {cancelled > 0 && <span className="pg-stat cancelled"><X size={12} />{cancelled}</span>}
              {revenue > 0 && <span className="pg-stat revenue"><DollarSign size={12} />{formatCurrency(revenue)}</span>}
            </span>
            <span className={`group-chevron ${isExpanded ? 'open' : ''}`}>
              <ChevronRight size={16} />
            </span>
          </button>
        </div>
        {patient && revenue > 0 && (
          <button
            type="button"
            className="secondary-button icon-only patient-group-invoice-btn"
            title="Generate invoice"
            onClick={() => setInvoiceModal({ patientId, mode: 'period' })}
          >
            <FileText size={14} />
          </button>
        )}
        {patient && scheduleTemplate && (
          <button
            type="button"
            className="secondary-button patient-group-schedule-more-btn"
            title="Schedule more sessions for this patient"
            onClick={() => onScheduleFromSession(scheduleTemplate)}
          >
            <Plus size={14} /> Schedule more
          </button>
        )}
        {bulkEditableSessions.length >= 2 && (
          <button
            type="button"
            className="secondary-button patient-group-bulk-btn"
            title="Bulk edit sessions"
            onClick={() => setBulkEditTarget({
              patientName: patient ? patientDisplayName(patient) : 'Patient',
              sessionType: 'clinic',
              sessions: bulkEditableSessions,
            })}
          >
            <ClipboardList size={14} /> Bulk edit ({bulkEditableSessions.length})
          </button>
        )}
      </div>

      {/* Expanded session rows — grouped by date */}
      {isExpanded && (
        <div className="patient-group-sessions" id={`patient-sessions-${patientId}`}>
          {(() => {
            // Group sessions by calendar date
            const byDate = new Map<string, TherapySession[]>();
            sessions.forEach((s) => {
              const key = sessionDateKey(s.scheduledAt);
              if (!byDate.has(key)) byDate.set(key, []);
              byDate.get(key)!.push(s);
            });
            return Array.from(byDate.entries()).map(([dateKey, daySessions]) => {
              const dateLabel = new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(dateKey + 'T12:00'));
              return (
                <div key={dateKey} className="session-date-group">
                  <div className="session-date-header">
                    <Calendar size={12} />
                    {dateLabel}
                    {daySessions.length > 1 && (
                      <span className="session-date-count">{daySessions.length} sessions</span>
                    )}
                  </div>
                  {daySessions.map((session) => (
                    <div key={session.id} className="group-session-row">
                      <div className="group-session-badges">
                        {session.sessionType === 'home'
                          ? <span className="badge badge-amber"><Home size={10} /> Home</span>
                          : <span className="badge badge-teal"><Stethoscope size={10} /> Clinic</span>}
                        <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                      </div>
                      <div className="group-session-info">
                        <TherapyTypeSummary value={session.therapyType} compact />
                        {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                        {session.problem && <small>Condition: {session.problem}</small>}
                        <div className="group-session-meta">
                          <small className="group-session-clinic">
                            <Building2 size={10} /> {clinicName(allClinics, session.clinicId)}
                          </small>
                          <span className="group-session-meta-sep">·</span>
                          <small className="session-slot-time"><Clock size={10} /> {formatSessionTime(session.scheduledAt)}</small>
                          {sessionDoctorName(session, patient, profiles) && (
                            <>
                              <span className="group-session-meta-sep">·</span>
                              <small><UserCheck size={10} /> Doctor: {sessionDoctorName(session, patient, profiles)}</small>
                            </>
                          )}
                        </div>
                        {session.treatmentNotes && <p className="clinical-note">{session.treatmentNotes}</p>}
                      </div>
                      <div className="group-session-right">
                        <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                        {session.amountCollected !== null && (
                          <span className={`revenue-badge${session.status === 'scheduled' ? ' est' : ''}`}>
                            {session.status === 'scheduled' ? 'Est. ' : ''}{formatCurrency(session.amountCollected)}
                          </span>
                        )}
                        <PaymentBadge session={session} payments={data.payments} />
                      </div>
                      <div className="group-session-actions">
                        <button className="secondary-button icon-only" title={editSessionTitle(session.status)} onClick={() => setEditingSession(session)}>
                          <FileText size={13} />
                        </button>
                        {(session.status === 'completed' || session.status === 'scheduled') && (
                          <button
                            className="secondary-button icon-only"
                            title="Schedule more using this session"
                            onClick={() => onScheduleFromSession(session)}
                          >
                            <Plus size={13} />
                          </button>
                        )}
                        {session.status === 'scheduled' && (
                          <>
                            <button className="primary-button icon-only" title="Mark complete"
                              onClick={() => {
                                setCompletingId(session.id);
                                setCompletionData(completionFormFromSession(session, data.therapySessions));
                              }}>
                              <Check size={13} />
                            </button>
                            <button className="ghost-button icon-only" title="No show" onClick={() => onChangeStatus(session.id, 'no_show')}>NS</button>
                            <button className="ghost-button icon-only" title="Cancel" onClick={() => onChangeStatus(session.id, 'cancelled')}><X size={13} /></button>
                            <button className="danger-button icon-only" title="Delete scheduled session" onClick={() => void onDeleteSession(session.id)}><Trash2 size={13} /></button>
                          </>
                        )}
                        {session.status === 'completed' && session.amountCollected !== null && patient && (
                          <button
                            className="secondary-button icon-only"
                            title="Generate invoice"
                            onClick={() => setInvoiceModal({
                              patientId: patient.id,
                              mode: 'single',
                              sessionId: session.id,
                            })}
                          >
                            <Receipt size={13} />
                          </button>
                        )}
                        {session.status !== 'scheduled' && (
                          <button className="danger-button icon-only" title="Delete" onClick={() => onDeleteSession(session.id)}><Trash2 size={13} /></button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            });
          })()}
        </div>
      )}
    </div>
  );
}
