import { formatCurrency } from '../../lib/formatting';
import { formatTherapyTypeDisplay } from '../../lib/therapy';
import type { CombinedTherapies } from '../../types';

export function CombinedTherapySummary({ parts }: { parts: CombinedTherapies }) {
  return (
    <div>
      {parts.map((part, index) => (
        <div key={index}>
          <strong>{part.problem}</strong>: {formatTherapyTypeDisplay(part.therapyType)} · {formatCurrency(part.fee)}
          {part.completed === false && ' · Not completed'}
        </div>
      ))}
    </div>
  );
}
