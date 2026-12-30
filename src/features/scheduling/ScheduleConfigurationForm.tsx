import { CalendarDays, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { MAX_SCHEDULE_DATE, MIN_SCHEDULE_DATE } from '../../lib/datetime';
import { formatCurrency } from '../../lib/formatting';
import { normalizeMoney } from '../../lib/payments';
import type { AppData, Clinic, Patient, Profile } from '../../types';
import { patientDisplayName, profileDisplayName } from '../patients/patientSelectors';
import { TherapyTypeSelect } from '../therapy/TherapyTypeSelect';
import type { FrequencyUnit, HomeScheduleEntry, HomeScheduleMode, ScheduleMode } from './types';

export function ScheduleConfigurationForm({ handleSubmit, patientId, setPatientId, data, selectedPatient, selectedPatientDoctorName, staff, assignedStaffId, currentUser, defaultLocation, setDefaultLocation, setLocationOverrides, activeClinics, scheduleMode, submitting, setScheduleMode, setScheduleError, therapyType, setTherapyType, addEntry, entries, setEntries, updateEntry, setAssignedStaffId, amountPerSession, setAmountPerSession, setMode, setCountConfig, mode, startDate, setStartDate, startTime, setStartTime, countConfig, rangeConfig, setRangeConfig, notes, setNotes, scheduleError, previewDates }: {
  handleSubmit: (e: FormEvent<Element>) => Promise<void>;
  patientId: string;
  setPatientId: Dispatch<SetStateAction<string>>;
  data: Pick<AppData, "patients" | "clinics" | "therapySessions">;
  selectedPatient: Patient | undefined;
  selectedPatientDoctorName: string;
  staff: Profile[];
  assignedStaffId: string;
  currentUser: Profile;
  defaultLocation: string;
  setDefaultLocation: Dispatch<SetStateAction<string>>;
  setLocationOverrides: Dispatch<SetStateAction<Record<string, string>>>;
  activeClinics: Clinic[];
  scheduleMode: HomeScheduleMode;
  submitting: boolean;
  setScheduleMode: Dispatch<SetStateAction<HomeScheduleMode>>;
  setScheduleError: Dispatch<SetStateAction<string>>;
  therapyType: string;
  setTherapyType: Dispatch<SetStateAction<string>>;
  addEntry: () => void;
  entries: HomeScheduleEntry[];
  setEntries: Dispatch<SetStateAction<HomeScheduleEntry[]>>;
  updateEntry: (id: string, updates: Partial<HomeScheduleEntry>) => void;
  setAssignedStaffId: Dispatch<SetStateAction<string>>;
  amountPerSession: string;
  setAmountPerSession: Dispatch<SetStateAction<string>>;
  setMode: Dispatch<SetStateAction<ScheduleMode>>;
  setCountConfig: Dispatch<SetStateAction<{ count: number; freqValue: number; freqUnit: FrequencyUnit; }>>;
  mode: ScheduleMode;
  startDate: string;
  setStartDate: Dispatch<SetStateAction<string>>;
  startTime: string;
  setStartTime: Dispatch<SetStateAction<string>>;
  countConfig: { count: number; freqValue: number; freqUnit: FrequencyUnit; };
  rangeConfig: { endDate: string; freqValue: number; freqUnit: FrequencyUnit; };
  setRangeConfig: Dispatch<SetStateAction<{ endDate: string; freqValue: number; freqUnit: FrequencyUnit; }>>;
  notes: string;
  setNotes: Dispatch<SetStateAction<string>>;
  scheduleError: string;
  previewDates: string[];
}) {
  return (
    <form className="panel form-grid" onSubmit={handleSubmit}>
      <PanelTitle title="Schedule sessions" subtitle="Set up single or bulk recurring sessions" />

      {/* Patient */}
      <label>
        Patient
        <select required value={patientId} onChange={(e) => setPatientId(e.target.value)}>
          {data.patients.map((p) => <option key={p.id} value={p.id}>{patientDisplayName(p)}</option>)}
        </select>
        {selectedPatient && (
          <small className="form-hint">
            Doctor / therapist: {selectedPatientDoctorName || profileDisplayName(staff, assignedStaffId) || currentUser.name}
          </small>
        )}
      </label>

      <label>
        Default session location
        <select required value={defaultLocation} onChange={(e) => {
          setDefaultLocation(e.target.value);
          setLocationOverrides({});
        }}>
          <option value="">Select a clinic or home visit</option>
          {activeClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
          <option value="home">Home visit</option>
        </select>
        <small className="form-hint">
          Choose a different location for any session in Preview. Changing the default resets those choices.
          Home visits use 30-minute slots from 9:00 AM to 10:00 PM. The patient&apos;s registered clinic stays unchanged.
        </small>
      </label>

      <div className="dual-therapy-block">
        <div className="dual-therapy-header home-therapy-header">
          <span className="dual-therapy-label">Therapy / treatment type</span>
          <div className="home-therapy-mode-actions" role="group" aria-label="Multiple session options">
            {([['same', 'Same time'], ['different', 'Different times']] as const).map(([choice, label]) => (
              <button key={choice} type="button" className={`toggle-btn${scheduleMode === choice ? ' active' : ''}`}
                aria-pressed={scheduleMode === choice} disabled={submitting}
                onClick={() => { setScheduleMode((current) => current === choice ? 'single' : choice); setScheduleError(''); }}>
                <Plus size={13} /> {label}
              </button>
            ))}
          </div>
        </div>
        {scheduleMode === 'single' && <TherapyTypeSelect ariaLabel="Therapy / treatment type" value={therapyType} onChange={setTherapyType} />}
      </div>

      {scheduleMode !== 'single' && (
        <div className="home-schedule-entry-list">
          <div className="home-schedule-entry-heading">
            <div>
              <strong>{scheduleMode === 'same' ? 'Therapies in one session' : 'Separate sessions'}</strong>
              <p>{scheduleMode === 'same'
                ? 'All entries share one time, status and payment. Fees are fixed after scheduling.'
                : 'Each session has its own time, status, payment and editable fee. Fees are rounded to whole rupees for billing.'}</p>
            </div>
            <button type="button" className="secondary-button" onClick={addEntry} disabled={submitting}>
              <Plus size={14} /> Add {scheduleMode === 'same' ? 'therapy' : 'session'}
            </button>
          </div>
          {entries.map((entry, index) => (
            <div key={entry.id} className="home-schedule-entry">
              <div className="home-schedule-entry-header">
                <strong>{scheduleMode === 'same' ? 'Therapy' : 'Session'} {index + 1}</strong>
                <button type="button" className="ghost-button" disabled={submitting || entries.length <= 1}
                  aria-label={`Remove ${scheduleMode === 'same' ? 'therapy' : 'session'} ${index + 1}`}
                  onClick={() => { setEntries((current) => current.filter((item) => item.id !== entry.id)); setScheduleError(''); }}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
              <div className="home-schedule-entry-fields">
                <label>Condition {index + 1}
                  <input required value={entry.problem} onChange={(e) => updateEntry(entry.id, { problem: e.target.value })} placeholder="e.g. Knee pain" />
                </label>
                <div><label>Therapy {index + 1}</label>
                  <TherapyTypeSelect ariaLabel={`Therapy ${index + 1}`} value={entry.therapyType} onChange={(value) => updateEntry(entry.id, { therapyType: value })} />
                </div>
                {scheduleMode === 'different' && <label>Time {index + 1}
                  <input type="time" required value={entry.time} onChange={(e) => updateEntry(entry.id, { time: e.target.value })} />
                </label>}
                <label>Fee {index + 1} (₹)
                  <input type="number" min="0" max="99999999" step={scheduleMode === 'same' ? '1' : '0.01'} required
                    value={entry.fee} onChange={(e) => updateEntry(entry.id, { fee: e.target.value })} placeholder="0" />
                </label>
              </div>
            </div>
          ))}
          {entries.length === 1 && <small className="form-hint">
            Add another {scheduleMode === 'same' ? 'therapy' : 'session'} to schedule, or select the active option above to return to a single session.
          </small>}
          <small className="form-hint">
            {entries.length} {scheduleMode === 'same' ? 'therapies in one session' : 'sessions'} per visit day
            {entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee))) &&
              ` · Total: ${formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0))}`}
          </small>
        </div>
      )}

      {/* Therapist */}
      <label>
        Therapist
        <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)}>
          {staff.filter((p) => p.status === 'active').map((p) => (
            <option key={p.id} value={p.id}>{p.name} — {p.title}</option>
          ))}
        </select>
      </label>

      {/* Amount */}
      {scheduleMode === 'single' && <label>
        Amount per session (₹)
        <input
          type="number" min="0" step="0.01"
          value={amountPerSession}
          onChange={(e) => setAmountPerSession(e.target.value)}
          placeholder="Leave blank to record later"
        />
      </label>}

      {/* ── Scheduling assistant ── */}
      <div className="form-section">
        <h3 className="form-section-title"><Sparkles size={15} /> Scheduling assistant</h3>
        <p className="form-hint">Pick a preset to auto-fill the schedule below.</p>
        <div className="assistant-grid">
          {[
            { label: 'Post-surgery intensive', desc: '5× / week · 3 wks', count: 15, freq: 1, unit: 'days' as FrequencyUnit },
            { label: 'Standard rehab', desc: '3× / week · 6 wks', count: 18, freq: 2, unit: 'days' as FrequencyUnit },
            { label: 'Twice weekly', desc: '2× / week · 4 wks', count: 8, freq: 3, unit: 'days' as FrequencyUnit },
            { label: 'Acute daily', desc: 'Daily · 1 wk', count: 7, freq: 1, unit: 'days' as FrequencyUnit },
            { label: 'Weekly follow-up', desc: '1× / week · 8 wks', count: 8, freq: 1, unit: 'weeks' as FrequencyUnit },
            { label: 'Monthly check-in', desc: '1× / month · 6 mo', count: 6, freq: 1, unit: 'months' as FrequencyUnit },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              className="assistant-card"
              onClick={() => {
                setMode('count');
                setCountConfig({ count: t.count, freqValue: t.freq, freqUnit: t.unit });
              }}
            >
              <strong>{t.label}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>
      </div>

      {/* Scheduling mode */}
      <div className="form-section">
        <h3 className="form-section-title"><CalendarDays size={15} /> Schedule details</h3>

        <div className="mode-tabs">
          <button type="button" className={`mode-tab ${mode === 'count' ? 'active' : ''}`} onClick={() => setMode('count')}>
            By session count
          </button>
          <button type="button" className={`mode-tab ${mode === 'range' ? 'active' : ''}`} onClick={() => setMode('range')}>
            By date range
          </button>
        </div>

        <div className="form-two-col" style={{ marginTop: '10px' }}>
          <label>
            Start date
            <input type="date" required min={MIN_SCHEDULE_DATE} max={MAX_SCHEDULE_DATE} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          {scheduleMode !== 'different' && <label>
            Start time
            <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </label>}
        </div>

        {mode === 'count' ? (
          <div className="form-two-col" style={{ marginTop: '10px' }}>
            <label>
              {scheduleMode === 'different' ? 'Number of days' : 'Number of sessions'}
              <input
                type="number" min="1" max="60" required
                value={countConfig.count}
                onChange={(e) => setCountConfig({ ...countConfig, count: parseInt(e.target.value) })}
              />

            </label>
            <label>
              Repeat every
              <div className="freq-row">
                <input
                  type="number" min="1" max="90"
                  value={countConfig.freqValue}
                  onChange={(e) => setCountConfig({ ...countConfig, freqValue: parseInt(e.target.value) || 1 })}
                />
                <select
                  value={countConfig.freqUnit}
                  onChange={(e) => setCountConfig({ ...countConfig, freqUnit: e.target.value as FrequencyUnit })}
                >
                  <option value="days">days</option>
                  <option value="weeks">weeks</option>
                  <option value="months">months</option>
                </select>
              </div>
            </label>
          </div>
        ) : (
          <div className="form-two-col" style={{ marginTop: '10px' }}>
            <label>
              End date
              <input
                type="date" required
                value={rangeConfig.endDate}
                min={startDate}
                max={MAX_SCHEDULE_DATE}
                onChange={(e) => setRangeConfig({ ...rangeConfig, endDate: e.target.value })}
              />
            </label>
            <label>
              Repeat every
              <div className="freq-row">
                <input
                  type="number" min="1" max="90"
                  value={rangeConfig.freqValue}
                  onChange={(e) => setRangeConfig({ ...rangeConfig, freqValue: parseInt(e.target.value) || 1 })}
                />
                <select
                  value={rangeConfig.freqUnit}
                  onChange={(e) => setRangeConfig({ ...rangeConfig, freqUnit: e.target.value as FrequencyUnit })}
                >
                  <option value="days">days</option>
                  <option value="weeks">weeks</option>
                  <option value="months">months</option>
                </select>
              </div>
            </label>
          </div>
        )}
      </div>

      {/* Notes */}
      <label>
        Notes (applied to all sessions)
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes for all sessions…" />
      </label>

      {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
      <button
        className="primary-button"
        type="submit"
        disabled={previewDates.length === 0 || submitting}
      >
        <CalendarDays size={16} />
        {previewDates.length > 0
          ? `Confirm & schedule ${previewDates.length * (scheduleMode === 'different' ? entries.length : 1)} session${previewDates.length * (scheduleMode === 'different' ? entries.length : 1) !== 1 ? 's' : ''}`
          : 'Fill in scheduling details'}
      </button>
    </form>
  );
}
