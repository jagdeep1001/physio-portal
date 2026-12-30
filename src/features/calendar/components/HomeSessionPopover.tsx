import { Activity, Check, ClipboardList, Clock, DollarSign, FileText, Home, Trash2, UserCheck, Users, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatSessionTime } from '../../../lib/datetime';
import { formatCurrency, statusLabel } from '../../../lib/formatting';
import type { Patient, SessionStatus, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';
import { editSessionTitle } from '../../sessions/bulkSessionUpdates';
import { CombinedTherapySummary } from '../../therapy/CombinedTherapySummary';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function HomeSessionPopover({ popover, dateDisp, setPopover, onOpenPatient, patient, therapistName, setEditingSession, startCompletion, onChangeStatus, onDeleteSession }: {
  popover: TherapySession;
  dateDisp: string;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
  onOpenPatient: (patientId: string) => void;
  patient: Patient | undefined;
  therapistName: string;
  setEditingSession: Dispatch<SetStateAction<TherapySession | null>>;
  startCompletion: (session: TherapySession) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <div className="cal-popover" onClick={(e) => e.stopPropagation()}>
      <div className={`cal-popover-header home status-${popover.status}`}>
        <div className="cal-popover-title-row">
          <span className="cal-popover-icon"><Home size={16} /></span>
          <div>
            <TherapyTypeSummary value={popover.therapyType} />
            <p className="cal-popover-sub">{dateDisp} · {formatSessionTime(popover.scheduledAt)}</p>
          </div>
        </div>
        <button className="cal-popover-close" onClick={() => setPopover(null)}><X size={16} /></button>
      </div>
      <div className="cal-popover-badges">
        <span className={`status ${popover.status}`}>{statusLabel(popover.status)}</span>
        <span className={`therapy-level-badge ${popover.therapyLevel ?? 'basic'}`}>{popover.therapyLevel ?? 'basic'}</span>
        <span className="badge badge-amber"><Home size={10} />Home visit</span>
      </div>
      <div className="cal-popover-rows">
        {popover.problem && (
          <div className="cal-popover-row"><Activity size={14} /><div>
            <span className="cal-row-label">Condition</span><span className="cal-row-value">{popover.problem}</span>
          </div></div>
        )}
        {popover.combinedTherapies && (
          <div className="cal-popover-row"><Activity size={14} /><div>
            <span className="cal-row-label">Combined therapies</span>
            <CombinedTherapySummary parts={popover.combinedTherapies} />
          </div></div>
        )}
        <div className="cal-popover-row"><Users size={14} /><div>
          <span className="cal-row-label">Patient</span>
          <button className="ghost-link cal-row-value" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
            {patient ? patientDisplayName(patient) : 'Unknown'} ↗
          </button>
        </div></div>
        <div className="cal-popover-row"><UserCheck size={14} /><div>
          <span className="cal-row-label">Doctor / therapist</span>
          <span className="cal-row-value">{therapistName || '—'}</span>
        </div></div>
        <div className="cal-popover-row"><Clock size={14} /><div>
          <span className="cal-row-label">Date &amp; time</span>
          <span className="cal-row-value">{dateDisp} at {formatSessionTime(popover.scheduledAt)}</span>
        </div></div>
        {popover.amountCollected !== null && (
          <div className="cal-popover-row"><DollarSign size={14} /><div>
            <span className="cal-row-label">{popover.status === 'completed' ? 'Fee' : 'Estimated amount'}</span>
            <span className="cal-row-value">{formatCurrency(popover.amountCollected)}</span>
          </div></div>
        )}
        {popover.notes && (
          <div className="cal-popover-row"><FileText size={14} /><div>
            <span className="cal-row-label">Notes</span>
            <span className="cal-row-value">{popover.notes}</span>
          </div></div>
        )}
      </div>
      <div className="cal-popover-actions">
        <button className="secondary-button" onClick={() => { setEditingSession(popover); setPopover(null); }}>
          <ClipboardList size={14} /> {editSessionTitle(popover.status)}
        </button>
        {popover.status === 'scheduled' && (
          <>
            <button className="primary-button" onClick={() => startCompletion(popover)}>
              <Check size={14} /> Mark completed
            </button>
            <button className="ghost-button" onClick={() => { onChangeStatus(popover.id, 'no_show'); setPopover(null); }}>
              No show
            </button>
            <button className="ghost-button" onClick={() => { onChangeStatus(popover.id, 'cancelled'); setPopover(null); }}>
              <X size={14} /> Cancel
            </button>
            <button className="danger-button" onClick={() => { void onDeleteSession(popover.id); setPopover(null); }}>
              <Trash2 size={14} /> Delete
            </button>
          </>
        )}
        <button className="primary-button" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
          <Users size={14} /> View patient
        </button>
      </div>
    </div>
  );
}
