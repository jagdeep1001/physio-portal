import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { parseCombinedTherapies, combinedTherapyTotal, combinedTherapyType, completedTherapyTotal, combinedSessionUpdates } =
  await server.ssrLoadModule('/src/lib/combinedSessions.ts');
const { allocatePatientCredit, completionPayment, settleSessionPayments, paidForSession, patientDue, withLegacyPayments } = await server.ssrLoadModule('/src/lib/payments.ts');
const { sessionToLineItem, renderInvoiceHtml } = await server.ssrLoadModule('/src/lib/invoice.ts');
const { mapPayment, toPaymentRow, mapTherapySession, toTherapySessionRow } = await server.ssrLoadModule('/src/lib/supabase.ts');

const parts = [
  { problem: 'Knee', therapyType: 'US|TENS', fee: 400 },
  { problem: 'Shoulder', therapyType: 'TENS|Rehab', fee: 600 },
];
const session = {
  id: 'combined-1', patientId: 'patient-1', clinicId: null,
  scheduledAt: '2026-12-17T09:00', sessionType: 'home', assignedStaffId: '',
  therapyType: 'US|TENS|Rehab', therapyLevel: 'rehab', status: 'scheduled',
  completedAt: null, amountCollected: 1000, notes: '', treatmentNotes: '',
  combinedTherapies: parts,
};

test('validates two distinct problems, therapies and whole-rupee fees', () => {
  assert.deepEqual(parseCombinedTherapies(parts), parts);
  assert.equal(combinedTherapyTotal(parts), 1000);
  assert.equal(combinedTherapyType(parts), 'US|TENS|Rehab');
  for (const invalid of [
    [parts[0]],
    [parts[0], { ...parts[1], problem: ' knee ' }],
    [parts[0], { ...parts[1], therapyType: '|' }],
    [parts[0], { ...parts[1], fee: -1 }],
    [parts[0], { ...parts[1], fee: 1.5 }],
    [parts[0], { ...parts[1], fee: NaN }],
    [parts[0], { ...parts[1], fee: 99999999 }],
  ]) assert.throws(() => parseCombinedTherapies(invalid));
  assert.equal(parseCombinedTherapies([parts[0], { ...parts[1], fee: 0 }])[1].fee, 0);
});

test('preserves fixed fees and restores the total across status changes', () => {
  const cancelled = { ...session, ...combinedSessionUpdates(session, { status: 'cancelled', amountCollected: 77 }) };
  assert.equal(cancelled.amountCollected, null);
  assert.deepEqual(cancelled.combinedTherapies, parts);
  const rescheduled = { ...cancelled, ...combinedSessionUpdates(cancelled, { status: 'scheduled' }) };
  assert.equal(rescheduled.amountCollected, 1000);
  assert.equal(combinedSessionUpdates(cancelled, { status: 'completed' }).amountCollected, 1000);
  assert.equal(combinedSessionUpdates(session, { status: 'no_show' }).amountCollected, null);
  assert.throws(() => combinedSessionUpdates(session, {
    combinedTherapies: [{ ...parts[0], fee: 1 }, parts[1]],
  }), /cannot be changed/);
  const updatedParts = [{ ...parts[0], problem: 'Hip', therapyType: 'IFT' }, parts[1]];
  const edit = combinedSessionUpdates(session, { combinedTherapies: updatedParts });
  assert.equal(edit.therapyType, 'IFT|TENS|Rehab');
  assert.equal(edit.amountCollected, 1000);
  const ordinary = { ...session, combinedTherapies: undefined };
  assert.deepEqual(combinedSessionUpdates(ordinary, { amountCollected: 20 }), { amountCollected: 20 });
});

test('persists completed selections and bills only selected therapies', () => {
  const selection = [{ ...parts[0], completed: true }, { ...parts[1], completed: false }];
  const updates = combinedSessionUpdates(session, { status: 'completed', combinedTherapies: selection });
  assert.equal(updates.amountCollected, 400);
  assert.equal(completedTherapyTotal(selection), 400);
  const completed = { ...session, ...updates };
  const row = toTherapySessionRow(completed);
  const reloaded = mapTherapySession({ ...row, id: completed.id });
  assert.deepEqual(reloaded.combinedTherapies, selection);
  const line = sessionToLineItem(reloaded, [], []);
  assert.equal(line.amount, 400);
  assert.match(line.description, /Shoulder: .*not completed/);
  assert.equal(combinedSessionUpdates(reloaded, { notes: 'updated' }).amountCollected, 400);
  assert.equal(combinedSessionUpdates(reloaded, { status: 'cancelled' }).amountCollected, null);
  const rescheduled = combinedSessionUpdates(reloaded, { status: 'scheduled' });
  assert.equal(rescheduled.amountCollected, 1000);
  assert.deepEqual(rescheduled.combinedTherapies, parts);
  assert.throws(() => combinedSessionUpdates(session, {
    status: 'completed', combinedTherapies: selection.map((part) => ({ ...part, completed: false })),
  }), /at least one/);
  assert.throws(() => parseCombinedTherapies([{ ...parts[0], completed: 'yes' }, parts[1]]));
});

test('round-trips optional breakdown and leaves legacy rows unchanged', () => {
  const row = toTherapySessionRow(session);
  assert.deepEqual(row.combined_therapies, parts);
  assert.deepEqual(mapTherapySession({ ...row, id: session.id }).combinedTherapies, parts);
  const legacyRow = toTherapySessionRow({ ...session, combinedTherapies: undefined });
  assert.equal('combined_therapies' in legacyRow, false);
  assert.equal(mapTherapySession({ ...legacyRow, id: 'legacy' }).combinedTherapies, undefined);
  assert.throws(() => mapTherapySession({ ...row, id: session.id, combined_therapies: [] }));
});

test('allocates existing credit once without inventing legacy payments', () => {
  const completed = { ...session, ...combinedSessionUpdates(session, { status: 'completed' }) };
  assert.deepEqual(withLegacyPayments([completed], []), []);
  const advance = {
    id: 'payment-1', patientId: 'patient-1', clinicId: null,
    paidAt: '2026-12-17T09:00:00Z', createdAt: '2026-12-17T09:00:00Z',
    amount: 700, method: 'Cash', notes: '', allocations: [],
  };
  const allocated = allocatePatientCredit('patient-1', [completed], [advance]);
  assert.deepEqual(allocated[0].allocations, [{ sessionId: session.id, amount: 700 }]);
  assert.equal(patientDue('patient-1', [completed], allocated), 300);
  assert.equal(withLegacyPayments([completed], allocated).length, 1);
  const cancelled = { ...completed, ...combinedSessionUpdates(completed, { status: 'cancelled' }) };
  const released = allocatePatientCredit('patient-1', [cancelled], allocated);
  assert.deepEqual(released[0].allocations, []);
  assert.equal(patientDue('patient-1', [cancelled], released), 0);
  const restored = { ...cancelled, ...combinedSessionUpdates(cancelled, { status: 'completed' }) };
  assert.deepEqual(allocatePatientCredit('patient-1', [restored], released)[0].allocations,
    [{ sessionId: session.id, amount: 700 }]);
});

test('invoice includes both problems and fees without duplicating the charge', () => {
  const completed = { ...session, status: 'completed' };
  const line = sessionToLineItem(completed, [], []);
  assert.equal(line.amount, 1000);
  assert.match(line.description, /Knee: US \| TENS/);
  assert.match(line.description, /Shoulder: TENS \| Rehab/);
  assert.match(line.description, /400/);
  assert.match(line.description, /600/);
  const html = renderInvoiceHtml({
    invoiceNumber: 'test', issuedAt: '2026-12-17', clinic: null,
    patient: { name: 'Test', phone: '', address: '' }, lineItems: [line],
    subtotal: 1000, paidTotal: 0, balanceDue: 1000, credit: 0,
  });
  assert.match(html, /Knee:/);
  assert.match(html, /Shoulder:/);
});

test('supports many therapies without truncating entries or allowing fee and count changes', () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ problem: `Problem ${i}`, therapyType: i % 2 ? 'TENS' : 'US', fee: i }));
  assert.deepEqual(parseCombinedTherapies(many), many);
  assert.equal(combinedTherapyTotal(many), 4950);
  assert.equal(combinedTherapyType(many), 'US|TENS');
  const original = { ...session, combinedTherapies: many, amountCollected: 4950 };
  const changed = many.map((part, i) => i === 99 ? { ...part, problem: 'Changed', therapyType: 'Rehab' } : part);
  const updates = combinedSessionUpdates(original, { combinedTherapies: changed });
  assert.equal(updates.combinedTherapies.length, 100);
  assert.equal(updates.combinedTherapies[99].problem, 'Changed');
  assert.equal(updates.amountCollected, 4950);
  assert.equal(updates.therapyLevel, 'rehab');
  assert.throws(() => combinedSessionUpdates(original, { combinedTherapies: changed.slice(0, -1) }), /cannot be changed/);
  assert.throws(() => combinedSessionUpdates(original, { combinedTherapies: [...changed, { problem: 'Extra', therapyType: 'US', fee: 0 }] }), /cannot be changed/);
  assert.throws(() => parseCombinedTherapies([...many, { problem: ' problem   99 ', therapyType: 'US', fee: 1 }]), /different condition/);
});

test('round-trips an individual problem and does not invent a payment on completion', () => {
  const individual = { ...session, combinedTherapies: undefined, problem: 'Knee pain', status: 'completed', amountCollected: 500 };
  const row = toTherapySessionRow(individual);
  assert.equal(row.problem, 'Knee pain');
  assert.equal(mapTherapySession({ ...row, id: individual.id }).problem, 'Knee pain');
  assert.deepEqual(withLegacyPayments([individual], []), []);
  assert.equal(patientDue(individual.patientId, [individual], []), 500);
  assert.match(sessionToLineItem(individual, [], []).description, /Knee pain/);
  const old = { ...individual, problem: undefined };
  assert.equal('problem' in toTherapySessionRow(old), false);
  assert.equal(withLegacyPayments([old], []).length, 1);
});

test('tracked ordinary completions remain due without payment and preserve legacy sessions', () => {
  const completed = { ...session, combinedTherapies: undefined, status: 'completed', amountCollected: 500, paymentTracked: true };
  const row = toTherapySessionRow(completed);
  assert.equal(row.payment_tracked, true);
  const reloaded = mapTherapySession({ ...row, id: completed.id });
  assert.equal(reloaded.paymentTracked, true);
  assert.deepEqual(withLegacyPayments([reloaded], []), []);
  assert.equal(patientDue(completed.patientId, [reloaded], []), 500);
  const advance = {
    id: 'advance', patientId: completed.patientId, clinicId: null,
    paidAt: '2026-12-17T09:00:00Z', createdAt: '2026-12-17T09:00:00Z',
    amount: 200, method: 'Cash', notes: '', allocations: [],
  };
  const allocated = allocatePatientCredit(completed.patientId, [reloaded], [advance]);
  assert.equal(patientDue(completed.patientId, [reloaded], withLegacyPayments([reloaded], allocated)), 300);
  assert.equal(withLegacyPayments([{ ...reloaded, paymentTracked: false }], []).length, 1);
});

test('completion payment is optional: blank means full, an amount is partial, off records nothing', () => {
  assert.deepEqual(completionPayment(true, '', 1000), { mode: 'full' });
  assert.deepEqual(completionPayment(true, '', null), { mode: 'full' });
  assert.deepEqual(completionPayment(true, '400', 1000), { mode: 'amount', amount: 400 });
  assert.deepEqual(completionPayment(true, '0', 1000), { mode: 'none' });
  assert.deepEqual(completionPayment(false, '400', 1000), { mode: 'none' });
  assert.throws(() => completionPayment(true, '400', null), /session fee/);
  assert.throws(() => completionPayment(true, '1001', 1000), /between/);
  assert.throws(() => completionPayment(true, '-1', 1000), /between/);
});

test('settling counts the session fee as received after existing credit, per session', () => {
  const mk = (id, day, fee, extra = {}) => ({ ...session, combinedTherapies: undefined, id, scheduledAt: `2026-12-${day}T09:00`, status: 'completed', amountCollected: fee, paymentTracked: true, ...extra });
  const a = mk('a', '10', 500);
  const b = mk('b', '11', 700, { problem: 'Knee' });
  let n = 0;
  const makeId = () => `pay-${++n}`;
  const settled = settleSessionPayments(['a', 'b'], [a, b], [], makeId, '2026-12-17T10:00:00Z');
  assert.equal(paidForSession('a', settled), 500);
  assert.equal(paidForSession('b', settled), 700);
  assert.equal(patientDue(session.patientId, [a, b], settled), 0);
  assert.equal(settled.length, 2);
  assert.ok(settled.every((p) => p.notes === 'Payment received at completion'));
  // credit already held is used first, so no duplicate payment is created
  const credit = { id: 'credit', patientId: session.patientId, clinicId: null, paidAt: '2026-12-01T09:00:00Z', createdAt: '2026-12-01T09:00:00Z', amount: 600, method: 'Cash', notes: '', allocations: [] };
  const withCredit = settleSessionPayments(['a', 'b'], [a, b], [credit], makeId, '2026-12-17T10:00:00Z');
  assert.equal(patientDue(session.patientId, [a, b], withCredit), 0);
  assert.equal(withCredit.reduce((sum, p) => sum + p.amount, 0), 1200);
  // other completed sessions with a balance are not paid by settling
  const old = mk('old', '01', 300);
  const onlyNew = settleSessionPayments(['a'], [old, a], [], makeId, '2026-12-17T10:00:00Z');
  assert.equal(paidForSession('a', onlyNew), 500);
  assert.equal(paidForSession('old', onlyNew), 0);
  // zero-fee and not-completed sessions are skipped
  const zero = mk('zero', '12', 0);
  const scheduled = mk('sched', '13', 400, { status: 'scheduled' });
  assert.deepEqual(settleSessionPayments(['zero', 'sched'], [zero, scheduled], [], makeId), []);
});

test('payment received at completion stays with that session before older balances', () => {
  const older = { ...session, id: 'old', scheduledAt: '2026-01-01T09:00', status: 'completed', amountCollected: 500 };
  const current = { ...session, id: 'current', scheduledAt: '2026-12-17T09:00', status: 'completed', amountCollected: 1000 };
  const payment = {
    id: 'new-payment', patientId: session.patientId, clinicId: null,
    paidAt: '2026-12-17T09:00:00Z', createdAt: '2026-12-17T09:00:00Z',
    amount: 400, method: 'Cash', notes: '',
    allocations: [{ sessionId: current.id, amount: 0, priority: true }],
  };
  const allocated = allocatePatientCredit(session.patientId, [older, current], [payment]);
  assert.equal(paidForSession(current.id, allocated), 400);
  assert.equal(paidForSession(older.id, allocated), 0);
  assert.equal(patientDue(session.patientId, [older, current], allocated), 1100);
  const saved = mapPayment({ ...toPaymentRow(allocated[0]), id: payment.id });
  assert.equal(saved.allocations[0].priority, true);
  assert.equal(paidForSession(current.id, allocatePatientCredit(session.patientId, [older, current], [saved])), 400);
  const cancelled = { ...current, status: 'cancelled', amountCollected: null };
  const released = allocatePatientCredit(session.patientId, [older, cancelled], allocated);
  assert.equal(paidForSession(older.id, released), 400);
  const restored = allocatePatientCredit(session.patientId, [older, current], released);
  assert.equal(paidForSession(current.id, restored), 400);
  assert.equal(paidForSession(older.id, restored), 0);
});

test('ad-hoc therapies added at completion extend the fee, persist, and are dropped when rescheduled', () => {
  const adhoc = { problem: 'Additional therapy 1', therapyType: 'IFT', fee: 250, completed: true, adhoc: true };
  const completedParts = [{ ...parts[0], completed: true }, { ...parts[1], completed: false }, adhoc];
  const updates = combinedSessionUpdates(session, { status: 'completed', combinedTherapies: completedParts });
  assert.equal(updates.amountCollected, 650);
  assert.equal(updates.therapyType, 'US|TENS|Rehab|IFT');
  const completed = { ...session, ...updates };
  const reloaded = mapTherapySession({ ...toTherapySessionRow(completed), id: completed.id });
  assert.deepEqual(reloaded.combinedTherapies, completedParts);
  assert.equal(sessionToLineItem(reloaded, [], []).amount, 650);
  assert.match(sessionToLineItem(reloaded, [], []).description, /Additional therapy 1: IFT/);
  assert.equal(combinedSessionUpdates(reloaded, { notes: 'x' }).amountCollected, 650);
  const rescheduled = combinedSessionUpdates(reloaded, { status: 'scheduled' });
  assert.deepEqual(rescheduled.combinedTherapies, parts);
  assert.equal(rescheduled.amountCollected, 1000);
  // scheduled fees stay fixed even when ad-hoc parts are present
  assert.throws(() => combinedSessionUpdates(session, { combinedTherapies: [{ ...parts[0], fee: 1 }, parts[1], adhoc] }), /cannot be changed/);
  assert.throws(() => combinedSessionUpdates(session, { combinedTherapies: [parts[0], adhoc] }), /cannot be changed/);
  assert.throws(() => parseCombinedTherapies([parts[0], { ...parts[1], adhoc: 'yes' }]));
});

test('invoice and payment totals include every combined entry exactly once', () => {
  const three = [...parts, { problem: 'Back', therapyType: 'IFT', fee: 200 }];
  const completed = { ...session, status: 'completed', combinedTherapies: three, amountCollected: 1200 };
  const payment = {
    id: 'p', patientId: session.patientId, clinicId: null, paidAt: '2026-12-17T09:00:00Z',
    createdAt: '2026-12-17T09:00:00Z', amount: 300, method: 'Cash', notes: '', allocations: [],
  };
  const allocated = allocatePatientCredit(session.patientId, [completed], [payment]);
  const line = sessionToLineItem(completed, [], allocated);
  assert.equal(line.amount, 1200);
  assert.equal(line.paid, 300);
  assert.equal(line.balance, 900);
  for (const problem of ['Knee', 'Shoulder', 'Back']) assert.match(line.description, new RegExp(problem));
});
