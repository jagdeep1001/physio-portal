import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createPortalHarness, clickText } from './helpers/portal-browser.mjs';

let portal;
before(async () => { portal = await createPortalHarness(); });
after(async () => { await portal?.close(); });

test('all admin sidebar destinations render and retain navigation after refresh', async (t) => {
  const page = await portal.open(t);
  const destinations = await page.$$eval('.nav-button', (buttons) => buttons.map((button) => button.textContent.trim()));
  assert.equal(destinations.length, 12);
  for (const destination of destinations) {
    await clickText(page, destination, '.nav-button');
    assert.ok((await page.$eval('.topbar h1', (heading) => heading.textContent)).trim());
    assert.equal(await page.$eval('.nav-button.active', (button) => button.textContent.trim()), destination);
  }
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.equal(await page.$eval('.nav-button.active', (button) => button.textContent.trim()), 'Dashboard');
});

test('staff keeps the same clinic-scoped destinations on desktop and mobile', async (t) => {
  for (const mobile of [false, true]) {
    const page = await portal.open(t, { role: 'staff', mobile });
    assert.equal(await page.$eval('.nav-button.active', (button) => button.textContent.trim()), 'Sessions');
    assert.deepEqual(await page.$$eval('.nav-button', (buttons) => buttons.map((button) => button.textContent.trim())),
      ['Patients', 'Sessions', 'Home Visits', 'Calendar']);
    await clickText(page, 'Calendar', '.nav-button');
    await clickText(page, 'Patients', '.nav-button');
    assert.match(await page.$eval('main', (main) => main.textContent), /Patients/i);
  }
});
