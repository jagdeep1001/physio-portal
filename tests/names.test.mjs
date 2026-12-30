import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { capitalizeName } = await server.ssrLoadModule('/src/lib/names.ts');

test('capitalises the first letter of every word in a name', () => {
  assert.equal(capitalizeName('  rahul kumar sharma '), 'Rahul Kumar Sharma');
  assert.equal(capitalizeName('dr. r.k. anne-marie (bunty)'), 'Dr. R.K. Anne-Marie (Bunty)');
  assert.equal(capitalizeName("McDonald o'brien"), "McDonald O'brien");
  assert.equal(capitalizeName(''), '');
});
