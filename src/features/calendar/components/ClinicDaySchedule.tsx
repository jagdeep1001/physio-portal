import { Plus, Stethoscope } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { statusLabel } from '../../../lib/formatting';
import type { AppData, SessionType, TherapySession } from '../../../types';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function ClinicDaySchedule({ CLINIC_DAY_SLOTS, sessionsAt, handleBookSlot, setPopover, data }: {
  CLINIC_DAY_SLOTS: string[];
  sessionsAt: (time: string, type: SessionType) => TherapySession[];
  handleBookSlot: (time: string) => void;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
  data: Pick<AppData, "patients" | "clinics" | "therapySessions">;
}) {
  return (
    <div className="panel day-view-panel">
      {/* Column headers */}
      <div className="day-view-header clinic-only">
        <div className="day-time-gutter" />
        <div className="day-col-header clinic-col">
          <Stethoscope size={14} />
          <span>Clinic Sessions</span>
          <small>9:00 AM – 9:00 PM</small>
        </div>
      </div>

      {/* Time slot rows */}
      <div className="day-view-grid">
        {CLINIC_DAY_SLOTS.map((time) => {
          const clinicSessions = sessionsAt(time, 'clinic');
          const isHour = time.endsWith(':00');
          return (
            <div key={time} className={`day-slot-row clinic-only${isHour ? ' hour-boundary' : ''}`}>
              {/* Time label */}
              <div className="day-time-label">
                {isHour && (
                  <span>{time.startsWith('0') ? time.replace(/^0/, '') : time}</span>
                )}
              </div>

              {/* Clinic column */}
              <div className="day-slot">
                {clinicSessions.length === 0 ? (
                  <button className="day-slot-empty" onClick={() => handleBookSlot(time)}>
                    <Plus size={12} /><span>Add</span>
                  </button>
                ) : (
                  <div className="day-slot-stack">
                    {clinicSessions.map((clinicSession) => (
                      <button
                        key={clinicSession.id}
                        className={`day-slot-booked clinic compact level-${clinicSession.therapyLevel ?? 'basic'} status-${clinicSession.status}`}
                        onClick={() => setPopover(clinicSession)}
                      >
                        <div className="slot-booked-top">
                          <span className="slot-patient">{data.patients.find((p) => p.id === clinicSession.patientId)?.name ?? '—'}</span>
                          <span className={`therapy-level-badge sm ${clinicSession.therapyLevel ?? 'basic'}`}>{clinicSession.therapyLevel ?? 'basic'}</span>
                        </div>
                        <div className="slot-booked-bottom">
                          <TherapyTypeSummary value={clinicSession.therapyType} compact />
                          <span className={`status sm ${clinicSession.status}`}>{statusLabel(clinicSession.status)}</span>
                        </div>
                      </button>
                    ))}
                    <button type="button" className="day-slot-add-more" onClick={() => handleBookSlot(time)}>
                      <Plus size={10} /> Add patient
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
