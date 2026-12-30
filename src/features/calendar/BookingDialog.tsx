import { CalendarDays, Stethoscope, User, Users, X } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { type FormEvent } from 'react';
import { formatVisitSlotLabel } from '../../lib/datetime';
import type { AppData, Patient, Profile, SessionType } from '../../types';
import { patientCaseSummary } from '../patients/patientSelectors';
import { TherapyTypeSelect } from '../therapy/TherapyTypeSelect';

export function BookingDialog({ submitBooking, booking, setBooking, currentUser, bkClinic, setBkClinic, data, setBkPatient, pruneBkPatients, bkMulti, setBkMulti, bkPatient, bkPatients, setBkPatients, bookablePatients, toggleBkPatient, bkTherapy, setBkTherapy }: {
  submitBooking: (e: FormEvent<Element>) => void;
  booking: { date: string; time: string; type: SessionType; clinicId: string; };
  setBooking: Dispatch<SetStateAction<{ date: string; time: string; type: SessionType; clinicId: string; } | null>>;
  currentUser: Profile;
  bkClinic: string;
  setBkClinic: Dispatch<SetStateAction<string>>;
  data: Pick<AppData, "patients" | "clinics" | "therapySessions">;
  setBkPatient: Dispatch<SetStateAction<string>>;
  pruneBkPatients: (validIds: Set<string>) => void;
  bkMulti: boolean;
  setBkMulti: Dispatch<SetStateAction<boolean>>;
  bkPatient: string;
  bkPatients: string[];
  setBkPatients: Dispatch<SetStateAction<string[]>>;
  bookablePatients: Patient[];
  toggleBkPatient: (patientId: string) => void;
  bkTherapy: string;
  setBkTherapy: Dispatch<SetStateAction<string>>;
}) {
  return (
    <form className="modal-panel bk-modal" onSubmit={submitBooking}>
      <div className="modal-accent modal-accent-teal" />
      <div className="modal-header">
        <div className="modal-header-icon">
          <Stethoscope size={18} />
        </div>
        <div>
          <h3 className="modal-title">Book clinic slot</h3>
          <p className="modal-sub">
            {new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(booking.date + 'T12:00'))}
            {' · '}{formatVisitSlotLabel(booking.time)}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setBooking(null)}><X size={18} /></button>
      </div>

      <div className="bk-modal-body">
        {currentUser.role === 'admin' && (
          <div className="bk-field">
            <span className="bk-label">Clinic</span>
            <select value={bkClinic} onChange={(e) => {
              const cId = e.target.value;
              setBkClinic(cId);
              const next = data.patients.filter((p) => p.clinicId === cId);
              setBkPatient(next[0]?.id ?? '');
              pruneBkPatients(new Set(next.map((p) => p.id)));
            }}>
              {data.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}

        <div className="bk-field">
          <span className="bk-label">Patients <span className="required">*</span></span>
          <div className="toggle-row bk-patient-mode">
            <button
              type="button"
              className={`toggle-btn${!bkMulti ? ' active' : ''}`}
              onClick={() => {
                setBkMulti(false);
                if (!bkPatient && bkPatients.length) setBkPatient(bkPatients[0]);
              }}
            ><User size={13} /> Single</button>
            <button
              type="button"
              className={`toggle-btn${bkMulti ? ' active' : ''}`}
              onClick={() => {
                setBkMulti(true);
                setBkPatients(bkPatient ? [bkPatient] : []);
              }}
            ><Users size={13} /> Multiple</button>
          </div>

          {!bkMulti ? (
            <select required={!bkMulti} value={bkPatient} onChange={(e) => setBkPatient(e.target.value)}>
              <option value="">— select patient —</option>
              {bookablePatients.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          ) : bookablePatients.length === 0 ? (
            <p className="bk-empty-patients">No patients available for this session type.</p>
          ) : (
            <>
              <div className="multi-patient-toolbar">
                <span>{bkPatients.length} selected</span>
                <button type="button" className="ghost-link" onClick={() => setBkPatients(bookablePatients.map((p) => p.id))}>
                  Select all
                </button>
                <button type="button" className="ghost-link" onClick={() => setBkPatients([])}>
                  Clear
                </button>
              </div>
              <div className="multi-patient-picker">
                {bookablePatients.map((p) => (
                  <label key={p.id} className="multi-patient-option">
                    <input
                      type="checkbox"
                      checked={bkPatients.includes(p.id)}
                      onChange={() => toggleBkPatient(p.id)}
                    />
                    <span>{p.name}</span>
                    <span className="patient-clinic-tag">{patientCaseSummary(p).slice(0, 28)}{patientCaseSummary(p).length > 28 ? '…' : ''}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="bk-field">
          <span className="bk-label">Therapy type <span className="required">*</span></span>
          <TherapyTypeSelect required value={bkTherapy} onChange={setBkTherapy} />
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="ghost-button" onClick={() => setBooking(null)}>Cancel</button>
        <button
          type="submit"
          className="primary-button"
          disabled={!bkTherapy.trim() || (bkMulti ? bkPatients.length === 0 : !bkPatient)}
        >
          <CalendarDays size={14} />
          {bkMulti && bkPatients.length > 1
            ? `Schedule ${bkPatients.length} sessions`
            : 'Schedule'}
        </button>
      </div>
    </form>
  );
}
