import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, envFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
});
after(() => server.close());
const { initialData } = await server.ssrLoadModule('/src/data/mockData.ts');
const { createPortalStore } = await server.ssrLoadModule('/src/data/persistence/localStore.ts');
const { useSessionActions } = await server.ssrLoadModule('/src/features/sessions/useSessionActions.ts');
const { usePaymentActions } = await server.ssrLoadModule('/src/features/sessions/usePaymentActions.ts');
const { createRemotePortal } = await server.ssrLoadModule('/src/data/persistence/remotePortal.ts');

function storage(seed) {
  let value = seed ? JSON.stringify(seed) : null;
  return { getItem: () => value, setItem: (_key, next) => { value = next; } };
}

test('local snapshots preserve legacy migration, age months and sequential latest-state commits', () => {
  const seed = structuredClone(initialData);
  seed.patients[0].ageMonths = '6';
  delete seed.therapySessions[0].sessionType;
  delete seed.therapySessions[0].therapyLevel;
  delete seed.therapySessions[0].treatmentNotes;
  seed.visits = [{ id: 'legacy' }];
  const disk = storage(seed);
  const store = createPortalStore(disk);
  assert.equal(store.getSnapshot().patients[0].ageMonths, '6');
  assert.equal(store.getSnapshot().therapySessions[0].sessionType, 'clinic');
  assert.equal(store.getSnapshot().therapySessions[0].therapyLevel, 'basic');
  assert.equal(store.getSnapshot().therapySessions[0].treatmentNotes, '');
  assert.equal('visits' in store.getSnapshot(), false);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => notifications++);
  store.persist((data) => ({ ...data, expenses: [...data.expenses, { id: 'first' }] }));
  store.persist((data) => ({ ...data, expenses: [...data.expenses, { id: 'second' }] }));
  assert.deepEqual(store.getSnapshot().expenses.slice(-2).map((expense) => expense.id), ['first', 'second']);
  assert.equal(notifications, 2);
  assert.deepEqual(createPortalStore(disk).getSnapshot().expenses, store.getSnapshot().expenses);
  unsubscribe();
  store.setData((data) => ({ ...data }));
  assert.equal(notifications, 2);
});

test('a failed local write does not publish an unpersisted snapshot', () => {
  const store = createPortalStore({ getItem: () => null, setItem: () => { throw new Error('Storage full'); } });
  const before = store.getSnapshot();
  assert.throws(() => store.persist((data) => ({ ...data, patients: [] })), /Storage full/);
  assert.equal(store.getSnapshot(), before);
});

function sessionFixture() {
  const data = structuredClone(initialData);
  const session = { ...data.therapySessions[0], id: 'complete-test', status: 'scheduled', amountCollected: 500, paymentTracked: true };
  data.therapySessions = [session];
  data.payments = [];
  return { data, session };
}

function actions({ sessionError, paymentError, refreshError } = {}) {
  const { data, session } = sessionFixture();
  const calls = [];
  const notices = [];
  const repository = {
    complete: async () => { calls.push('session'); return { data: sessionError ? [] : [{ id: session.id }], error: sessionError }; },
    insert: async () => { calls.push('session'); return { error: sessionError }; },
  };
  const context = {
    repository, data,
    persist: () => assert.fail('Remote writes must not fall back to local persistence'),
    savePatientPayments: async () => { calls.push('payment'); if (paymentError) throw paymentError; },
    refreshRemoteData: async () => { calls.push('refresh'); if (refreshError) throw refreshError; return data; },
    setSystemNotice: (message) => notices.push(message),
    reportRemoteError: (error) => { notices.push(error.message); return error.message; },
  };
  return { ...useSessionActions(context), calls, notices, session };
}

test('a rejected session write stops payment and refresh and reports failure', async () => {
  const action = actions({ sessionError: new Error('write denied') });
  const result = await action.completeSession(action.session.id, { status: 'completed' }, { mode: 'full' });
  assert.equal(result.saved, false);
  assert.match(result.message, /write denied/);
  assert.deepEqual(action.calls, ['session']);
});

test('payment failure after completion retains committed success with an explicit warning', async () => {
  const action = actions({ paymentError: new Error('payment denied') });
  assert.deepEqual(await action.completeSession(action.session.id, { status: 'completed' }, { mode: 'full' }), { saved: true });
  assert.deepEqual(action.calls, ['session', 'payment', 'refresh']);
  assert.match(action.notices.at(-1), /Session was marked complete, but payment saving failed: payment denied/);
});

test('refresh failure after confirmed writes does not repeat the payment or claim an unsaved session', async () => {
  const action = actions({ refreshError: new Error('offline') });
  assert.deepEqual(await action.completeSession(action.session.id, { status: 'completed' }, { mode: 'full' }), { saved: true });
  assert.deepEqual(action.calls, ['session', 'payment', 'refresh']);
  assert.match(action.notices.at(-1), /Refresh failed: offline/);
  const scheduling = actions({ refreshError: new Error('offline') });
  assert.equal(await scheduling.addSessions([scheduling.session]), true);
  assert.match(scheduling.notices.at(-1), /Visits were saved, but refreshing failed/);
});

test('local payment operations use the current snapshot and retain credit after reload', async () => {
  const { data, session } = sessionFixture();
  const disk = storage(data);
  const store = createPortalStore(disk);
  const payments = usePaymentActions({
    repository: null, data: store.getSnapshot(), persist: store.persist,
    refreshRemoteData: async () => assert.fail('Local mode must not refresh remotely'),
    setSystemNotice: () => {}, reportRemoteError: (error) => assert.fail(error.message),
  });
  const input = { patientId: session.patientId, clinicId: session.clinicId, paidAt: '2027-01-02T10:00', method: 'Cash', notes: '' };
  await payments.recordPayment({ ...input, amount: 100 });
  await payments.recordPayment({ ...input, amount: 200 });
  assert.deepEqual(store.getSnapshot().payments.map((payment) => payment.amount), [100, 200]);
  assert.deepEqual(createPortalStore(disk).getSnapshot().payments, store.getSnapshot().payments);
});

test('remote session adapter preserves table, identifier, verification select and bulk deletion', async () => {
  const calls = [];
  const chain = {
    update: (...args) => { calls.push(['update', ...args]); return chain; },
    eq: (...args) => { calls.push(['eq', ...args]); return chain; },
    select: (...args) => { calls.push(['select', ...args]); return chain; },
    delete: () => { calls.push(['delete']); return chain; },
    in: (...args) => { calls.push(['in', ...args]); return chain; },
  };
  const remote = createRemotePortal({ from: (table) => { calls.push(['from', table]); return chain; } });
  const row = { status: 'completed' };
  remote.sessions.complete(row, 'session-1');
  remote.sessions.removeMany(['session-1', 'session-2']);
  assert.deepEqual(calls, [
    ['from', 'therapy_sessions'], ['update', row], ['eq', 'id', 'session-1'], ['select', 'id'],
    ['from', 'therapy_sessions'], ['delete'], ['in', 'id', ['session-1', 'session-2']],
  ]);
});
