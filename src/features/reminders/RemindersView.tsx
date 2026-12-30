import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import type { Clinic, ReminderSettings } from '../../types';
import { ClinicReminderRow } from './ClinicReminderRow';
import { DEFAULT_REMINDER_GLOBAL } from './reminderSettings';
import { ReminderSettingsEditor } from './ReminderSettingsEditor';

export function RemindersView({ clinics, reminderSettings, onSaveSettings, onResetClinicOverride }: {
  clinics: Clinic[];
  reminderSettings: ReminderSettings[];
  onSaveSettings: (settings: ReminderSettings) => void;
  onResetClinicOverride: (clinicId: string) => void;
}) {
  const global = reminderSettings.find((s) => s.clinicId === null) ?? DEFAULT_REMINDER_GLOBAL;
  const activeClinics = clinics.filter((c) => c.active);

  return (
    <div className="content-stack">
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Global defaults" subtitle="Applied to every clinic unless overridden below" />
        </div>
        <ReminderSettingsEditor
          key={`global-${global.enabled}-${global.leadHours}-${global.includeLocation}`}
          value={global}
          onSave={(next) => onSaveSettings({ ...next, clinicId: null })}
        />
      </section>

      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Per-clinic overrides" subtitle="Override the global schedule for individual clinics" />
        </div>
        {activeClinics.length === 0 ? (
          <EmptyState message="No active clinics to configure." />
        ) : (
          <div className="reminder-clinic-list">
            {activeClinics.map((clinic) => (
              <ClinicReminderRow
                key={clinic.id}
                clinic={clinic}
                global={global}
                override={reminderSettings.find((s) => s.clinicId === clinic.id)}
                onSave={(next) => onSaveSettings({ ...next, clinicId: clinic.id })}
                onReset={() => onResetClinicOverride(clinic.id)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="How reminders are sent" subtitle="WhatsApp delivery runs from a scheduled Cloudflare Worker" />
        </div>
        <ul className="reminder-help-list">
          <li>Reminders are sent to patients about <strong>lead hours</strong> before each <strong>clinic</strong> session. Home visits are skipped.</li>
          <li>Session times are treated as <strong>Asia/Kolkata (IST)</strong>.</li>
          <li>Live delivery requires deploying <code>workers/whatsapp-reminders</code> with Meta WhatsApp credentials — see its README.</li>
          <li>These settings control behavior only; no API credentials are stored here.</li>
        </ul>
      </section>
    </div>
  );
}
