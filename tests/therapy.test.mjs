import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { THERAPY_GROUPS, groupedTherapyTypes, inferredTherapyLevel } = await server.ssrLoadModule('/src/lib/therapy.ts');

test('Laser is an advanced technique, including in multi-therapy selections', () => {
  const advance = THERAPY_GROUPS.find((group) => group.label === 'Advance');
  assert.ok(advance.options.includes('Laser'));
  assert.deepEqual(groupedTherapyTypes('US|Laser'), [
    { label: 'Basic', options: ['US'] },
    { label: 'Advance', options: ['Laser'] },
  ]);
  assert.equal(inferredTherapyLevel('Laser'), 'advance');
  assert.equal(inferredTherapyLevel('US|Laser'), 'advance');
});
