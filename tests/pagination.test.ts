import assert from 'node:assert/strict';
import test from 'node:test';
import { loadAllRows, paginateItems } from '../src/lib/pagination.ts';

test('paginates patients without splitting or truncating their sessions', () => {
  const groups = Array.from({ length: 31 }, (_, i) => ({
    name: `patient-${i}`, sessions: Array.from({ length: i === 0 ? 50 : i + 1 }, (_, j) => `${i}-${j}`),
  }));
  const first = paginateItems(groups, 1, 15);
  const second = paginateItems(groups, 2, 15);
  const third = paginateItems(groups, 3, 15);
  assert.deepEqual([first.total, first.pages, first.page], [31, 3, 1]);
  assert.deepEqual([first.items.length, second.items.length, third.items.length], [15, 15, 1]);
  assert.equal(first.items[0].sessions.length, 50);
  assert.deepEqual([...first.items, ...second.items, ...third.items], groups);
  assert.equal(paginateItems(groups.slice(0, 1), 3, 15).page, 1);
  assert.deepEqual(paginateItems([], 2, 15), { items: [], page: 1, pages: 1, total: 0 });
  assert.throws(() => paginateItems(groups, 1, 0), RangeError);
  assert.throws(() => paginateItems(groups, NaN, 15), RangeError);
});

for (const count of [0, 1, 1000, 1084, 2000]) {
  test(`loads all ${count} rows without gaps or duplicates`, async () => {
    const rows = Array.from({ length: count }, (_, id) => ({ id }));
    const ranges: number[][] = [];
    const result = await loadAllRows(async (from, to) => {
      ranges.push([from, to]);
      return { data: rows.slice(from, to + 1), error: null };
    });

    assert.deepEqual(result, { data: rows, error: null });
    assert.deepEqual(ranges[0], [0, 999]);
    assert.equal(ranges.at(-1)?.[0], count);
    assert.equal(ranges.length, Math.ceil(count / 1000) + 1);
  });
}

test('continues when the server caps responses below the requested page size', async () => {
  const rows = Array.from({ length: 1084 }, (_, id) => ({ id }));
  const result = await loadAllRows(async (from, to) => ({
    data: rows.slice(from, Math.min(to + 1, from + 100)),
    error: null,
  }));

  assert.deepEqual(result, { data: rows, error: null });
});

for (const failureOffset of [0, 1000]) {
  test(`preserves database errors at offset ${failureOffset} without returning partial data`, async () => {
    const error = { code: 'PGRST205', message: 'Table unavailable' };
    const result = await loadAllRows(async (from) => from === failureOffset
      ? { data: null, error }
      : { data: Array.from({ length: 1000 }, (_, id) => ({ id })), error: null });

    assert.deepEqual(result, { data: null, error });
  });
}

test('rejects invalid responses instead of silently returning partial data', async () => {
  await assert.rejects(
    loadAllRows(async () => ({ data: null, error: null })),
    /Database returned no data without an error/,
  );
});
