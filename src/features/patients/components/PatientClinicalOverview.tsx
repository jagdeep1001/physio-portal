import { PanelTitle } from '../../../components/ui/PanelTitle';
import { buildLocalDateTime, sessionOnDate } from '../../../lib/datetime';
import { formatDate } from '../../../lib/formatting';
import type { HomeVisitDetails, Patient, Profile, TherapySession } from '../../../types';
import { HomeVisitPanel } from '../HomeVisitPanel';
import { emptyHomeVisitDetails } from '../patientDefaults';
import { patientCaseCondition } from '../patientSelectors';
import type { HomeVisitSync, PatientDraft } from '../types';

export function PatientClinicalOverview({ patient, homeVisitSessions, staff, patientSessions, onSyncHomeVisitLog, currentUser }: {
  patient: Patient;
  homeVisitSessions: TherapySession[];
  staff: Profile[];
  patientSessions: TherapySession[];
  onSyncHomeVisitLog: (patientId: string, updatedPatient: PatientDraft, sync: HomeVisitSync) => void;
  currentUser: Profile;
}) {
  return (
    <div className="pp-body-col">

      {/* Clinical overview */}
      {(patient.patientHistory || patientCaseCondition(patient) || patient.diagnosis || patient.signs || patient.symptoms || patient.complications || patient.surgeries || patient.notes) && (
        <section className="panel pp-section">
          <PanelTitle title="Clinical overview" subtitle="History, case / condition and diagnosis" />
          {(patient.patientHistory || patientCaseCondition(patient) || patient.diagnosis) && (
            <div className="pp-clinical-grid">
              {patient.patientHistory && (
                <div className="pp-clinical-block">
                  <span className="pp-clinical-label">Patient history</span>
                  <p>{patient.patientHistory}</p>
                </div>
              )}
              {patientCaseCondition(patient) && (
                <div className="pp-clinical-block">
                  <span className="pp-clinical-label">Case / condition</span>
                  <p>{patientCaseCondition(patient)}</p>
                </div>
              )}
              {patient.diagnosis && (
                <div className="pp-clinical-block">
                  <span className="pp-clinical-label">Diagnosis</span>
                  <p>{patient.diagnosis}</p>
                </div>
              )}
            </div>
          )}
          {(patient.signs || patient.symptoms) && (
            <div className="pp-clinical-grid">
              {patient.signs && (
                <div className="pp-clinical-block pp-clinical-signs">
                  <span className="pp-clinical-label">Signs</span>
                  <p>{patient.signs}</p>
                </div>
              )}
              {patient.symptoms && (
                <div className="pp-clinical-block pp-clinical-symptoms">
                  <span className="pp-clinical-label">Symptoms</span>
                  <p>{patient.symptoms}</p>
                </div>
              )}
            </div>
          )}
          {(patient.complications || patient.surgeries) && (
            <div className="pp-clinical-tags">
              {patient.complications && (
                <div className="pp-tag pp-tag-warn"><strong>Complications:</strong> {patient.complications}</div>
              )}
              {patient.surgeries && (
                <div className="pp-tag pp-tag-surgery"><strong>Surgeries:</strong> {patient.surgeries}</div>
              )}
            </div>
          )}
          {patient.notes && (
            <div className="pp-notes-block">
              <span className="pp-clinical-label">General notes</span>
              <p>{patient.notes}</p>
            </div>
          )}
        </section>
      )}

      {/* Home visit panel */}
      {(homeVisitSessions.length > 0 || patient.homeVisitDetails) && (
        <HomeVisitPanel
          patient={patient}
          homeVisitSessions={homeVisitSessions}
          staff={staff}
          onToggleHomeLog={(date, record) => {
            const hvd = patient.homeVisitDetails ?? emptyHomeVisitDetails();
            const log = hvd.homeSessionLog ?? [];
            const notes = { ...(hvd.homeSessionNotes ?? {}) };
            const buildPayload = (newHvd: HomeVisitDetails): PatientDraft => ({
              clinicId: patient.clinicId, salutation: patient.salutation ?? '',
              primaryDoctorId: patient.primaryDoctorId ?? '', createdByStaffId: patient.createdByStaffId ?? '',
              name: patient.name, phone: patient.phone,
              dateOfBirth: patient.dateOfBirth, age: patient.age ?? '', ageMonths: patient.ageMonths ?? '', occupation: patient.occupation ?? '', gender: patient.gender, address: patient.address,
              signs: patient.signs ?? '', symptoms: patient.symptoms ?? '',
              patientHistory: patient.patientHistory ?? '', caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
              condition: '',
              diagnosis: patient.diagnosis, referralSource: patient.referralSource,
              emergencyContact: patient.emergencyContact, notes: patient.notes,
              complications: patient.complications ?? '', surgeries: patient.surgeries ?? '',
              reports: patient.reports ?? [], homeVisitDetails: newHvd,
            });
            if (record === null) {
              const matchingSession = patientSessions.find(
                (s) => s.sessionType === 'home' && sessionOnDate(s.scheduledAt, date) && s.status === 'completed'
              );
              if (!window.confirm(`Undo the home visit on ${formatDate(date)}?${matchingSession ? ' The visit goes back to scheduled and any payment applied to it returns to the patient\'s credit.' : ''}`)) return;
              delete notes[date];
              const updated: HomeVisitDetails = { ...hvd, homeSessionLog: log.filter((d) => d !== date), homeSessionNotes: notes };
              onSyncHomeVisitLog(patient.id, buildPayload(updated),
                matchingSession
                  ? { action: 'update', sessionId: matchingSession.id, updates: { status: 'scheduled', completedAt: null } }
                  : { action: 'none' }
              );
            } else {
              notes[date] = record;
              const updated: HomeVisitDetails = { ...hvd, homeSessionLog: log.includes(date) ? log : [...log, date], homeSessionNotes: notes };
              const existingSession = patientSessions.find((s) => s.sessionType === 'home' && sessionOnDate(s.scheduledAt, date));
              onSyncHomeVisitLog(patient.id, buildPayload(updated),
                existingSession
                  ? {
                    action: 'update', sessionId: existingSession.id, updates: {
                      status: 'completed', completedAt: existingSession.completedAt ?? buildLocalDateTime(date, '12:00'),
                      treatmentNotes: record.notes, amountCollected: record.amount ?? existingSession.amountCollected,
                    }                  
}
                  : {
                    action: 'create', session: {
                      patientId: patient.id, clinicId: null,
                      sessionType: 'home', therapyType: 'Home Visit', therapyLevel: 'basic',
                      assignedStaffId: patient.primaryDoctorId || currentUser.id, scheduledAt: buildLocalDateTime(date, '09:00'),
                      status: 'completed', completedAt: buildLocalDateTime(date, '09:00'),
                      notes: '', treatmentNotes: record.notes, amountCollected: record.amount,
                    }                  
}
              );
            }
          }}
        />
      )}
    </div>
  );
}
