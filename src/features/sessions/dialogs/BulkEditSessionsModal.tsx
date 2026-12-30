import { Check, Home, Stethoscope, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { completedTherapyTotal } from '../../../lib/combinedSessions';
import { CLINIC_VISIT_SLOTS, formatSessionDateTime, formatVisitSlotLabel, HOME_VISIT_SLOTS } from '../../../lib/datetime';
import { clinicName, formatCurrency, statusLabel } from '../../../lib/formatting';
import { normalizeMoney } from '../../../lib/payments';
import { formatTherapyTypeDisplay } from '../../../lib/therapy';
import type { Clinic, SessionStatus, TherapySession } from '../../../types';
import { TherapyTypeSelect } from '../../therapy/TherapyTypeSelect';
import { buildBulkSessionUpdates, emptyBulkEditForm } from '../bulkSessionUpdates';
import type { BulkEditForm, BulkEditTarget } from '../types';

export function BulkEditSessionsModal({
  target, clinics, onApply, onDeleteAll, onClose,
}: {
  target: BulkEditTarget;
  clinics: Clinic[];
  onApply: (items: { sessionId: string; updates: Partial<TherapySession> }[], receivePayment: boolean) => void;
  onDeleteAll: (sessionIds: string[]) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(emptyBulkEditForm);
  const [receivePayment, setReceivePayment] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(target.sessions.map((s) => s.id))
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const isHome = target.sessionType === 'home';
  const slotOptions = (form.location ? form.location === 'home' : isHome) ? HOME_VISIT_SLOTS : CLINIC_VISIT_SLOTS;
  const sorted = [...target.sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const selectedSessions = sorted.filter((s) => selectedIds.has(s.id));
  const hasCombinedSessions = selectedSessions.some((s) => s.combinedTherapies);
  const marksMissed = form.status === 'cancelled' || form.status === 'no_show';
  const blockedCombinedEdit = hasCombinedSessions && Boolean(form.therapyType || form.therapyLevel || (!marksMissed && form.amountCollected !== ''));
  const reverted = form.status && form.status !== 'completed' ? selectedSessions.filter((s) => s.status === 'completed') : [];
  const newlyCompleted = form.status === 'completed' ? selectedSessions.filter((s) => s.status !== 'completed') : [];
  const newlyCompletedFee = newlyCompleted.reduce((sum, session) => {
    const override = form.amountCollected !== '' && !session.combinedTherapies ? Number(form.amountCollected) : null;
    return sum + normalizeMoney(override ?? (session.combinedTherapies ? completedTherapyTotal(session.combinedTherapies) : session.amountCollected));
  }, 0);

  const set = (k: keyof BulkEditForm, v: string) => {
    setFormError('');
    setForm((f) => ({ ...f, [k]: v }));
  };
  const toggleSession = (sessionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(sessionId) ? next.delete(sessionId) : next.add(sessionId);
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (blockedCombinedEdit) return;
    setFormError('');
    let items: { sessionId: string; updates: Partial<TherapySession> }[];
    try {
      items = selectedSessions
        .map((session) => ({
          sessionId: session.id,
          updates: buildBulkSessionUpdates(session, form, clinics),
        }))
        .filter((item) => Object.keys(item.updates).length > 0);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Check the session locations.');
      return;
    }
    if (items.length === 0) return;
    const noFeeCount = form.amountCollected !== '' ? 0 : newlyCompleted.filter((session) =>
      normalizeMoney(session.combinedTherapies ? completedTherapyTotal(session.combinedTherapies) : session.amountCollected) <= 0
    ).length;
    if (noFeeCount > 0 && !window.confirm(
      `${noFeeCount} selected session${noFeeCount === 1 ? ' has' : 's have'} no fee and will be marked "No charge". Continue?`
    )) return;
    if (reverted.length > 0 && !window.confirm(
      `${reverted.length} completed session${reverted.length === 1 ? '' : 's'} will be changed to "${statusLabel(form.status as SessionStatus)}". Money already received stays on the patient's account and may be applied to other dues. Continue?`
    )) return;
    setSaving(true);
    onApply(items, receivePayment);
    setSaving(false);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel bulk-edit-modal" style={{ maxWidth: 520 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${isHome ? 'modal-accent-teal' : 'modal-accent-violet'}`} />
        <div className="modal-header">
          <div className="modal-header-icon">
            {isHome ? <Home size={18} /> : <Stethoscope size={18} />}
          </div>
          <div>
            <h3 className="modal-title">Bulk edit sessions</h3>
            <p className="modal-sub">
              {target.patientName} · {selectedSessions.length} of {sorted.length} selected
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <p className="bulk-edit-hint">
            Select the sessions first, then fill only the fields you want to change. Blank fields are left unchanged.
          </p>
          {hasCombinedSessions && (
            <p className="bulk-edit-field-hint" role={blockedCombinedEdit ? 'alert' : undefined}>
              Combined sessions have fixed fees. Clear therapy type, therapy level and fee to apply bulk changes, or deselect combined sessions.
              Edit conditions and therapies individually instead.
            </p>
          )}

          <div className="bulk-session-picker">
            <div className="bulk-session-picker-header">
              <span>Choose sessions</span>
              <div className="bulk-session-picker-actions">
                <button
                  type="button"
                  className="ghost-link"
                  onClick={() => setSelectedIds(new Set(sorted.map((s) => s.id)))}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="ghost-link"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="bulk-session-option-list">
              {sorted.map((session) => (
                <label key={session.id} className="bulk-session-option">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(session.id)}
                    onChange={() => toggleSession(session.id)}
                  />
                  <span>
                    <strong>{formatSessionDateTime(session.scheduledAt)}</strong>
                    <small>
                      {statusLabel(session.status)} · {formatTherapyTypeDisplay(session.therapyType)}
                      {` · ${session.sessionType === 'home' ? 'Home visit' : clinicName(clinics, session.clinicId)}`}
                      {session.amountCollected !== null ? ` · ${session.status === 'completed' ? 'Fee' : 'Est.'} ${formatCurrency(session.amountCollected)}` : ''}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <label>
            Session location
            <select value={form.location} onChange={(e) => set('location', e.target.value)}>
              <option value="">— keep current locations —</option>
              {clinics.filter((clinic) => clinic.active).map((clinic) => (
                <option key={clinic.id} value={clinic.id}>{clinic.name}</option>
              ))}
              <option value="home">Home visit</option>
            </select>
            <small className="bulk-edit-field-hint">
              Applies only to selected sessions. The patient&apos;s registered clinic stays unchanged.
              Clinic sessions appear in Sessions; home visits appear in Home Visits.
            </small>
          </label>

          <label>
            Session status
            <select value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="">— keep current status —</option>
              <option value="completed">Completed</option>
              <option value="scheduled">Back to scheduled</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No show</option>
            </select>
            {marksMissed && (
              <small className="bulk-edit-field-hint">Fees are removed from cancelled and no-show sessions.</small>
            )}
            {form.status === 'scheduled' && (
              <small className="bulk-edit-field-hint">Completion is cleared. Enter a fee below if the sessions have none.</small>
            )}
            {form.status === 'completed' && (
              <small className="bulk-edit-field-hint">
                Mark all selected sessions as completed. Existing fees are kept unless you change the fee below.
              </small>
            )}
          </label>

          {newlyCompleted.length > 0 && (
            <div className="completion-payment">
              <button type="button" className="completion-payment-switch"
                role="switch" aria-checked={receivePayment}
                onClick={() => setReceivePayment((value) => !value)}>
                <span>Payment received</span>
                <span className="completion-payment-track" aria-hidden="true">
                  <span className="completion-payment-thumb" />
                </span>
              </button>
              <small className="form-hint">
                {receivePayment
                  ? `Counts the session fee as received for ${newlyCompleted.length} newly completed session${newlyCompleted.length === 1 ? '' : 's'} (${formatCurrency(newlyCompletedFee)}), after any credit already on the account.`
                  : 'No payment will be recorded, so the fees of newly completed sessions stay due unless the patient has credit.'}
              </small>
            </div>
          )}

          <div className="form-two-col">
            <label>
              Shift all dates (days)
              <input
                type="number"
                value={form.shiftDays}
                onChange={(e) => set('shiftDays', e.target.value)}
                placeholder="e.g. 1 or -2"
              />
            </label>
            <label>
              Set time slot
              <select value={form.newTime} onChange={(e) => set('newTime', e.target.value)}>
                <option value="">— keep current times —</option>
                {form.newTime && !slotOptions.includes(form.newTime) && (
                  <option value={form.newTime}>{formatVisitSlotLabel(form.newTime)}</option>
                )}
                {slotOptions.map((slot) => (
                  <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Therapy type
            <TherapyTypeSelect value={form.therapyType} onChange={(v) => set('therapyType', v)} />
            {!form.therapyType && <small className="bulk-edit-field-hint">Leave empty to keep current therapy on each session</small>}
          </label>

          <label>
            Therapy level
            <select value={form.therapyLevel} onChange={(e) => set('therapyLevel', e.target.value)}>
              <option value="">— keep current level —</option>
              <option value="basic">Basic</option>
              <option value="rehab">Rehab</option>
              <option value="advance">Advance</option>
            </select>
          </label>

          <label>
            Session fee / estimated amount (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={marksMissed ? '' : form.amountCollected}
              disabled={marksMissed}
              onChange={(e) => set('amountCollected', e.target.value)}
              placeholder={marksMissed ? 'No fee for missed sessions' : 'Leave blank to keep current'}
            />
          </label>

          <label>
            Treatment notes
            <textarea
              rows={3}
              value={form.treatmentNotes}
              onChange={(e) => set('treatmentNotes', e.target.value)}
              placeholder="Leave blank to keep current treatment notes"
            />
          </label>

          <label>
            Notes
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="Leave blank to keep current notes"
            />
          </label>

          <div className="bulk-edit-preview">
            <span className="bulk-edit-preview-label">Selected sessions</span>
            <ul className="bulk-edit-preview-list">
              {selectedSessions.slice(0, 8).map((s) => (
                <li key={s.id}>
                  {formatSessionDateTime(s.scheduledAt)} · {formatTherapyTypeDisplay(s.therapyType)}
                </li>
              ))}
              {selectedSessions.length === 0 && <li className="bulk-edit-preview-more">No sessions selected</li>}
              {selectedSessions.length > 8 && <li className="bulk-edit-preview-more">+{selectedSessions.length - 8} more</li>}
            </ul>
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
        </div>
        <div className="modal-footer bulk-edit-footer">
          <button
            className="danger-button"
            type="button"
            disabled={selectedSessions.length === 0}
            onClick={() => onDeleteAll(selectedSessions.map((s) => s.id))}
          >
            <Trash2 size={14} /> Delete selected {selectedSessions.length}
          </button>
          <div className="bulk-edit-footer-actions">
            <button className="ghost-button" type="button" onClick={onClose}><X size={14} /> Cancel</button>
            <button className="primary-button" type="submit" disabled={saving || selectedSessions.length === 0 || blockedCombinedEdit}>
              <Check size={14} /> Apply to {selectedSessions.length} session{selectedSessions.length !== 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
