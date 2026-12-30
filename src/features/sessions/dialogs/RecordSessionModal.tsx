import { Check, Stethoscope, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { localDateTimeInputValue, nowWallClockTimestamp } from '../../../lib/datetime';
import { statusLabel } from '../../../lib/formatting';
import { inferredTherapyLevel } from '../../../lib/therapy';
import type { AppData, SessionStatus, TherapySession } from '../../../types';
import { TherapyTypeSelect } from '../../therapy/TherapyTypeSelect';

export function RecordSessionModal({
  data, onSave, onClose,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  onSave: (session: Omit<TherapySession, 'id'>) => void;
  onClose: () => void;
}) {
  const nowLocal = localDateTimeInputValue();

  const [form, setForm] = useState({
    patientId: '',
    clinicId: data.clinics[0]?.id ?? '',
    therapyType: '',
    scheduledAt: nowLocal,
    status: 'completed' as SessionStatus,
    amountCollected: '',
    treatmentNotes: '',
    staffId: '',
  });

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.patientId) return;
    onSave({
      patientId: form.patientId,
      clinicId: form.clinicId,
      therapyType: form.therapyType,
      sessionType: 'clinic',
      therapyLevel: inferredTherapyLevel(form.therapyType),
      scheduledAt: form.scheduledAt,
      status: form.status,
      amountCollected: form.amountCollected ? parseFloat(form.amountCollected) : null,
      treatmentNotes: form.treatmentNotes,
      assignedStaffId: form.staffId,
      notes: '',
      completedAt: form.status === 'completed' ? nowWallClockTimestamp() : null,
    });
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel record-session-modal" onSubmit={handleSubmit}>
        <div className="modal-accent" />
        <div className="modal-header">
          <div className="modal-header-icon"><Stethoscope size={18} /></div>
          <div>
            <h3 className="modal-title">Record session</h3>
            <p className="modal-sub">Log a walk-in or already-completed session</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="record-session-grid">
          {/* Left column */}
          <div className="form-col">
            <label>
              Patient <span className="required">*</span>
              <select required value={form.patientId} onChange={(e) => set('patientId', e.target.value)}>
                <option value="">— select patient —</option>
                {data.patients.filter((p) => p.clinicId !== null).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>

            <label>
              Clinic
              <select value={form.clinicId} onChange={(e) => set('clinicId', e.target.value)}>
                {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <label>
              Therapy type <span className="required">*</span>
              <TherapyTypeSelect required value={form.therapyType} onChange={(v) => set('therapyType', v)} />
            </label>

            <div className="home-no-clinic-note">
              <Stethoscope size={15} />
              Clinic walk-in session
            </div>
          </div>

          {/* Right column */}
          <div className="form-col">
            <label>
              Date &amp; time
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => set('scheduledAt', e.target.value)}
              />
            </label>

            <label>
              Status
              <div className="toggle-row">
                {(['completed', 'scheduled', 'cancelled', 'no_show'] as SessionStatus[]).map((s) => (
                  <button
                    key={s} type="button"
                    className={`toggle-btn status-${s} ${form.status === s ? 'active' : ''}`}
                    onClick={() => set('status', s)}
                  >
                    {statusLabel(s)}
                  </button>
                ))}
              </div>
            </label>

            <label>
              Amount collected (₹)
              <input
                type="number" min="0" step="0.01"
                value={form.amountCollected}
                onChange={(e) => set('amountCollected', e.target.value)}
                placeholder="0"
              />
            </label>

            <label>
              Treatment notes
              <textarea
                rows={3}
                value={form.treatmentNotes}
                onChange={(e) => set('treatmentNotes', e.target.value)}
                placeholder="Describe treatment performed, exercises, patient response…"
              />
            </label>
          </div>
        </div>

        <div className="modal-footer">
          <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
          <button className="primary-button" type="submit"><Check size={14} /> Save session</button>
        </div>
      </form>
    </div>
  );
}
