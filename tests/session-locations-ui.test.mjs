import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

let server;
let browser;
let baseUrl;
let initialData;
const storageKey = 'physio-care-demo-data';

before(async () => {
  server = await createServer({
    configFile: false, envFile: false, plugins: [react()], logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': '""',
      'import.meta.env.VITE_SUPABASE_ANON_KEY': '""',
    },
  });
  await server.listen();
  baseUrl = server.resolvedUrls.local[0];
  ({ initialData } = await server.ssrLoadModule('/src/data/mockData.ts'));
  const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (existsSync(systemChrome) ? systemChrome : undefined),
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function clickText(page, text, selector = 'button') {
  const handle = await page.evaluateHandle((selector, text) =>
    [...document.querySelectorAll(selector)].find((element) => element.textContent.trim() === text), selector, text);
  const button = handle.asElement();
  assert.ok(button, `Button not found: ${text}`);
  await button.click();
  await handle.dispose();
}

async function field(page, label, selector = 'input') {
  const handle = await page.evaluateHandle((label, selector) =>
    [...document.querySelectorAll('label')]
      .find((element) => element.textContent.trim().startsWith(label))?.querySelector(selector), label, selector);
  const element = handle.asElement();
  assert.ok(element, `Field not found: ${label}`);
  return element;
}

async function fill(page, label, value, selector = 'input') {
  const element = await field(page, label, selector);
  await element.evaluate((input, value) => {
    const prototype = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await element.dispose();
}

async function select(page, label, value) {
  const element = await field(page, label, 'select');
  await element.select(value);
  await element.dispose();
}

async function openDemo(t, sessions = [], payments = [], role = 'admin') {
  const context = await browser.createBrowserContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'No browser runtime errors'));
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto(baseUrl);
  const seed = structuredClone(initialData);
  seed.therapySessions = sessions;
  seed.payments = payments;
  delete seed.patients[0].homeVisitDetails;
  await page.evaluate((key, seed) => localStorage.setItem(key, JSON.stringify(seed)), storageKey, seed);
  await page.reload();
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', role === 'admin' ? 'admin@physiocare.local' : 'staff@physiocare.local');
  await page.type('input[type="password"]', role === 'admin' ? 'admin123' : 'staff123');
  await clickText(page, 'Enter portal');
  await page.waitForSelector('.sidebar');
  return page;
}

async function stored(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey);
}

async function openScheduler(page) {
  await clickText(page, 'Sessions', '.nav-button');
  await clickText(page, 'Schedule sessions');
  await page.waitForSelector('.schedule-new-layout');
}

async function chooseTherapy(page, selector = '.therapy-select-trigger') {
  await page.click(selector);
  await page.click('.therapy-dropdown-menu input[type="checkbox"]');
  await clickText(page, 'Done', '.therapy-dropdown-actions button');
}

test('mixed recurring sessions persist and appear in their correct clinic/home lists', async (t) => {
  const page = await openDemo(t);
  await openScheduler(page);
  await select(page, 'Patient', 'patient-1');
  await chooseTherapy(page);
  await fill(page, 'Number of sessions', '3');
  await fill(page, 'Amount per session', '400');
  await page.waitForSelector('[aria-label="Location for session 3"]');
  await page.select('[aria-label="Location for session 2"]', 'clinic-north');
  await page.select('[aria-label="Location for session 3"]', 'home');
  await clickText(page, 'Confirm & schedule 3 sessions');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).therapySessions.length === 3, {}, storageKey);
  const saved = await stored(page);
  assert.deepEqual(saved.therapySessions.map((session) => [session.sessionType, session.clinicId]), [
    ['clinic', 'clinic-central'], ['clinic', 'clinic-north'], ['home', 'clinic-central'],
  ]);
  assert.ok(saved.therapySessions.every((session) => session.amountCollected === 400));
  assert.equal(saved.patients[0].clinicId, 'clinic-central');
  assert.equal(saved.patients[0].homeVisitDetails, undefined);
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.deepEqual((await stored(page)).therapySessions, saved.therapySessions);
  await clickText(page, 'Sessions', '.nav-button');
  await page.click('.patient-group-expand');
  assert.equal(await page.$$eval('.group-session-row', (rows) => rows.length), 2);
  const labels = await page.$$eval('.group-session-clinic', (items) => items.map((item) => item.textContent.trim()));
  assert.ok(labels.includes('Central Physio Studio'));
  assert.ok(labels.includes('North Spine & Rehab'));
  await clickText(page, 'Home Visits', '.nav-button');
  assert.match(await page.$eval('.content-stack', (element) => element.textContent), /Olivia Carter/);
  await clickText(page, 'Schedule across locations');
  await page.waitForSelector('.schedule-new-layout');
  const location = await field(page, 'Default session location', 'select');
  assert.equal(await location.evaluate((element) => element.value), 'home');
});

test('editing a paid combined session between clinics and home preserves fees and payments', async (t) => {
  const session = {
    id: 'location-edit', patientId: 'patient-1', clinicId: 'clinic-central',
    scheduledAt: '2027-01-02T09:00', therapyType: 'TENS|US', therapyLevel: 'basic',
    sessionType: 'clinic', assignedStaffId: 'staff-central-1', status: 'completed',
    completedAt: '2027-01-02T10:00', amountCollected: 1000, paymentTracked: true,
    notes: 'Keep notes', treatmentNotes: 'Keep treatment',
    combinedTherapies: [
      { problem: 'Knee', therapyType: 'TENS', fee: 400, completed: true },
      { problem: 'Shoulder', therapyType: 'US', fee: 600, completed: true },
    ],
  };
  const payment = {
    id: 'payment-edit', patientId: 'patient-1', clinicId: 'clinic-central', amount: 1000,
    paidAt: '2027-01-02T10:00', createdAt: '2027-01-02T10:00', method: 'Cash', notes: '',
    allocations: [{ sessionId: session.id, amount: 1000 }],
  };
  const page = await openDemo(t, [session], [payment]);
  const original = await stored(page);
  for (const [location, nav] of [['clinic-north', 'Sessions'], ['home', 'Sessions'], ['clinic-central', 'Home Visits']]) {
    await clickText(page, nav, '.nav-button');
    const header = nav === 'Home Visits' ? '.hv-card-header' : '.patient-group-expand';
    await page.waitForSelector(header);
    if (!(await page.$('button[title="Edit completed session"]'))) await page.click(header);
    await page.click('button[title="Edit completed session"]');
    await page.waitForSelector('.edit-session-footer');
    await select(page, 'Session location', location);
    await clickText(page, 'Save changes');
    await page.waitForSelector('.edit-session-footer', { hidden: true });
    const state = await stored(page);
    const edited = state.therapySessions[0];
    assert.equal(edited.sessionType, location === 'home' ? 'home' : 'clinic');
    assert.equal(edited.clinicId, location === 'home' ? 'clinic-north' : location);
    assert.deepEqual({ ...edited, sessionType: 'clinic', clinicId: 'clinic-central' }, original.therapySessions[0]);
    assert.deepEqual(state.payments, original.payments);
    assert.equal(state.patients[0].clinicId, 'clinic-central');
  }
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.deepEqual((await stored(page)).therapySessions[0], original.therapySessions[0]);
});

test('different-time scheduling offers independent locations on mobile and respects staff clinic scope', async (t) => {
  const page = await openDemo(t, [], [], 'staff');
  await openScheduler(page);
  await page.setViewport({ width: 390, height: 844 });
  await clickText(page, 'Different times');
  await fill(page, 'Condition 1', 'Knee');
  await fill(page, 'Condition 2', 'Shoulder');
  await fill(page, 'Fee 1', '400');
  await fill(page, 'Fee 2', '600');
  await chooseTherapy(page, '[aria-label="Therapy 1"]');
  await chooseTherapy(page, '[aria-label="Therapy 2"]');
  await page.waitForSelector('[aria-label="Location for session 2"]');
  const choices = await page.$$eval('[aria-label="Location for session 1"] option', (options) => options.map((option) => option.value));
  assert.deepEqual(choices, ['', 'clinic-central', 'home']);
  await page.select('[aria-label="Location for session 2"]', 'home');
  await select(page, 'Default session location', 'home');
  assert.equal(await page.$eval('[aria-label="Location for session 1"]', (element) => element.value), 'home');
  await page.select('[aria-label="Location for session 1"]', 'clinic-central');
  for (const element of await page.$$('.preview-location select')) {
    const fits = await element.evaluate((select) => {
      const bounds = select.getBoundingClientRect();
      return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth;
    });
    assert.ok(fits, 'Location selector fits the mobile viewport');
  }
  await clickText(page, 'Confirm & schedule 2 sessions');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).therapySessions.length === 2, {}, storageKey);
  const saved = await stored(page);
  assert.deepEqual(saved.therapySessions.map((session) => [session.scheduledAt.slice(11), session.sessionType, session.amountCollected]), [
    ['09:00', 'clinic', 400], ['11:00', 'home', 600],
  ]);
});

test('12-hour scheduling controls persist midnight and arbitrary PM minutes under a 24-hour locale', async (t) => {
  const page = await openDemo(t);
  const client = await page.createCDPSession();
  await client.send('Emulation.setLocaleOverride', { locale: 'en_GB' });
  await page.setViewport({ width: 390, height: 844 });
  await openScheduler(page);
  await select(page, 'Patient', 'patient-1');
  await chooseTherapy(page);
  await fill(page, 'Number of sessions', '1');

  await page.select('[aria-label="Start time hour"]', '12');
  await page.select('[aria-label="Start time minute"]', '00');
  await page.select('[aria-label="Start time AM or PM"]', 'AM');
  assert.equal(await page.$eval('.preview-time', (element) => element.textContent.trim()), '12:00 AM');
  await page.select('[aria-label="Start time AM or PM"]', 'PM');
  assert.equal(await page.$eval('.preview-time', (element) => element.textContent.trim()), '12:00 PM');
  await page.select('[aria-label="Start time hour"]', '11');
  await page.select('[aria-label="Start time minute"]', '59');
  assert.equal(await page.$eval('.preview-time', (element) => element.textContent.trim()), '11:59 PM');
  for (const element of await page.$$('.time-input select')) {
    assert.ok(await element.evaluate((select) => {
      const bounds = select.getBoundingClientRect();
      return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth;
    }), 'Time controls fit the mobile viewport');
  }
  await page.select('[aria-label="Start time hour"]', '');
  assert.equal(await page.$eval('[aria-label="Start time hour"]', (element) => element.validity.valueMissing), true);
  await page.select('[aria-label="Start time hour"]', '11');
  await page.select('[aria-label="Start time minute"]', '59');
  await page.select('[aria-label="Start time AM or PM"]', 'PM');
  await clickText(page, 'Confirm & schedule 1 session');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).therapySessions.length === 1, {}, storageKey);
  assert.equal((await stored(page)).therapySessions[0].scheduledAt.slice(11), '23:59');
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.equal((await stored(page)).therapySessions[0].scheduledAt.slice(11), '23:59');
});

test('different-time entries and both calendar grids display AM/PM', async (t) => {
  const page = await openDemo(t);
  await openScheduler(page);
  await clickText(page, 'Different times');
  await page.select('[aria-label="Time 1 hour"]', '12');
  await page.select('[aria-label="Time 1 AM or PM"]', 'PM');
  assert.equal(await page.$eval('.preview-time', (element) => element.textContent.trim()), '12:00 PM');
  await page.select('[aria-label="Time 2 hour"]', '12');
  await page.select('[aria-label="Time 2 AM or PM"]', 'AM');
  assert.deepEqual(await page.$$eval('.preview-time', (items) => items.map((item) => item.textContent.trim())), ['12:00 PM', '12:00 AM']);
  await select(page, 'Patient', 'patient-1');
  await fill(page, 'Condition 1', 'Knee');
  await fill(page, 'Condition 2', 'Shoulder');
  await fill(page, 'Fee 1', '400');
  await fill(page, 'Fee 2', '600');
  await chooseTherapy(page, '[aria-label="Therapy 1"]');
  await chooseTherapy(page, '[aria-label="Therapy 2"]');
  await clickText(page, 'Confirm & schedule 2 sessions');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).therapySessions.length === 2, {}, storageKey);
  assert.deepEqual((await stored(page)).therapySessions.map((session) => session.scheduledAt.slice(11)), ['12:00', '00:00']);
  await clickText(page, 'View sessions');
  for (const destination of ['Calendar', 'Home Visit Calendar']) {
    await clickText(page, destination, '.nav-button');
    await clickText(page, 'Day');
    const labels = await page.$$eval('.day-time-label span', (items) => items.map((item) => item.textContent.trim()));
    assert.ok(labels.includes('9:00 AM'), `${destination} shows a morning label`);
    assert.ok(labels.includes('12:00 PM'), `${destination} shows a noon label`);
    assert.ok(labels.every((label) => /^\d{1,2}:\d{2} [AP]M$/.test(label)), `${destination} uses AM/PM throughout`);
    assert.ok(await page.$$eval('.day-time-label span', (items) => items.every((item) => item.scrollWidth <= item.parentElement.clientWidth)),
      `${destination} labels fit their column`);
  }
});

test('walk-in date and 12-hour time save the same local wall-clock value', async (t) => {
  const page = await openDemo(t);
  await clickText(page, 'Sessions', '.nav-button');
  await clickText(page, 'Record walk-in');
  await select(page, 'Patient', 'patient-1');
  await chooseTherapy(page);
  await fill(page, 'Date', '2027-01-15');
  await page.select('[aria-label="Time hour"]', '12');
  await page.select('[aria-label="Time minute"]', '17');
  await page.select('[aria-label="Time AM or PM"]', 'AM');
  await clickText(page, 'Save session');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).therapySessions.length === 1, {}, storageKey);
  assert.equal((await stored(page)).therapySessions[0].scheduledAt, '2027-01-15T00:17');
});

const bulkSession = {
  id: 'bulk-1', patientId: 'patient-1', clinicId: 'clinic-central',
  scheduledAt: '2027-01-02T09:00', therapyType: 'TENS', therapyLevel: 'basic',
  sessionType: 'clinic', assignedStaffId: 'staff-central-1', status: 'scheduled',
  completedAt: null, amountCollected: 400, notes: 'Keep notes', treatmentNotes: '',
};

test('Sessions patient names and avatars open the correct details with mouse and keyboard', async (t) => {
  const secondPatient = initialData.patients.find((patient) => patient.id !== bulkSession.patientId && patient.clinicId);
  assert.ok(secondPatient);
  const page = await openDemo(t, [
    bulkSession,
    { ...bulkSession, id: 'profile-2', patientId: secondPatient.id, clinicId: secondPatient.clinicId },
  ]);
  const original = await stored(page);
  await clickText(page, 'Sessions', '.nav-button');
  assert.equal(await page.$$eval('.patient-group-header button button', (buttons) => buttons.length), 0);
  for (const selector of [
    '.patient-group-clinic', '.patient-group-info small', '.patient-gender-chip',
    '.patient-group-stats', '.group-chevron',
  ]) {
    await page.click(selector);
    await page.waitForSelector('.group-session-row');
    assert.equal(await page.$eval('.patient-group-expand', (button) => button.getAttribute('aria-expanded')), 'true', selector);
    await page.click(selector);
    await page.waitForSelector('.group-session-row', { hidden: true });
    assert.equal(await page.$eval('.patient-group-expand', (button) => button.getAttribute('aria-expanded')), 'false', selector);
  }
  await page.click('.patient-group-header-main', { offset: { x: 2, y: 2 } });
  await page.waitForSelector('.group-session-row');
  await page.click('.patient-group-header-main', { offset: { x: 2, y: 2 } });
  await page.waitForSelector('.group-session-row', { hidden: true });
  await page.click('.patient-group-expand');
  await page.waitForSelector('.group-session-row');
  assert.equal(await page.$eval('.patient-group-expand', (button) => button.getAttribute('aria-expanded')), 'true');
  await page.focus('.patient-group-expand');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.group-session-row', { hidden: true });
  assert.equal(await page.$eval('.patient-group-expand', (button) => button.getAttribute('aria-expanded')), 'false');

  for (const [index, selector, key] of [
    [0, '.patient-group-name', null],
    [1, '.patient-group-avatar', null],
    [0, '.patient-group-name', 'Enter'],
    [1, '.patient-group-avatar', 'Space'],
  ]) {
    await clickText(page, 'Sessions', '.nav-button');
    await page.waitForSelector('.patient-group-name');
    const names = await page.$$eval('.patient-group-name', (buttons) => buttons.map((button) => button.textContent.trim()));
    const triggers = await page.$$(selector);
    if (key) {
      await page.setViewport({ width: 390, height: 844 });
      await triggers[index].focus();
      await page.keyboard.press(key);
    } else {
      await triggers[index].click();
    }
    await page.waitForSelector('.pp-name');
    assert.equal(await page.$eval('.pp-name', (heading) => heading.textContent.trim()), names[index]);
    assert.deepEqual(await stored(page), original, 'Opening a patient never modifies patient or session records');
  }
});

test('bulk location changes affect only selected sessions and preserve combined fees and payments', async (t) => {
  const combined = {
    ...bulkSession, id: 'bulk-2', scheduledAt: '2027-01-03T11:00',
    therapyType: 'TENS|US', status: 'completed', amountCollected: 1000,
    completedAt: '2027-01-03T12:00', paymentTracked: true,
    combinedTherapies: [
      { problem: 'Knee', therapyType: 'TENS', fee: 400, completed: true },
      { problem: 'Shoulder', therapyType: 'US', fee: 600, completed: true },
    ],
  };
  const untouched = { ...bulkSession, id: 'bulk-3', scheduledAt: '2027-01-04T09:00' };
  const payment = {
    id: 'bulk-payment', patientId: 'patient-1', clinicId: 'clinic-central', amount: 1000,
    paidAt: '2027-01-03T12:00', createdAt: '2027-01-03T12:00', method: 'Cash', notes: '',
    allocations: [{ sessionId: combined.id, amount: 1000, priority: true }],
  };
  const page = await openDemo(t, [bulkSession, combined, untouched], [payment]);
  const original = await stored(page);
  for (const [location, nav, count] of [
    ['clinic-north', 'Sessions', 3], ['home', 'Sessions', 3], ['clinic-central', 'Home Visits', 2],
  ]) {
    await clickText(page, nav, '.nav-button');
    if (nav === 'Home Visits') await page.click('button[title="Bulk edit 2 sessions"]');
    else await clickText(page, `Bulk edit (${count})`);
    await page.waitForSelector('.bulk-edit-modal');
    if (count === 3) {
      const checkboxes = await page.$$('.bulk-session-option input');
      await checkboxes[2].click();
    }
    await select(page, 'Session location', location);
    await clickText(page, 'Apply to 2 sessions');
    await page.waitForSelector('.bulk-edit-modal', { hidden: true });
    const state = await stored(page);
    state.therapySessions.slice(0, 2).forEach((session, index) => {
      assert.equal(session.sessionType, location === 'home' ? 'home' : 'clinic');
      assert.equal(session.clinicId, location === 'home' ? 'clinic-north' : location);
      assert.deepEqual({ ...session, sessionType: 'clinic', clinicId: 'clinic-central' }, original.therapySessions[index]);
    });
    assert.deepEqual(state.therapySessions[2], original.therapySessions[2]);
    assert.deepEqual(state.payments, original.payments);
    assert.equal(state.patients[0].clinicId, 'clinic-central');
  }
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.deepEqual((await stored(page)).therapySessions, original.therapySessions);
});

test('bulk moves to home reject invalid times before saving and allow an explicit replacement time', async (t) => {
  const page = await openDemo(t, [
    { ...bulkSession, scheduledAt: '2027-01-02T08:15' },
    { ...bulkSession, id: 'bulk-2', scheduledAt: '2027-01-03T09:00' },
  ], [], 'staff');
  const original = await stored(page);
  await clickText(page, 'Sessions', '.nav-button');
  await clickText(page, 'Bulk edit (2)');
  const location = await field(page, 'Session location', 'select');
  assert.deepEqual(await location.$$eval('option', (options) => options.map((option) => option.value)),
    ['', 'clinic-central', 'home']);
  await select(page, 'Session location', 'home');
  await clickText(page, 'Apply to 2 sessions');
  await page.waitForSelector('.bulk-edit-modal .form-error');
  assert.match(await page.$eval('.bulk-edit-modal .form-error', (element) => element.textContent), /30-minute time slot/);
  assert.deepEqual(await stored(page), original, 'No partial updates when one selected time is invalid');
  await select(page, 'Set time slot', '09:30');
  await clickText(page, 'Apply to 2 sessions');
  await page.waitForSelector('.bulk-edit-modal', { hidden: true });
  const state = await stored(page);
  state.therapySessions.forEach((session, index) => {
    assert.equal(session.sessionType, 'home');
    assert.equal(session.scheduledAt.slice(11), '09:30');
    assert.deepEqual({ ...session, sessionType: 'clinic', scheduledAt: original.therapySessions[index].scheduledAt }, original.therapySessions[index]);
  });
});

test('bulk keep-current location preserves each clinic when changing another field', async (t) => {
  const page = await openDemo(t, [
    bulkSession,
    { ...bulkSession, id: 'bulk-2', clinicId: 'clinic-north', scheduledAt: '2027-01-03T09:00' },
  ]);
  const original = await stored(page);
  await clickText(page, 'Sessions', '.nav-button');
  await clickText(page, 'Bulk edit (2)');
  const location = await field(page, 'Session location', 'select');
  assert.equal(await location.evaluate((element) => element.value), '');
  await fill(page, 'Notes', 'Updated notes', 'textarea');
  await clickText(page, 'Apply to 2 sessions');
  await page.waitForSelector('.bulk-edit-modal', { hidden: true });
  const state = await stored(page);
  state.therapySessions.forEach((session, index) => {
    assert.deepEqual(session, { ...original.therapySessions[index], notes: 'Updated notes' });
  });
});
