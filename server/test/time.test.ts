// The office clock the feed gives clients (office.utc_offset_minutes and the next summer-time change).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officeClock } from '../src/time.ts';

test('office clock: the offset now and the next change within 45 days', () => {
  // Lisbon: UTC in winter, UTC+1 from the last Sunday of March, 01:00 UTC
  assert.deepEqual(officeClock(Date.parse('2026-03-10T12:00:00Z'), 'Europe/Lisbon'),
    { utc_offset_minutes: 0, utc_offset_change: { at: '2026-03-29T01:00:00Z', utc_offset_minutes: 60 } });
  // in July the October change is more than 45 days away
  assert.deepEqual(officeClock(Date.parse('2026-07-01T12:00:00Z'), 'Europe/Lisbon'), { utc_offset_minutes: 60 });
  // New York leaves summer time on the first Sunday of November at 02:00 local (06:00 UTC)
  assert.deepEqual(officeClock(Date.parse('2026-10-01T12:00:00Z'), 'America/New_York'),
    { utc_offset_minutes: -240, utc_offset_change: { at: '2026-11-01T06:00:00Z', utc_offset_minutes: -300 } });
  assert.deepEqual(officeClock(Date.parse('2026-12-05T12:00:00Z'), 'Asia/Kolkata'), { utc_offset_minutes: 330 });
  assert.deepEqual(officeClock(Date.parse('2026-12-05T12:00:00Z'), 'UTC'), { utc_offset_minutes: 0 });
});

test('office clock: right after a change it gives the new offset', () => {
  const at = Date.parse('2026-03-29T01:00:00Z');
  assert.equal(officeClock(at - 60_000, 'Europe/Lisbon').utc_offset_minutes, 0);
  assert.equal(officeClock(at, 'Europe/Lisbon').utc_offset_minutes, 60);
  assert.equal(officeClock(at + 60_000, 'Europe/Lisbon').utc_offset_change, undefined);
});
