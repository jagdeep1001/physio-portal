import { groupedTherapyTypes } from '../../lib/therapy';

export function TherapyTypeSummary({ value, compact = false }: { value: string; compact?: boolean }) {
  const groups = groupedTherapyTypes(value);
  if (groups.length === 0) return null;
  return (
    <div className={`therapy-summary${compact ? ' compact' : ''}`}>
      {groups.map((group) => (
        <div key={group.label} className="therapy-summary-group">
          <span className="therapy-summary-parent">{group.label}</span>
          <span className="therapy-summary-children">{group.options.join(', ')}</span>
        </div>
      ))}
    </div>
  );
}
