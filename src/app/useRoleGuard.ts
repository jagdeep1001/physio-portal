import type { Dispatch, SetStateAction } from 'react';
import { useEffect } from 'react';
import type { Profile } from '../types';
import { type Page } from './navigation';

export function useRoleGuard({ currentUser, page, setPage }: {
  currentUser: Profile | null;
  page: Page;
  setPage: Dispatch<SetStateAction<Page>>;
}) {
  const isAdminOnlyPage = (p: Page) =>
    p === 'dashboard' || p === 'homeDashboard' || p === 'homeVisitCalendar' || p === 'clinics' || p === 'staff' || p === 'staffAttendance' || p === 'expenses' || p === 'reminders';

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'admin' && isAdminOnlyPage(page)) {
      setPage('sessions');
    }
  }, [currentUser, page]);

}
