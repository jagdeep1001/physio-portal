import { Check, Loader2, Receipt, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import type { Clinic, ClinicExpense, ExpenseCategory } from '../../types';
import { EXPENSE_CATEGORIES, EXPENSE_RECURRENCES } from './expenseDefaults';

export function ExpenseForm({ submitExp, expEditing, setExpModal, expDraft, setExpDraft, clinics, expSaving }: {
  submitExp: (ev: FormEvent<Element>) => Promise<void>;
  expEditing: ClinicExpense | null;
  setExpModal: Dispatch<SetStateAction<boolean>>;
  expDraft: Omit<ClinicExpense, "id">;
  setExpDraft: Dispatch<SetStateAction<Omit<ClinicExpense, "id">>>;
  clinics: Clinic[];
  expSaving: boolean;
}) {
  return (
    <form className="modal-panel exp-modal" onSubmit={submitExp}>
      <div className="modal-accent modal-accent-violet" />
      <div className="modal-header">
        <div className="modal-header-icon"><Receipt size={18} /></div>
        <div>
          <h3 className="modal-title">{expEditing ? 'Edit expense' : 'Record expense'}</h3>
          <p className="modal-sub">Capture a clinic cost with category &amp; recurrence</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setExpModal(false)}><X size={18} /></button>
      </div>

      <div className="form-two-col">
        <label>Clinic <span className="required">*</span>
          <select required value={expDraft.clinicId} onChange={(e) => setExpDraft({ ...expDraft, clinicId: e.target.value })}>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Category <span className="required">*</span>
          <select required value={expDraft.category} onChange={(e) => setExpDraft({ ...expDraft, category: e.target.value as ExpenseCategory })}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Amount (₹) <span className="required">*</span>
          <input type="number" required min="0" step="0.01" value={expDraft.amount || ''}
            onChange={(e) => setExpDraft({ ...expDraft, amount: parseFloat(e.target.value) || 0 })} />
        </label>
        <label>Date <span className="required">*</span>
          <input type="date" required value={expDraft.date}
            onChange={(e) => setExpDraft({ ...expDraft, date: e.target.value })} />
        </label>
        <label style={{ gridColumn: '1 / -1' }}>Recurrence
          <div className="exp-recur-toggle">
            {EXPENSE_RECURRENCES.map((r) => (
              <button key={r} type="button"
                className={`exp-recur-btn${expDraft.recurrence === r ? ' active' : ''}`}
                onClick={() => setExpDraft({ ...expDraft, recurrence: r })}>
                {r === 'one-time' ? '⚡ One-time' : r === 'monthly' ? '📅 Monthly' : '🗓 Annual'}
              </button>
            ))}
          </div>
        </label>
        <label style={{ gridColumn: '1 / -1' }}>Notes
          <textarea rows={2} value={expDraft.notes} onChange={(e) => setExpDraft({ ...expDraft, notes: e.target.value })} placeholder="Optional description…" />
        </label>
      </div>

      <div className="modal-footer">
        <button type="button" className="ghost-button" onClick={() => setExpModal(false)}><X size={14} /> Cancel</button>
        <button type="submit" className="primary-button" disabled={expSaving}>
          {expSaving ? <Loader2 size={14} className="icon-spin" /> : <Check size={14} />}
          {expSaving ? 'Saving…' : expEditing ? 'Save changes' : 'Add expense'}
        </button>
      </div>
    </form>
  );
}
