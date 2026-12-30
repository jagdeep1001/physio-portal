import { Check } from 'lucide-react';
import { useState } from 'react';
import type { ReminderSettings } from '../../types';
import { clampLeadHours } from './reminderSettings';

export function ReminderSettingsEditor({ value, onSave }: {
  value: ReminderSettings;
  onSave: (settings: ReminderSettings) => void;
}) {
  const [draft, setDraft] = useState<ReminderSettings>(value);
  const dirty =
    draft.enabled !== value.enabled ||
    draft.leadHours !== value.leadHours ||
    draft.includeLocation !== value.includeLocation;

  return (
    <div className="reminder-form">
      <div className="reminder-field">
        <span className="reminder-field-label">Reminders</span>
        <div className="toggle-row">
          <button type="button" className={`toggle-btn ${draft.enabled ? 'active' : ''}`} onClick={() => setDraft({ ...draft, enabled: true })}>On</button>
          <button type="button" className={`toggle-btn ${!draft.enabled ? 'active' : ''}`} onClick={() => setDraft({ ...draft, enabled: false })}>Off</button>
        </div>
      </div>

      <label className="reminder-field">
        <span className="reminder-field-label">Send this many hours before the session</span>
        <input
          type="number"
          min={0.5}
          max={12}
          step={0.5}
          value={draft.leadHours}
          disabled={!draft.enabled}
          onChange={(e) => setDraft({ ...draft, leadHours: clampLeadHours(e.target.value) })}
        />
        <small className="form-hint">Recommended 1–2 hours. Times are treated as IST.</small>
      </label>

      <div className="reminder-field">
        <span className="reminder-field-label">Include clinic location</span>
        <div className="toggle-row">
          <button type="button" className={`toggle-btn ${draft.includeLocation ? 'active' : ''}`} disabled={!draft.enabled} onClick={() => setDraft({ ...draft, includeLocation: true })}>Yes</button>
          <button type="button" className={`toggle-btn ${!draft.includeLocation ? 'active' : ''}`} disabled={!draft.enabled} onClick={() => setDraft({ ...draft, includeLocation: false })}>No</button>
        </div>
      </div>

      <div className="reminder-actions">
        <button type="button" className="primary-button" disabled={!dirty} onClick={() => onSave({ ...draft, leadHours: clampLeadHours(draft.leadHours) })}>
          <Check size={14} /> Save
        </button>
      </div>
    </div>
  );
}
