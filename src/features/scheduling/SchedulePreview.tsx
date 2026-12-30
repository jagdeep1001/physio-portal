import { Stethoscope, UserCheck } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { sessionDateKey, sessionTimeKey, withLocalTime } from '../../lib/datetime';
import { clinicName, formatCurrency } from '../../lib/formatting';
import { normalizeMoney } from '../../lib/payments';
import { formatTherapyTypeDisplay } from '../../lib/therapy';
import type { AppData, Clinic, Patient, Profile } from '../../types';
import { patientDisplayName, profileDisplayName } from '../patients/patientSelectors';
import type { HomeScheduleEntry, HomeScheduleMode } from './types';

export function SchedulePreview({ previewDates, scheduleMode, entries, defaultLocation, data, selectedPatient, staff, assignedStaffId, selectedPatientDoctorName, therapyType, amountPerSession, locationOverrides, submitting, confirmed, setLocationOverrides, activeClinics }: {
  previewDates: string[];
  scheduleMode: HomeScheduleMode;
  entries: HomeScheduleEntry[];
  defaultLocation: string;
  data: Pick<AppData, "patients" | "clinics" | "therapySessions">;
  selectedPatient: Patient | undefined;
  staff: Profile[];
  assignedStaffId: string;
  selectedPatientDoctorName: string;
  therapyType: string;
  amountPerSession: string;
  locationOverrides: Record<string, string>;
  submitting: boolean;
  confirmed: boolean;
  setLocationOverrides: Dispatch<SetStateAction<Record<string, string>>>;
  activeClinics: Clinic[];
}) {
  return (
    <section className="panel">
      <PanelTitle
        title="Preview"
        subtitle={previewDates.length > 0 ? `${previewDates.length * (scheduleMode === 'different' ? entries.length : 1)} sessions will be created. Choose each session's location below.` : 'Fill in the form to see a preview'}
      />

      {previewDates.length === 0 ? (
        <EmptyState message="Adjust dates and frequency to generate a preview" />
      ) : (
        <>
          <div className="preview-summary">
            <span className="badge badge-teal">
              <Stethoscope size={12} />
              {defaultLocation === 'home' ? 'Home visit' : clinicName(data.clinics, defaultLocation)} (default)
            </span>
            {selectedPatient && <span className="badge badge-slate">{patientDisplayName(selectedPatient)}</span>}
            {(profileDisplayName(staff, assignedStaffId) || selectedPatientDoctorName) && (
              <span className="badge badge-slate">
                <UserCheck size={12} />
                {profileDisplayName(staff, assignedStaffId) || selectedPatientDoctorName}
              </span>
            )}
            {scheduleMode === 'single' && therapyType && <span className="badge badge-blue">{formatTherapyTypeDisplay(therapyType)}</span>}
            {scheduleMode === 'single' && amountPerSession && (
              <span className="badge badge-green">₹{amountPerSession} / session</span>
            )}
          </div>

          <div className="preview-total">
            <strong>Total estimated cost:</strong>{' '}
            {scheduleMode === 'single'
              ? amountPerSession ? formatCurrency(parseFloat(amountPerSession) * previewDates.length) : '—'
              : entries.every((entry) => entry.fee !== '' && Number.isFinite(Number(entry.fee)))
                ? formatCurrency(entries.reduce((sum, entry) => sum + normalizeMoney(Number(entry.fee)), 0) * previewDates.length)
                : '—'}
          </div>

          <div className="preview-list">
            {(() => {
              const byDate = new Map<string, Array<{ scheduledAt: string; time: string; label: string }>>();
              previewDates.forEach((dt) => {
                const dateKey = sessionDateKey(dt);
                if (!byDate.has(dateKey)) byDate.set(dateKey, []);
                if (scheduleMode === 'different') {
                  entries.forEach((entry, index) => byDate.get(dateKey)!.push({
                    scheduledAt: withLocalTime(dt, entry.time),
                    time: entry.time, label: `${entry.problem || `Condition ${index + 1}`} · ${formatTherapyTypeDisplay(entry.therapyType) || `Therapy ${index + 1}`}`,
                  }));
                } else {
                  byDate.get(dateKey)!.push({
                    scheduledAt: dt,
                    time: sessionTimeKey(dt),
                    label: scheduleMode === 'same'
                      ? entries.map((entry, index) => entry.problem || `Condition ${index + 1}`).join(' + ')
                      : formatTherapyTypeDisplay(therapyType) || 'Session',
                  });
                }
              });
              let sessionNum = 0;
              return Array.from(byDate.entries()).map(([dateKey, slots]) => {
                const dateLabel = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(dateKey + 'T12:00'));
                return (
                  <div key={dateKey} className="preview-date-group">
                    <div className="preview-date-header">{dateLabel}</div>
                    {slots.map((slot, si) => {
                      sessionNum++;
                      return (
                        <div key={`${slot.time}-${si}`} className="preview-item">
                          <span className="preview-num">{sessionNum}</span>
                          <span className="preview-time">{slot.time}</span>
                          <span className="preview-label">{slot.label}</span>
                          <label className="preview-location">
                            Location
                            <select
                              aria-label={`Location for session ${sessionNum}`}
                              value={locationOverrides[slot.scheduledAt] ?? defaultLocation}
                              disabled={submitting || confirmed}
                              onChange={(e) => setLocationOverrides((current) => ({
                                ...current, [slot.scheduledAt]: e.target.value,
                              }))}
                            >
                              <option value="">Select location</option>
                              {activeClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
                              <option value="home">Home visit</option>
                            </select>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()}
          </div>
        </>
      )}
    </section>
  );
}
