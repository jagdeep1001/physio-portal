import type { CombinedTherapies, CombinedTherapyPart, TherapySession } from '../types';
import { inferredTherapyLevel, splitTherapyTypes, THERAPY_SEPARATOR } from './therapy';

const MAX_SESSION_FEE = 99999999;

export function parseCombinedTherapies(value: unknown): CombinedTherapies {
  if (!Array.isArray(value) || value.length < 2) {
    throw new Error('A combined session must have at least two therapies.');
  }
  const parsePart = (part: unknown): CombinedTherapyPart => {
    if (!part || typeof part !== 'object') throw new Error('Invalid combined therapy details.');
    const item = part as Record<string, unknown>;
    if (typeof item.problem !== 'string' || !item.problem.trim()
      || typeof item.therapyType !== 'string' || splitTherapyTypes(item.therapyType).length === 0
      || typeof item.fee !== 'number' || !Number.isSafeInteger(item.fee) || item.fee < 0
      || (item.completed !== undefined && typeof item.completed !== 'boolean')
      || (item.adhoc !== undefined && typeof item.adhoc !== 'boolean')) {
      throw new Error('Every condition, therapy and whole-rupee fee is required.');
    }
    return { problem: item.problem.trim(), therapyType: item.therapyType.trim(), fee: item.fee,
      ...(item.completed !== undefined ? { completed: item.completed } : {}),
      ...(item.adhoc !== undefined ? { adhoc: item.adhoc } : {}) };
  };
  const result = value.map(parsePart);
  const problems = result.map((part) => part.problem.replace(/\s+/g, ' ').toLowerCase());
  if (new Set(problems).size !== problems.length) {
    throw new Error('Enter a different condition for each combined therapy.');
  }
  if (combinedTherapyTotal(result) > MAX_SESSION_FEE) throw new Error('Combined fee is too large.');
  return result;
}

export function combinedTherapyTotal(parts: CombinedTherapies): number {
  return parts.reduce((total, part) => total + part.fee, 0);
}

export function completedTherapyTotal(parts: CombinedTherapies): number {
  return combinedTherapyTotal(parts.filter((part) => part.completed !== false));
}

export function combinedTherapyType(parts: CombinedTherapies): string {
  return Array.from(new Set(parts.flatMap((part) => splitTherapyTypes(part.therapyType)))).join(THERAPY_SEPARATOR);
}

export function combinedSessionUpdates(
  session: TherapySession,
  updates: Partial<TherapySession>,
): Partial<TherapySession> {
  const existing = session.combinedTherapies;
  if (!existing) return updates;
  // Moving a session must not recalculate its treatment fields or payment allocations.
  if (Object.keys(updates).every((key) => key === 'clinicId' || key === 'sessionType')) return updates;
  let parts = parseCombinedTherapies(updates.combinedTherapies ?? existing);
  // Ad-hoc therapies added at completion can vary; the originally scheduled fees are fixed.
  const scheduledParts = existing.filter((part) => !part.adhoc);
  const nextScheduled = parts.filter((part) => !part.adhoc);
  if (nextScheduled.length !== scheduledParts.length
    || nextScheduled.some((part, index) => part.fee !== scheduledParts[index]?.fee)) {
    throw new Error('Fees for a combined session cannot be changed after scheduling.');
  }
  const status = updates.status ?? session.status;
  if (status === 'completed' && !parts.some((part) => part.completed !== false)) {
    throw new Error('Select at least one completed therapy.');
  }
  const resetCompletion = status === 'scheduled' && session.status !== 'scheduled'
    && parts.some((part) => part.completed !== undefined || part.adhoc);
  if (resetCompletion) {
    parts = parts.filter((part) => !part.adhoc).map(({ completed: _completed, ...part }) => part);
  }
  const therapyType = combinedTherapyType(parts);
  return {
    ...updates,
    ...(updates.combinedTherapies || resetCompletion ? { combinedTherapies: parts } : {}),
    therapyType,
    therapyLevel: inferredTherapyLevel(therapyType),
    amountCollected: status === 'cancelled' || status === 'no_show' ? null
      : status === 'completed' ? completedTherapyTotal(parts) : combinedTherapyTotal(parts),
  };
}
