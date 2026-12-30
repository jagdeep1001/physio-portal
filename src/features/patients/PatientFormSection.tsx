import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function PatientFormSection({
  entry, step, title, subtitle, icon: Icon, children,
}: {
  entry: boolean;
  step?: number;
  title?: string;
  subtitle?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  if (!entry) return <>{children}</>;
  return (
    <section className="pe-section">
      <div className="pe-section-head">
        {step != null && <span className="pe-step">{step}</span>}
        <div className="pe-section-titles">
          {Icon && title && (
            <h3><Icon size={16} /> {title}</h3>
          )}
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <div className="pe-section-body">{children}</div>
    </section>
  );
}
