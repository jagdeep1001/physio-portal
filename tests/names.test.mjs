import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { capitalizeName } = await server.ssrLoadModule('/src/lib/names.ts');
const { splitSalutation, normalizePatientName, findPatientDuplicates } =
  await server.ssrLoadModule('/src/lib/patientDuplicates.ts');
const { mapPatient, toPatientRow } = await server.ssrLoadModule('/src/lib/supabase.ts');

test('capitalises the first letter of every word in a name', () => {
  assert.equal(capitalizeName('  rahul kumar sharma '), 'Rahul Kumar Sharma');
  assert.equal(capitalizeName('dr. r.k. anne-marie (bunty)'), 'Dr. R.K. Anne-Marie (Bunty)');
  assert.equal(capitalizeName("McDonald o'brien"), "McDonald O'brien");
  assert.equal(capitalizeName(''), '');
});

test('Master prefixes are parsed consistently while existing salutations remain supported', () => {
  for (const [prefix, salutation] of [
    ['Mr', 'Mr'], ['Mrs.', 'Mrs'], ['Ms', 'Ms'], ['Miss.', 'Miss'],
    ['MASTER.', 'Master'], ['master', 'Master'], ['Dr.', 'Dr'],
  ]) {
    assert.deepEqual(splitSalutation(` ${prefix} Sam `), { salutation, name: 'Sam' });
    assert.equal(normalizePatientName(`${prefix} Sam`), 'sam');
  }
  assert.deepEqual(splitSalutation('Master. Sam', 'Master'), { salutation: 'Master', name: 'Sam' });
  assert.deepEqual(splitSalutation('Master. Sam', ''), { salutation: '', name: 'Sam' });
  assert.deepEqual(splitSalutation('Masterson'), { salutation: '', name: 'Masterson' });
});

test('Master is excluded from duplicate-name comparisons within a clinic', () => {
  const patient = { id: 'existing', name: 'Master. Sam', phone: '', clinicId: 'clinic-a' };
  const matches = findPatientDuplicates([patient], { name: 'Sam', phone: '', clinicId: 'clinic-a' });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].nameMatches, true);
  assert.equal(findPatientDuplicates([patient], { name: 'Sam', phone: '', clinicId: 'clinic-b' }).length, 0);
});

test('Master salutations load and round-trip without duplicating prefixes', () => {
  for (const stored of [null, 'Master']) {
    const mapped = mapPatient({ id: 'patient', clinic_id: 'clinic-a', name: 'Master. Sam', salutation: stored });
    assert.equal(mapped.salutation, 'Master');
    assert.equal(mapped.name, 'Sam');
    const saved = toPatientRow(mapped);
    assert.equal(saved.salutation, 'Master');
    assert.equal(saved.name, 'Sam');
    const reloaded = mapPatient({ ...saved, id: mapped.id });
    assert.equal(reloaded.salutation, 'Master');
    assert.equal(reloaded.name, 'Sam');
  }
  assert.equal(mapPatient({ id: 'legacy', name: 'Miss. Sam', salutation: null }).salutation, 'Miss');
});
