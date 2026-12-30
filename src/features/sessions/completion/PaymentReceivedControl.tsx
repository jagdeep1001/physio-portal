import { formatCurrency } from '../../../lib/formatting';

export function PaymentReceivedControl({ receive, amount, total, onChange }: {
  receive: boolean;
  amount: string;
  total: number | null;
  onChange: (updates: { receivePayment?: boolean; paymentReceived?: string }) => void;
}) {
  return (
    <div className="completion-payment">
      <button type="button" className="completion-payment-switch"
        role="switch" aria-checked={receive}
        onClick={() => onChange({ receivePayment: !receive, paymentReceived: '' })}>
        <span>Payment received</span>
        <span className="completion-payment-track" aria-hidden="true">
          <span className="completion-payment-thumb" />
        </span>
      </button>
      {receive ? (
        <label>
          Amount received (₹) (optional)
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => onChange({ paymentReceived: e.target.value })}
            placeholder="Partial amount received"
          />
          <small className="form-hint">
            Leave blank to count the full fee{total !== null ? ` (${formatCurrency(total)})` : ''} as received, after any credit already on the account.
            Enter a smaller amount for a partial payment; the balance stays due.
          </small>
        </label>
      ) : (
        <small className="form-hint">No payment will be recorded, so the fee stays due unless the patient has credit.</small>
      )}
    </div>
  );
}
