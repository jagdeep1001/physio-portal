import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { allocatePatientCredit, patientDue, withLegacyPayments } = await server.ssrLoadModule('/src/lib/payments.ts');

test('cancelling a legacy-paid session does not move its implicit payment to other dues', () => {
  const session = { patientId: 'p', status: 'completed', amountCollected: 500, scheduledAt: '2026-01-01T10:00' };
  const sessions = [{ ...session, id: 'legacy' }, { ...session, id: 'due', paymentTracked: true }];
  const payments = withLegacyPayments(sessions, []);
  const next = [{ ...sessions[0], status: 'cancelled', amountCollected: null }, sessions[1]];
  assert.equal(patientDue('p', next, allocatePatientCredit('p', next, payments)), 500);
});
