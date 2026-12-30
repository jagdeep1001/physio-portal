import { formatLocalDateTimeFromDate, isSchedulableDate } from '../../lib/datetime';
import type { FrequencyUnit, ScheduleMode } from './types';

export function generateDates(
  mode: ScheduleMode,
  startDate: string,
  startTime: string,
  countMode: { count: number; freqValue: number; freqUnit: FrequencyUnit },
  rangeMode: { endDate: string; freqValue: number; freqUnit: FrequencyUnit }
): string[] {
  const dates: string[] = [];
  if (!isSchedulableDate(startDate) || !startTime) return dates;

  // Offsets are computed from the start date (not chained) so monthly visits keep their day of month,
  // clamped to the month's last day (Jan 31 → Feb 28 → Mar 31).
  const nthDate = (base: Date, steps: number, unit: FrequencyUnit): Date => {
    const d = new Date(base);
    if (unit === 'days') d.setDate(d.getDate() + steps);
    if (unit === 'weeks') d.setDate(d.getDate() + steps * 7);
    if (unit === 'months') {
      const targetMonth = base.getMonth() + steps;
      const lastDay = new Date(base.getFullYear(), targetMonth + 1, 0).getDate();
      d.setDate(1);
      d.setMonth(targetMonth);
      d.setDate(Math.min(base.getDate(), lastDay));
    }
    return d;
  };

  const toISO = (d: Date) => formatLocalDateTimeFromDate(d, startTime);

  const start = new Date(`${startDate}T${startTime}`);
  if (isNaN(start.getTime())) return dates;

  if (mode === 'count') {
    const { count, freqValue, freqUnit } = countMode;
    if (count < 1 || freqValue < 1) return dates;
    for (let i = 0; i < Math.min(count, 60); i++) {
      dates.push(toISO(nthDate(start, i * freqValue, freqUnit)));
    }
  } else {
    const { endDate, freqValue, freqUnit } = rangeMode;
    if (!isSchedulableDate(endDate) || freqValue < 1) return dates;
    const end = new Date(`${endDate}T${startTime}`);
    if (isNaN(end.getTime()) || end < start) return dates;
    for (let i = 0; dates.length < 60; i++) {
      const current = nthDate(start, i * freqValue, freqUnit);
      if (current > end) break;
      dates.push(toISO(current));
    }
  }
  return dates;
}
