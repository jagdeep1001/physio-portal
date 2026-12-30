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
let ageFromDateOfBirth;
let formatPatientAge;
let mapPatient;
let toPatientRow;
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
  ({ ageFromDateOfBirth, formatPatientAge } = await server.ssrLoadModule('/src/lib/age.ts'));
  ({ mapPatient, toPatientRow } = await server.ssrLoadModule('/src/lib/supabase.ts'));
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

async function fill(page, label, value, selector = 'input') {
  const handle = await page.evaluateHandle((label, selector) =>
    [...document.querySelectorAll('label')]
      .find((element) => element.textContent.trim().startsWith(label))?.querySelector(selector), label, selector);
  const input = handle.asElement();
  assert.ok(input, `Field not found: ${label}`);
  if (selector === 'select') {
    await input.select(value);
  } else {
    await input.evaluate((input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  }
  await handle.dispose();
}

async function openDemo(t) {
  const context = await browser.createBrowserContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'No browser runtime errors'));
  await page.goto(baseUrl);
  await page.evaluate((key, seed) => localStorage.setItem(key, JSON.stringify(seed)), storageKey, initialData);
  await page.reload();
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'admin@physiocare.local');
  await page.type('input[type="password"]', 'admin123');
  await clickText(page, 'Enter portal');
  await page.waitForSelector('.sidebar');
  await clickText(page, 'Patients', '.nav-button');
  await clickText(page, 'Add patient');
  await page.waitForSelector('.patient-entry-page');
  return page;
}

test('age formatting preserves legacy ages, infants, zero and combined years/months', () => {
  for (const [age, ageMonths, expected] of [
    ['', undefined, ''], ['25', undefined, '25 yrs'], ['0', '', '0 yrs'],
    ['2', '6', '2 yrs 6 mo'], ['', '8', '8 mo'], ['0', '8', '8 mo'],
    ['2', '0', '2 yrs'], ['', '0', '0 mo'],
  ]) {
    assert.equal(formatPatientAge({ dateOfBirth: '', age, ageMonths }), expected);
  }
});

test('DOB age uses completed calendar years and months around birthdays and year boundaries', () => {
  const today = new Date(2026, 11, 30, 12);
  assert.deepEqual(ageFromDateOfBirth('2024-06-30', today), { years: '2', months: '6' });
  assert.deepEqual(ageFromDateOfBirth('2024-12-31', today), { years: '1', months: '11' });
  assert.deepEqual(ageFromDateOfBirth('2026-12-30', today), { years: '0', months: '0' });
  assert.deepEqual(ageFromDateOfBirth('2027-01-01', today), { years: '', months: '' });
  assert.deepEqual(ageFromDateOfBirth('', today), { years: '', months: '' });
  assert.deepEqual(ageFromDateOfBirth('invalid', today), { years: '', months: '' });
});

test('database mapping round-trips months, zero, months-only and legacy ages', () => {
  for (const [age, ageMonths] of [['2', '6'], ['0', '8'], ['', '8'], ['25', ''], ['0', '0']]) {
    const patient = { ...initialData.patients[0], dateOfBirth: '', age, ageMonths };
    const row = toPatientRow(patient);
    assert.equal(row.age, age === '' ? null : Number(age));
    assert.equal(row.age_months, ageMonths === '' ? null : Number(ageMonths));
    const reloaded = mapPatient({ ...row, id: patient.id });
    assert.equal(reloaded.age, age);
    assert.equal(reloaded.ageMonths, ageMonths);
  }
  assert.equal(mapPatient({ id: 'legacy', name: 'Legacy', age: 25 }).ageMonths, '');
});

test('years/months save, reload, display and edit without losing months', async (t) => {
  const page = await openDemo(t);
  await fill(page, 'Salutation', 'Master', 'select');
  await fill(page, 'Full name', 'Age Test Patient');
  await fill(page, 'Phone', '9000000123');
  await fill(page, 'Age (years)', '2');
  await fill(page, 'Age (months)', '6');
  await clickText(page, 'Add patient', 'form button');
  await page.waitForFunction((key) =>
    JSON.parse(localStorage.getItem(key)).patients.some((patient) => patient.name === 'Age Test Patient'), {}, storageKey);
  await page.reload();
  await page.waitForSelector('.sidebar');
  await clickText(page, 'Patients', '.nav-button');
  await page.waitForFunction(() => [...document.querySelectorAll('.patient-row')]
    .some((row) => row.textContent.includes('Age Test Patient')));
  const patientRow = await page.evaluateHandle(() => [...document.querySelectorAll('.patient-row')]
    .find((row) => row.textContent.includes('Age Test Patient')));
  await patientRow.asElement().click();
  await patientRow.dispose();
  await page.waitForSelector('.pp-badge');
  assert.match(await page.$eval('.content-stack', (element) => element.textContent), /2 yrs 6 mo/);
  await clickText(page, 'Edit record');
  await page.waitForSelector('.patient-edit-modal');
  assert.deepEqual(await page.$$eval('.patient-age-fields input', (inputs) => inputs.map((input) => input.value)), ['2', '6']);
  await fill(page, 'Age (years)', '');
  await fill(page, 'Age (months)', '8');
  await clickText(page, 'Save changes', '.patient-edit-modal button');
  await page.waitForFunction((key) => {
    const patient = JSON.parse(localStorage.getItem(key)).patients.find((patient) => patient.name === 'Age Test Patient');
    return patient.age === '' && patient.ageMonths === '8';
  }, {}, storageKey);
  assert.match(await page.$eval('.content-stack', (element) => element.textContent), /8 mo/);
});

test('month input rejects out-of-range/fractional values and DOB controls both age fields', async (t) => {
  const page = await openDemo(t);
  for (const value of ['-1', '12', '1.5']) {
    await fill(page, 'Age (months)', value);
    assert.equal(await page.$eval('.patient-age-fields input[max="11"]', (input) => input.checkValidity()), false);
  }
  await fill(page, 'Age (months)', '11');
  assert.equal(await page.$eval('.patient-age-fields input[max="11"]', (input) => input.checkValidity()), true);
  const birth = new Date();
  birth.setFullYear(birth.getFullYear() - 2);
  birth.setDate(1);
  const dob = `${birth.getFullYear()}-${String(birth.getMonth() + 1).padStart(2, '0')}-01`;
  await fill(page, 'Date of birth', dob);
  assert.deepEqual(await page.$$eval('.patient-age-fields input', (inputs) => inputs.map((input) => [input.value, input.disabled])),
    [['2', true], ['0', true]]);
  assert.match(await page.$eval('.dob-age-hint', (element) => element.textContent), /2 yrs/);
  await fill(page, 'Date of birth', '');
  assert.deepEqual(await page.$$eval('.patient-age-fields input', (inputs) => inputs.map((input) => [input.value, input.disabled])),
    [['', false], ['', false]]);
});
