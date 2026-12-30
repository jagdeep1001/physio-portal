import { Activity, Building2, ClipboardList, Clock, DollarSign, FileText, Home, Stethoscope, Trash2, Users, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatCurrency, statusLabel } from '../../../lib/formatting';
import type { Clinic, Patient, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';
import { editSessionTitle } from '../../sessions/bulkSessionUpdates';
import { CombinedTherapySummary } from '../../therapy/CombinedTherapySummary';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function ClinicSessionPopover({ isHome, popover, dateDisp, time, setPopover, onOpenPatient, patient, clinic, setEditingSession, onDeleteSession }: {
  isHome: boolean;
  popover: TherapySession;
  dateDisp: string;
  time: string;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
  onOpenPatient: (patientId: string) => void;
  patient: Patient | undefined;
  clinic: Clinic | undefined;
  setEditingSession: Dispatch<SetStateAction<TherapySession | null>>;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <div className="cal-popover" onClick={(e) => e.stopPropagation()}>
      <div className={`cal-popover-header ${isHome ? 'home' : 'clinic'} status-${popover.status}`}>
        <div className="cal-popover-title-row">
          <span className="cal-popover-icon">{isHome ? <Home size={16} /> : <Stethoscope size={16} />}</span>
          <div>
            <TherapyTypeSummary value={popover.therapyType} />
            <p className="cal-popover-sub">{dateDisp} · {time}</p>
          </div>
        </div>
        <button className="cal-popover-close" onClick={() => setPopover(null)}><X size={16} /></button>
      </div>
      <div className="cal-popover-badges">
        <span className={`status ${popover.status}`}>{statusLabel(popover.status)}</span>
        <span className={`therapy-level-badge ${popover.therapyLevel ?? 'basic'}`}>{popover.therapyLevel ?? 'basic'}</span>
        <span className={`badge ${isHome ? 'badge-amber' : 'badge-teal'}`}>
          {isHome ? <Home size={10} /> : <Stethoscope size={10} />}{isHome ? 'Home visit' : 'Clinic'}
        </span>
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
        <div className="cal-popover-row"><Building2 size={14} /><div>
          <span className="cal-row-label">Clinic</span>
          <span className="cal-row-value">{clinic?.name ?? '—'}</span>
        </div></div>
        <div className="cal-popover-row"><Clock size={14} /><div>
          <span className="cal-row-label">Date &amp; time</span>
          <span className="cal-row-value">{dateDisp} at {time}</span>
        </div></div>
        {popover.amountCollected !== null && (
          <div className="cal-popover-row"><DollarSign size={14} /><div>
            <span className="cal-row-label">Amount</span>
            <span className="cal-row-value">{formatCurrency(popover.amountCollected)}</span>
          </div></div>
        )}
        {popover.treatmentNotes && (
          <div className="cal-popover-row"><FileText size={14} /><div>
            <span className="cal-row-label">Treatment notes</span>
            <span className="cal-row-value">{popover.treatmentNotes}</span>
          </div></div>
        )}
      </div>
      <div className="cal-popover-actions">
        <button
          className="secondary-button"
          onClick={() => { setEditingSession(popover); setPopover(null); }}
        >
          <ClipboardList size={14} /> {editSessionTitle(popover.status)}
        </button>
        {popover.status === 'scheduled' && (
          <>
            <button
              className="danger-button"
              onClick={() => { void onDeleteSession(popover.id); setPopover(null); }}
            >
              <Trash2 size={14} /> Delete session
            </button>
          </>
        )}
        <button className="primary-button" onClick={() => { onOpenPatient(popover.patientId); setPopover(null); }}>
          <Users size={14} /> View patient
        </button>
        <button className="ghost-button" onClick={() => setPopover(null)}>Close</button>
      </div>
    </div>
  );
}
