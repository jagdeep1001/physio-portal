import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createPortalHarness, clickText } from './helpers/portal-browser.mjs';

const portal = await createPortalHarness({
  overrides: {
    '/src/data/persistence/remotePortal.ts': `
      import { initialData } from '/src/data/mockData.ts';
      window.__pendingRefreshes = [];
      export const portalRemote = {
        auth: {
          load: async () => {
            if (!window.__deferRefresh) return structuredClone(initialData);
            return new Promise((resolve) => window.__pendingRefreshes.push((name) => {
              const next = structuredClone(initialData);
              next.clinics[0].name = name;
              resolve(next);
            }));
          },
          login: async () => initialData.profiles.find((profile) => profile.role === 'admin'),
        },
        clinics: { update: async () => ({ error: null }) },
      };
    `,
  },
});
after(() => portal.close());

test('late remote refreshes cannot replace newer snapshots or restore a signed-out identity', async (t) => {
  const page = await portal.open(t);
  await clickText(page, 'Clinics', '.nav-button');
  await page.evaluate(() => { window.__deferRefresh = true; });
  await clickText(page, 'Deactivate');
  await clickText(page, 'Deactivate');
  await page.waitForFunction(() => window.__pendingRefreshes.length === 2);
  await page.evaluate(() => window.__pendingRefreshes[1]('Latest synthetic clinic'));
  await page.waitForFunction(() => document.querySelector('.main').textContent.includes('Latest synthetic clinic'));
  await page.evaluate(async () => {
    window.__pendingRefreshes[0]('Stale synthetic clinic');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const text = await page.$eval('.main', (element) => element.textContent);
  assert.match(text, /Latest synthetic clinic/);
  assert.doesNotMatch(text, /Stale synthetic clinic/);

  await clickText(page, 'Deactivate');
  await page.waitForFunction(() => window.__pendingRefreshes.length === 3);
  await clickText(page, 'Sign out');
  await page.waitForSelector('input[type="email"]');
  await page.evaluate(async () => {
    window.__pendingRefreshes[2]('After sign-out');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.$('.sidebar'), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('physio_session_user_id')), null);
});
