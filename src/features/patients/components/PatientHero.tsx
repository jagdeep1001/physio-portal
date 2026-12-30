import { Activity, CalendarDays, Check, ClipboardList, Clock, DollarSign, FileText, Home, Stethoscope, UserCheck } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { formatPatientAge as patientAgeValue } from '../../../lib/age';
import { clinicName, formatCurrency, formatDateTime, nameInitial, patientAddedOn } from '../../../lib/formatting';
import type { Clinic, Patient, SessionType, TherapySession } from '../../../types';
import { patientCaseSummary, patientDisplayName } from '../patientSelectors';

export function PatientHero({ patient, allClinics, doctorName, addedByName, homeVisitSessions, setShowInvoice, onScheduleSession, patientSessions, completedSessions, scheduledSessions, totalSpent, nextSession }: {
  patient: Patient;
  allClinics: Clinic[];
  doctorName: string;
  addedByName: string;
  homeVisitSessions: TherapySession[];
  setShowInvoice: Dispatch<SetStateAction<boolean>>;
  onScheduleSession: (patientId: string, sessionType: SessionType) => void;
  patientSessions: TherapySession[];
  completedSessions: TherapySession[];
  scheduledSessions: TherapySession[];
  totalSpent: number;
  nextSession: TherapySession;
}) {
  return (
    <section className="pp-hero">
      <div className="pp-hero-accent" />
      <div className="pp-hero-body">
        <div className="pp-hero-main">
          <div className="pp-avatar">{nameInitial(patient.name)}</div>
          <div className="pp-identity">
            <p className="pp-eyebrow">{patient.clinicId ? clinicName(allClinics, patient.clinicId) : 'Home only patient'}</p>
            <h1 className="pp-name">{patientDisplayName(patient)}</h1>
            <p className="pp-diagnosis">{patientCaseSummary(patient)}</p>
            <div className="pp-badges">
              <span className="pp-badge">{patient.gender}</span>
              {patientAgeValue(patient) && <span className="pp-badge">{patientAgeValue(patient)}</span>}
              <span className={`pp-badge pp-badge-${patient.active ? 'active' : 'inactive'}`}>
                {patient.active ? 'Active' : 'Inactive'}
              </span>
              {doctorName && (
                <span className="pp-badge"><UserCheck size={11} /> Doctor: {doctorName}</span>
              )}
              {addedByName && addedByName !== doctorName && (
                <span className="pp-badge"><ClipboardList size={11} /> Added by: {addedByName}</span>
              )}
              {patientAddedOn(patient.createdAt) && (
                <span className="pp-badge"><CalendarDays size={11} /> Added on: {patientAddedOn(patient.createdAt)}</span>
              )}
              {homeVisitSessions.length > 0 && (
                <span className="pp-badge pp-badge-home"><Home size={11} /> Home visits</span>
              )}
            </div>
          </div>
        </div>
        <div className="pp-hero-actions">
          <button className="secondary-button" type="button" onClick={() => setShowInvoice(true)}>
            <FileText size={15} /> Generate invoice
          </button>
          <button className="primary-button" onClick={() => onScheduleSession(patient.id, 'clinic')}>
            <Stethoscope size={15} /> Schedule clinic
          </button>
          <button className="amber-button" onClick={() => onScheduleSession(patient.id, 'home')}>
            <Home size={15} /> Schedule home
          </button>
        </div>
      </div>

      {/* Quick stats strip */}
      <div className="pp-stats-strip">
        <div className="pp-stat">
          <CalendarDays size={16} />
          <div><strong>{patientSessions.length}</strong><span>Total sessions</span></div>
        </div>
        <div className="pp-stat">
          <Check size={16} />
          <div><strong>{completedSessions.length}</strong><span>Completed</span></div>
        </div>
        <div className="pp-stat">
          <Activity size={16} />
          <div><strong>{scheduledSessions.length}</strong><span>Scheduled</span></div>
        </div>
        <div className="pp-stat">
          <DollarSign size={16} />
          <div><strong>{formatCurrency(totalSpent)}</strong><span>Total paid</span></div>
        </div>
        {nextSession && (
          <div className="pp-stat pp-stat-next">
            <Clock size={16} />
            <div><strong>{formatDateTime(nextSession.scheduledAt)}</strong><span>Next visit</span></div>
          </div>
        )}
      </div>
    </section>
  );
}
