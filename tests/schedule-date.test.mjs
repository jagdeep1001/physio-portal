import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
const { formatLocalDateFromDate, formatSessionTime, formatSessionDateTime, formatVisitSlotLabel, isSchedulableDate, toDbScheduledAt, fromDbScheduledAt } = await server.ssrLoadModule('/src/lib/datetime.ts');
after(() => server.close());

test('partially typed years are not schedulable', () => {
  for (const value of ['', '0002-12-30', '0202-12-30', '20260-12-30']) {
    assert.equal(isSchedulableDate(value), false, value);
  }
  assert.equal(isSchedulableDate('2027-01-15'), true);
});

test('small years stay four digits so date keys remain parseable', () => {
  assert.equal(formatLocalDateFromDate(new Date('0002-12-30T09:00')), '0002-12-30');
});

test('session and slot labels explicitly use 12-hour time, preserving stored wall-clock values', () => {
  for (const [time, expected] of [['00:00', '12:00 AM'], ['09:05', '9:05 AM'], ['12:00', '12:00 PM'], ['23:59', '11:59 PM']]) {
    const value = `2027-01-15T${time}`;
    assert.equal(formatSessionTime(value), expected);
    assert.equal(formatVisitSlotLabel(time), expected);
    assert.equal(formatSessionDateTime(value), `Jan 15, ${expected}`);
    assert.equal(fromDbScheduledAt(toDbScheduledAt(value)), value);
  }
});
