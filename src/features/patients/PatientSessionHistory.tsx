import { Activity, CalendarDays, Check, ChevronRight, ClipboardList, Clock, Home, Stethoscope, Trash2, UserCheck } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { parseScheduledAt } from '../../lib/datetime';
import { formatCurrency, formatDateTime, statusLabel } from '../../lib/formatting';
import type { AppData, Patient, Profile, TherapySession } from '../../types';
import { editSessionTitle } from '../sessions/bulkSessionUpdates';
import { PaymentBadge } from '../sessions/components/PaymentBadge';
import { TherapyTypeSummary } from '../therapy/TherapyTypeSummary';
import { sessionDoctorName } from './patientSelectors';

export function PatientSessionHistory({ patientSessions, completedSessions, scheduledSessions, clinicSessions, homeVisitSessions, patient, staff, data, setEditingSession, onDeleteSession }: {
  patientSessions: TherapySession[];
  completedSessions: TherapySession[];
  scheduledSessions: TherapySession[];
  clinicSessions: TherapySession[];
  homeVisitSessions: TherapySession[];
  patient: Patient;
  staff: Profile[];
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "payments">;
  setEditingSession: Dispatch<SetStateAction<TherapySession | null>>;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <section className="panel pp-section pp-sessions-panel">
      <details className="pp-sessions-disclosure">
        <summary>
          <div className="pp-sessions-summary-head">
            <div>
              <h3>Session summary</h3>
              <p>{patientSessions.length} sessions · {completedSessions.length} completed · {scheduledSessions.length} scheduled</p>
            </div>
            <span className="pp-expand-pill"><ChevronRight size={14} /> View details</span>
          </div>
          <div className="pp-session-summary-grid">
            <div className="pp-session-summary-card">
              <CalendarDays size={15} />
              <span>Total</span>
              <strong>{patientSessions.length}</strong>
            </div>
            <div className="pp-session-summary-card">
              <Check size={15} />
              <span>Completed</span>
              <strong>{completedSessions.length}</strong>
            </div>
            <div className="pp-session-summary-card">
              <Activity size={15} />
              <span>Scheduled</span>
              <strong>{scheduledSessions.length}</strong>
            </div>
            <div className="pp-session-summary-card">
              <Stethoscope size={15} />
              <span>Mix</span>
              <strong>{clinicSessions.length} / {homeVisitSessions.length}</strong>
            </div>
          </div>
        </summary>
        {patientSessions.length === 0 ? (
          <EmptyState message="No sessions recorded yet." />
        ) : (
          <div className="pp-session-list">
            {patientSessions.map((session) => {
              const sessionDoctor = sessionDoctorName(session, patient, staff);
              return (
                <div key={session.id} className={`pp-session-item status-${session.status}`}>
                  <div className="pp-session-date">
                    <span className="pp-session-day">{new Intl.DateTimeFormat('en', { day: 'numeric' }).format(parseScheduledAt(session.scheduledAt))}</span>
                    <span className="pp-session-mon">{new Intl.DateTimeFormat('en', { month: 'short' }).format(parseScheduledAt(session.scheduledAt))}</span>
                  </div>
                  <div className="pp-session-body">
                    <div className="pp-session-top">
                      <TherapyTypeSummary value={session.therapyType} compact />
                      <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                    </div>
                    <div className="pp-session-meta">
                      {session.sessionType === 'home'
                        ? <span className="badge badge-amber"><Home size={10} /> Home</span>
                        : <span className="badge badge-teal"><Stethoscope size={10} /> Clinic</span>}
                      <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                      <span className="pp-session-time"><Clock size={10} /> {formatDateTime(session.scheduledAt)}</span>
                      {sessionDoctor && <span className="pp-session-time"><UserCheck size={10} /> {sessionDoctor}</span>}
                    </div>
                    {session.treatmentNotes && (
                      <p className="pp-session-notes">{session.treatmentNotes}</p>
                    )}
                  </div>
                  {session.amountCollected !== null && session.status === 'completed' && (
                    <span className="revenue-badge pp-session-amount">{formatCurrency(session.amountCollected)}</span>
                  )}
                  {session.amountCollected !== null && session.status === 'scheduled' && (
                    <span className="revenue-badge est pp-session-amount">Est. {formatCurrency(session.amountCollected)}</span>
                  )}
                  <PaymentBadge session={session} payments={data.payments} />
                  <div className="pp-session-actions">
                    <button
                      className="secondary-button icon-only"
                      title={editSessionTitle(session.status)}
                      onClick={() => setEditingSession(session)}
                    >
                      <ClipboardList size={12} />
                    </button>
                    {session.status === 'scheduled' && (
                      <button
                        className="danger-button icon-only"
                        title="Delete scheduled session"
                        onClick={() => void onDeleteSession(session.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </details>
    </section>
  );
}
