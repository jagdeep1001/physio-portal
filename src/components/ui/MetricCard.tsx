import type { LucideIcon } from 'lucide-react';

export function MetricCard({
  icon: Icon, label, value, accent, sub, onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  accent: 'teal' | 'blue' | 'amber' | 'green';
  sub?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="metric-icon-wrap"><Icon size={20} /></div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {sub && <span className="metric-sub">{sub}</span>}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`metric-card metric-card-button accent-${accent}`} onClick={onClick}>
        {content}
      </button>
    );
  }
  return (
    <div className={`metric-card accent-${accent}`}>
      {content}
    </div>
  );
}
