import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createPortalHarness, clickText, fillField, stored } from './helpers/portal-browser.mjs';

let portal;
before(async () => { portal = await createPortalHarness(); });
after(async () => { await portal?.close(); });

test('expense and equipment forms persist and inventory drafts survive tab switches', async (t) => {
  const page = await portal.open(t);
  await clickText(page, 'Expenses & Equipment', '.nav-button');
  await clickText(page, 'Add expense', '.exp-page-header button, .exp-header button, .primary-button');
  await page.waitForSelector('.exp-modal');
  await fillField(page, 'Amount', '123');
  await fillField(page, 'Notes', 'Refactor regression expense', 'textarea');
  await clickText(page, 'Add expense', '.exp-modal button');
  await page.waitForSelector('.exp-modal', { hidden: true });
  assert.equal((await stored(page)).expenses.find((expense) => expense.notes === 'Refactor regression expense').amount, 123);

  await clickText(page, 'Equipment & Tools', '.exp-tab');
  await clickText(page, 'Add equipment');
  await fillField(page, 'Item name', 'Regression equipment');
  await fillField(page, 'Quantity', '3');
  await fillField(page, 'Minimum required quantity', '5');
  await fillField(page, 'Price per unit', '100');
  await clickText(page, 'Add item', '.exp-modal button');
  await page.waitForSelector('.exp-modal', { hidden: true });
  const item = (await stored(page)).equipment.find((item) => item.name === 'Regression equipment');
  assert.deepEqual([item.quantity, item.minimumQuantity, item.unitPrice], [3, 5, 100]);
  assert.ok(await page.$('.eq-low-stock-badge'));
  await page.type('.exp-filter-bar input', 'Regression equipment');
  await clickText(page, 'Clinic Expenses', '.exp-tab');
  await clickText(page, 'Equipment & Tools', '.exp-tab');
  assert.equal(await page.$eval('.exp-filter-bar input', (input) => input.value), 'Regression equipment');
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.equal((await stored(page)).equipment.find((saved) => saved.id === item.id)?.quantity, 3);
});
