import { createId } from '../../lib/ids';
import type { HomeScheduleEntry } from './types';

export function newHomeScheduleEntry(time = '09:00'): HomeScheduleEntry {
  return { id: createId('therapy'), problem: '', therapyType: '', fee: '', time };
}
