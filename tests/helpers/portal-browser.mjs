import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

export const storageKey = 'physio-care-demo-data';

export async function createPortalHarness({ overrides = {} } = {}) {
  const server = await createServer({
    configFile: false, envFile: false,
    plugins: [{
      name: 'isolated-portal-fixtures', enforce: 'pre',
      load(id) {
        const entry = Object.entries(overrides).find(([suffix]) => id.endsWith(suffix));
        return entry ? entry[1] : undefined;
      },
    }, react()], logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, hmr: false },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': '""',
      'import.meta.env.VITE_SUPABASE_ANON_KEY': '""',
      'import.meta.env.VITE_R2_API_URL': '""',
      'import.meta.env.VITE_R2_API_TOKEN': '""',
    },
  });
  let browser;
  try {
    await server.listen();
    const { initialData } = await server.ssrLoadModule('/src/data/mockData.ts');
    const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    browser = await puppeteer.launch({
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (existsSync(systemChrome) ? systemChrome : undefined),
    });
    return {
      initialData,
      async open(t, { role = 'admin', login = true, seed = initialData, mobile = false, initialize } = {}) {
        const context = await browser.createBrowserContext();
        t.after(() => context.close());
        const page = await context.newPage();
        await page.setViewport(mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('dialog', (dialog) => dialog.accept());
        t.after(() => assert.deepEqual(errors, [], 'No browser runtime errors'));
        if (initialize) await initialize(page);
        await page.goto(server.resolvedUrls.local[0]);
        await page.evaluate((key, data) => localStorage.setItem(key, JSON.stringify(data)), storageKey, seed);
        await page.reload();
        await page.waitForSelector('input[type="email"]');
        if (login) await signIn(page, role);
        return page;
      },
      async close() {
        try { await browser.close(); } finally { await server.close(); }
      },
    };
  } catch (error) {
    await browser?.close();
    await server.close();
    throw error;
  }
}

export async function clickText(page, text, selector = 'button') {
  const handle = await page.evaluateHandle((selector, text) =>
    [...document.querySelectorAll(selector)].find((element) => element.textContent.trim() === text), selector, text);
  try {
    const element = handle.asElement();
    assert.ok(element, `Element not found: ${text}`);
    await element.click();
  } finally { await handle.dispose(); }
}

export async function signIn(page, role = 'admin') {
  await page.type('input[type="email"]', role === 'admin' ? 'admin@physiocare.local' : 'staff@physiocare.local');
  await page.type('input[type="password"]', role === 'admin' ? 'admin123' : 'staff123');
  await clickText(page, 'Enter portal');
  await page.waitForSelector('.sidebar');
}

export function stored(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
}

export async function fillField(page, label, value, selector = 'input') {
  const handle = await page.evaluateHandle((label, selector) =>
    [...document.querySelectorAll('label')].find((element) => element.textContent.trim().startsWith(label))?.querySelector(selector), label, selector);
  try {
    const element = handle.asElement();
    assert.ok(element, `Field not found: ${label}`);
    if (selector === 'select') {
      await element.select(value);
      return;
    }
    await element.evaluate((input, value) => {
      const prototype = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  } finally { await handle.dispose(); }
}
