import { Check, Loader2, Sparkles, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import { formatCurrency } from '../../lib/formatting';
import type { Clinic, Equipment } from '../../types';
import { CLINIC_CONSUMABLES } from './equipment';

export function EquipmentForm({ submitEq, eqEditing, setEqModal, eqDraft, pickConsumable, setEqDraft, clinics, eqDraftTotal, eqSaving }: {
  submitEq: (ev: FormEvent<Element>) => Promise<void>;
  eqEditing: Equipment | null;
  setEqModal: Dispatch<SetStateAction<boolean>>;
  eqDraft: Omit<Equipment, "id">;
  pickConsumable: (name: string) => void;
  setEqDraft: Dispatch<SetStateAction<Omit<Equipment, "id">>>;
  clinics: Clinic[];
  eqDraftTotal: number;
  eqSaving: boolean;
}) {
  return (
    <form className="modal-panel exp-modal" style={{ maxWidth: 560 }} onSubmit={submitEq}>
      <div className="modal-accent modal-accent-green" />
      <div className="modal-header">
        <div className="modal-header-icon"><Sparkles size={18} /></div>
        <div>
          <h3 className="modal-title">{eqEditing ? 'Edit item' : 'Add equipment / consumable'}</h3>
          <p className="modal-sub">Record a tool, machine or clinic consumable</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setEqModal(false)}><X size={18} /></button>
      </div>

      {/* Quick-pick consumables */}
      {!eqEditing && (
        <div className="eq-quickpick">
          <span className="eq-quickpick-label">Quick pick consumable:</span>
          <div className="eq-quickpick-chips">
            {CLINIC_CONSUMABLES.map((item) => (
              <button key={item.name} type="button"
                className={`eq-qchip${eqDraft.name === item.name ? ' selected' : ''}`}
                onClick={() => pickConsumable(item.name)}>
                {item.emoji} {item.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="form-two-col">
        <label style={{ gridColumn: '1 / -1' }}>Item name <span className="required">*</span>
          <input required value={eqDraft.name}
            onChange={(e) => setEqDraft({ ...eqDraft, name: e.target.value })}
            placeholder="Type custom name or pick from above…" />
        </label>
        <label>Clinic <span className="required">*</span>
          <select required value={eqDraft.clinicId} onChange={(e) => setEqDraft({ ...eqDraft, clinicId: e.target.value })}>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Quantity <span className="required">*</span>
          <input type="number" required min="0" step="1" value={eqDraft.quantity}
            onChange={(e) => setEqDraft({ ...eqDraft, quantity: Math.max(0, parseInt(e.target.value, 10) ?? 0) })} />
        </label>
        <label>Minimum required quantity
          <input type="number" min="0" step="1" value={eqDraft.minimumQuantity || ''}
            onChange={(e) => setEqDraft({ ...eqDraft, minimumQuantity: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
        </label>
        <label>Price per unit (₹)
          <input type="number" min="0" step="0.01"
            value={eqDraft.unitPrice ?? ''}
            onChange={(e) => setEqDraft({ ...eqDraft, unitPrice: e.target.value ? parseFloat(e.target.value) : null })} />
        </label>
        <label>Total price/value
          <div className="eq-total-preview">{eqDraftTotal > 0 ? formatCurrency(eqDraftTotal) : '—'}</div>
        </label>
        <label>Purchase date
          <input type="date" value={eqDraft.purchaseDate} onChange={(e) => setEqDraft({ ...eqDraft, purchaseDate: e.target.value })} />
        </label>
        <label style={{ gridColumn: '1 / -1' }}>Details
          <textarea
            rows={2}
            value={eqDraft.details}
            onChange={(e) => setEqDraft({ ...eqDraft, details: e.target.value })}
            placeholder="Size, pack details, usage, supplier, or other item details…"
          />
        </label>
        <label style={{ gridColumn: '1 / -1' }}>Notes
          <textarea rows={2} value={eqDraft.notes} onChange={(e) => setEqDraft({ ...eqDraft, notes: e.target.value })} placeholder="Optional notes…" />
        </label>
      </div>

      <div className="modal-footer">
        <button type="button" className="ghost-button" onClick={() => setEqModal(false)}><X size={14} /> Cancel</button>
        <button type="submit" className="primary-button" disabled={eqSaving}>
          {eqSaving ? <Loader2 size={14} className="icon-spin" /> : <Check size={14} />}
          {eqSaving ? 'Saving…' : eqEditing ? 'Save changes' : 'Add item'}
        </button>
      </div>
    </form>
  );
}
