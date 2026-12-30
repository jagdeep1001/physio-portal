import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false } });
after(() => server.close());
const [{ initialData }, { createPortalStore }, { useClinicActions }, { useStaffActions }, { useAttendanceActions }, { useReminderActions }] = await Promise.all([
  server.ssrLoadModule('/src/data/mockData.ts'),
  server.ssrLoadModule('/src/data/persistence/localStore.ts'),
  server.ssrLoadModule('/src/features/clinics/useClinicActions.ts'),
  server.ssrLoadModule('/src/features/staff/useStaffActions.ts'),
  server.ssrLoadModule('/src/features/staff/useAttendanceActions.ts'),
  server.ssrLoadModule('/src/features/reminders/useReminderActions.ts'),
]);

function context() {
  let saved = JSON.stringify(initialData);
  const store = createPortalStore({ getItem: () => saved, setItem: (_key, value) => { saved = value; } });
  const errors = [];
  return {
    store, errors, repository: null,
    currentUser: initialData.profiles.find((profile) => profile.role === 'admin'),
    persist: store.persist,
    refreshRemoteData: async () => { throw new Error('Local actions must not refresh remote data'); },
    setSystemNotice: () => {},
    reportRemoteError: (error) => { errors.push(error); return String(error); },
    read: () => JSON.parse(saved),
  };
}

test('clinic actions create, update and toggle the shared persisted snapshot', async () => {
  const ctx = context();
  const draft = { name: 'Synthetic clinic', address: 'Test address', phone: '1111111111' };
  await useClinicActions({ ...ctx, data: ctx.store.getSnapshot() }).saveClinic(draft, null);
  const created = ctx.read().clinics.find((clinic) => clinic.name === draft.name);
  assert.equal(created.active, true);
  await useClinicActions({ ...ctx, data: ctx.store.getSnapshot() }).saveClinic({ ...draft, name: 'Updated clinic' }, created.id);
  await useClinicActions({ ...ctx, data: ctx.store.getSnapshot() }).toggleClinic(created.id);
  assert.equal(ctx.read().clinics.find((clinic) => clinic.id === created.id).name, 'Updated clinic');
  assert.equal(ctx.read().clinics.find((clinic) => clinic.id === created.id).active, false);
  assert.deepEqual(ctx.errors, []);
});

test('staff creation and approval retain normalization without persisting form passwords', async () => {
  const ctx = context();
  const actions = useStaffActions(ctx);
  await actions.addProfile({
    name: 'synthetic therapist', email: 'therapist@example.test', phone: '2222222222',
    role: 'staff', clinicId: initialData.clinics[0].id, title: 'Therapist', status: 'pending', password: 'test-only',
  });
  const created = ctx.read().profiles.find((profile) => profile.email === 'therapist@example.test');
  assert.equal(created.name, 'Synthetic Therapist');
  assert.equal(Object.hasOwn(created, 'password'), false);
  assert.equal(created.status, 'pending');
  await actions.updateProfile({ ...created, status: 'active' });
  const approved = ctx.read().profiles.find((profile) => profile.id === created.id);
  assert.equal(approved.status, 'active');
  assert.deepEqual(ctx.errors, []);
});

test('attendance replaces only the selected staff/date/slot and can clear absence', async () => {
  const ctx = context();
  const staff = initialData.profiles.find((profile) => profile.role === 'staff');
  const actions = useAttendanceActions(ctx);
  await actions.setStaffAttendance(staff, '2027-02-01', 'morning', true, 'First');
  await actions.setStaffAttendance(staff, '2027-02-01', 'evening', true, 'Evening');
  await actions.setStaffAttendance(staff, '2027-02-01', 'morning', true, 'Updated');
  let records = ctx.read().staffAttendance.filter((record) => record.staffId === staff.id && record.date === '2027-02-01');
  assert.equal(records.length, 2);
  assert.equal(records.find((record) => record.slot === 'morning').notes, 'Updated');
  assert.equal(records[0].updatedBy, ctx.currentUser.id);
  await actions.setStaffAttendance(staff, '2027-02-01', 'morning', false, '');
  records = ctx.read().staffAttendance.filter((record) => record.staffId === staff.id && record.date === '2027-02-01');
  assert.deepEqual(records.map((record) => record.slot), ['evening']);
});

test('reminder overrides can be replaced and reset without changing persisted global settings', async () => {
  const ctx = context();
  const clinicId = initialData.clinics[0].id;
  const actions = useReminderActions(ctx);
  const global = { clinicId: null, enabled: false, leadHours: 12, includeLocation: true };
  await actions.saveReminderSettings(global);
  await actions.saveReminderSettings({ ...global, clinicId, enabled: true });
  await actions.saveReminderSettings({ ...global, clinicId, enabled: true, leadHours: 6 });
  const overrides = ctx.read().reminderSettings.filter((settings) => settings.clinicId === clinicId);
  assert.equal(overrides.length, 1);
  assert.equal(overrides[0].enabled, true);
  assert.equal(overrides[0].leadHours, 6);
  await actions.resetClinicReminderOverride(clinicId);
  assert.equal(ctx.read().reminderSettings.some((settings) => settings.clinicId === clinicId), false);
  assert.deepEqual(ctx.read().reminderSettings.filter((settings) => settings.clinicId === null), [global]);
});

test('attendance remote failure is reported and rejected without publishing local data', async () => {
  const ctx = context();
  const before = ctx.store.getSnapshot();
  const error = new Error('Attendance rejected');
  const actions = useAttendanceActions({ ...ctx, repository: { save: async () => { throw error; } } });
  await assert.rejects(actions.setStaffAttendance(
    initialData.profiles.find((profile) => profile.role === 'staff'), '2027-02-01', 'morning', true, '',
  ), /Attendance rejected/);
  assert.deepEqual(ctx.errors, [error]);
  assert.equal(ctx.store.getSnapshot(), before);
});
