import { ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { splitTherapyTypes, THERAPY_GROUPS, THERAPY_SEPARATOR } from '../../lib/therapy';

export function TherapyTypeSelect({
  value,
  onChange,
  required,
  ariaLabel,
  placeholder = 'Select therapy type(s)',
}: {
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeGroupLabel, setActiveGroupLabel] = useState<string>(THERAPY_GROUPS[0]?.label ?? '');
  const wrapRef = useRef<HTMLDivElement>(null);
  const selected = splitTherapyTypes(value);
  const selectedSet = new Set(selected);
  const activeGroup = THERAPY_GROUPS.find((group) => group.label === activeGroupLabel) ?? THERAPY_GROUPS[0];

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const toggle = (option: string, checked: boolean) => {
    const next = checked
      ? [...selected.filter((s) => s !== option), option]
      : selected.filter((s) => s !== option);
    onChange(next.join(THERAPY_SEPARATOR));
  };

  const removeItem = (option: string) => {
    onChange(selected.filter((s) => s !== option).join(THERAPY_SEPARATOR));
  };

  const groupSelectedCount = (options: readonly string[]) =>
    options.filter((option) => selectedSet.has(option)).length;

  return (
    <div className="therapy-multiselect" ref={wrapRef}>
      {/* Trigger button */}
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        className={`therapy-select-trigger${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        {selected.length > 0 ? (
          <span className="therapy-trigger-chips">
            {selected.map((item) => (
              <span key={item} className="therapy-trigger-chip">
                {item}
                <span
                  role="button"
                  tabIndex={-1}
                  className="therapy-chip-x"
                  onClick={(e) => { e.stopPropagation(); removeItem(item); }}
                >
                  <X size={11} />
                </span>
              </span>
            ))}
          </span>
        ) : (
          <span className="therapy-trigger-placeholder">{placeholder}</span>
        )}
        <ChevronRight size={14} className={`therapy-trigger-caret${open ? ' rotate-down' : ''}`} />
      </button>

      {/* Hidden required-validation proxy */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        className="therapy-required-shadow"
        required={required}
        value={selected.length > 0 ? 'ok' : ''}
        onChange={() => undefined}
      />

      {/* Dropdown menu */}
      {open && (
        <div className="therapy-dropdown-menu">
          <div className="therapy-group-tabs" role="tablist" aria-label="Therapy categories">
            {THERAPY_GROUPS.map((group) => {
              const count = groupSelectedCount(group.options);
              return (
                <button
                  key={group.label}
                  type="button"
                  role="tab"
                  aria-selected={activeGroup.label === group.label}
                  className={`therapy-group-tab ${activeGroup.label === group.label ? 'active' : ''}`}
                  onClick={() => setActiveGroupLabel(group.label)}
                >
                  {group.label}
                  {count > 0 && <span>{count}</span>}
                </button>
              );
            })}
          </div>
          <div className="therapy-dropdown-group">
            <span className="therapy-dropdown-title">{activeGroup.label}</span>
            <div className="therapy-dropdown-options">
              {activeGroup.options.map((option) => (
                <label key={option} className="therapy-check-option">
                  <input
                    type="checkbox"
                    checked={selectedSet.has(option)}
                    onChange={(e) => toggle(option, e.target.checked)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="therapy-dropdown-actions">
            <button type="button" className="ghost-button" onClick={() => onChange('')}>Clear</button>
            <button type="button" className="primary-button" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
