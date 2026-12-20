import type { SessionStatus } from '../types';

export type SessionStatusFilter = 'all' | SessionStatus | 'missed';

export function matchesSessionStatus(status: SessionStatus, filter: SessionStatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'missed') return status === 'cancelled' || status === 'no_show';
  return status === filter;
}
