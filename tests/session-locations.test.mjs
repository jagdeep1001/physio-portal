import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, envFile: false,
  server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent',
});
after(() => server.close());
const { applySessionLocations, sessionLocationFields, sessionLocationValue } =
  await server.ssrLoadModule('/src/lib/sessionLocations.ts');
const { mapTherapySession, toTherapySessionRow } = await server.ssrLoadModule('/src/lib/supabase.ts');
const { combinedSessionUpdates } = await server.ssrLoadModule('/src/lib/combinedSessions.ts');

const clinics = [
  { id: 'a', name: 'Clinic A', active: true },
  { id: 'b', name: 'Clinic B', active: true },
  { id: 'inactive', name: 'Closed clinic', active: false },
];
const session = {
  patientId: 'patient', clinicId: 'a', sessionType: 'clinic',
  scheduledAt: '2027-01-01T09:00', therapyType: 'TENS', therapyLevel: 'basic',
  assignedStaffId: 'therapist', status: 'scheduled', completedAt: null,
  notes: 'Keep notes', treatmentNotes: '', amountCollected: 400,
};

test('one recurring schedule can use two clinics and home without changing the patient association', () => {
  const drafts = [session, { ...session, scheduledAt: '2027-01-02T09:00' }, { ...session, scheduledAt: '2027-01-03T09:00' }];
  const result = applySessionLocations(drafts, 'a', {
    '2027-01-02T09:00': 'b', '2027-01-03T09:00': 'home',
    '2027-02-01T09:00': 'unavailable',
  }, clinics, 'a');
  assert.deepEqual(result.map((item) => [item.sessionType, item.clinicId]), [
    ['clinic', 'a'], ['clinic', 'b'], ['home', 'a'],
  ]);
  result.forEach((item, index) => {
    assert.deepEqual({ ...item, clinicId: 'a', sessionType: 'clinic' }, drafts[index]);
  });
  assert.equal(drafts[1].clinicId, 'a');
});

test('different-time sessions on the same day have independent locations', () => {
  const drafts = [session, { ...session, scheduledAt: '2027-01-01T11:00' }];
  const result = applySessionLocations(drafts, 'b', { '2027-01-01T11:00': 'home' }, clinics, null);
  assert.deepEqual(result.map((item) => [item.sessionType, item.clinicId]), [['clinic', 'b'], ['home', null]]);
});

test('combined therapies share one location and retain fees, status and treatment details', () => {
  const combined = { ...session, status: 'completed', completedAt: '2027-01-01T10:00',
    amountCollected: 1000, treatmentNotes: 'Unchanged', paymentTracked: true,
    combinedTherapies: [
      { problem: 'Knee', therapyType: 'TENS', fee: 400, completed: true },
      { problem: 'Shoulder', therapyType: 'US', fee: 600, completed: true },
    ],
  };
  const [moved] = applySessionLocations([combined], 'home', {}, clinics, 'a');
  assert.deepEqual(moved, { ...combined, sessionType: 'home' });
});

test('clinic/home location edits round-trip through persistence without changing other session fields', () => {
  let edited = { ...session, id: 'session' };
  for (const location of ['b', 'home', 'a']) {
    edited = { ...edited, ...sessionLocationFields(location, clinics, edited.clinicId, edited.clinicId) };
    const row = toTherapySessionRow(edited);
    assert.equal(row.clinic_id, edited.clinicId);
    assert.equal(row.session_type, edited.sessionType);
    const reloaded = mapTherapySession({ ...row, id: edited.id });
    assert.equal(sessionLocationValue(reloaded), location);
    assert.equal(reloaded.amountCollected, session.amountCollected);
    assert.equal(reloaded.scheduledAt, session.scheduledAt);
    assert.equal(reloaded.notes, session.notes);
  }
});

test('only available active clinics can be selected; existing inactive locations can be preserved', () => {
  for (const value of ['', 'unknown', 'inactive']) {
    assert.throws(() => sessionLocationFields(value, clinics, 'a'), /Select an active clinic/);
  }
  assert.deepEqual(sessionLocationFields('inactive', clinics, 'a', 'inactive'), { sessionType: 'clinic', clinicId: 'inactive' });
  assert.deepEqual(sessionLocationFields('home', [], null), { sessionType: 'home', clinicId: null });
  assert.throws(() => applySessionLocations([session], 'unknown', {}, clinics, 'a'), /Select an active clinic/);
});

test('home visit times keep existing slot restrictions while clinic times remain unchanged', () => {
  for (const time of ['08:30', '09:15', '22:30']) {
    const draft = { ...session, scheduledAt: `2027-01-01T${time}` };
    assert.throws(() => applySessionLocations([draft], 'home', {}, clinics, 'a'), /30-minute time slot/);
    assert.equal(applySessionLocations([draft], 'a', {}, clinics, 'a')[0].scheduledAt, draft.scheduledAt);
  }
  for (const time of ['09:00', '09:30', '22:00']) {
    const draft = { ...session, scheduledAt: `2027-01-01T${time}` };
    assert.equal(applySessionLocations([draft], 'home', {}, clinics, null)[0].sessionType, 'home');
  }
});

test('location-only combined edits do not add billing or therapy updates', () => {
  const combined = { ...session, combinedTherapies: [
    { problem: 'Knee', therapyType: 'TENS', fee: 400 },
    { problem: 'Shoulder', therapyType: 'US', fee: 600 },
  ] };
  for (const location of ['b', 'home']) {
    const updates = sessionLocationFields(location, clinics, combined.clinicId);
    assert.deepEqual(combinedSessionUpdates(combined, updates), updates);
  }
});
