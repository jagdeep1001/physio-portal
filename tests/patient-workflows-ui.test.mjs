import assert from 'node:assert/strict';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createPortalHarness, clickText, fillField, stored } from './helpers/portal-browser.mjs';

let portal;
before(async () => {
  portal = await createPortalHarness({ overrides: {
    '/src/lib/r2.ts': `
      export const ACCEPTED_REPORT_TYPES = '.pdf';
      export const isR2Configured = true;
      export const isStoredReportKey = (key) => key?.startsWith('reports/');
      export const uploadPatientReport = async (patientId, reportId, file) => {
        if (file.name === 'reject.pdf') throw new Error('Report storage unavailable');
        return { key: 'reports/' + patientId + '/' + reportId + '.pdf', fileName: file.name };
      };
      export const openStoredReport = async () => {};
      export const deletePatientReports = async () => {};
    `,
  } });
});
after(async () => { await portal?.close(); });

async function addPatientPage(t) {
  const page = await portal.open(t);
  await clickText(page, 'Patients', '.nav-button');
  await clickText(page, 'Add patient');
  await page.waitForSelector('.patient-entry-page');
  return page;
}

async function upload(page, t, name) {
  const directory = await mkdtemp(join(tmpdir(), 'portal-report-test-'));
  const file = join(directory, name);
  await writeFile(file, '%PDF-1.0\nSynthetic regression fixture\n');
  t.after(async () => { await unlink(file); await rmdir(directory); });
  const input = await page.$('input[type="file"]');
  await input.uploadFile(file);
}

test('duplicate creation is blocked and Open profile navigates to the matching patient', async (t) => {
  const page = await addPatientPage(t);
  const patient = portal.initialData.patients.find((patient) => patient.clinicId === portal.initialData.clinics[0].id);
  await fillField(page, 'Full name', patient.name);
  await fillField(page, 'Phone', patient.phone);
  await page.waitForSelector('.patient-duplicate-region');
  assert.match(await page.$eval('.patient-duplicate-region', (region) => region.textContent), new RegExp(patient.name));
  assert.equal(await page.$eval('form button[type="submit"]', (button) => button.disabled), true);
  await clickText(page, 'Open profile');
  await page.waitForSelector('.pp-hero');
  assert.match(await page.$eval('.pp-hero', (hero) => hero.textContent), new RegExp(patient.name));
});

test('report upload metadata is saved with the patient and survives reload', async (t) => {
  const page = await addPatientPage(t);
  await fillField(page, 'Salutation', 'Mr', 'select');
  await fillField(page, 'Full name', 'Report Regression Patient');
  await fillField(page, 'Phone', '9000000981');
  await page.type('input[placeholder="Report title"]', 'Synthetic assessment');
  await upload(page, t, 'assessment.pdf');
  await clickText(page, 'Add report');
  await page.waitForSelector('.pe-report-chip');
  await clickText(page, 'Add patient', 'form button');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('physio-care-demo-data')).patients.some((patient) => patient.name === 'Report Regression Patient'));
  const patient = (await stored(page)).patients.find((patient) => patient.name === 'Report Regression Patient');
  assert.equal(patient.reports[0].fileName, 'assessment.pdf');
  assert.match(patient.reports[0].fileUrl, /^reports\//);
  await page.reload();
  await page.waitForSelector('.sidebar');
  assert.deepEqual((await stored(page)).patients.find((saved) => saved.id === patient.id).reports, patient.reports);
});

test('failed uploads retain the form and explicitly report failure without adding metadata', async (t) => {
  const page = await addPatientPage(t);
  await page.type('input[placeholder="Report title"]', 'Rejected assessment');
  await upload(page, t, 'reject.pdf');
  await clickText(page, 'Add report');
  await page.waitForSelector('.report-upload-error');
  assert.match(await page.$eval('.report-upload-error', (error) => error.textContent), /Report storage unavailable/);
  assert.equal(await page.$('.pe-report-chip'), null);
});
