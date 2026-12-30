import { ClipboardList, Plus, Receipt, Search, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency } from '../../lib/formatting';
import type { Clinic, ClinicExpense, Equipment, EquipmentCategory, EquipmentCondition, ExpenseCategory } from '../../types';
import { EQUIPMENT_CATEGORIES, EQUIPMENT_CONDITIONS } from '../equipment/equipment';
import { EquipmentForm } from '../equipment/EquipmentForm';
import { EquipmentTable } from '../equipment/EquipmentTable';
import { useEquipmentInventory } from '../equipment/useEquipmentInventory';
import { emptyExpense, EXPENSE_CATEGORIES } from './expenseDefaults';
import { ExpenseForm } from './ExpenseForm';

export function ExpensesView({
  clinics, expenses, equipment,
  onAddExpense, onUpdateExpense, onDeleteExpense,
  onAddEquipment, onUpdateEquipment, onDeleteEquipment,
}: {
  clinics: Clinic[];
  expenses: ClinicExpense[];
  equipment: Equipment[];
  onAddExpense: (e: Omit<ClinicExpense, 'id'>) => void | Promise<void>;
  onUpdateExpense: (e: ClinicExpense) => void | Promise<void>;
  onDeleteExpense: (id: string) => void | Promise<void>;
  onAddEquipment: (e: Omit<Equipment, 'id'>) => void | Promise<void>;
  onUpdateEquipment: (e: Equipment) => void | Promise<void>;
  onDeleteEquipment: (id: string) => void | Promise<void>;
}) {
  const [tab, setTab] = useState<'expenses' | 'equipment'>('expenses');

  // ── Expense state ──
  const [expModal, setExpModal] = useState(false);
  const [expEditing, setExpEditing] = useState<ClinicExpense | null>(null);
  const [expDraft, setExpDraft] = useState<Omit<ClinicExpense, 'id'>>(emptyExpense(clinics[0]?.id ?? ''));
  const [expFilterClinic, setExpFilterClinic] = useState('all');
  const [expFilterCat, setExpFilterCat] = useState<ExpenseCategory | 'all'>('all');
  const [expSearch, setExpSearch] = useState('');

  // ── Equipment state ──
  const { eqModal, setEqModal, eqEditing, eqDraft, setEqDraft, eqFilterClinic, setEqFilterClinic, eqFilterCat, setEqFilterCat, eqFilterCond, setEqFilterCond, eqSearch, setEqSearch, eqQtyDrafts, eqQtySavingId, eqSaving, filteredEq, totalItems, totalUnits, totalValue, lowStockItems, openAddEq, openEditEq, submitEq, pickConsumable, eqDraftTotal, quantityDraftValue, parseQuantityDraft, setQuantityDraft, resetQuantityDraft, saveQuantity, bumpQuantity } = useEquipmentInventory({ clinics, equipment, onUpdateEquipment, onAddEquipment });

  const [expSaving, setExpSaving] = useState(false);



  // ── Helpers ──
  const clinicName = (id: string) => clinics.find((c) => c.id === id)?.name ?? '—';
  const thisMonth = todayStr.slice(0, 7);
  const thisYear = todayStr.slice(0, 4);

  // ── Expense derived ──
  const filteredExp = expenses.filter((e) => {
    if (expFilterClinic !== 'all' && e.clinicId !== expFilterClinic) return false;
    if (expFilterCat !== 'all' && e.category !== expFilterCat) return false;
    if (expSearch) {
      const q = expSearch.toLowerCase();
      if (!e.notes.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
    }
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date));

  const totalThisMonth = expenses.filter((e) => e.date.startsWith(thisMonth)).reduce((s, e) => s + e.amount, 0);
  const totalThisYear = expenses.filter((e) => e.date.startsWith(thisYear)).reduce((s, e) => s + e.amount, 0);
  const byCategory = EXPENSE_CATEGORIES.map((cat) => ({
    cat, total: expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0),
  })).filter((r) => r.total > 0);

  // ── Equipment derived ──







  // ── Expense handlers ──
  const openAddExp = () => { setExpEditing(null); setExpDraft(emptyExpense(clinics[0]?.id ?? '')); setExpModal(true); };
  const openEditExp = (e: ClinicExpense) => {
    setExpEditing(e);
    setExpDraft({ clinicId: e.clinicId, category: e.category, amount: e.amount, date: e.date, recurrence: e.recurrence, notes: e.notes });
    setExpModal(true);
  };
  const submitExp = async (ev: FormEvent) => {
    ev.preventDefault();
    setExpSaving(true);
    try {
      if (expEditing) await onUpdateExpense({ ...expDraft, id: expEditing.id });
      else await onAddExpense(expDraft);
      setExpModal(false);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setExpSaving(false);
    }
  };

  // ── Equipment handlers ──














  return (
    <div className="content-stack">

      {/* ── Page header ── */}
      <div className="exp-page-header">
        <div>
          <h2 className="exp-page-title">Expenses &amp; Equipment</h2>
          <p className="exp-page-sub">Track clinic costs and manage inventory — admin only</p>
        </div>
        <div className="exp-page-actions">
          {tab === 'expenses'
            ? <button className="primary-button" onClick={openAddExp}><Plus size={14} /> Add expense</button>
            : <button className="primary-button" onClick={openAddEq}><Plus size={14} /> Add equipment</button>
          }
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div className="exp-tab-bar">
        <button className={`exp-tab${tab === 'expenses' ? ' active' : ''}`} onClick={() => setTab('expenses')}>
          <Receipt size={15} /> Clinic Expenses
        </button>
        <button className={`exp-tab${tab === 'equipment' ? ' active' : ''}`} onClick={() => setTab('equipment')}>
          <Sparkles size={15} /> Equipment &amp; Tools
          {lowStockItems.length > 0 && <span className="tab-alert-dot" title={`${lowStockItems.length} low-stock item${lowStockItems.length === 1 ? '' : 's'}`} />}
        </button>
      </div>

      {/* ══════════════════════ EXPENSES TAB ══════════════════════ */}
      {tab === 'expenses' && (
        <>
          {/* Expense modal */}
          {expModal && (
            <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setExpModal(false); }}>
              <ExpenseForm submitExp={submitExp} expEditing={expEditing} setExpModal={setExpModal} expDraft={expDraft} setExpDraft={setExpDraft} clinics={clinics} expSaving={expSaving} />
            </div>
          )}

          {/* Summary strip */}
          <div className="exp-summary-grid">
            <div className="exp-metric-card exp-card-blue">
              <span className="exp-metric-icon">📅</span>
              <div>
                <span className="exp-metric-label">This month</span>
                <span className="exp-metric-value">{formatCurrency(totalThisMonth)}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-purple">
              <span className="exp-metric-icon">📊</span>
              <div>
                <span className="exp-metric-label">This year</span>
                <span className="exp-metric-value">{formatCurrency(totalThisYear)}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-slate">
              <span className="exp-metric-icon">🗂</span>
              <div>
                <span className="exp-metric-label">Total records</span>
                <span className="exp-metric-value">{expenses.length}</span>
              </div>
            </div>
            {byCategory.length > 0 && (
              <div className="exp-metric-card exp-card-breakdown">
                <span className="exp-metric-label" style={{ marginBottom: 8 }}>By category</span>
                <div className="exp-cat-bars">
                  {byCategory.map(({ cat, total }) => (
                    <div key={cat} className="exp-cat-bar-row">
                      <span className={`exp-cat-badge cat-${cat.toLowerCase().replace(/\s+/g, '-')}`}>{cat}</span>
                      <span className="exp-cat-amount">{formatCurrency(total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter bar */}
          <div className="exp-filter-bar">
            <div className="exp-filter-left">
              <div className="search-field">
                <Search size={15} />
                <input placeholder="Search notes or category…" value={expSearch} onChange={(e) => setExpSearch(e.target.value)} />
              </div>
              <select value={expFilterClinic} onChange={(e) => setExpFilterClinic(e.target.value)}>
                <option value="all">All clinics</option>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={expFilterCat} onChange={(e) => setExpFilterCat(e.target.value as ExpenseCategory | 'all')}>
                <option value="all">All categories</option>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <span className="exp-result-count">{filteredExp.length} record{filteredExp.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Table */}
          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredExp.length === 0 ? (
              <div className="empty-state"><Receipt size={32} /><p>No expenses yet. Click <strong>Add expense</strong> to get started.</p></div>
            ) : (
              <table className="exp-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Clinic</th>
                    <th>Category</th>
                    <th>Recurrence</th>
                    <th>Amount</th>
                    <th>Notes</th>
                    <th style={{ width: 72 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExp.map((e) => (
                    <tr key={e.id}>
                      <td className="exp-td-date">{e.date}</td>
                      <td className="exp-td-clinic">{clinicName(e.clinicId)}</td>
                      <td><span className={`exp-cat-badge cat-${e.category.toLowerCase().replace(/\s+/g, '-')}`}>{e.category}</span></td>
                      <td><span className={`exp-recur-badge recur-${e.recurrence}`}>{e.recurrence}</span></td>
                      <td className="exp-td-amount">{formatCurrency(e.amount)}</td>
                      <td className="exp-td-notes">{e.notes || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                      <td>
                        <div className="exp-row-actions">
                          <button className="exp-action-btn" title="Edit" onClick={() => openEditExp(e)}><ClipboardList size={13} /></button>
                          <button className="exp-action-btn exp-action-delete" title="Delete" onClick={() => onDeleteExpense(e.id)}><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* ══════════════════════ EQUIPMENT TAB ══════════════════════ */}
      {tab === 'equipment' && (
        <>
          {/* Equipment modal */}
          {eqModal && (
            <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setEqModal(false); }}>
              <EquipmentForm
                submitEq={submitEq}
                eqEditing={eqEditing}
                setEqModal={setEqModal}
                eqDraft={eqDraft}
                pickConsumable={pickConsumable}
                setEqDraft={setEqDraft}
                clinics={clinics}
                eqDraftTotal={eqDraftTotal}
                eqSaving={eqSaving}
              />
            </div>
          )}

          {/* Summary strip */}
          <div className="exp-summary-grid">
            <div className="exp-metric-card exp-card-green">
              <span className="exp-metric-icon">📦</span>
              <div>
                <span className="exp-metric-label">Item types</span>
                <span className="exp-metric-value">{totalItems}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-blue">
              <span className="exp-metric-icon">#</span>
              <div>
                <span className="exp-metric-label">Units in stock</span>
                <span className="exp-metric-value">{totalUnits}</span>
              </div>
            </div>
            <div className="exp-metric-card exp-card-purple">
              <span className="exp-metric-icon">💰</span>
              <div>
                <span className="exp-metric-label">Inventory value</span>
                <span className="exp-metric-value">{formatCurrency(totalValue)}</span>
              </div>
            </div>
            <div className={`exp-metric-card${lowStockItems.length > 0 ? ' exp-card-red' : ' exp-card-slate'}`}>
              <span className="exp-metric-icon">!</span>
              <div>
                <span className="exp-metric-label">Low stock</span>
                <span className="exp-metric-value">{lowStockItems.length}</span>
              </div>
            </div>
          </div>

          {/* Filter bar */}
          <div className="exp-filter-bar">
            <div className="exp-filter-left">
              <div className="search-field">
                <Search size={15} />
                <input placeholder="Search name, serial, details…" value={eqSearch} onChange={(e) => setEqSearch(e.target.value)} />
              </div>
              <select value={eqFilterClinic} onChange={(e) => setEqFilterClinic(e.target.value)}>
                <option value="all">All clinics</option>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={eqFilterCat} onChange={(e) => setEqFilterCat(e.target.value as EquipmentCategory | 'all')}>
                <option value="all">All categories</option>
                {EQUIPMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={eqFilterCond} onChange={(e) => setEqFilterCond(e.target.value as EquipmentCondition | 'all')}>
                <option value="all">All conditions</option>
                {EQUIPMENT_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <span className="exp-result-count">{filteredEq.length} item{filteredEq.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Table */}
          <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredEq.length === 0 ? (
              <div className="empty-state"><Sparkles size={32} /><p>No equipment yet. Click <strong>Add equipment</strong> to start your inventory.</p></div>
            ) : (
              <EquipmentTable
                filteredEq={filteredEq}
                quantityDraftValue={quantityDraftValue}
                parseQuantityDraft={parseQuantityDraft}
                eqQtyDrafts={eqQtyDrafts}
                eqQtySavingId={eqQtySavingId}
                clinicName={clinicName}
                bumpQuantity={bumpQuantity}
                setQuantityDraft={setQuantityDraft}
                saveQuantity={saveQuantity}
                resetQuantityDraft={resetQuantityDraft}
                openEditEq={openEditEq}
                onDeleteEquipment={onDeleteEquipment}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
