import { Check, ChevronLeft, ChevronRight, Home, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { sessionDateKey, sessionOnDate } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency, formatDate, formatDateTime, statusLabel } from '../../lib/formatting';
import type { Patient, Profile, TherapySession } from '../../types';
import { CombinedTherapySummary } from '../therapy/CombinedTherapySummary';
import { TherapyTypeSummary } from '../therapy/TherapyTypeSummary';

export function HomeVisitPanel({
  patient, homeVisitSessions, staff, onToggleHomeLog,
}: {
  patient: Patient;
  homeVisitSessions: TherapySession[];
  staff: Profile[];
  onToggleHomeLog: (date: string, record: { notes: string; amount: number | null } | null) => void;
}) {
  const hvd = patient.homeVisitDetails;
  const now = new Date();
  const [logYear, setLogYear] = useState(now.getFullYear());
  const [logMonth, setLogMonth] = useState(now.getMonth());
  const log = hvd?.homeSessionLog ?? [];
  const sessionNotes = hvd?.homeSessionNotes ?? {};

  // Mark-done popup state
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [popupForm, setPopupForm] = useState({ notes: '', amount: '' });

  const openMarkDone = (dateStr: string) => {
    const existing = sessionNotes[dateStr];
    const scheduledFee = homeVisitSessions.find((s) => sessionOnDate(s.scheduledAt, dateStr))?.amountCollected;
    const amount = existing?.amount ?? scheduledFee;
    setPopupForm({
      notes: existing?.notes ?? '',
      amount: amount != null ? String(amount) : '',
    });
    setPendingDate(dateStr);
  };

  const submitMarkDone = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingDate) return;
    onToggleHomeLog(pendingDate, {
      notes: popupForm.notes,
      amount: popupForm.amount !== '' ? parseFloat(popupForm.amount) : null,
    });
    setPendingDate(null);
    setPopupForm({ notes: '', amount: '' });
  };

  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(logYear, logMonth));
  const firstDay = new Date(logYear, logMonth, 1).getDay();
  const daysInMonth = new Date(logYear, logMonth + 1, 0).getDate();
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  const prevLogMonth = () => { if (logMonth === 0) { setLogMonth(11); setLogYear((y) => y - 1); } else setLogMonth((m) => m - 1); };
  const nextLogMonth = () => { if (logMonth === 11) { setLogMonth(0); setLogYear((y) => y + 1); } else setLogMonth((m) => m + 1); };

  const sessionDates = new Set(homeVisitSessions.map((s) => sessionDateKey(s.scheduledAt)));

  return (
    <section className="panel home-visit-panel">
      {/* Mark-done popup */}
      {pendingDate && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setPendingDate(null); }}>
          <form className="modal-panel" style={{ maxWidth: 420 }} onSubmit={submitMarkDone}>
            <div className="modal-accent modal-accent-teal" />
            <div className="modal-header">
              <div className="modal-header-icon">✅</div>
              <div>
                <h3 className="modal-title">Mark session done</h3>
                <p className="modal-sub">{pendingDate}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setPendingDate(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <label>
                Treatment notes
                <textarea
                  rows={3}
                  value={popupForm.notes}
                  onChange={(e) => setPopupForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Describe treatment performed, exercises, patient response…"
                />
              </label>
              <label>
                Amount collected (₹)
                <input type="number" min="0" step="0.01" value={popupForm.amount}
                  onChange={(e) => setPopupForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0" />
              </label>
            </div>
            <div className="modal-footer">
              <button className="ghost-button" type="button" onClick={() => setPendingDate(null)}><X size={14} /> Cancel</button>
              <button className="primary-button" type="submit"><Check size={14} /> Mark done</button>
            </div>
          </form>
        </div>
      )}

      <PanelTitle title="Home visit record" subtitle={`${homeVisitSessions.length} home sessions scheduled`} />

      {/* Caregiver card */}
      {hvd && (hvd.caregiverName || hvd.homeVisitStartDate) && (
        <div className="caregiver-card">
          <div className="caregiver-icon"><Home size={20} /></div>
          <div className="caregiver-details">
            {hvd.caregiverName && (
              <div className="caregiver-row">
                <strong>Caregiver:</strong>
                <span>{hvd.caregiverName}{hvd.caregiverRelation ? ` (${hvd.caregiverRelation})` : ''}</span>
              </div>
            )}
            {hvd.caregiverPhone && (
              <div className="caregiver-row">
                <strong>Phone:</strong>
                <a href={`tel:${hvd.caregiverPhone}`} className="caregiver-phone">{hvd.caregiverPhone}</a>
              </div>
            )}
            {hvd.homeVisitStartDate && (
              <div className="caregiver-row">
                <strong>Home visit started:</strong><span>{formatDate(hvd.homeVisitStartDate)}</span>
              </div>
            )}
            {hvd.dischargeDate && (
              <div className="caregiver-row">
                <strong>Discharged:</strong><span>{formatDate(hvd.dischargeDate)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily session log calendar */}
      <div className="home-log-section">
        <div className="home-log-header">
          <h4 className="home-log-title">Daily session log</h4>
          <div className="home-log-nav">
            <button className="ghost-button icon-only" type="button" onClick={prevLogMonth}><ChevronLeft size={15} /></button>
            <span className="home-log-month">{monthName}</span>
            <button className="ghost-button icon-only" type="button" onClick={nextLogMonth}><ChevronRight size={15} /></button>
          </div>
          <small className="home-log-hint">Click a day to mark done · click again to undo. Manage multiple-therapy visits in Home Visits.</small>
        </div>
        <div className="home-log-grid">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={`${d}-${i}`} className="home-log-dow">{d}</div>
          ))}
          {Array.from({ length: totalCells }, (_, i) => {
            const dayNum = i - firstDay + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
              return <div key={`empty-${i}`} className="home-log-cell empty" />;
            }
            const mm = String(logMonth + 1).padStart(2, '0');
            const dd = String(dayNum).padStart(2, '0');
            const dateStr = `${logYear}-${mm}-${dd}`;
            const isDone = log.includes(dateStr);
            const isSchd = sessionDates.has(dateStr);
            const isToday = dateStr === todayStr;
            const hasMultiple = homeVisitSessions.some((s) => (s.combinedTherapies || s.problem !== undefined) && sessionOnDate(s.scheduledAt, dateStr));
            const rec = sessionNotes[dateStr];
            const tipParts = [
              isDone ? 'Done' : isSchd ? 'Scheduled' : '',
              rec?.notes ? `Notes: ${rec.notes}` : '',
              rec?.amount != null ? `₹${rec.amount}` : '',
            ].filter(Boolean);
            return (
              <button
                key={dateStr}
                type="button"
                disabled={hasMultiple}
                className={`home-log-cell${isDone ? ' done' : ''}${isSchd ? ' scheduled' : ''}${isToday ? ' today' : ''}`}
                onClick={() => isDone ? onToggleHomeLog(dateStr, null) : openMarkDone(dateStr)}
                title={hasMultiple ? 'Manage these sessions in Home Visits' : tipParts.length ? tipParts.join(' · ') : dateStr}
              >
                {dayNum}
                {isDone && <span className="log-tick">✓</span>}
                {isDone && rec?.amount != null && <span className="log-amount">₹{rec.amount}</span>}
              </button>
            );
          })}
        </div>
        <div className="home-log-legend">
          <span><span className="log-swatch done" />Done</span>
          <span><span className="log-swatch scheduled" />Scheduled</span>
          <span><span className="log-swatch today" />Today</span>
        </div>
      </div>

      {/* Session list */}
      {homeVisitSessions.length > 0 && (
        <div className="list">
          {homeVisitSessions.map((session) => {
            const therapist = staff.find((p) => p.id === session.assignedStaffId);
            return (
              <div key={session.id} className="list-row vertical">
                <div className="session-header-row">
                  <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                  <span className="badge badge-amber"><Home size={12} /> Home visit</span>
                  <span className={`therapy-level-badge ${session.therapyLevel}`}>{session.therapyLevel}</span>
                  <TherapyTypeSummary value={session.therapyType} compact />
                  {session.combinedTherapies && <CombinedTherapySummary parts={session.combinedTherapies} />}
                  {session.problem && <small>Condition: {session.problem}</small>}
                  <small>{formatDateTime(session.scheduledAt)}</small>
                </div>
                {therapist && <small>Therapist: {therapist.name}</small>}
                {session.notes && <p className="clinical-note">{session.notes}</p>}
                {session.treatmentNotes && (
                  <p className="clinical-note"><strong>Treatment:</strong> {session.treatmentNotes}</p>
                )}
                {session.amountCollected !== null && (
                  <p className="clinical-note"><strong>Amount:</strong> {formatCurrency(session.amountCollected)}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
