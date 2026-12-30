import { Check, ChevronRight, Plus, UserCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { PanelTitle } from '../../components/ui/PanelTitle';
import type { Clinic, Profile, Role, StaffStatus } from '../../types';
import { StaffCard } from './StaffCard';

export type StaffDraft = { name: string; email: string; password: string; phone: string; title: string; clinicId: string; role: Role; status: StaffStatus };

export const emptyStaff = (): StaffDraft => ({ name: '', email: '', password: '', phone: '', title: '', clinicId: '', role: 'staff', status: 'active' });

export const JOB_TITLES = [
  'Consultant Physiotherapist',
  'Assistant Physiotherapist',
  'Intern',
];

export function StaffView({
  profiles, clinics, onUpdateProfile, onAddProfile, onDeleteProfile,
}: {
  profiles: Profile[];
  clinics: Clinic[];
  onUpdateProfile: (profile: Profile) => void;
  onAddProfile: (profile: Omit<Profile, 'id'> & { password: string }) => void;
  onDeleteProfile: (profileId: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<StaffDraft>(emptyStaff);
  const [showPassword, setShowPassword] = useState(false);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [customTitle, setCustomTitle] = useState(false);

  const generatePassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#';
    const pw = Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setDraft((d) => ({ ...d, password: pw }));
  };

  const startEdit = (p: Profile) => {
    setEditingProfile(p);
    const isPreset = JOB_TITLES.includes(p.title);
    setCustomTitle(!isPreset && !!p.title);
    setDraft({ name: p.name, email: p.email, password: '', phone: p.phone, title: p.title, clinicId: p.clinicId ?? '', role: p.role, status: p.status });
    setShowForm(true);
  };

  const openAdd = () => {
    setEditingProfile(null);
    setCustomTitle(false);
    setDraft(emptyStaff());
    setShowForm(true);
  };

  const cancelForm = () => { setShowForm(false); setDraft(emptyStaff()); setEditingProfile(null); setCustomTitle(false); };

  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    if (editingProfile) {
      onUpdateProfile({ ...editingProfile, name: draft.name, email: draft.email, phone: draft.phone, title: draft.title, clinicId: draft.clinicId || null, role: draft.role, status: draft.status });
    } else {
      onAddProfile({ name: draft.name, email: draft.email, password: draft.password, phone: draft.phone, title: draft.title, clinicId: draft.clinicId || null, role: draft.role, status: draft.status });
    }
    cancelForm();
  };

  const pending = profiles.filter((p) => p.status === 'pending');
  const active = profiles.filter((p) => p.status === 'active');
  const inactive = profiles.filter((p) => p.status === 'inactive');

  return (
    <div className="content-stack">
      {/* ── Staff modal ── */}
      {showForm && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) cancelForm(); }}>
          <form className="modal-panel staff-modal" onSubmit={submitForm}>
            {/* Coloured accent strip */}
            <div className="staff-modal-accent" />

            {/* Header */}
            <div className="staff-modal-header">
              <div className="staff-modal-avatar-wrap">
                <div className="staff-modal-avatar">
                  {draft.name ? draft.name.charAt(0).toUpperCase() : <UserCheck size={20} />}
                </div>
              </div>
              <div className="staff-modal-titles">
                <h3>{editingProfile ? 'Edit staff member' : 'Add new staff'}</h3>
                <p>{editingProfile ? 'Update account details and access' : 'Create a login and set up clinic access'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={cancelForm}><X size={18} /></button>
            </div>

            {/* Section: Personal info */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Personal info</span>
              <div className="form-two-col">
                <label style={{ gridColumn: '1 / -1' }}>Full name <span className="required">*</span>
                  <input required value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Dr. Priya Sharma" />
                </label>
                <label>Job title <span className="required">*</span>
                  {customTitle ? (
                    <div className="staff-title-custom-row">
                      <input required value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="Custom job title" />
                      <button type="button" className="ghost-button"
                        onClick={() => { setCustomTitle(false); setDraft((d) => ({ ...d, title: '' })); }}>
                        <ChevronRight size={13} style={{ transform: 'rotate(180deg)' }} /> Preset
                      </button>
                    </div>
                  ) : (
                    <div className="staff-title-select-row">
                      <select required value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}>
                        <option value="">— Select title —</option>
                        {JOB_TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <button type="button" className="ghost-button"
                        onClick={() => { setCustomTitle(true); setDraft((d) => ({ ...d, title: '' })); }}>
                        Custom
                      </button>
                    </div>
                  )}
                </label>
                <label>Phone
                  <input type="tel" value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    placeholder="+91 98765 00000" />
                </label>
              </div>
            </div>

            {/* Section: Login credentials */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Login credentials</span>
              <div className="form-two-col">
                <label style={{ gridColumn: '1 / -1' }}>Email <span className="required">*</span>
                  <input required type="email" value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="staff@clinic.com" />
                </label>
                {!editingProfile && (
                  <label style={{ gridColumn: '1 / -1' }}>Password <span className="required">*</span>
                    <div className="password-field-row">
                      <div className="password-input-wrap">
                        <input required
                          type={showPassword ? 'text' : 'password'}
                          value={draft.password}
                          onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                          placeholder="Set a login password"
                          autoComplete="new-password" />
                        <button type="button" className="pw-toggle"
                          onClick={() => setShowPassword((v) => !v)}>
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <button type="button" className="ghost-button" onClick={generatePassword}>
                        Generate
                      </button>
                    </div>
                    {draft.password && (
                      <small className="pw-strength">✓ Password set — share securely with the staff member</small>
                    )}
                  </label>
                )}
              </div>
            </div>

            {/* Section: Access & clinic */}
            <div className="staff-modal-section">
              <span className="staff-modal-section-label">Access &amp; clinic</span>
              <div className="form-two-col">
                <label>Role
                  <div className="staff-role-toggle">
                    {(['staff', 'admin'] as Role[]).map((r) => (
                      <button key={r} type="button"
                        className={`staff-role-btn${draft.role === r ? ' active' : ''}`}
                        onClick={() => setDraft({ ...draft, role: r })}>
                        {r === 'admin' ? '🔑 Admin' : '👤 Staff'}
                      </button>
                    ))}
                  </div>
                </label>
                <label>Status
                  <select value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as StaffStatus })}>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label style={{ gridColumn: '1 / -1' }}>Clinic assignment
                  <select value={draft.clinicId}
                    onChange={(e) => setDraft({ ...draft, clinicId: e.target.value })}>
                    <option value="">— All clinics (admin scope) —</option>
                    {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {/* Footer actions */}
            <div className="staff-modal-footer modal-footer" style={{ position: 'sticky', bottom: 0 }}>
              <button type="button" className="ghost-button" onClick={cancelForm}><X size={14} /> Cancel</button>
              <button type="submit" className="primary-button">
                {editingProfile ? <><Check size={14} /> Save changes</> : <><Plus size={14} /> Create account</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Pending section ── */}
      {pending.length > 0 && (
        <section className="panel">
          <PanelTitle title="Pending approval" subtitle="These accounts are waiting to be activated" />
          <div className="staff-cards">
            {pending.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
          </div>
        </section>
      )}

      {/* ── All staff ── */}
      <section className="panel">
        <div className="toolbar">
          <PanelTitle title="All staff" subtitle={`${profiles.length} account${profiles.length !== 1 ? 's' : ''}`} />
          <button className="primary-button" onClick={openAdd}>
            <Plus size={15} /> Add new staff
          </button>
        </div>
        {active.length > 0 && (
          <>
            <p className="staff-section-label">Active</p>
            <div className="staff-cards">
              {active.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
            </div>
          </>
        )}
        {inactive.length > 0 && (
          <>
            <p className="staff-section-label muted">Inactive</p>
            <div className="staff-cards">
              {inactive.map((p) => <StaffCard key={p.id} profile={p} clinics={clinics} onUpdate={onUpdateProfile} onEdit={startEdit} onDelete={onDeleteProfile} />)}
            </div>
          </>
        )}
        {profiles.length === 0 && (
          <EmptyState message="No staff accounts yet. Click 'Add new staff' to create one." />
        )}
      </section>
    </div>
  );
}
