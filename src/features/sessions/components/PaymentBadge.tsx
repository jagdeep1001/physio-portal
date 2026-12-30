import { formatCurrency } from '../../../lib/formatting';
import { paidForSession, sessionBalance, sessionFee, sessionPaymentStatus } from '../../../lib/payments';
import type { PaymentRecord, TherapySession } from '../../../types';

export function PaymentBadge({ session, payments }: { session: TherapySession; payments: PaymentRecord[] }) {
  if (session.status !== 'completed') return null;
  const status = sessionPaymentStatus(session, payments);
  const paid = paidForSession(session.id, payments);
  const fee = sessionFee(session);
  const balance = sessionBalance(session, payments);
  const label =
    status === 'paid' ? 'Paid'
      : status === 'partial' ? `Partial ${formatCurrency(paid)} / ${formatCurrency(fee)}`
        : status === 'due' ? `Due ${formatCurrency(balance)}`
          : 'No charge';
  return <span className={`payment-status-badge ${status}`}>{label}</span>;
}
