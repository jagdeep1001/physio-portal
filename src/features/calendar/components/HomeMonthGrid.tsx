import { Clock, Home } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatSessionTime } from '../../../lib/datetime';
import { todayStr } from '../../../lib/displayDate';
import type { AppData, TherapySession } from '../../../types';
import { patientDisplayName } from '../../patients/patientSelectors';

export function HomeMonthGrid({ cells, sessionsByDate, setSelectedDate, setView, data, setPopover }: {
  cells: { date: number | null; dateStr: string | null; }[];
  sessionsByDate: (date: string) => TherapySession[];
  setSelectedDate: Dispatch<SetStateAction<string>>;
  setView: Dispatch<SetStateAction<"month" | "day">>;
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "payments">;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
}) {
  return (
    <section className="calendar-grid-wrapper panel">
      <div className="calendar-header-row">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, index) => (
          <div key={day} className={`calendar-dow ${index === 0 || index === 6 ? 'weekend' : ''}`}>{day}</div>
        ))}
      </div>
      <div className="calendar-grid">
        {cells.map((cell, index) => {
          const sessions = cell.dateStr ? sessionsByDate(cell.dateStr) : [];
          const isToday = cell.dateStr === todayStr;
          const isWeekend = index % 7 === 0 || index % 7 === 6;
          return (
            <div
              key={index}
              className={`calendar-cell${!cell.date ? ' empty' : ''}${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}${sessions.length > 0 ? ' has-sessions' : ''}`}
            >
              {cell.date !== null && (
                <>
                  <div className="calendar-date-row">
                    <span className="calendar-date">{cell.date}</span>
                    {cell.dateStr && (
                      <button className="day-view-link" title="Open day view" onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                        <Clock size={11} />
                      </button>
                    )}
                  </div>
                  <div className="calendar-sessions">
                    {sessions.slice(0, 2).map((session) => {
                      const patient = data.patients.find((item) => item.id === session.patientId);
                      return (
                        <button
                          key={session.id}
                          className={`cal-session-chip home level-${session.therapyLevel ?? 'basic'} status-${session.status}`}
                          onClick={() => setPopover(session)}
                          title={`${patient ? patientDisplayName(patient) : 'Unknown'} · ${formatSessionTime(session.scheduledAt)} [${session.therapyLevel ?? 'basic'}]`}
                        >
                          <Home size={9} />
                          <span className="chip-time">{formatSessionTime(session.scheduledAt)}</span>
                          <span className="chip-label">{patient ? patientDisplayName(patient).slice(0, 16) : 'Unknown'}</span>
                        </button>
                      );
                    })}
                    {sessions.length > 2 && (
                      <button className="cal-more" onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                        +{sessions.length - 2} more
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
