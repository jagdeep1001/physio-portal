import { Clock, Home, Stethoscope } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatSessionTime } from '../../../lib/datetime';
import { formatTherapyTypeDisplay } from '../../../lib/therapy';
import type { TherapySession } from '../../../types';

export function ClinicMonthGrid({ cells, sessionsByDate, todayDateStr, setSelectedDate, setView, setPopover }: {
  cells: { date: number | null; dateStr: string | null; }[];
  sessionsByDate: (ds: string) => TherapySession[];
  todayDateStr: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  setView: Dispatch<SetStateAction<"month" | "day">>;
  setPopover: Dispatch<SetStateAction<TherapySession | null>>;
}) {
  return (
    <section className="calendar-grid-wrapper panel">
      <div className="calendar-header-row">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, di) => (
          <div key={d} className={`calendar-dow ${di === 0 || di === 6 ? 'weekend' : ''}`}>{d}</div>
        ))}
      </div>
      <div className="calendar-grid">
        {cells.map((cell, i) => {
          const sessions = cell.dateStr ? sessionsByDate(cell.dateStr) : [];
          const isToday = cell.dateStr === todayDateStr;
          const isWeekend = i % 7 === 0 || i % 7 === 6;
          const hasSessions = sessions.length > 0;
          return (
            <div key={i}
              className={`calendar-cell${!cell.date ? ' empty' : ''}${isToday ? ' today' : ''}${isWeekend ? ' weekend' : ''}${hasSessions ? ' has-sessions' : ''}`}
            >
              {cell.date !== null && (
                <>
                  <div className="calendar-date-row">
                    <span className="calendar-date">{cell.date}</span>
                    {cell.dateStr && (
                      <button className="day-view-link" title="Open day view"
                        onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                        <Clock size={11} />
                      </button>
                    )}
                  </div>
                  <div className="calendar-sessions">
                    {sessions.slice(0, 3).map((s) => (
                      <button key={s.id}
                        className={`cal-session-chip ${s.sessionType === 'home' ? 'home' : 'clinic'} level-${s.therapyLevel ?? 'basic'} status-${s.status}`}
                        onClick={() => setPopover(s)}
                        title={`${formatTherapyTypeDisplay(s.therapyType)} · ${formatSessionTime(s.scheduledAt)} [${s.therapyLevel ?? 'basic'}]`}
                      >
                        {s.sessionType === 'home' ? <Home size={9} /> : <Stethoscope size={9} />}
                        <span className="chip-time">{formatSessionTime(s.scheduledAt)}</span>
                        <span className="chip-label">{formatTherapyTypeDisplay(s.therapyType).slice(0, 16)}</span>
                      </button>
                    ))}
                    {sessions.length > 3 && (
                      <button className="cal-more"
                        onClick={() => { setSelectedDate(cell.dateStr!); setView('day'); }}>
                        +{sessions.length - 3} more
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
