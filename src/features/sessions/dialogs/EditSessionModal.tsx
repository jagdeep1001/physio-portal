import { Check, Home, Stethoscope, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { combinedTherapyTotal, completedTherapyTotal, parseCombinedTherapies } from '../../../lib/combinedSessions';
import { buildLocalDateTime, CLINIC_VISIT_SLOTS, formatVisitSlotLabel, HOME_VISIT_SLOTS, nowWallClockTimestamp, sessionDateKey, sessionTimeKey, snapToHomeVisitSlot } from '../../../lib/datetime';
import { formatCurrency, statusLabel } from '../../../lib/formatting';
import { completionPayment, type CompletionPayment } from '../../../lib/payments';
import { sessionLocationFields, sessionLocationValue } from '../../../lib/sessionLocations';
import type { AppData, CombinedTherapies, SessionStatus, TherapyLevel, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';
import { TherapyTypeSelect } from '../../therapy/TherapyTypeSelect';
import { editSessionTitle } from '../bulkSessionUpdates';
import { PaymentReceivedControl } from '../completion/PaymentReceivedControl';

export function EditSessionModal({
  session, data, onSave, onDelete, onClose,
}: {
  session: TherapySession;
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  onSave: (updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [location, setLocation] = useState(sessionLocationValue(session));
  const [form, setForm] = useState({
    therapyType: session.therapyType,
    therapyLevel: session.therapyLevel as TherapyLevel,
    homeDate: sessionDateKey(session.scheduledAt),
    homeTime: snapToHomeVisitSlot(sessionTimeKey(session.scheduledAt)),
    clinicDate: sessionDateKey(session.scheduledAt),
    clinicTime: sessionTimeKey(session.scheduledAt),
    notes: session.notes,
    treatmentNotes: session.treatmentNotes,
    problem: session.problem ?? '',
    amountCollected: session.amountCollected != null ? String(session.amountCollected) : '',
    status: session.status as SessionStatus,
  });
  const [combinedParts, setCombinedParts] = useState<CombinedTherapies | undefined>(
    () => session.combinedTherapies?.map((part) => ({ ...part }))
  );
  const [combinedError, setCombinedError] = useState('');
  const [receivePayment, setReceivePayment] = useState(true);
  const [paymentReceived, setPaymentReceived] = useState('');

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setStatus = (status: SessionStatus) => setForm((f) => ({
    ...f,
    status,
    amountCollected: status === 'cancelled' || status === 'no_show' ? '' : f.amountCollected,
  }));
  const isHome = location === 'home';
  const hasBillableAmount = form.status === 'completed' || form.status === 'scheduled';
  const newlyCompleted = form.status === 'completed' && session.status !== 'completed';
  const feeForPayment = combinedParts
    ? completedTherapyTotal(combinedParts)
    : form.amountCollected !== '' && Number.isFinite(Number(form.amountCollected)) ? Number(form.amountCollected) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    let locationFields: Pick<TherapySession, 'sessionType' | 'clinicId'>;
    try {
      locationFields = sessionLocationFields(location, data.clinics, session.clinicId, session.clinicId);
    } catch (error) {
      setCombinedError(error instanceof Error ? error.message : 'Check the session location.');
      return;
    }
    const status = form.status;
    let payment: CompletionPayment | undefined;
    if (newlyCompleted) {
      try {
        payment = completionPayment(receivePayment, paymentReceived, feeForPayment);
      } catch (error) {
        setCombinedError(error instanceof Error ? error.message : 'Check the payment received.');
        return;
      }
    }
    let updatedParts: CombinedTherapies | undefined;
    if (combinedParts) {
      try {
        updatedParts = parseCombinedTherapies(combinedParts);
      } catch (error) {
        setCombinedError(error instanceof Error ? error.message : 'Invalid combined session details.');
        return;
      }
    }
    if (session.problem !== undefined && !form.problem.trim()) {
      setCombinedError('Enter a condition for this session.');
      return;
    }
    const scheduledAt = isHome
      ? buildLocalDateTime(form.homeDate, form.homeTime)
      : buildLocalDateTime(form.clinicDate, form.clinicTime);
    onSave({
      status,
      completedAt: status === 'completed' ? (session.completedAt ?? nowWallClockTimestamp()) : null,
      therapyType: form.therapyType,
      ...locationFields,
      therapyLevel: form.therapyLevel,
      scheduledAt,
      notes: form.notes,
      treatmentNotes: form.treatmentNotes,
      amountCollected: hasBillableAmount && form.amountCollected !== '' ? parseFloat(form.amountCollected) : null,
      ...(updatedParts ? { combinedTherapies: updatedParts } : {}),
      ...(session.problem !== undefined ? { problem: form.problem.trim() } : {}),
    }, payment);
  };

  const patient = data.patients.find((p) => p.id === session.patientId);
  const slotOptions = isHome ? HOME_VISIT_SLOTS : CLINIC_VISIT_SLOTS;

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel" style={{ maxWidth: 440 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${isHome ? 'modal-accent-teal' : 'modal-accent-violet'}`} />
        <div className="modal-header">
          <div className="modal-header-icon">
            {isHome ? <Home size={18} /> : <Stethoscope size={18} />}
          </div>
          <div>
            <h3 className="modal-title">{editSessionTitle(session.status)}</h3>
            <p className="modal-sub">
              {patient ? patientDisplayName(patient) : 'Unknown'}
              {isHome ? ' · Home visit' : ' · Clinic'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <label>
            Session location
            <select required value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">Select a clinic</option>
              {data.clinics.filter((clinic) => clinic.active || clinic.id === session.clinicId).map((clinic) => (
                <option key={clinic.id} value={clinic.id}>{clinic.name}{clinic.active ? '' : ' (inactive)'}</option>
              ))}
              <option value="home">Home visit</option>
            </select>
          </label>
          {combinedParts ? (
            <>
              {combinedParts.map((part, index) => (
                <div key={index} className="dual-therapy-block home-dual-block">
                  <label>
                    Condition {index + 1}
                    <input required value={part.problem} onChange={(e) => setCombinedParts((prev) => {
                      if (!prev) return prev;
                      return prev.map((item, i) => i === index ? { ...item, problem: e.target.value } : item);
                    })} />
                  </label>
                  <label>Therapy {index + 1}
                    <TherapyTypeSelect required value={part.therapyType} onChange={(therapyType) => setCombinedParts((prev) => {
                      if (!prev) return prev;
                      return prev.map((item, i) => i === index ? { ...item, therapyType } : item);
                    })} />
                  </label>
                  <small>Fixed fee: {formatCurrency(part.fee)}</small>
                </div>
              ))}
            </>
          ) : (
            <>
              {session.problem !== undefined && (
                <label>Condition <input required value={form.problem} onChange={(e) => set('problem', e.target.value)} /></label>
              )}
              <label>
                Therapy type <span className="required">*</span>
                <TherapyTypeSelect required value={form.therapyType} onChange={(v) => set('therapyType', v)} />
              </label>
            </>
          )}
          {combinedError && <p className="form-error" role="alert">{combinedError}</p>}
          <label>
            Date &amp; time
            <div className="form-two-col" style={{ marginTop: 6 }}>
              <input
                type="date"
                required
                value={isHome ? form.homeDate : form.clinicDate}
                onChange={(e) => set(isHome ? 'homeDate' : 'clinicDate', e.target.value)}
              />
              <select
                value={isHome ? form.homeTime : form.clinicTime}
                onChange={(e) => set(isHome ? 'homeTime' : 'clinicTime', e.target.value)}
              >
                {!isHome && !CLINIC_VISIT_SLOTS.some((slot) => slot === form.clinicTime) && (
                  <option value={form.clinicTime}>{formatVisitSlotLabel(form.clinicTime)}</option>
                )}
                {slotOptions.map((slot) => (
                  <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
                ))}
              </select>
            </div>
          </label>
          {!combinedParts && <label>
            Therapy level
            <div className="toggle-row">
              {(['basic', 'rehab', 'advance'] as TherapyLevel[]).map((lvl) => (
                <button key={lvl} type="button" className={`toggle-btn level-${lvl} ${form.therapyLevel === lvl ? 'active' : ''}`} onClick={() => set('therapyLevel', lvl)}>
                  {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                </button>
              ))}
            </div>
          </label>}
          <label>
            Session status
            <div className="toggle-row">
              {(['scheduled', 'completed', 'cancelled', 'no_show'] as SessionStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`toggle-btn status-${status} ${form.status === status ? 'active' : ''}`}
                  onClick={() => setStatus(status)}
                >
                  {statusLabel(status)}
                </button>
              ))}
            </div>
          </label>
          <label>
            {form.status === 'completed' ? 'Session fee (₹)' : 'Estimated amount (₹)'}
            <input
              type="number"
              min="0"
              step="0.01"
              value={combinedParts && hasBillableAmount ? String(form.status === 'completed' ? completedTherapyTotal(combinedParts) : combinedTherapyTotal(combinedParts)) : form.amountCollected}
              onChange={(e) => set('amountCollected', e.target.value)}
              disabled={!hasBillableAmount || Boolean(combinedParts)}
              placeholder="Leave blank if unknown"
            />
            {combinedParts && <small className="form-hint">The combined therapy fees are fixed after scheduling.</small>}
          </label>
          {newlyCompleted && (
            <PaymentReceivedControl
              receive={receivePayment}
              amount={paymentReceived}
              total={feeForPayment}
              onChange={(updates) => {
                if (updates.receivePayment !== undefined) setReceivePayment(updates.receivePayment);
                if (updates.paymentReceived !== undefined) setPaymentReceived(updates.paymentReceived);
                setCombinedError('');
              }}
            />
          )}
          <label>
            Treatment notes
            <textarea
              rows={3}
              value={form.treatmentNotes}
              onChange={(e) => set('treatmentNotes', e.target.value)}
              placeholder="Describe treatment performed, exercises, patient response…"
            />
          </label>
          <label>
            Notes
            <textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Any notes for this session…" />
          </label>
        </div>
        <div className="modal-footer edit-session-footer">
          {session.status === 'scheduled' && onDelete && (
            <button className="danger-button" type="button" onClick={onDelete}>
              <Trash2 size={14} /> Delete session
            </button>
          )}
          <div className="edit-session-footer-actions">
            <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
            <button className="primary-button" type="submit"><Check size={14} /> Save changes</button>
          </div>
        </div>
      </form>
    </div>
  );
}
