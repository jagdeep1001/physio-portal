import { useEffect, useRef, useState } from 'react';
import type { SessionType, TherapySession } from '../types';
import { type NavIntent, type NavigateTo, type Page, type SchedulePreset } from './navigation';

export function usePortalNavigation() {
  const [page, setPage] = useState<Page>('dashboard');

  const [selectedPatientId, setSelectedPatientId] = useState('');

  const [schedulePreset, setSchedulePreset] = useState<SchedulePreset>({});

  const [navIntent, setNavIntent] = useState<NavIntent | null>(null);

  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (navIntent && navIntent.page !== page) setNavIntent(null);
  }, [navIntent, page]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page, selectedPatientId]);

  const goToPatientDetail = (patientId: string) => {
    setSelectedPatientId(patientId);
    setPage('patientDetail');
  };

  const navigateTo: NavigateTo = (target, intent) => {
    setSchedulePreset({});
    setNavIntent(intent ? { ...intent, page: target } : null);
    setPage(target);
  };

  const intentFor = (target: Page) => (navIntent?.page === target ? navIntent : undefined);

  const goToScheduleForPatient = (patientId: string, sessionType: SessionType) => {
    setSchedulePreset({ patientId, sessionType });
    setPage(sessionType === 'home' ? 'homeVisits' : 'scheduleNew');
  };

  const goToScheduleFromSession = (session: TherapySession) => {
    setSchedulePreset({ patientId: session.patientId, sessionType: session.sessionType, templateSessionId: session.id });
    setPage(session.sessionType === 'home' ? 'homeVisits' : 'scheduleNew');
  };
  return { page, setPage, selectedPatientId, setSelectedPatientId, schedulePreset, setSchedulePreset, setNavIntent, mainRef, goToPatientDetail, navigateTo, intentFor, goToScheduleForPatient, goToScheduleFromSession };
}
