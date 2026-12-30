import { type LucideIcon, LogOut, Stethoscope } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { clinicName } from '../lib/formatting';
import type { Clinic, Profile } from '../types';
import type { NavIntent } from './navigation';
import { type Page } from './navigation';

export function Sidebar({ navItems, currentUser, page, setNavIntent, setPage, lowStockEquipmentCount, clinics, signOut }: {
  navItems: { page: Page; label: string; icon: LucideIcon; adminOnly?: boolean | undefined; }[];
  currentUser: Profile;
  page: Page;
  setNavIntent: Dispatch<SetStateAction<NavIntent | null>>;
  setPage: Dispatch<SetStateAction<Page>>;
  lowStockEquipmentCount: number;
  clinics: Clinic[];
  signOut: () => void;
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Stethoscope size={22} /></div>
        <div>
          <strong>PhysioCare</strong>
          <span>Clinic Portal</span>
        </div>
      </div>

      <nav>
        {navItems
          .filter((item) => currentUser.role === 'admin' || !item.adminOnly)
          .map((item) => {
            const Icon = item.icon;
            const isActive = page === item.page ||
              (item.page === 'patients' && (page === 'patientDetail' || page === 'patientEntry')) ||
              (item.page === 'sessions' && page === 'scheduleNew');
            return (
              <button
                key={item.page}
                className={`nav-button ${isActive ? 'active' : ''}`}
                onClick={() => { setNavIntent(null); setPage(item.page); }}
                title={item.label}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.page === 'expenses' && lowStockEquipmentCount > 0 && (
                  <span className="nav-alert-dot" title={`${lowStockEquipmentCount} low-stock item${lowStockEquipmentCount === 1 ? '' : 's'}`} />
                )}
              </button>
            );
          })}
      </nav>

      <div className="user-card">
        <span className={`role-pill ${currentUser.role}`}>{currentUser.role}</span>
        <strong>{currentUser.name}</strong>
        <small>{currentUser.role === 'admin' ? 'All clinics' : clinicName(clinics, currentUser.clinicId)}</small>
        <button className="ghost-button" onClick={() => signOut()}>
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
