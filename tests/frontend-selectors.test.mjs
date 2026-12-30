import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => server.close());
const { initialData } = await server.ssrLoadModule('/src/data/mockData.ts');
const { visibleClinics, scopePortalData, defaultClinic } = await server.ssrLoadModule('/src/app/scope.ts');
const { generateDates } = await server.ssrLoadModule('/src/features/scheduling/generateDates.ts');
const { buildScheduledSessions } = await server.ssrLoadModule('/src/features/scheduling/buildScheduledSessions.ts');
const { selectDashboard } = await server.ssrLoadModule('/src/features/dashboards/dashboardSelectors.ts');
const { monthCells } = await server.ssrLoadModule('/src/features/calendar/calendarSelectors.ts');

test('calendar grids preserve complete Sunday-first weeks and leap-day date keys', () => {
  const cells = monthCells(2028, 1);
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter((cell) => cell.date !== null).length, 29);
  assert.equal(cells.find((cell) => cell.date === 29).dateStr, '2028-02-29');
  assert.equal(cells.findIndex((cell) => cell.date === 1), new Date(2028, 1, 1).getDay());
});

test('clinic scope preserves admin/staff, null-clinic records and existing pass-through collections', () => {
  const data = structuredClone(initialData);
  const admin = data.profiles.find((profile) => profile.role === 'admin');
  const staff = data.profiles.find((profile) => profile.role === 'staff' && profile.clinicId);
  data.patients.push({ ...data.patients[0], id: 'home-only', clinicId: null });
  assert.deepEqual(visibleClinics(data, admin), data.clinics.map((clinic) => clinic.id));
  assert.deepEqual(visibleClinics(data, staff), [staff.clinicId]);
  const scoped = scopePortalData(data, staff);
  assert.ok(scoped.patients.some((patient) => patient.id === 'home-only'));
  assert.ok(scoped.patients.every((patient) => patient.clinicId === null || patient.clinicId === staff.clinicId));
  assert.ok(scoped.profiles.every((profile) => !profile.clinicId || profile.clinicId === staff.clinicId));
  for (const collection of ['payments', 'equipment', 'expenses', 'reminderSettings']) assert.equal(scoped[collection], data[collection]);
  assert.equal(defaultClinic(data, staff), staff.clinicId);
  assert.deepEqual(visibleClinics(data, null), []);
});

test('count/range recurrence preserves monthly clamping and the existing 60-date ceiling', () => {
  const count = { count: 3, freqValue: 1, freqUnit: 'months' };
  const range = { endDate: '2027-03-31', freqValue: 1, freqUnit: 'months' };
  const expected = ['2027-01-31T09:00', '2027-02-28T09:00', '2027-03-31T09:00'];
  assert.deepEqual(generateDates('count', '2027-01-31', '09:00', count, range), expected);
  assert.deepEqual(generateDates('range', '2027-01-31', '09:00', count, range), expected);
  assert.equal(generateDates('count', '2027-01-31', '09:00', { ...count, count: 100 }, range).length, 60);
  assert.deepEqual(generateDates('count', '202', '09:00', count, range), []);
});

test('scheduled drafts preserve per-therapy times and fixed combined fees', () => {
  const patient = initialData.patients[0];
  const input = {
    patientId: patient.id, selectedPatient: patient, sessionType: 'clinic', assignedStaffId: 'staff', notes: 'Keep',
    amountPerSession: '100', previewDates: ['2027-01-02T09:00:00'], therapyType: 'TENS',
    entries: [
      { id: 'first', problem: 'Knee', therapyType: 'TENS', fee: '400', time: '09:00' },
      { id: 'second', problem: 'Shoulder', therapyType: 'US', fee: '600', time: '11:00' },
    ],
  };
  const different = buildScheduledSessions({ ...input, scheduleMode: 'different' }).drafts;
  assert.deepEqual(different.map((session) => session.amountCollected), [400, 600]);
  assert.ok(different[1].scheduledAt.includes('11:00'));
  const parts = input.entries.map(({ problem, therapyType, fee }) => ({ problem, therapyType, fee: Number(fee) }));
  const combined = buildScheduledSessions({ ...input, scheduleMode: 'same', combinedTherapies: parts }).drafts;
  assert.equal(combined.length, 1);
  assert.equal(combined[0].amountCollected, 1000);
  assert.deepEqual(combined[0].combinedTherapies, parts);
});

test('dashboard revenue uses the payment ledger rather than completed session fees', () => {
  const data = structuredClone(initialData);
  const session = { ...data.therapySessions[0], status: 'completed', sessionType: 'clinic', amountCollected: 1000 };
  data.therapySessions = [session];
  data.payments = [{ id: 'received', patientId: session.patientId, clinicId: session.clinicId, amount: 300, paidAt: session.scheduledAt, allocations: [] }];
  const metrics = selectDashboard({ data, allData: data, clinicFilter: 'all', today: '2027-01-02' });
  assert.equal(metrics.actualRevenue, 300);
  assert.equal(metrics.completedSess, 1);
  assert.equal(metrics.completionRate, 100);
});
