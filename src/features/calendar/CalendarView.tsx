import { Activity, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, DollarSign } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { NavIntent } from '../../app/navigation';
import { buildLocalDateTime, CLINIC_VISIT_SLOTS, formatLocalDateFromDate, formatSessionTime, parseScheduledAt, sessionInMonth, sessionOnDate, sessionTimeKey } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency } from '../../lib/formatting';
import type { CompletionPayment } from '../../lib/payments';
import { inferredTherapyLevel } from '../../lib/therapy';
import type { AppData, Clinic, Profile, SessionType, TherapySession } from '../../types';
import { EditSessionModal } from '../sessions/dialogs/EditSessionModal';
import { BookingDialog } from './BookingDialog';
import { monthCells } from './calendarSelectors';
import { ClinicDaySchedule } from './components/ClinicDaySchedule';
import { ClinicMonthGrid } from './components/ClinicMonthGrid';
import { ClinicSessionPopover } from './components/ClinicSessionPopover';

export const CLINIC_DAY_SLOTS = CLINIC_VISIT_SLOTS;

export function CalendarView({
  data, allClinics, currentUser, intent, onOpenPatient, onAddSession, onUpdateSession, onDeleteSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions'>;
  allClinics: Clinic[];
  currentUser: Profile;
  intent?: NavIntent;
  onOpenPatient: (patientId: string) => void;
  onAddSession: (session: Omit<TherapySession, 'id'>) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const now = new Date();
  const [view, setView] = useState<'month' | 'day'>('day');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedClinicId, setSelectedClinicId] = useState(
    currentUser.role === 'staff' && currentUser.clinicId ? currentUser.clinicId : intent?.clinicId ?? 'all'
  );
  const [popover, setPopover] = useState<TherapySession | null>(null);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);

  // Quick-schedule booking state
  const [booking, setBooking] = useState<{ date: string; time: string; type: SessionType; clinicId: string } | null>(null);
  const [bkPatient, setBkPatient] = useState('');
  const [bkPatients, setBkPatients] = useState<string[]>([]);
  const [bkMulti, setBkMulti] = useState(false);
  const [bkTherapy, setBkTherapy] = useState('');
  const [bkClinic, setBkClinic] = useState('');

  const clinicsForSelector = currentUser.role === 'admin' ? allClinics : data.clinics;

  // ── Month navigation ──
  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); };
  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month));

  // ── Day navigation ──
  const shiftDay = (delta: number) => {
    const d = new Date(selectedDate + 'T12:00');
    d.setDate(d.getDate() + delta);
    setSelectedDate(formatLocalDateFromDate(d));
  };
  const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(selectedDate + 'T12:00'));

  // ── Grid cells ──
  const cells = monthCells(year, month);

  const filteredSessions = data.therapySessions.filter((s) =>
    s.sessionType === 'clinic' && (selectedClinicId === 'all' || s.clinicId === selectedClinicId)
  );
  const sessionsByDate = (ds: string) => filteredSessions.filter((s) => sessionOnDate(s.scheduledAt, ds));
  const daySessions = filteredSessions.filter((s) => sessionOnDate(s.scheduledAt, selectedDate));
  const sessionsAt = (time: string, type: SessionType) =>
    daySessions.filter((s) => sessionTimeKey(s.scheduledAt) === time && s.sessionType === type);
  const todayDateStr = todayStr;

  const bookablePatients = useMemo(() => {
    return data.patients.filter((p) => (bkClinic ? p.clinicId === bkClinic : p.clinicId !== null));
  }, [data.patients, bkClinic]);

  const pruneBkPatients = (validIds: Set<string>) => {
    setBkPatients((prev) => prev.filter((id) => validIds.has(id)));
  };

  const toggleBkPatient = (patientId: string) => {
    setBkPatients((prev) =>
      prev.includes(patientId) ? prev.filter((id) => id !== patientId) : [...prev, patientId]
    );
  };

  // Monthly stats
  const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthSessions = filteredSessions.filter((s) => sessionInMonth(s.scheduledAt, monthStr));
  const monthScheduled = monthSessions.filter((s) => s.status === 'scheduled').length;
  const monthCompleted = monthSessions.filter((s) => s.status === 'completed').length;
  const monthRevenue = monthSessions.filter((s) => s.status === 'completed' && s.amountCollected !== null)
    .reduce((sum, s) => sum + (s.amountCollected ?? 0), 0);

  // ── Open quick-booking for a slot ──
  const handleBookSlot = (time: string) => {
    const cId = selectedClinicId !== 'all'
      ? selectedClinicId
      : (data.clinics[0]?.id ?? '');
    setBkClinic(cId);
    setBkMulti(false);
    setBkPatients([]);
    setBkPatient(data.patients.find((p) => p.clinicId === cId)?.id ?? '');
    setBkTherapy('');
    setBooking({ date: selectedDate, time, type: 'clinic', clinicId: cId });
  };

  const submitBooking = (e: FormEvent) => {
    e.preventDefault();
    const patientIds = bkMulti ? bkPatients : (bkPatient ? [bkPatient] : []);
    if (!booking || patientIds.length === 0 || !bkTherapy.trim()) return;

    const base = {
      clinicId: bkClinic || booking.clinicId,
      scheduledAt: buildLocalDateTime(booking.date, booking.time),
      therapyType: bkTherapy.trim(),
      sessionType: 'clinic' as const,
      therapyLevel: inferredTherapyLevel(bkTherapy),
      assignedStaffId: currentUser.id,
      status: 'scheduled' as const,
      completedAt: null,
      notes: '',
      treatmentNotes: '',
      amountCollected: null,
    };

    patientIds.forEach((patientId) => onAddSession({ ...base, patientId }));
    setBooking(null);
  };

  // ── Shared session detail popover renderer ──
  const renderPopover = () => {
    if (!popover) return null;
    const patient = data.patients.find((p) => p.id === popover.patientId);
    const clinic = allClinics.find((c) => c.id === popover.clinicId);
    const isHome = popover.sessionType === 'home';
    const time = formatSessionTime(popover.scheduledAt);
    const dateDisp = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(parseScheduledAt(popover.scheduledAt));
    return (
      <div className="modal-backdrop" onClick={() => setPopover(null)}>
        <ClinicSessionPopover
          isHome={isHome}
          popover={popover}
          dateDisp={dateDisp}
          time={time}
          setPopover={setPopover}
          onOpenPatient={onOpenPatient}
          patient={patient}
          clinic={clinic}
          setEditingSession={setEditingSession}
          onDeleteSession={onDeleteSession}
        />
      </div>
    );
  };

  return (
    <div className="content-stack">
      {renderPopover()}

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          data={data}
          onSave={(updates, payment) => { onUpdateSession(editingSession.id, updates, payment); setEditingSession(null); }}
          onDelete={() => { void onDeleteSession(editingSession.id); setEditingSession(null); }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {/* ── Quick-schedule modal ── */}
      {booking && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setBooking(null); }}>
          <BookingDialog
            submitBooking={submitBooking}
            booking={booking}
            setBooking={setBooking}
            currentUser={currentUser}
            bkClinic={bkClinic}
            setBkClinic={setBkClinic}
            data={data}
            setBkPatient={setBkPatient}
            pruneBkPatients={pruneBkPatients}
            bkMulti={bkMulti}
            setBkMulti={setBkMulti}
            bkPatient={bkPatient}
            bkPatients={bkPatients}
            setBkPatients={setBkPatients}
            bookablePatients={bookablePatients}
            toggleBkPatient={toggleBkPatient}
            bkTherapy={bkTherapy}
            setBkTherapy={setBkTherapy}
          />
        </div>
      )}

      {/* ── Toolbar ── */}
      <div className="calendar-toolbar">
        {/* Left: view toggle + nav — always on same row */}
        <div className="cal-nav-group">
          <div className="view-toggle">
            <button
              className={`view-toggle-btn${view === 'day' ? ' active' : ''}`}
              onClick={() => setView('day')}
            ><Clock size={14} /> Day</button>
            <button
              className={`view-toggle-btn${view === 'month' ? ' active' : ''}`}
              onClick={() => setView('month')}
            ><CalendarDays size={14} /> Month</button>
          </div>

          {view === 'month' ? (
            <>
              <button className="ghost-button icon-only" onClick={prevMonth}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{monthName}</h2>
              <button className="ghost-button icon-only" onClick={nextMonth}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn"
                onClick={() => { setMonth(now.getMonth()); setYear(now.getFullYear()); }}>Today</button>
            </>
          ) : (
            <>
              <button className="ghost-button icon-only" onClick={() => shiftDay(-1)}><ChevronLeft size={18} /></button>
              <h2 className="calendar-month-title">{dayLabel}</h2>
              <button className="ghost-button icon-only" onClick={() => shiftDay(1)}><ChevronRight size={18} /></button>
              <button className="ghost-button cal-today-btn"
                onClick={() => setSelectedDate(todayStr)}>Today</button>
            </>
          )}
        </div>

        {/* Right: stats + clinic filter */}
        <div className="cal-toolbar-right">
          <div className="cal-month-stats">
            <span className="cal-stat scheduled"><Activity size={11} />{monthScheduled} scheduled</span>
            <span className="cal-stat completed"><Check size={11} />{monthCompleted} done</span>
            {monthRevenue > 0 && <span className="cal-stat revenue"><DollarSign size={11} />{formatCurrency(monthRevenue)}</span>}
          </div>
          <select className="clinic-selector" value={selectedClinicId}
            onChange={(e) => setSelectedClinicId(e.target.value)}>
            {currentUser.role === 'admin' && <option value="all">All clinics</option>}
            {clinicsForSelector.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {/* ══ MONTH VIEW ══ */}
      {view === 'month' && (
        <>
          <ClinicMonthGrid cells={cells} sessionsByDate={sessionsByDate} todayDateStr={todayDateStr} setSelectedDate={setSelectedDate} setView={setView} setPopover={setPopover} />

          <div className="calendar-legend">
            <span className="legend-item"><span className="legend-dot teal" />Clinic · scheduled</span>
            <span className="legend-item"><span className="legend-dot green" />Completed</span>
            <span className="legend-item"><span className="legend-dot coral" />Cancelled / No-show</span>
            <span className="legend-item"><span className="legend-bar rehab" />Rehab level</span>
            <span className="legend-item"><span className="legend-bar advance" />Advance level</span>
          </div>
        </>
      )}

      {/* ══ DAY VIEW ══ */}
      {view === 'day' && (
        <ClinicDaySchedule CLINIC_DAY_SLOTS={CLINIC_DAY_SLOTS} sessionsAt={sessionsAt} handleBookSlot={handleBookSlot} setPopover={setPopover} data={data} />
      )}
    </div>
  );
}
