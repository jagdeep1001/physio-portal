import { Bell, Building2, Calendar, CalendarDays, Home, LayoutDashboard, Receipt, UserCheck, UserRoundCheck, Users, type LucideIcon } from 'lucide-react';
import type { Page } from './navigation';

export const navigationItems: Array<{ page: Page; label: string; icon: LucideIcon; adminOnly?: boolean }> = [
  { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, adminOnly: true },
  { page: 'homeDashboard', label: 'Home Dashboard', icon: Home, adminOnly: true },
  { page: 'patients', label: 'Patients', icon: Users },
  { page: 'sessions', label: 'Sessions', icon: CalendarDays },
  { page: 'homeVisits', label: 'Home Visits', icon: Home },
  { page: 'homeVisitCalendar', label: 'Home Visit Calendar', icon: Calendar, adminOnly: true },
  { page: 'calendar', label: 'Calendar', icon: Calendar },
  { page: 'clinics', label: 'Clinics', icon: Building2, adminOnly: true },
  { page: 'staff', label: 'Staff', icon: UserCheck, adminOnly: true },
  { page: 'staffAttendance', label: 'Staff Attendance', icon: UserRoundCheck, adminOnly: true },
  { page: 'expenses', label: 'Expenses & Equipment', icon: Receipt, adminOnly: true },
  { page: 'reminders', label: 'Reminders', icon: Bell, adminOnly: true },
];
