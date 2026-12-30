import type { Clinic, SessionStatus } from '../types';
import { formatSessionDateTime, parseAppDate } from './datetime';
import { SALUTATION_PATTERN } from './patientDuplicates';

export function formatDateTime(value: string) {
  return formatSessionDateTime(value);
}

export function formatDate(value: string) {
  if (!value) return '';
  const d = parseAppDate(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function patientAddedOn(createdAt: string | undefined) {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function nameInitial(name: string | undefined | null) {
  const cleaned = (name ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(SALUTATION_PATTERN, '')
    .trim();
  return (cleaned.match(/[A-Za-z0-9]/)?.[0] ?? '?').toUpperCase();
}

export function statusLabel(status: SessionStatus) {
  return status === 'no_show' ? 'No show' : status[0].toUpperCase() + status.slice(1);
}

export function formatCurrency(amount: number | null) {
  if (amount === null || amount === undefined) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    amount
  );
}

export function clinicName(clinics: Clinic[], clinicId: string | null | undefined) {
  if (!clinicId) return 'Home only';
  return clinics.find((c) => c.id === clinicId)?.name ?? 'Unknown clinic';
}
