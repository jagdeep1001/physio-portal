import { Building2, Plus, Trash2 } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import type { SchedulePreset } from '../../app/navigation';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { formatVisitSlotLabel, HOME_VISIT_SLOTS, MAX_SCHEDULE_DATE, MIN_SCHEDULE_DATE } from '../../lib/datetime';
import { formatCurrency } from '../../lib/formatting';
import { normalizeMoney } from '../../lib/payments';
import type { Patient, Profile } from '../../types';
import { patientDisplayName, patientDoctorName } from '../patients/patientSelectors';
import { TherapyTypeSelect } from '../therapy/TherapyTypeSelect';
import type { HomeScheduleEntry, HomeScheduleMode } from './types';

export function HomeVisitScheduleForm({ onScheduleMixed, patientId, preset, onClearPreset, homePatients, submitSchedule, setPatientId, selectedPatient, staff, currentUser, scheduleMode, scheduling, setScheduleMode, setScheduleError, setScheduleSuccess, therapyType, setTherapyType, addEntry, entries, setEntries, updateEntry, startDate, setStartDate, startTime, setStartTime, visitCount, setVisitCount, freqDays, setFreqDays, amount, setAmount, notes, setNotes, scheduleError, scheduleSuccess }: {
  onScheduleMixed: (patientId: string) => void;
  patientId: string;
  preset: SchedulePreset;
  onClearPreset: () => void;
  homePatients: Patient[];
  submitSchedule: (e: FormEvent<Element>) => Promise<void>;
  setPatientId: Dispatch<SetStateAction<string>>;
  selectedPatient: Patient | undefined;
  staff: Profile[];
  currentUser: Profile;
  scheduleMode: HomeScheduleMode;
  scheduling: boolean;
  setScheduleMode: Dispatch<SetStateAction<HomeScheduleMode>>;
  setScheduleError: Dispatch<SetStateAction<string>>;
  setScheduleSuccess: Dispatch<SetStateAction<string>>;
  therapyType: string;
  setTherapyType: Dispatch<SetStateAction<string>>;
  addEntry: () => void;
  entries: HomeScheduleEntry[];
  setEntries: Dispatch<SetStateAction<HomeScheduleEntry[]>>;
  updateEntry: (id: string, updates: Partial<HomeScheduleEntry>) => void;
  startDate: string;
  setStartDate: Dispatch<SetStateAction<string>>;
  startTime: string;
  setStartTime: Dispatch<SetStateAction<string>>;
  visitCount: number | "";
  setVisitCount: Dispatch<SetStateAction<number | "">>;
  freqDays: number;
  setFreqDays: Dispatch<SetStateAction<number>>;
  amount: string;
  setAmount: Dispatch<SetStateAction<string>>;
  notes: string;
  setNotes: Dispatch<SetStateAction<string>>;
  scheduleError: string;
  scheduleSuccess: string;
}) {
  return (
    <section className="panel home-visit-scheduler">
      <div className="toolbar">
        <PanelTitle title="Schedule home visits" subtitle="9 AM–10 PM slots · schedule one or multiple therapies per visit day" />
        <button className="secondary-button" type="button" onClick={() => onScheduleMixed(patientId)}>
          <Building2 size={14} /> Schedule across locations
        </button>
        {preset.patientId && (
          <button className="ghost-button" type="button" onClick={onClearPreset}>Clear patient preset</button>
        )}
      </div>
      {homePatients.length === 0 ? (
        <EmptyState message="Enable Home visit details on a patient record before scheduling home visits." />
      ) : (
        <form className="home-schedule-grid" onSubmit={submitSchedule}>
          <label>
            Patient
            <select required value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              {homePatients.map((p) => <option key={p.id} value={p.id}>{patientDisplayName(p)}</option>)}
            </select>
            {selectedPatient && (
              <small className="form-hint">
                Doctor / therapist: {patientDoctorName(selectedPatient, staff) || currentUser.name}
              </small>
            )}
          </label>

          <div className="dual-therapy-block home-dual-block">
            <div className="dual-therapy-header home-therapy-header">
              <span className="dual-therapy-label">Therapy / treatment type</span>
              <div className="home-therapy-mode-actions" role="group" aria-label="Multiple session options">
                {([
                  ['same', 'Same time'],
                  ['different', 'Different times'],
                ] as const).map(([mode, title]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`toggle-btn${scheduleMode === mode ? ' active' : ''}`}
                    aria-pressed={scheduleMode === mode}
                    disabled={scheduling}
                    onClick={() => {
                      setScheduleMode((current) => current === mode ? 'single' : mode);
                      setScheduleError('');
                      setScheduleSuccess('');
                    }}
                  >
                    <Plus size={13} /> {title}
                  </button>
                ))}
              </div>
            </div>
            {scheduleMode === 'single' && (
              <TherapyTypeSelect ariaLabel="Therapy / treatment type" value={therapyType} onChange={setTherapyType} />
            )}
          </div>

          {scheduleMode !== 'single' && (
            <div className="home-schedule-entry-list">
              <div className="home-schedule-entry-heading">
                <div>
                  <strong>{scheduleMode === 'same' ? 'Therapies in one visit' : 'Separate sessions'}</strong>
                  <p>{scheduleMode === 'same'
                    ? 'All entries share one time, status and payment. Fees are fixed after scheduling.'
                    : 'Each session has its own time, status, payment and editable fee. Fees are rounded to whole rupees for billing.'}</p>
                </div>
                <button type="button" className="secondary-button" onClick={addEntry}
                  disabled={scheduleMode === 'different' && entries.length >= HOME_VISIT_SLOTS.length}>
                  <Plus size={14} /> Add {scheduleMode === 'same' ? 'therapy' : 'session'}
                </button>
              </div>
              {entries.map((entry, index) => (
                <div key={entry.id} className="home-schedule-entry">
                  <div className="home-schedule-entry-header">
                    <strong>{scheduleMode === 'same' ? 'Therapy' : 'Session'} {index + 1}</strong>
                    <button type="button" className="ghost-button" disabled={scheduling || entries.length <= 1}
                      aria-label={`Remove ${scheduleMode === 'same' ? 'therapy' : 'session'} ${index + 1}`}
                      onClick={() => {
                        setEntries((current) => current.filter((item) => item.id !== entry.id));
                        setScheduleError('');
                        setScheduleSuccess('');
                      }}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div className="home-schedule-entry-fields">
                    <label>Condition {index + 1}
                      <input required value={entry.problem} onChange={(e) => updateEntry(entry.id, { problem: e.target.value })} placeholder="e.g. Knee pain" />
                    </label>
                    <div>
                      <label>Therapy {index + 1}</label>
                      <TherapyTypeSelect ariaLabel={`Therapy ${index + 1}`} value={entry.therapyType} onChange={(value) => updateEntry(entry.id, { therapyType: value })} />
                    </div>
                    {scheduleMode === 'different' && (
                      <label>Time {index + 1}
                        <select value={entry.time} onChange={(e) => updateEntry(entry.id, { time: e.target.value })}>
                          {HOME_VISIT_SLOTS.map((slot) => <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>)}
                        </select>
                      </label>
                    )}
                    <label>Fee {index + 1} (₹)
                      <input type="number" min="0" max="99999999" step={scheduleMode === 'same' ? '1' : '0.01'} required
                        value={entry.fee} onChange={(e) => updateEntry(entry.id, { fee: e.target.value })} placeholder="0" />
                    </label>
                  </div>
                </div>
              ))}
              {scheduleMode === 'different' && entries.length >= HOME_VISIT_SLOTS.length && (
                <small>All available time slots have been added.</small>
              )}
              {entries.length === 1 && (
                <small className="form-hint">
                  Add another {scheduleMode === 'same' ? 'therapy' : 'session'} to schedule, or select the active option above to return to a single visit.
                </small>
              )}
              <small className="form-hint">
                {entries.length} {scheduleMode === 'same' ? 'therapies in one visit' : 'sessions'} per visit day
                {entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee))) &&
                  ` · Total: ${formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0))}`}
              </small>
            </div>
          )}

          <label>
            Start date
            <input type="date" required min={MIN_SCHEDULE_DATE} max={MAX_SCHEDULE_DATE} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          {scheduleMode !== 'different' && <label>
            Time slot
            <select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
              {HOME_VISIT_SLOTS.map((slot) => (
                <option key={slot} value={slot}>{formatVisitSlotLabel(slot)}</option>
              ))}
            </select>
          </label>}
          <label>
            Number of visits
            <input
              type="number"
              min="1"
              max="60"
              value={visitCount}
              onChange={(e) => {
                const val = e.target.value;
                setVisitCount(val === '' ? '' : parseInt(val, 10));
              }}
            />
          </label>
          <label>
            Repeat every (days)
            <input type="number" min="1" value={freqDays} onChange={(e) => setFreqDays(parseInt(e.target.value || '1', 10))} />
          </label>
          {scheduleMode === 'single' && (
            <label>
              Estimated amount (₹)
              <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
          )}
          <label className="home-schedule-notes">
            Notes
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="form-actions">
            {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
            {scheduleSuccess && <p role="status">{scheduleSuccess}</p>}
            <button className="primary-button" type="submit" disabled={scheduling}>
              <Plus size={15} />
              {scheduling ? 'Scheduling…' : scheduleMode === 'same' ? 'Schedule combined visits'
                : scheduleMode === 'different' ? 'Schedule separate sessions' : 'Schedule home visit'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
