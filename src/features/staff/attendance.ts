import { formatLocalDateFromDate, parseAppDate } from '../../lib/datetime';
import type { AttendanceSlot } from '../../types';

export const ATTENDANCE_SLOTS: Array<{ value: AttendanceSlot; label: string }> = [
  { value: 'morning', label: 'Morning' },
  { value: 'evening', label: 'Evening' },
];

export const ABSENCE_NOTE_OPTIONS = ['Sick', 'Personal', 'Medical', 'Emergency', 'Family', 'Travel'] as const;

export const CUSTOM_ABSENCE_NOTE = '__custom__';

export function attendanceKey(staffId: string, date: string, slot: AttendanceSlot) {
  return `${staffId}:${date}:${slot}`;
}

export function absenceNoteSelectValue(note: string) {
  if (!note) return '';
  return ABSENCE_NOTE_OPTIONS.includes(note as typeof ABSENCE_NOTE_OPTIONS[number]) ? note : CUSTOM_ABSENCE_NOTE;
}

export function shiftDate(value: string, days: number) {
  const date = parseAppDate(value);
  date.setDate(date.getDate() + days);
  return formatLocalDateFromDate(date);
}

export function workingDaysInMonth(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return 0;
  const date = new Date(year, month - 1, 1);
  let count = 0;
  while (date.getMonth() === month - 1) {
    if (date.getDay() !== 0) count += 1;
    date.setDate(date.getDate() + 1);
  }
  return count;
}

export function isWorkingDate(value: string) {
  return parseAppDate(value).getDay() !== 0;
}
