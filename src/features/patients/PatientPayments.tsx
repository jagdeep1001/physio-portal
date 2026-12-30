import { Check, ChevronRight, DollarSign, Pencil, Receipt, Trash2, TrendingUp, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { parseAppDate } from '../../lib/datetime';
import { formatCurrency, formatDate } from '../../lib/formatting';
import { allocatedTotal, normalizeMoney, PAYMENT_METHODS } from '../../lib/payments';
import { formatTherapyTypeDisplay } from '../../lib/therapy';
import type { PaymentAllocation, PaymentMethod, PaymentRecord, TherapySession } from '../../types';

export function PatientPayments({ patientPayments, due, credit, totalReceived, totalApplied, submitPayment, paymentDraft, setPaymentDraft, paymentError, editingPaymentId, paymentAllocationRows, startPaymentEdit, removePayment, paymentEditDraft, setPaymentEditDraft, setEditingPaymentId, setPaymentError, submitPaymentEdit }: {
  patientPayments: PaymentRecord[];
  due: number;
  credit: number;
  totalReceived: number;
  totalApplied: number;
  submitPayment: (e: FormEvent<Element>) => void;
  paymentDraft: { amount: string; paidAt: string; method: PaymentMethod; notes: string; };
  setPaymentDraft: Dispatch<SetStateAction<{ amount: string; paidAt: string; method: PaymentMethod; notes: string; }>>;
  paymentError: string;
  editingPaymentId: string | null;
  paymentAllocationRows: (payment: PaymentRecord) => { allocation: PaymentAllocation; session: TherapySession | undefined; }[];
  startPaymentEdit: (payment: PaymentRecord) => void;
  removePayment: (payment: PaymentRecord) => void;
  paymentEditDraft: { amount: string; paidAt: string; method: PaymentMethod; notes: string; };
  setPaymentEditDraft: Dispatch<SetStateAction<{ amount: string; paidAt: string; method: PaymentMethod; notes: string; }>>;
  setEditingPaymentId: Dispatch<SetStateAction<string | null>>;
  setPaymentError: Dispatch<SetStateAction<string>>;
  submitPaymentEdit: (payment: PaymentRecord) => void;
}) {
  return (
    <section className="panel pp-section pp-sessions-panel pp-payments-panel">
      <details className="pp-sessions-disclosure pp-payment-disclosure">
        <summary>
          <div className="pp-sessions-summary-head">
            <div>
              <h3>Payment ledger</h3>
              <p>{patientPayments.length} payments · {formatCurrency(due)} due · {formatCurrency(credit)} credit</p>
            </div>
            <span className="pp-expand-pill"><ChevronRight size={14} /> View ledger</span>
          </div>
          <div className="pp-session-summary-grid pp-payment-summary-grid">
            <div className="pp-session-summary-card payment-summary-card received">
              <Receipt size={15} />
              <span>Received</span>
              <strong>{formatCurrency(totalReceived)}</strong>
            </div>
            <div className="pp-session-summary-card payment-summary-card applied">
              <Check size={15} />
              <span>Applied</span>
              <strong>{formatCurrency(totalApplied)}</strong>
            </div>
            <div className="pp-session-summary-card payment-summary-card credit">
              <TrendingUp size={15} />
              <span>Credit</span>
              <strong>{formatCurrency(credit)}</strong>
            </div>
            <div className="pp-session-summary-card payment-summary-card due">
              <DollarSign size={15} />
              <span>Due</span>
              <strong>{formatCurrency(due)}</strong>
            </div>
          </div>
        </summary>
        <div className="payment-ledger-body">
          <form className="payment-form" onSubmit={submitPayment}>
            <div className="payment-form-head">
              <strong>Record payment</strong>
              <small>Advance or later payments auto-apply to oldest dues.</small>
            </div>
            <div className="form-two-col">
              <label>
                Amount received (₹)
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={paymentDraft.amount}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, amount: e.target.value })}
                  placeholder="0"
                />
              </label>
              <label>
                Date
                <input
                  type="date"
                  value={paymentDraft.paidAt}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, paidAt: e.target.value })}
                />
              </label>
              <label>
                Method
                <select
                  value={paymentDraft.method}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, method: e.target.value as PaymentMethod })}
                >
                  {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                </select>
              </label>
              <label>
                Notes
                <input
                  value={paymentDraft.notes}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, notes: e.target.value })}
                  placeholder="Reference, package, remarks..."
                />
              </label>
            </div>
            {paymentError && !editingPaymentId && <p className="form-error" role="alert">{paymentError}</p>}
            <button className="primary-button" type="submit"><DollarSign size={14} /> Record payment</button>
          </form>
          <div className="payment-history-block">
            <div className="payment-form-head">
              <strong>Payment history</strong>
              <small>{patientPayments.length === 0 ? 'No payments recorded yet.' : 'Applied amounts and remaining credit'}</small>
            </div>
            {patientPayments.length === 0 ? (
              <EmptyState message="No payments recorded yet." />
            ) : (
              <div className="payment-history-list">
                {patientPayments.map((payment) => {
                  const applied = allocatedTotal(payment);
                  const remaining = Math.max(0, normalizeMoney(payment.amount) - applied);
                  const rows = paymentAllocationRows(payment);
                  return (
                    <div key={payment.id} className="payment-history-row">
                      <div className="pp-session-date payment-history-date">
                        <span className="pp-session-day">{new Intl.DateTimeFormat('en', { day: 'numeric' }).format(parseAppDate(payment.paidAt))}</span>
                        <span className="pp-session-mon">{new Intl.DateTimeFormat('en', { month: 'short' }).format(parseAppDate(payment.paidAt))}</span>
                      </div>
                      <div className="payment-history-main">
                        <div className="payment-history-heading">
                          <div>
                            <strong>{formatCurrency(normalizeMoney(payment.amount))}</strong>
                            <small>{payment.method}</small>
                          </div>
                          <div className="payment-history-totals">
                            <span className="payment-allocation-note">Applied {formatCurrency(applied)}</span>
                            {remaining > 0 && <span className="payment-credit-note">Credit {formatCurrency(remaining)}</span>}
                            {!payment.id.startsWith('legacy-payment-') && editingPaymentId !== payment.id && (
                              <span className="payment-row-actions">
                                <button type="button" className="ghost-button icon-only" title="Edit payment" aria-label="Edit payment"
                                  onClick={() => startPaymentEdit(payment)}><Pencil size={12} /></button>
                                <button type="button" className="ghost-button icon-only" title="Delete payment" aria-label="Delete payment"
                                  onClick={() => removePayment(payment)}><Trash2 size={12} /></button>
                              </span>
                            )}
                          </div>
                        </div>
                        {editingPaymentId === payment.id && (
                          <div className="payment-form payment-edit-form">
                            <div className="form-two-col">
                              <label>
                                Amount (₹)
                                <input type="number" min="1" step="1" value={paymentEditDraft.amount}
                                  onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, amount: e.target.value })} />
                              </label>
                              <label>
                                Date
                                <input type="date" value={paymentEditDraft.paidAt}
                                  onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, paidAt: e.target.value })} />
                              </label>
                              <label>
                                Method
                                <select value={paymentEditDraft.method}
                                  onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, method: e.target.value as PaymentMethod })}>
                                  {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                                </select>
                              </label>
                              <label>
                                Notes
                                <input value={paymentEditDraft.notes}
                                  onChange={(e) => setPaymentEditDraft({ ...paymentEditDraft, notes: e.target.value })} />
                              </label>
                            </div>
                            {paymentError && <p className="form-error" role="alert">{paymentError}</p>}
                            <div className="payment-edit-actions">
                              <button type="button" className="ghost-button" onClick={() => { setEditingPaymentId(null); setPaymentError(''); }}>
                                <X size={14} /> Cancel
                              </button>
                              <button type="button" className="primary-button" onClick={() => submitPaymentEdit(payment)}>
                                <Check size={14} /> Save payment
                              </button>
                            </div>
                          </div>
                        )}
                        {payment.notes && <small className="payment-history-notes">{payment.notes}</small>}
                        {rows.length > 0 ? (
                          <div className="payment-allocation-list">
                            {rows.map(({ allocation, session }) => (
                              <div key={`${payment.id}-${allocation.sessionId}`} className="payment-allocation-row">
                                <span>
                                  {session
                                    ? `${formatDate(session.scheduledAt)} · ${formatTherapyTypeDisplay(session.therapyType)}`
                                    : 'Removed session'}
                                </span>
                                <strong>{formatCurrency(normalizeMoney(allocation.amount))}</strong>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <small className="payment-history-notes">No session allocation yet. This amount is available as advance credit.</small>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </details>
    </section>
  );
}
