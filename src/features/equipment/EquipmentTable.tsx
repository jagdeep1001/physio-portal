import { Check, ClipboardList, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../lib/formatting';
import type { Equipment } from '../../types';
import { equipmentTotalValue, isLowStockEquipment } from './equipment';

export function EquipmentTable({ filteredEq, quantityDraftValue, parseQuantityDraft, eqQtyDrafts, eqQtySavingId, clinicName, bumpQuantity, setQuantityDraft, saveQuantity, resetQuantityDraft, openEditEq, onDeleteEquipment }: {
  filteredEq: Equipment[];
  quantityDraftValue: (item: Equipment) => string;
  parseQuantityDraft: (value: string, fallback: number) => number;
  eqQtyDrafts: Record<string, string>;
  eqQtySavingId: string | null;
  clinicName: (id: string) => string;
  bumpQuantity: (item: Equipment, delta: number) => void;
  setQuantityDraft: (id: string, value: string) => void;
  saveQuantity: (item: Equipment, nextQuantity?: number | undefined) => Promise<void>;
  resetQuantityDraft: (id: string) => void;
  openEditEq: (e: Equipment) => void;
  onDeleteEquipment: (id: string) => void | Promise<void>;
}) {
  return (
    <table className="exp-table">
      <thead>
        <tr>
          <th>Item</th>
          <th>Clinic</th>
          <th>Category</th>
          <th>Qty</th>
          <th>Min</th>
          <th>Unit price</th>
          <th>Total</th>
          <th>Condition</th>
          <th>Serial #</th>
          <th style={{ width: 72 }}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {filteredEq.map((e) => {
          const lowStock = isLowStockEquipment(e);
          const total = equipmentTotalValue(e);
          const quantityDraft = quantityDraftValue(e);
          const parsedQuantityDraft = parseQuantityDraft(quantityDraft, e.quantity);
          const quantityChanged = parsedQuantityDraft !== e.quantity || (eqQtyDrafts[e.id] !== undefined && quantityDraft.trim() === '');
          const quantitySaving = eqQtySavingId === e.id;
          return (
            <tr key={e.id} className={lowStock ? 'eq-low-stock-row' : undefined}>
              <td className="eq-td-name">
                <span className="eq-item-name">{e.name}</span>
                <span className="eq-item-meta">
                  {e.purchaseDate || 'No purchase date'}
                  {lowStock && <span className="eq-low-stock-badge">Low stock</span>}
                </span>
                {e.details && <span className="eq-item-details">{e.details}</span>}
                {e.notes && <span className="eq-item-notes">{e.notes}</span>}
              </td>
              <td className="exp-td-clinic">{clinicName(e.clinicId)}</td>
              <td><span className={`exp-cat-badge cat-${e.category.toLowerCase().replace(/\s+/g, '-')}`}>{e.category}</span></td>
              <td className="eq-stock-cell">
                <div className="eq-qty-control" aria-label={`Update quantity for ${e.name}`}>
                  <button
                    type="button"
                    className="eq-qty-btn"
                    title="Reduce quantity"
                    disabled={quantitySaving || parsedQuantityDraft <= 0}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => bumpQuantity(e, -1)}
                  >
                    <Minus size={12} />
                  </button>
                  <input
                    aria-label={`Quantity for ${e.name}`}
                    inputMode="numeric"
                    value={quantityDraft}
                    disabled={quantitySaving}
                    onChange={(event) => setQuantityDraft(e.id, event.target.value)}
                    onBlur={() => { if (quantityChanged) void saveQuantity(e); }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.currentTarget.blur();
                      }
                      if (event.key === 'Escape') {
                        resetQuantityDraft(e.id);
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="eq-qty-btn"
                    title="Increase quantity"
                    disabled={quantitySaving}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => bumpQuantity(e, 1)}
                  >
                    <Plus size={12} />
                  </button>
                  {quantityChanged && (
                    <button
                      type="button"
                      className="eq-qty-save"
                      title="Save quantity"
                      disabled={quantitySaving}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => void saveQuantity(e)}
                    >
                      {quantitySaving ? <Loader2 size={12} className="icon-spin" /> : <Check size={12} />}
                    </button>
                  )}
                </div>
              </td>
              <td className="eq-stock-cell">{e.minimumQuantity > 0 ? e.minimumQuantity : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
              <td className="exp-td-amount">{e.unitPrice !== null ? formatCurrency(e.unitPrice) : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
              <td className="exp-td-amount">{total > 0 ? formatCurrency(total) : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
              <td><span className={`eq-cond-badge cond-${e.condition.toLowerCase().replace(/\s+/g, '-')}`}>{e.condition}</span></td>
              <td className="exp-td-notes">{e.serialNumber || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
              <td>
                <div className="exp-row-actions">
                  <button className="exp-action-btn" title="Edit" onClick={() => openEditEq(e)}><ClipboardList size={13} /></button>
                  <button className="exp-action-btn exp-action-delete" title="Delete" onClick={() => onDeleteEquipment(e.id)}><Trash2 size={13} /></button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
