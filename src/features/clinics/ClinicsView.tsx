import { Building2, Check, FileText, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import { createId } from '../../lib/ids';
import type { Clinic, Profile } from '../../types';
import type { ClinicDraft } from './types';

export const emptyClinic: ClinicDraft = { name: '', address: '', phone: '' };

export function ClinicsView({
  clinics, profiles, onSaveClinic, onToggleClinic, onDeleteClinic, onUpdateProfile,
}: {
  clinics: Clinic[];
  profiles: Profile[];
  onSaveClinic: (clinic: ClinicDraft, editingId: string | null) => void;
  onToggleClinic: (clinicId: string) => void;
  onDeleteClinic: (clinicId: string) => void;
  onUpdateProfile: (profile: Profile) => void;
}) {
  const [draft, setDraft] = useState<ClinicDraft>(emptyClinic);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [staffForNewClinic, setStaffForNewClinic] = useState<string[]>([]);

  const openAdd = () => {
    setEditingId(null);
    setDraft(emptyClinic);
    setStaffForNewClinic([]);
    setShowModal(true);
  };

  const startEdit = (clinic: Clinic) => {
    setEditingId(clinic.id);
    setDraft({ name: clinic.name, address: clinic.address, phone: clinic.phone });
    setStaffForNewClinic(profiles.filter((p) => p.clinicId === clinic.id).map((p) => p.id));
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingId(null); setDraft(emptyClinic); setStaffForNewClinic([]); };

  const toggleStaffSelection = (staffId: string) => {
    setStaffForNewClinic((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const savedId = editingId ?? createId('clinic');
    onSaveClinic(draft, editingId);
    profiles
      .filter((p) => p.role !== 'admin')
      .forEach((p) => {
        const shouldBelong = staffForNewClinic.includes(p.id);
        const currentlyBelongs = p.clinicId === (editingId ?? savedId);
        if (shouldBelong && !currentlyBelongs) onUpdateProfile({ ...p, clinicId: editingId ?? savedId });
        else if (!shouldBelong && currentlyBelongs) onUpdateProfile({ ...p, clinicId: null });
      });
    closeModal();
  };

  const staffForClinic = (clinicId: string) => profiles.filter((p) => p.clinicId === clinicId);
  const unassignedStaff = profiles.filter((p) => p.role !== 'admin' && !p.clinicId);

  return (
    <div className="content-stack">

      {/* ── Add / Edit modal ── */}
      {showModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <form className="modal-panel clinic-modal" onSubmit={submit}>
            <div className="modal-accent modal-accent-green" />
            <div className="modal-header">
              <div className="modal-header-icon"><Building2 size={18} /></div>
              <div>
                <h3 className="modal-title">{editingId ? 'Edit clinic' : 'Add new clinic'}</h3>
                <p className="modal-sub">{editingId ? 'Update clinic details and staff assignment' : 'Register a new clinic location'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={closeModal}><X size={18} /></button>
            </div>

            <label>Clinic name <span className="required">*</span>
              <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. North Spine & Rehab" />
            </label>
            <label>Address <span className="required">*</span>
              <input required value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Full street address" />
            </label>
            <label>Phone
              <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="+91 98765 43210" type="tel" />
            </label>

            {/* Staff assignment */}
            {profiles.filter((p) => p.role !== 'admin').length > 0 && (
              <div className="form-section">
                <h3 className="form-section-title"><UserCheck size={14} /> Assign staff</h3>
                <div className="staff-assign-list">
                  {profiles.filter((p) => p.role !== 'admin').map((p) => (
                    <label key={p.id} className={`staff-assign-row ${staffForNewClinic.includes(p.id) ? 'selected' : ''}`}>
                      <input type="checkbox" checked={staffForNewClinic.includes(p.id)} onChange={() => toggleStaffSelection(p.id)} />
                      <span className="staff-chip-avatar sm">{p.name.charAt(0)}</span>
                      <div className="staff-assign-info">
                        <strong>{p.name}</strong>
                        <small>{p.title}</small>
                      </div>
                      {p.clinicId && p.clinicId !== editingId && (
                        <small className="staff-currently-at">→ {clinics.find((c) => c.id === p.clinicId)?.name ?? 'other'}</small>
                      )}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="modal-footer">
              <button className="ghost-button" type="button" onClick={closeModal}><X size={14} /> Cancel</button>
              <button className="primary-button" type="submit">
                {editingId ? <><Check size={14} /> Save changes</> : <><Plus size={14} /> Add clinic</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Page header ── */}
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="Clinics" subtitle={`${clinics.length} clinic${clinics.length !== 1 ? 's' : ''} registered`} />
          <div className="toolbar-right">
            <button className="primary-button" type="button" onClick={openAdd}>
              <Plus size={16} /> Add clinic
            </button>
          </div>
        </div>

        {clinics.length === 0 ? (
          <EmptyState message="No clinics yet — click Add clinic to register one" />
        ) : (
          <div className="clinic-cards-list">
            {clinics.map((clinic) => {
              const members = staffForClinic(clinic.id);
              return (
                <div key={clinic.id} className={`clinic-detail-card ${!clinic.active ? 'inactive' : ''}`}>
                  <div className="clinic-detail-header">
                    <div className="clinic-detail-title">
                      <span className={`dot ${clinic.active ? 'green' : 'muted'}`} />
                      <div>
                        <strong>{clinic.name}</strong>
                        <small>{clinic.address}</small>
                      </div>
                    </div>
                    <div className="clinic-detail-actions">
                      <button className="secondary-button" onClick={() => startEdit(clinic)}><FileText size={13} /> Edit</button>
                      <button className="ghost-button" onClick={() => onToggleClinic(clinic.id)}>
                        {clinic.active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button className="danger-button icon-only" onClick={() => onDeleteClinic(clinic.id)} title="Delete clinic">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {clinic.phone && (
                    <div className="clinic-detail-meta">
                      <a href={`tel:${clinic.phone}`} className="caregiver-phone">{clinic.phone}</a>
                    </div>
                  )}
                  <div className="clinic-staff-list">
                    {members.length === 0 ? (
                      <span className="clinic-no-staff">No staff assigned</span>
                    ) : (
                      members.map((p) => (
                        <div key={p.id} className="clinic-staff-chip">
                          <span className="staff-chip-avatar">{p.name.charAt(0)}</span>
                          <div>
                            <strong>{p.name}</strong>
                            <small>{p.title}</small>
                          </div>
                          <span className={`status ${p.status}`}>{p.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {unassignedStaff.length > 0 && (
          <div className="unassigned-notice">
            <strong>{unassignedStaff.length} unassigned staff</strong>
            <div className="clinic-staff-list" style={{ marginTop: 8 }}>
              {unassignedStaff.map((p) => (
                <div key={p.id} className="clinic-staff-chip muted">
                  <span className="staff-chip-avatar muted">{p.name.charAt(0)}</span>
                  <div><strong>{p.name}</strong><small>{p.title}</small></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
