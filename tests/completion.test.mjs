import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => server.close());
const { emptyCompletionForm, completionTotalFee, prepareCompletion, completionFormFromSession } =
  await server.ssrLoadModule('/src/features/sessions/completion/completion.ts');

test('ordinary completion preserves full/partial/no-payment choices and ad-hoc fees', () => {
  const form = { ...emptyCompletionForm(), therapyType: 'TENS', amountCollected: '400', extras: [{ id: 'extra', therapyType: 'US', fee: '100' }] };
  assert.equal(completionTotalFee(form), 500);
  const complete = prepareCompletion(form);
  assert.equal(complete.updates.status, 'completed');
  assert.equal(complete.updates.amountCollected, 500);
  assert.equal(complete.updates.therapyType, 'TENS|US');
  assert.deepEqual(complete.payment, { mode: 'full' });
  assert.deepEqual(prepareCompletion({ ...form, paymentReceived: '150' }).payment, { mode: 'amount', amount: 150 });
  assert.deepEqual(prepareCompletion({ ...form, receivePayment: false }).payment, { mode: 'none' });
});

test('completion rejects invalid extra therapies instead of constructing a successful update', () => {
  for (const extra of [{ therapyType: '', fee: '100' }, { therapyType: 'TENS', fee: '' }, { therapyType: 'TENS', fee: '-1' }]) {
    assert.throws(() => prepareCompletion({ ...emptyCompletionForm(), extras: [{ id: 'extra', ...extra }] }), /Select a therapy and enter a fee/);
  }
});

test('combined completion bills selected therapies and preserves fixed scheduled fees', () => {
  const parts = [
    { problem: 'Knee', therapyType: 'TENS', fee: 400, completed: true },
    { problem: 'Shoulder', therapyType: 'US', fee: 600, completed: false },
  ];
  const form = { ...emptyCompletionForm(), combinedTherapies: parts, extras: [{ id: 'extra', therapyType: 'IFT', fee: '100' }] };
  assert.equal(completionTotalFee(form), 500);
  const { updates } = prepareCompletion(form);
  assert.deepEqual(updates.combinedTherapies.slice(0, 2), parts);
  assert.equal(updates.combinedTherapies[2].adhoc, true);
  assert.deepEqual(parts.map((part) => part.fee), [400, 600]);
});

test('a placeholder home session inherits the last completed therapy without mutating it', () => {
  const previous = { id: 'previous', patientId: 'patient', sessionType: 'home', status: 'completed', therapyType: 'TENS', amountCollected: 500, completedAt: '2027-01-02T10:00', scheduledAt: '2027-01-02T09:00' };
  const next = { ...previous, id: 'next', status: 'scheduled', therapyType: 'Home Visit', amountCollected: null };
  const form = completionFormFromSession(next, [previous, next]);
  assert.equal(form.therapyType, 'TENS');
  assert.equal(form.amountCollected, '500');
  assert.equal(next.therapyType, 'Home Visit');
});
