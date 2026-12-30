import { Check, Trash2 } from 'lucide-react';
import type { Clinic, Profile } from '../../types';

export function StaffCard({
  profile, clinics, onUpdate, onEdit, onDelete,
}: {
  profile: Profile;
  clinics: Clinic[];
  onUpdate: (p: Profile) => void;
  onEdit: (p: Profile) => void;
  onDelete: (id: string) => void;
}) {
  const clinic = clinics.find((c) => c.id === profile.clinicId);
  const isAdmin = profile.role === 'admin';
  return (
    <div className={`staff-card ${profile.status}`}>
      <div className="staff-card-avatar">{profile.name.charAt(0)}</div>
      <div className="staff-card-info">
        <strong>{profile.name}</strong>
        <span className="staff-card-title">{profile.title}</span>
        <small>{profile.email}</small>
        {profile.phone && <small>{profile.phone}</small>}
        <div className="badge-row" style={{ marginTop: 4 }}>
          <span className={`role-pill ${profile.role}`}>{profile.role}</span>
          <span className={`status ${profile.status}`}>{profile.status}</span>
          {clinic && <span className="badge badge-teal">{clinic.name}</span>}
          {!clinic && !isAdmin && <span className="badge badge-muted">Unassigned</span>}
        </div>
      </div>
      <div className="staff-card-actions">
        {!isAdmin && profile.status === 'pending' && (
          <button className="primary-button" onClick={() => onUpdate({ ...profile, status: 'active' })}>
            <Check size={14} /> Approve
          </button>
        )}
        {!isAdmin && profile.status === 'active' && (
          <button className="ghost-button" onClick={() => onUpdate({ ...profile, status: 'inactive' })}>
            Deactivate
          </button>
        )}
        {!isAdmin && profile.status === 'inactive' && (
          <button className="ghost-button" onClick={() => onUpdate({ ...profile, status: 'active' })}>
            Reactivate
          </button>
        )}
        <button className="secondary-button" onClick={() => onEdit(profile)}>Edit</button>
        {!isAdmin && (
          <button className="danger-button" onClick={() => onDelete(profile.id)} title="Remove staff">
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
