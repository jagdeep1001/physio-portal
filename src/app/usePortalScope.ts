import { useMemo } from 'react';
import type { AppData, Profile } from '../types';
import { defaultClinic, scopePortalData, visibleClinics } from './scope';

export function usePortalScope({ currentUser, data }: { currentUser: Profile | null; data: AppData }) {
  const visibleClinicIds = useMemo(() => visibleClinics(data, currentUser), [currentUser, data.clinics]);
  const scoped = useMemo(() => scopePortalData(data, currentUser, visibleClinicIds), [currentUser?.role, data, visibleClinicIds]);
  return { visibleClinicIds, scoped, defaultClinicId: defaultClinic(data, currentUser) };
}
