import type { ReminderSettings } from '../../types';

export const DEFAULT_REMINDER_GLOBAL: ReminderSettings = { clinicId: null, enabled: false, leadHours: 2, includeLocation: true };

export function clampLeadHours(value: string | number): number {
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(parsed)) return 2;
  return Math.min(12, Math.max(0.5, parsed));
}

export function formatLeadHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded} hr${rounded === 1 ? '' : 's'}`;
}
