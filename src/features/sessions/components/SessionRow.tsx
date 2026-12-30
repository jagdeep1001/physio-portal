import { Home, Stethoscope } from 'lucide-react';
import type { ReactNode } from 'react';
import { clinicName, formatCurrency, formatDateTime, statusLabel } from '../../../lib/formatting';
import type { AppData, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function SessionRow({
  session, data, actions, compact, showTreatmentNotes, showAmount,
}: {
  session: TherapySession;
  data: Pick<AppData, 'patients' | 'clinics'>;
  actions?: ReactNode;
  compact?: boolean;
  showTreatmentNotes?: boolean;
  showAmount?: boolean;
}) {
  const patient = data.patients.find((p) => p.id === session.patientId);
  return (
    <div className={`list-row session-row ${compact ? 'compact' : ''}`}>
      <div className="session-info">
        <div className="session-type-badge">
          {session.sessionType === 'home'
            ? <span className="badge badge-amber"><Home size={11} /> Home</span>
            : <span className="badge badge-teal"><Stethoscope size={11} /> Clinic</span>}
          <span className={`therapy-level-badge ${session.therapyLevel ?? 'basic'}`}>
            {session.therapyLevel ?? 'basic'}
          </span>
        </div>
        <TherapyTypeSummary value={session.therapyType} compact />
        <small>{patient ? patientDisplayName(patient) : 'Unknown patient'}{patient?.gender ? ` · ${patient.gender}` : ''} · {clinicName(data.clinics, session.clinicId)}</small>
      </div>
      <div className="session-meta">
        <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
        <small>{formatDateTime(session.scheduledAt)}</small>
        {showAmount && session.amountCollected !== null && (
          <span className="revenue-badge">{formatCurrency(session.amountCollected)}</span>
        )}
      </div>
      {showTreatmentNotes && session.treatmentNotes && (
        <p className="clinical-note treatment-note">{session.treatmentNotes}</p>
      )}
      {actions}
    </div>
  );
}
