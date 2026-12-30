import { Activity, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Home, X } from 'lucide-react';
import { useState } from 'react';
import { formatLocalDateFromDate, parseScheduledAt, sessionInMonth, sessionOnDate, sessionTimeKey } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import type { CompletionPayment } from '../../lib/payments';
import type { AppData, Profile, SessionStatus, TherapySession } from '../../types';
import { patientDisplayName, sessionDoctorName } from '../patients/patientSelectors';
import { type CompletionFormData, completionFormFromSession, emptyCompletionForm, prepareCompletion } from '../sessions/completion/completion';
import { CompleteSessionModal } from '../sessions/dialogs/CompleteSessionModal';
import { EditSessionModal } from '../sessions/dialogs/EditSessionModal';
import type { CompletionResult } from '../sessions/types';
import { monthCells } from './calendarSelectors';
import { HomeDaySchedule } from './components/HomeDaySchedule';
import { HomeMonthGrid } from './components/HomeMonthGrid';
import { HomeSessionPopover } from './components/HomeSessionPopover';

export function HomeVisitCalendarView({
  data, staff, onOpenPatient, onCompleteSession, onUpdateSession, onChangeStatus, onDeleteSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  staff: Profile[];
  onOpenPatient: (patientId: string) => void;
  onCompleteSession: (sessionId: string, updates: Partial<TherapySession>, payment: CompletionPayment) => Promise<CompletionResult>;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onChangeStatus: (sessionId: string, status: SessionStatus) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const now = new Date();
  const [view, setView] = useState<'month' | 'day'>('day');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedPatientId, setSelectedPatientId] = useState('all');
  const [popover, setPopover] = useState<TherapySession | null>(null);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completionData, setCompletionData] = useState<CompletionFormData>(emptyCompletionForm);

  const homeSessions = data.therapySessions.filter((session) => session.sessionType === 'home');
  const homePatientIds = new Set(homeSessions.map((session) => session.patientId));
  const homePatients = data.patients
    .filter((patient) => patient.homeVisitDetails || homePatientIds.has(patient.id))
    .sort((a, b) => patientDisplayName(a).localeCompare(patientDisplayName(b)));
  const filteredSessions = homeSessions.filter((session) =>
    selectedPatientId === 'all' || session.patientId === selectedPatientId
  );
  const sessionsByDate = (date: string) => filteredSessions.filter((session) => sessionOnDate(session.scheduledAt, date));
  const daySessions = filteredSessions.filter((session) => sessionOnDate(session.scheduledAt, selectedDate));
  const sessionsAt = (time: string) => daySessions.filter((session) => sessionTimeKey(session.scheduledAt) === time);

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((value) => value - 1); } else setMonth((value) => value - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((value) => value + 1); } else setMonth((value) => value + 1); };
  const shiftDay = (delta: number) => {
    const date = new Date(`${selectedDate}T12:00`);
    date.setDate(date.getDate() + delta);
    setSelectedDate(formatLocalDateFromDate(date));
  };

  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month));
  const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${selectedDate}T12:00`));
  const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthSessions = filteredSessions.filter((session) => sessionInMonth(session.scheduledAt, monthStr));
  const monthScheduled = monthSessions.filter((session) => session.status === 'scheduled').length;
  const monthCompleted = monthSessions.filter((session) => session.status === 'completed').length;
  const monthMissed = monthSessions.filter((session) => session.status === 'cancelled' || session.status === 'no_show').length;

  const cells = monthCells(year, month);

  const submitCompletion = async (): Promise<CompletionResult> => {
    if (!completingId || !completionData.therapyType.trim()) return { saved: false, message: 'Select a therapy before completing the session.' };
    const { updates, payment } = prepareCompletion(completionData);
    return onCompleteSession(completingId, updates, payment);
  };

  const startCompletion = (session: TherapySession) => {
    setPopover(null);
    setCompletingId(session.id);
    setCompletionData(completionFormFromSession(session, data.therapySessions));
  };

  const renderPopover = () => {
    if (!popover) return null;
    const patient = data.patients.find((item) => item.id === popover.patientId);
    const therapistName = sessionDoctorName(popover, patient, staff);
    const dateDisp = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(parseScheduledAt(popover.scheduledAt));
    return (
      <div className="modal-backdrop" onClick={() => setPopover(null)}>
        <HomeSessionPopover
          popover={popover}
          dateDisp={dateDisp}
          setPopover={setPopover}
          onOpenPatient={onOpenPatient}
          patient={patient}
          therapistName={therapistName}
          setEditingSession={setEditingSession}
          startCompletion={startCompletion}
          onChangeStatus={onChangeStatus}
          onDeleteSession={onDeleteSession}
        />
      </div>
    );
  };

  return (
    <div className="content-stack home-visit-calendar-page">
      {renderPopover()}
      {completingId && (
        <CompleteSessionModal
          title="Complete home visit"
          subtitle="Record therapy, treatment notes and amount collected"
          accentClass="modal-accent-teal"
          icon={<Home size={18} />}
          data={completionData}
          onChange={(updates) => setCompletionData((prev) => ({ ...prev, ...updates }))}
          onSubmit={submitCompletion}
          onClose={() => { setCompletingId(null); setCompletionData(emptyCompletionForm()); }}
        />
      )}
      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      <div className="calendar-toolbar">
        <div className="cal-nav-group">
          <div className="view-toggle">
            <button className={`view-toggle-btn${view === 'day' ? ' active' : ''}`} onClick={() => setView('day')}>
              <Clock size={14} /> Day
            </button>
            <button className={`view-toggle-btn${view === 'month' ? ' active' : ''}`} onClick={() => setView('month')}>
              <CalendarDays size={14} /> Month
            </button>
          </div>
          {view === 'month' ? (
            <>
              <button className="ghost-button icon-only" onClick={prevMonth}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{monthName}</h2>
              <button className="ghost-button icon-only" onClick={nextMonth}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn" onClick={() => { setMonth(now.getMonth()); setYear(now.getFullYear()); }}>Today</button>
            </>
          ) : (
            <>
              <button className="ghost-button icon-only" onClick={() => shiftDay(-1)}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{dayLabel}</h2>
              <button className="ghost-button icon-only" onClick={() => shiftDay(1)}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn" onClick={() => setSelectedDate(todayStr)}>Today</button>
            </>
          )}
        </div>
        <div className="cal-toolbar-right">
          <div className="cal-month-stats">
            <span className="cal-stat home"><Home size={11} />{monthSessions.length} visits</span>
            <span className="cal-stat scheduled"><Activity size={11} />{monthScheduled} scheduled</span>
            <span className="cal-stat completed"><Check size={11} />{monthCompleted} done</span>
            {monthMissed > 0 && <span className="cal-stat cancelled"><X size={11} />{monthMissed} missed</span>}
          </div>
          <select className="clinic-selector" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
            <option value="all">All home visit patients</option>
            {homePatients.map((patient) => (
              <option key={patient.id} value={patient.id}>{patientDisplayName(patient)}</option>
            ))}
          </select>
        </div>
      </div>

      {view === 'month' && (
        <>
          <HomeMonthGrid cells={cells} sessionsByDate={sessionsByDate} setSelectedDate={setSelectedDate} setView={setView} data={data} setPopover={setPopover} />
          <div className="calendar-legend">
            <span className="legend-item"><span className="legend-dot home" />Home visit · scheduled</span>
            <span className="legend-item"><span className="legend-dot completed" />Completed</span>
            <span className="legend-item"><span className="legend-dot cancelled" />Cancelled / No-show</span>
            <span className="legend-item"><span className="legend-bar rehab" />Rehab level</span>
            <span className="legend-item"><span className="legend-bar advance" />Advance level</span>
          </div>
        </>
      )}

      {view === 'day' && (
        <HomeDaySchedule sessionsAt={sessionsAt} data={data} setPopover={setPopover} />
      )}
    </div>
  );
}
