import { Home } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { HOME_VISIT_SLOTS } from '../../../lib/datetime';
import { statusLabel } from '../../../lib/formatting';
import type { AppData, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function HomeDaySchedule({ sessionsAt, data, setPopover }: {
  sessionsAt: (time: string) => TherapySession[];
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "payments">;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
}) {
  return (
    <div className="panel day-view-panel">
      <div className="day-view-header home-only">
        <div className="day-time-gutter" />
        <div className="day-col-header home-col">
          <Home size={14} />
          <span>Home visits</span>
          <small>9:00 AM – 6:00 PM</small>
        </div>
      </div>
      <div className="day-view-grid">
        {HOME_VISIT_SLOTS.map((time) => {
          const sessions = sessionsAt(time);
          const isHour = time.endsWith(':00');
          return (
            <div key={time} className={`day-slot-row home-only${isHour ? ' hour-boundary' : ''}`}>
              <div className="day-time-label">
                {isHour && <span>{time.startsWith('0') ? time.replace(/^0/, '') : time}</span>}
              </div>
              <div className="day-slot">
                {sessions.length === 0 ? (
                  <div className="day-slot-empty disabled"><span>No visit</span></div>
                ) : (
                  <div className="day-slot-stack">
                    {sessions.map((session) => {
                      const patient = data.patients.find((item) => item.id === session.patientId);
                      return (
                        <button
                          key={session.id}
                          className={`day-slot-booked home compact level-${session.therapyLevel ?? 'basic'} status-${session.status}`}
                          onClick={() => setPopover(session)}
                        >
                          <div className="slot-booked-top">
                            <span className="slot-patient">{patient ? patientDisplayName(patient) : 'Unknown'}</span>
                            <span className={`therapy-level-badge sm ${session.therapyLevel ?? 'basic'}`}>{session.therapyLevel ?? 'basic'}</span>
                          </div>
                          <div className="slot-booked-bottom">
                            <TherapyTypeSummary value={session.therapyType} compact />
                            <span className={`status sm ${session.status}`}>{statusLabel(session.status)}</span>
                          </div>
                        </button>
                      );
                    })}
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
