import { Activity, Calendar, Check, ChevronRight, ClipboardList, Clock, Home, Phone, Plus, Trash2, UserCheck, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatCurrency, formatDateTime, nameInitial, statusLabel } from '../../../lib/formatting';
import type { AppData, HomeVisitDetails, Patient, Profile, SessionStatus, TherapySession } from '../../../types';
import { patientCaseCondition, patientDisplayName, sessionDoctorName } from '../../patients/patientSelectors';
import { CombinedTherapySummary } from '../../therapy/CombinedTherapySummary';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';
import { editSessionTitle } from '../bulkSessionUpdates';
import { type CompletionFormData, completionFormFromSession } from '../completion/completion';
import type { BulkEditTarget } from '../types';
import { PaymentBadge } from './PaymentBadge';

export function HomeVisitPatientCard({ gpId, isOpen, allCompleted, toggleExpand, patient, onOpenPatient, age, hvd, doctorName, next, total, scheduled, completed, missed, scheduleMoreForPatient, bulkEditableSessions, setBulkEditTarget, sessions, staff, data, setEditingSession, setCompletingId, setCompletionData, onChangeStatus, onDeleteSession }: {
  gpId: string;
  isOpen: boolean;
  allCompleted: boolean;
  toggleExpand: (id: string) => void;
  patient: Patient | undefined;
  onOpenPatient: (patientId: string) => void;
  age: string;
  hvd: HomeVisitDetails | undefined;
  doctorName: string;
  next: TherapySession;
  total: number;
  scheduled: number;
  completed: number;
  missed: number;
  scheduleMoreForPatient: (nextPatientId: string) => void;
  bulkEditableSessions: TherapySession[];
  setBulkEditTarget: Dispatch<SetStateAction<BulkEditTarget | null>>;
  sessions: TherapySession[];
  staff: Profile[];
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "payments">;
  setEditingSession: Dispatch<SetStateAction<TherapySession | null>>;
  setCompletingId: Dispatch<SetStateAction<string | null>>;
  setCompletionData: Dispatch<SetStateAction<CompletionFormData>>;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <div key={gpId} className={`hv-patient-card${isOpen ? ' open' : ''}${allCompleted ? ' all-completed' : ''}`}>
      {/* ── Collapsed header (always visible) ── */}
      <div
        className="hv-card-header"
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => toggleExpand(gpId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleExpand(gpId);
          }
        }}
      >
        <button
          type="button"
          className="hv-card-avatar hv-profile-trigger"
          title="Open patient profile"
          onClick={(e) => {
            e.stopPropagation();
            patient && onOpenPatient(patient.id);
          }}
        >
          {nameInitial(patient?.name)}
        </button>

        <div className="hv-card-main">
          <div className="hv-card-name-row">
            <button
              type="button"
              className="hv-card-name"
              title="Open patient profile"
              onClick={(e) => {
                e.stopPropagation();
                patient && onOpenPatient(patient.id);
              }}
            >
              {patient ? patientDisplayName(patient) : 'Unknown patient'}
            </button>
            {patient?.gender && <span className="hv-detail-chip">{patient.gender}</span>}
            {age && <span className="hv-detail-chip">{age}</span>}
            {(patient ? patientCaseCondition(patient) : hvd?.condition) && (
              <span className="hv-detail-chip hv-chip-condition">{patient ? patientCaseCondition(patient) : hvd?.condition}</span>
            )}
            {allCompleted && (
              <span className="hv-detail-chip hv-chip-completed"><Check size={11} /> All scheduled sessions done</span>
            )}
          </div>

          <div className="hv-card-meta-row">
            {patient?.phone && (
              <span className="hv-meta-item"><Phone size={11} /> {patient.phone}</span>
            )}
            {doctorName && (
              <span className="hv-meta-item"><UserCheck size={11} /> Doctor: {doctorName}</span>
            )}
            {hvd?.homeVisitStartDate && (
              <span className="hv-meta-item"><Calendar size={11} /> Since {hvd.homeVisitStartDate}</span>
            )}
            {hvd?.caregiverName && (
              <span className="hv-meta-item"><UserCheck size={11} /> {hvd.caregiverName}
                {hvd.caregiverRelation ? ` (${hvd.caregiverRelation})` : ''}
                {hvd.caregiverPhone ? ` · ${hvd.caregiverPhone}` : ''}
              </span>
            )}
            {next
              ? <span className="hv-meta-item hv-meta-next"><Activity size={11} /> Next: {formatDateTime(next.scheduledAt)}</span>
              : allCompleted
                ? <span className="hv-meta-item hv-meta-complete"><Check size={11} /> Ready to schedule more</span>
                : <span className="hv-meta-item hv-meta-none">No upcoming visit</span>
            }
          </div>
        </div>

        {/* Stats */}
        <div className="hv-card-stats">
          <div className="hv-stat-pill hv-stat-total"><Home size={11} />{total}</div>
          <div className="hv-stat-pill hv-stat-sched"><Activity size={11} />{scheduled}</div>
          <div className="hv-stat-pill hv-stat-done"><Check size={11} />{completed}</div>
          {missed > 0 && <div className="hv-stat-pill hv-stat-miss"><X size={11} />{missed}</div>}
        </div>

        {/* Controls */}
        <div className="hv-card-controls">
          <button
            type="button"
            className={`hv-action-icon${allCompleted ? ' primary' : ''}`}
            title="Schedule more"
            aria-label={`Schedule more for ${patient ? patientDisplayName(patient) : 'patient'}`}
            onClick={(e) => {
              e.stopPropagation();
              scheduleMoreForPatient(gpId);
            }}
          >
            <Plus size={15} />
          </button>
          {bulkEditableSessions.length >= 2 && (
            <button
              type="button"
              className="hv-action-icon"
              title={`Bulk edit ${bulkEditableSessions.length} sessions`}
              aria-label={`Bulk edit ${bulkEditableSessions.length} sessions for ${patient ? patientDisplayName(patient) : 'patient'}`}
              onClick={(e) => {
                e.stopPropagation();
                setBulkEditTarget({
                  patientName: patient ? patientDisplayName(patient) : 'Patient',
                  sessionType: 'home',
                  sessions: bulkEditableSessions,
                });
              }}
            >
              <ClipboardList size={15} />
            </button>
          )}
          <ChevronRight size={17} className={`hv-chevron${isOpen ? ' rotated' : ''}`} aria-hidden="true" />
        </div>
      </div>

      {/* ── Expanded sessions ── */}
      {isOpen && (
        <div className="hv-sessions-body">
          {sessions.map((session) => (
            <div key={session.id} className="hv-session-row">
              <div className="hv-session-left">
                <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                <div className="hv-session-info">
                  <TherapyTypeSummary value={session.therapyType} compact />
                  {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                  {session.problem && <span className="hv-session-note">Condition: {session.problem}</span>}
                  <span className="hv-session-time"><Clock size={10} /> {formatDateTime(session.scheduledAt)}</span>
                  {sessionDoctorName(session, patient, staff) && (
                    <span className="hv-session-note">Doctor: {sessionDoctorName(session, patient, staff)}</span>
                  )}
                  {session.notes && <span className="hv-session-note">{session.notes}</span>}
                </div>
              </div>
              <div className="hv-session-right">
                <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                {session.amountCollected !== null && (
                  <span className={`revenue-badge${session.status === 'scheduled' ? ' est' : ''}`}>
                    {session.status === 'scheduled' ? 'Est. ' : ''}{formatCurrency(session.amountCollected)}
                  </span>
                )}
                <PaymentBadge session={session} payments={data.payments} />
                <div className="hv-session-actions">
                  <button className="secondary-button icon-only" title={editSessionTitle(session.status)}
                    onClick={() => setEditingSession(session)}>
                    <ClipboardList size={12} />
                  </button>
                  {session.status === 'scheduled' && (
                    <>
                      <button className="primary-button icon-only" title="Mark complete"
                        onClick={() => {
                          setCompletingId(session.id);
                          setCompletionData(completionFormFromSession(session, data.therapySessions));
                        }}>
                        <Check size={12} />
                      </button>
                      <button className="ghost-button icon-only" title="No show"
                        onClick={() => onChangeStatus(session.id, 'no_show')}>NS</button>
                      <button className="ghost-button icon-only" title="Cancel"
                        onClick={() => onChangeStatus(session.id, 'cancelled')}><X size={12} /></button>
                    </>
                  )}
                  <button className="danger-button icon-only" title="Delete scheduled session"
                    onClick={() => void onDeleteSession(session.id)}><Trash2 size={12} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
