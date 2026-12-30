import { EmptyState } from '../../../components/ui/EmptyState';
import { PanelTitle } from '../../../components/ui/PanelTitle';
import { formatCurrency, formatDate, formatDateTime, nameInitial, statusLabel } from '../../../lib/formatting';
import type { AppData, ClinicExpense, Patient, TherapySession } from '../../../types';
import { patientCaseSummary, patientDisplayName } from '../../patients/patientSelectors';
import { TherapyTypeSummary } from '../../therapy/TherapyTypeSummary';

export function DashboardActivity({ upcoming, data, recentPatients, allSessions, onOpenPatient, recentExpenses }: {
  upcoming: TherapySession[];
  data: Pick<AppData, "patients" | "clinics" | "therapySessions" | "profiles">;
  recentPatients: Patient[];
  allSessions: TherapySession[];
  onOpenPatient: (id: string) => void;
  recentExpenses: ClinicExpense[];
}) {
  return (
    <section className="dash-lists-row">
      <div className="panel">
        <PanelTitle title="Upcoming sessions" subtitle="Next 5 scheduled" />
        {upcoming.length === 0 ? (
          <EmptyState message="No upcoming sessions" />
        ) : (
          <div className="compact-list">
            {upcoming.map((session) => {
              const patient = data.patients.find((p) => p.id === session.patientId);
              return (
                <div key={session.id} className="compact-row">
                  <span className={`compact-type-dot ${session.sessionType}`} />
                  <div className="compact-info">
                    <TherapyTypeSummary value={session.therapyType} compact />
                    <small>{patient ? patientDisplayName(patient) : '—'}{patient?.gender ? ` · ${patient.gender}` : ''} · {formatDateTime(session.scheduledAt)}</small>
                  </div>
                  <span className={`status ${session.status}`}>{statusLabel(session.status)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel">
        <PanelTitle title="Recent patients" subtitle="Click to open record" />
        {recentPatients.length === 0 ? (
          <EmptyState message="No patients yet" />
        ) : (
          <div className="compact-list">
            {recentPatients.map((patient) => {
              const sessCount = allSessions.filter((s) => s.patientId === patient.id).length;
              return (
                <button key={patient.id} className="compact-row clickable" onClick={() => onOpenPatient(patient.id)}>
                  <span className="compact-avatar">{nameInitial(patient.name)}</span>
                  <div className="compact-info">
                    <strong>{patientDisplayName(patient)} <span className="patient-gender-chip">{patient.gender}</span></strong>
                    <small>{patientCaseSummary(patient).slice(0, 40)}{patientCaseSummary(patient).length > 40 ? '…' : ''}</small>
                  </div>
                  <span className="compact-count">{sessCount} sess.</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel">
        <PanelTitle title="Recent expenses" subtitle="Latest clinic costs" />
        {recentExpenses.length === 0 ? (
          <EmptyState message="No expenses recorded yet" />
        ) : (
          <div className="compact-list">
            {recentExpenses.map((expense) => {
              const clinic = data.clinics.find((c) => c.id === expense.clinicId);
              return (
                <div key={expense.id} className="compact-row">
                  <span className="compact-type-dot expense" />
                  <div className="compact-info">
                    <strong>{expense.category}</strong>
                    <small>
                      {clinic?.name ?? 'Clinic'} · {formatDate(expense.date)}
                      {expense.notes ? ` · ${expense.notes.slice(0, 36)}${expense.notes.length > 36 ? '…' : ''}` : ''}
                    </small>
                  </div>
                  <span className="revenue-badge expense">{formatCurrency(expense.amount)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
