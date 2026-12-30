import { Check, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { completedTherapyTotal } from '../../../lib/combinedSessions';
import { formatCurrency } from '../../../lib/formatting';
import { formatTherapyTypeDisplay } from '../../../lib/therapy';
import { TherapyTypeSelect } from '../../therapy/TherapyTypeSelect';
import { type CompletionFormData, completionTotalFee, newExtraTherapy } from '../completion/completion';
import { PaymentReceivedControl } from '../completion/PaymentReceivedControl';
import type { CompletionResult } from '../types';

export function CompleteSessionModal({
  title,
  subtitle,
  accentClass,
  icon,
  data,
  onChange,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle: string;
  accentClass: string;
  icon: ReactNode;
  data: CompletionFormData;
  onChange: (updates: Partial<CompletionFormData>) => void;
  onSubmit: () => Promise<CompletionResult>;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await onSubmit();
      if (result.saved) onClose();
      else setError(result.message);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to complete the session. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={(e) => { if (!saving && e.target === e.currentTarget) onClose(); }}>
      <form className="modal-panel" style={{ maxWidth: 460 }} onSubmit={handleSubmit}>
        <div className={`modal-accent ${accentClass}`} />
        <div className="modal-header">
          <div className="modal-header-icon">{icon}</div>
          <div>
            <h3 className="modal-title">{title}</h3>
            <p className="modal-sub">{subtitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving}><X size={18} /></button>
        </div>
        <fieldset className="modal-body completion-fields" disabled={saving}>
          {data.combinedTherapies ? (
            <fieldset className="completion-therapies">
              <legend>Therapies completed</legend>
              <p>Select the conditions treated. Only selected therapy fees will be charged.</p>
              {data.combinedTherapies.map((part, index) => (
                <label key={index} className="completion-therapy-option">
                  <input type="checkbox" checked={part.completed !== false}
                    onChange={(e) => {
                      const combinedTherapies = data.combinedTherapies!.map((item, i) =>
                        i === index ? { ...item, completed: e.target.checked } : item);
                      onChange({ combinedTherapies, amountCollected: String(completedTherapyTotal(combinedTherapies)) });
                    }} />
                  <span><strong>{part.problem}</strong><br />{formatTherapyTypeDisplay(part.therapyType)} · {formatCurrency(part.fee)}</span>
                </label>
              ))}
              {!data.combinedTherapies.some((part) => part.completed !== false) &&
                <small className="form-error" role="alert">Select at least one completed therapy.</small>}
            </fieldset>
          ) : (
            <label>
              Therapy performed
              <TherapyTypeSelect
                required
                value={data.therapyType}
                onChange={(therapyType) => onChange({ therapyType })}
              />
            </label>
          )}
          <label>
            Treatment notes
            <textarea
              rows={3}
              value={data.treatmentNotes}
              onChange={(e) => onChange({ treatmentNotes: e.target.value })}
              placeholder="Describe treatment performed, exercises, patient response…"
            />
          </label>
          <label>
            Session fee (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={data.amountCollected}
              onChange={(e) => onChange({ amountCollected: e.target.value })}
              readOnly={Boolean(data.combinedTherapies)}
              placeholder="0"
            />
            {data.combinedTherapies && <small className="form-hint">Only the fixed fees for selected therapies are included.</small>}
          </label>
          <div className="completion-extras">
            <div className="completion-extras-header">
              <div>
                <strong>Additional therapies</strong>
                <small className="form-hint">Optional. Add any extra therapy done during this visit; its fee is added to the total.</small>
              </div>
              <button type="button" className="secondary-button"
                onClick={() => onChange({ extras: [...data.extras, newExtraTherapy()] })}>
                <Plus size={14} /> Add therapy
              </button>
            </div>
            {data.extras.map((extra, index) => (
              <div key={extra.id} className="home-schedule-entry">
                <div className="home-schedule-entry-header">
                  <strong>Additional therapy {index + 1}</strong>
                  <button type="button" className="ghost-button" aria-label={`Remove additional therapy ${index + 1}`}
                    onClick={() => onChange({ extras: data.extras.filter((item) => item.id !== extra.id) })}>
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
                <div className="home-schedule-entry-fields">
                  <div>
                    <TherapyTypeSelect ariaLabel={`Additional therapy ${index + 1}`} value={extra.therapyType}
                      onChange={(therapyType) => onChange({ extras: data.extras.map((item) => item.id === extra.id ? { ...item, therapyType } : item) })} />
                  </div>
                  <label>Fee {index + 1} (₹)
                    <input type="number" min="0" step="1" required value={extra.fee} placeholder="0"
                      onChange={(e) => onChange({ extras: data.extras.map((item) => item.id === extra.id ? { ...item, fee: e.target.value } : item) })} />
                  </label>
                </div>
              </div>
            ))}
            {data.extras.length > 0 && completionTotalFee(data) !== null && (
              <small className="form-hint">Total fee for this visit: {formatCurrency(completionTotalFee(data) as number)}</small>
            )}
          </div>
          <PaymentReceivedControl
            receive={data.receivePayment}
            amount={data.paymentReceived}
            total={completionTotalFee(data)}
            onChange={onChange}
          />
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button className="ghost-button" type="button" onClick={onClose} disabled={saving}><X size={14} /> Cancel</button>
          <button className="primary-button" type="submit"
            disabled={saving || Boolean(data.combinedTherapies && data.extras.length === 0 && !data.combinedTherapies.some((part) => part.completed !== false))}>
            <Check size={14} /> {saving ? 'Saving…' : 'Mark complete'}
          </button>
        </div>
      </form>
    </div>
  );
}
