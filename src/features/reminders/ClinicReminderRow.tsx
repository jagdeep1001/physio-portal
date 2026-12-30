import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Clinic, ReminderSettings } from '../../types';
import { formatLeadHours } from './reminderSettings';
import { ReminderSettingsEditor } from './ReminderSettingsEditor';

export function ClinicReminderRow({ clinic, global, override, onSave, onReset }: {
  clinic: Clinic;
  global: ReminderSettings;
  override: ReminderSettings | undefined;
  onSave: (settings: ReminderSettings) => void;
  onReset: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const effective = override ?? global;
  const hasOverride = Boolean(override);

  return (
    <div className="reminder-clinic-item">
      <div className="reminder-clinic-head">
        <div className="reminder-clinic-info">
          <strong>{clinic.name}</strong>
          <small>{hasOverride ? 'Custom schedule' : 'Following global defaults'}</small>
        </div>
        <div className="reminder-clinic-summary">
          <span className={`badge ${effective.enabled ? 'badge-green' : 'badge-muted'}`}>{effective.enabled ? 'On' : 'Off'}</span>
          {effective.enabled && <span className="badge badge-slate">{formatLeadHours(effective.leadHours)} before</span>}
          {effective.enabled && <span className="badge badge-slate">{effective.includeLocation ? 'With location' : 'No location'}</span>}
          <button type="button" className="ghost-button" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Close' : hasOverride ? 'Edit' : 'Override'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="reminder-clinic-body">
          <ReminderSettingsEditor
            value={override ?? { ...global, clinicId: clinic.id }}
            onSave={(next) => { onSave(next); setExpanded(false); }}
          />
          {hasOverride && (
            <button type="button" className="ghost-button" onClick={() => { onReset(); setExpanded(false); }}>
              <Trash2 size={14} /> Remove override (use global)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
