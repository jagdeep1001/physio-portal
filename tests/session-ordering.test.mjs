import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { latestSessionAddedByPatient, comparePatientsByLatestSession, compareSessionsByLatestAdded } = await server.ssrLoadModule('/src/lib/sessionOrdering.ts');
const { mapTherapySession, toTherapySessionRow } = await server.ssrLoadModule('/src/lib/supabase.ts');

test('orders by latest added time, falling back only for historical sessions', () => {
  const sessions = [
    { patientId: 'a', createdAt: '2026-01-03T00:00:00Z', scheduledAt: '2027-01-01T10:00' },
    { patientId: 'b', createdAt: '2026-01-04T00:00:00Z', scheduledAt: '2025-01-01T10:00' },
    { patientId: 'c', scheduledAt: '2026-01-02T10:00' },
    { patientId: 'a', createdAt: 'bad-date', scheduledAt: '2026-01-01T10:00' },
    { patientId: 'd', scheduledAt: 'invalid' },
  ];
  const latest = latestSessionAddedByPatient(sessions);
  const patients = ['d', 'a', 'c', 'b'].map((patientId) => ({ patientId, name: patientId }));
  assert.deepEqual(patients.sort((a, b) => comparePatientsByLatestSession(a, b, latest)).map((p) => p.patientId), ['b', 'a', 'c', 'd']);
  const ties = [{ patientId: 'z', name: 'Zulu' }, { patientId: 'e', name: 'Echo' }];
  assert.deepEqual(ties.sort((a, b) => comparePatientsByLatestSession(a, b, latest)).map((p) => p.patientId), ['e', 'z']);
});

test('lists latest added sessions first, keeping batches in schedule order', () => {
  const sessions = [
    { id: 'old', createdAt: '2026-01-01T00:00:00Z', scheduledAt: '2027-05-01T10:00' },
    { id: 'batch2', createdAt: '2026-02-01T00:00:00Z', scheduledAt: '2026-03-02T10:00' },
    { id: 'batch1', createdAt: '2026-02-01T00:00:00Z', scheduledAt: '2026-03-01T10:00' },
    { id: 'legacy', scheduledAt: '2028-06-01T10:00' },
  ];
  assert.deepEqual(sessions.sort(compareSessionsByLatestAdded).map((s) => s.id), ['batch1', 'batch2', 'old', 'legacy']);
});

test('maps database creation timestamp without sending it on inserts', () => {
  const row = {
    id: 'id', patient_id: 'p', clinic_id: null, scheduled_at: '2026-01-01T10:00:00',
    therapy_type: 'US', session_type: 'home', therapy_level: 'basic', assigned_staff_id: null,
    status: 'scheduled', completed_at: null, notes: '', treatment_notes: '', amount_collected: null,
    created_at: '2026-03-01T10:00:00Z',
  };
  const session = mapTherapySession(row);
  assert.equal(session.createdAt, row.created_at);
  assert.equal('created_at' in toTherapySessionRow(session), false);
  assert.equal(mapTherapySession({ ...row, created_at: null }).createdAt, undefined);
});

test('missed status filter groups cancelled and no-show sessions', async () => {
  const { matchesSessionStatus } = await server.ssrLoadModule('/src/lib/sessionFilters.ts');
  const statuses = ['scheduled', 'completed', 'cancelled', 'no_show'];
  assert.deepEqual(statuses.filter((s) => matchesSessionStatus(s, 'missed')), ['cancelled', 'no_show']);
  assert.deepEqual(statuses.filter((s) => matchesSessionStatus(s, 'all')), statuses);
  for (const status of statuses) assert.deepEqual(statuses.filter((s) => matchesSessionStatus(s, status)), [status]);
});
