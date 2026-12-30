import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createPortalHarness, clickText, signIn } from './helpers/portal-browser.mjs';

let portal;
before(async () => { portal = await createPortalHarness(); });
after(async () => { await portal?.close(); });

test('invalid credentials do not open the portal; sign out clears the restored identity', async (t) => {
  const page = await portal.open(t, { login: false });
  await page.type('input[type="email"]', 'admin@physiocare.local');
  await page.type('input[type="password"]', 'wrong');
  await clickText(page, 'Enter portal');
  assert.equal(await page.$('.sidebar'), null);
  assert.match(await page.$eval('body', (body) => body.textContent), /Incorrect email or password/);
  await page.reload();
  await page.waitForSelector('input[type="email"]');
  await signIn(page);
  await page.reload();
  await page.waitForSelector('.sidebar');
  await clickText(page, 'Sign out');
  await page.waitForSelector('input[type="email"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('physio_session_user_id')), null);
  await page.reload();
  await page.waitForSelector('input[type="email"]');
  assert.equal(await page.$('.sidebar'), null);
});

test('missing and inactive saved identities are cleared on restore', async (t) => {
  for (const id of ['does-not-exist', 'staff-central-1']) {
    const seed = structuredClone(portal.initialData);
    if (id !== 'does-not-exist') seed.profiles.find((profile) => profile.id === id).status = 'inactive';
    const page = await portal.open(t, { login: false, seed });
    await page.evaluate((id) => localStorage.setItem('physio_session_user_id', id), id);
    await page.reload();
    await page.waitForSelector('input[type="email"]');
    assert.equal(await page.evaluate(() => localStorage.getItem('physio_session_user_id')), null);
  }
});

test('one inactivity timer survives StrictMode and is cleaned up when it signs out', async (t) => {
  const page = await portal.open(t, {
    initialize: (page) => page.evaluateOnNewDocument(() => {
      const schedule = window.setTimeout.bind(window);
      const cancel = window.clearTimeout.bind(window);
      window.portalIdleTimers = new Map();
      window.setTimeout = (callback, delay, ...args) => {
        const id = schedule(callback, delay, ...args);
        if (delay === 30 * 60 * 1000) window.portalIdleTimers.set(id, callback);
        return id;
      };
      window.clearTimeout = (id) => {
        window.portalIdleTimers.delete(id);
        cancel(id);
      };
    }),
  });
  assert.equal(await page.evaluate(() => window.portalIdleTimers.size), 1);
  await page.evaluate(() => [...window.portalIdleTimers.values()][0]());
  await page.waitForSelector('input[type="email"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('physio_session_user_id')), null);
  assert.equal(await page.evaluate(() => window.portalIdleTimers.size), 0);
});
