import { Calendar, ChevronLeft, ClipboardList, ExternalLink, FileText, Loader2, MapPin, Phone, Plus, Stethoscope, Trash2, User, UserCheck, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { InvoiceModal } from '../../components/InvoiceModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { formatPatientAge as patientAgeValue } from '../../lib/age';
import { sessionDateKey } from '../../lib/datetime';
import { todayStr } from '../../lib/displayDate';
import { formatCurrency, formatDate } from '../../lib/formatting';
import { splitSalutation } from '../../lib/patientDuplicates';
import { allocatedTotal, normalizeMoney, patientCredit, patientDue, type CompletionPayment } from '../../lib/payments';
import type { AppData, Clinic, PaymentMethod, PaymentRecord, Profile, SessionType, TherapySession } from '../../types';
import { EditSessionModal } from '../sessions/dialogs/EditSessionModal';
import type { PaymentChanges } from '../sessions/types';
import { PatientClinicalOverview } from './components/PatientClinicalOverview';
import { PatientHero } from './components/PatientHero';
import { emptyPatient } from './patientDefaults';
import { PatientForm } from './PatientForm';
import { PatientPayments } from './PatientPayments';
import { patientCaseCondition, patientDoctorName, profileDisplayName, sessionDoctorName } from './patientSelectors';
import { PatientSessionHistory } from './PatientSessionHistory';
import { ReportDownloadButton } from './ReportDownloadButton';
import type { HomeVisitSync, PatientDraft, SavePatient } from './types';

export function PatientDetailView({
  data, allClinics, staff, currentUser, defaultClinicId,
  patientId, onSavePatient, onDeletePatient, onSyncHomeVisitLog, onUpdateSession, onDeleteSession,
  onRecordPayment, onUpdatePayment, onDeletePayment, onBack, onGoToAddPatient, onScheduleSession,
}: {
  data: Pick<AppData, 'clinics' | 'patients' | 'therapySessions' | 'payments'>;
  allClinics: Clinic[];
  staff: Profile[];
  currentUser: Profile;
  defaultClinicId: string;
  patientId: string;
  onSavePatient: SavePatient;
  onDeletePatient: (patientId: string) => void | Promise<void>;
  onSyncHomeVisitLog: (patientId: string, updatedPatient: PatientDraft, sync: HomeVisitSync) => void;
  onUpdateSession: (sessionId: string, updates: Partial<TherapySession>, payment?: CompletionPayment) => void;
  onDeleteSession: (sessionId: string) => void;
  onRecordPayment: (payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'allocations'>) => void;
  onUpdatePayment: (paymentId: string, changes: PaymentChanges) => void;
  onDeletePayment: (paymentId: string) => void;
  onBack: () => void;
  onGoToAddPatient: () => void;
  onScheduleSession: (patientId: string, sessionType: SessionType) => void;
}) {
  const patient = data.patients.find((p) => p.id === patientId);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [editingSession, setEditingSession] = useState<TherapySession | null>(null);
  const [draft, setDraft] = useState<PatientDraft>(() => emptyPatient(defaultClinicId));
  const [paymentDraft, setPaymentDraft] = useState({
    amount: '',
    paidAt: todayStr,
    method: 'Cash' as PaymentMethod,
    notes: '',
  });
  const [paymentError, setPaymentError] = useState('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentEditDraft, setPaymentEditDraft] = useState({ amount: '', paidAt: '', method: 'Cash' as PaymentMethod, notes: '' });

  useEffect(() => {
    if (!patient) return;
    const nameParts = splitSalutation(patient.name, patient.salutation);
    setDraft({
      clinicId: patient.clinicId,
      salutation: nameParts.salutation,
      primaryDoctorId: patient.primaryDoctorId ?? '',
      createdByStaffId: patient.createdByStaffId ?? '',
      name: nameParts.name,
      phone: patient.phone,
      dateOfBirth: patient.dateOfBirth,
      age: patient.age ?? '',
      ageMonths: patient.ageMonths ?? '',
      occupation: patient.occupation ?? '',
      gender: patient.gender,
      address: patient.address,
      signs: patient.signs ?? '',
      symptoms: patient.symptoms ?? '',
      patientHistory: patient.patientHistory ?? '',
      caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
      condition: '',
      diagnosis: patient.diagnosis,
      referralSource: patient.referralSource,
      emergencyContact: patient.emergencyContact,
      notes: patient.notes,
      complications: patient.complications ?? '',
      surgeries: patient.surgeries ?? '',
      reports: patient.reports ?? [],
      homeVisitDetails: patient.homeVisitDetails,
    });
  }, [patient]);

  if (!patient) {
    return (
      <section className="panel">
        <PanelTitle title="Patient not found" subtitle="The selected record is no longer available" />
        <div className="button-row">
          <button className="ghost-button" type="button" onClick={onBack}>Back to patients</button>
          <button className="primary-button" type="button" onClick={onGoToAddPatient}>
            <Plus size={16} /> Add patient
          </button>
        </div>
      </section>
    );
  }

  const patientSessions = data.therapySessions
    .filter((s) => s.patientId === patient.id)
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  const completedSessions = patientSessions.filter((s) => s.status === 'completed');
  const scheduledSessions = patientSessions.filter((s) => s.status === 'scheduled');
  const homeVisitSessions = patientSessions.filter((s) => s.sessionType === 'home');
  const clinicSessions = patientSessions.filter((s) => s.sessionType === 'clinic');
  const totalSpent = data.payments
    .filter((payment) => payment.patientId === patient.id)
    .reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const nextSession = patientSessions
    .filter((s) => s.status === 'scheduled' && s.scheduledAt >= todayStr)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  const patientPayments = data.payments
    .filter((payment) => payment.patientId === patient.id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const credit = patientCredit(patient.id, data.payments);
  const due = patientDue(patient.id, patientSessions, data.payments);
  const totalReceived = patientPayments.reduce((sum, payment) => sum + normalizeMoney(payment.amount), 0);
  const totalApplied = patientPayments.reduce((sum, payment) => sum + allocatedTotal(payment), 0);
  const doctorName = patientDoctorName(patient, staff) || sessionDoctorName(nextSession ?? patientSessions[0], patient, staff);
  const addedByName = profileDisplayName(staff, patient.createdByStaffId);

  const paymentAllocationRows = (payment: PaymentRecord) =>
    payment.allocations
      .map((allocation) => {
        const session = patientSessions.find((s) => s.id === allocation.sessionId);
        return { allocation, session };
      })
      .sort((a, b) => (a.session?.scheduledAt ?? '').localeCompare(b.session?.scheduledAt ?? ''));

  const openEdit = () => {
    const nameParts = splitSalutation(patient.name, patient.salutation);
    setDraft({
      clinicId: patient.clinicId,
      salutation: nameParts.salutation,
      primaryDoctorId: patient.primaryDoctorId ?? '',
      createdByStaffId: patient.createdByStaffId ?? '',
      name: nameParts.name,
      phone: patient.phone,
      dateOfBirth: patient.dateOfBirth,
      age: patient.age ?? '',
      ageMonths: patient.ageMonths ?? '',
      occupation: patient.occupation ?? '',
      gender: patient.gender,
      address: patient.address,
      signs: patient.signs ?? '',
      symptoms: patient.symptoms ?? '',
      patientHistory: patient.patientHistory ?? '',
      caseType: patientCaseCondition(patient) || patient.homeVisitDetails?.condition || '',
      condition: '',
      diagnosis: patient.diagnosis,
      referralSource: patient.referralSource,
      emergencyContact: patient.emergencyContact,
      notes: patient.notes,
      complications: patient.complications ?? '',
      surgeries: patient.surgeries ?? '',
      reports: patient.reports ?? [],
      homeVisitDetails: patient.homeVisitDetails,
    });
    setEditing(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSavePatient(draft, patient.id);
    setEditing(false);
  };

  const submitPayment = (e: FormEvent) => {
    e.preventDefault();
    const amount = normalizeMoney(parseFloat(paymentDraft.amount));
    if (!amount || amount <= 0) {
      setPaymentError('Enter an amount of at least ₹1 (whole rupees).');
      return;
    }
    setPaymentError('');
    onRecordPayment({
      patientId: patient.id,
      clinicId: patient.clinicId,
      paidAt: paymentDraft.paidAt,
      amount,
      method: paymentDraft.method,
      notes: paymentDraft.notes,
    });
    setPaymentDraft({ amount: '', paidAt: todayStr, method: 'Cash', notes: '' });
  };

  const startPaymentEdit = (payment: PaymentRecord) => {
    setEditingPaymentId(payment.id);
    setPaymentError('');
    setPaymentEditDraft({
      amount: String(normalizeMoney(payment.amount)),
      paidAt: sessionDateKey(payment.paidAt),
      method: payment.method,
      notes: payment.notes,
    });
  };

  const submitPaymentEdit = (payment: PaymentRecord) => {
    const amount = normalizeMoney(parseFloat(paymentEditDraft.amount));
    if (!amount || amount <= 0 || !paymentEditDraft.paidAt) {
      setPaymentError('Enter an amount of at least ₹1 (whole rupees) and a date.');
      return;
    }
    setPaymentError('');
    // Keep the original time of day when only the date is unchanged.
    const paidAt = paymentEditDraft.paidAt === sessionDateKey(payment.paidAt) ? payment.paidAt : paymentEditDraft.paidAt;
    onUpdatePayment(payment.id, { amount, paidAt, method: paymentEditDraft.method, notes: paymentEditDraft.notes });
    setEditingPaymentId(null);
  };

  const removePayment = (payment: PaymentRecord) => {
    if (!window.confirm(`Delete the ${formatCurrency(normalizeMoney(payment.amount))} payment from ${formatDate(payment.paidAt)}? Sessions it was applied to will show as due again unless other credit covers them.`)) return;
    onDeletePayment(payment.id);
  };

  return (
    <div className="content-stack patient-detail-page">
      <div className="pp-topbar">
        <button className="ghost-button pp-back-btn" type="button" onClick={onBack}>
          <ChevronLeft size={16} /> Patients
        </button>
        <div className="pp-topbar-actions">
          <button className="secondary-button" type="button" onClick={() => (editing ? setEditing(false) : openEdit())}>
            {editing ? <><X size={15} /> Close edit</> : <><ClipboardList size={15} /> Edit record</>}
          </button>
          <button
            className="danger-button"
            type="button"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try { await onDeletePatient(patient.id); } finally { setDeleting(false); }
            }}
          >
            {deleting ? <Loader2 size={15} className="icon-spin" /> : <Trash2 size={15} />}
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>

      {/* ── Hero header ── */}
      <PatientHero
        patient={patient}
        allClinics={allClinics}
        doctorName={doctorName}
        addedByName={addedByName}
        homeVisitSessions={homeVisitSessions}
        setShowInvoice={setShowInvoice}
        onScheduleSession={onScheduleSession}
        patientSessions={patientSessions}
        completedSessions={completedSessions}
        scheduledSessions={scheduledSessions}
        totalSpent={totalSpent}
        nextSession={nextSession}
      />

      {/* ── Contact & info cards ── */}
      <div className="pp-info-grid">
        <div className="pp-info-card pp-info-card-doctor">
          <UserCheck size={15} className="pp-info-icon" />
          <span className="pp-info-label">Doctor / therapist</span>
          <span className="pp-info-value">{doctorName || 'Not assigned'}</span>
          {addedByName && addedByName !== doctorName && (
            <small className="pp-info-subvalue">Added by {addedByName}</small>
          )}
        </div>
        <div className="pp-info-card">
          <Phone size={15} className="pp-info-icon" />
          <span className="pp-info-label">Phone</span>
          <span className="pp-info-value">{patient.phone || '—'}</span>
        </div>
        <div className="pp-info-card">
          <MapPin size={15} className="pp-info-icon" />
          <span className="pp-info-label">Address</span>
          <span className="pp-info-value">{patient.address || '—'}</span>
        </div>
        <div className="pp-info-card">
          <UserCheck size={15} className="pp-info-icon" />
          <span className="pp-info-label">Emergency contact</span>
          <span className="pp-info-value">{patient.emergencyContact || '—'}</span>
        </div>
        <div className="pp-info-card">
          <ExternalLink size={15} className="pp-info-icon" />
          <span className="pp-info-label">Referral source</span>
          <span className="pp-info-value">{patient.referralSource || '—'}</span>
        </div>
        <div className="pp-info-card">
          <User size={15} className="pp-info-icon" />
          <span className="pp-info-label">Occupation</span>
          <span className="pp-info-value">{patient.occupation || '—'}</span>
        </div>
        <div className="pp-info-card">
          <Calendar size={15} className="pp-info-icon" />
          <span className="pp-info-label">Age / DOB</span>
          <span className="pp-info-value">
            {patientAgeValue(patient)
              ? patient.dateOfBirth
                ? `${patientAgeValue(patient)} · ${formatDate(patient.dateOfBirth)}`
                : patientAgeValue(patient)
              : '—'}
          </span>
        </div>
        <div className="pp-info-card">
          <Stethoscope size={15} className="pp-info-icon" />
          <span className="pp-info-label">Session mix</span>
          <span className="pp-info-value">{clinicSessions.length} clinic · {homeVisitSessions.length} home</span>
        </div>
      </div>

      {/* ── Two-column body ── */}
      <div className="pp-body-grid">

        {/* Left: clinical + home visit */}
        <PatientClinicalOverview
          patient={patient}
          homeVisitSessions={homeVisitSessions}
          staff={staff}
          patientSessions={patientSessions}
          onSyncHomeVisitLog={onSyncHomeVisitLog}
          currentUser={currentUser}
        />

        {/* Right: reports + payments */}
        <div className="pp-body-col pp-side-col">
          <section className="panel pp-section">
            <PanelTitle title="Reports & documents" subtitle={`${(patient.reports ?? []).length} attached`} />
            {(patient.reports ?? []).length === 0 ? (
              <EmptyState message="No reports yet. Use Edit record to attach documents." />
            ) : (
              <div className="pp-reports-grid">
                {(patient.reports ?? []).map((report) => (
                  <div key={report.id} className="pp-report-card">
                    <div className="pp-report-icon"><FileText size={20} /></div>
                    <div className="pp-report-body">
                      <strong>{report.title}</strong>
                      <small>{formatDate(report.date)}</small>
                      {report.fileName && <span className="pp-report-file">{report.fileName}</span>}
                      {report.notes && <p className="pp-report-notes">{report.notes}</p>}
                    </div>
                    {report.fileUrl && <ReportDownloadButton report={report} />}
                  </div>
                ))}
              </div>
            )}
          </section>

          <PatientPayments
            patientPayments={patientPayments}
            due={due}
            credit={credit}
            totalReceived={totalReceived}
            totalApplied={totalApplied}
            submitPayment={submitPayment}
            paymentDraft={paymentDraft}
            setPaymentDraft={setPaymentDraft}
            paymentError={paymentError}
            editingPaymentId={editingPaymentId}
            paymentAllocationRows={paymentAllocationRows}
            startPaymentEdit={startPaymentEdit}
            removePayment={removePayment}
            paymentEditDraft={paymentEditDraft}
            setPaymentEditDraft={setPaymentEditDraft}
            setEditingPaymentId={setEditingPaymentId}
            setPaymentError={setPaymentError}
            submitPaymentEdit={submitPaymentEdit}
          />
        </div>
      </div>

      <PatientSessionHistory
        patientSessions={patientSessions}
        completedSessions={completedSessions}
        scheduledSessions={scheduledSessions}
        clinicSessions={clinicSessions}
        homeVisitSessions={homeVisitSessions}
        patient={patient}
        staff={staff}
        data={data}
        setEditingSession={setEditingSession}
        onDeleteSession={onDeleteSession}
      />

      {/* Edit form modal */}
      {editing && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setEditing(false); }}>
          <PatientForm
            title="Update patient record"
            draft={draft}
            setDraft={setDraft}
            clinics={currentUser.role === 'admin' ? allClinics.filter((c) => c.active) : data.clinics}
            staff={staff}
            currentUser={currentUser}
            storagePatientId={patient.id}
            onSubmit={submit}
            onCancel={() => setEditing(false)}
            editing
          />
        </div>
      )}

      {showInvoice && (
        <InvoiceModal
          patient={patient}
          sessions={data.therapySessions}
          payments={data.payments}
          clinics={allClinics}
          profiles={staff}
          onClose={() => setShowInvoice(false)}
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
    </div>
  );
}
