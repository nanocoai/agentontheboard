// The office clock the feed gives clients (office.utc_offset_minutes and the next summer-time change), and local times
// that a clock change skips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MINUTE, dayStart, iso, localDate, localParts, localToUtc, localToUtcForward, officeClock, weekKey, weeklyBoundaries } from '../src/time.ts';
import { addDays } from '../src/activity/sport.ts';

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

/** Zones west of UTC whose clocks skip a Sunday midnight once a year: that Sunday in 2030, and when it starts (01:00). */
const SKIPPED_SUNDAYS: ReadonlyArray<[tz: string, sunday: string, starts: string]> = [
  ['America/Santiago', '2030-09-08', '2030-09-08T04:00:00Z'],
  ['America/Havana', '2030-03-10', '2030-03-10T05:00:00Z'],
  ['Atlantic/Azores', '2030-03-31', '2030-03-31T01:00:00Z'],
];

test('a skipped time: localToUtc is an hour off (early west of UTC), localToUtcForward is the minute the clock jumps to', () => {
  for (const [tz, sunday, starts] of SKIPPED_SUNDAYS) {
    const [y, mo, d] = sunday.split('-').map(Number);
    assert.equal(localDate(localToUtc(y, mo, d, 0, 0, tz), tz), addDays(sunday, -1), `${tz}: localToUtc gives the Saturday's 23:00`);
    assert.equal(iso(localToUtcForward(y, mo, d, 0, 0, tz)), starts, tz);
    assert.equal(iso(dayStart(sunday, tz)), starts, tz);
  }
  // New York skips 02:00 to 03:00 (07:00 UTC): 02:30 is 01:30 there with localToUtc, 03:00 forward
  assert.equal(iso(localToUtc(2030, 3, 10, 2, 30, 'America/New_York')), '2030-03-10T06:30:00Z');
  assert.equal(iso(localToUtcForward(2030, 3, 10, 2, 30, 'America/New_York')), '2030-03-10T07:00:00Z');
  // east of UTC (Berlin skips 02:00 to 03:00 at 01:00 UTC): 03:30 with localToUtc, 03:00 forward
  assert.equal(iso(localToUtc(2030, 3, 31, 2, 30, 'Europe/Berlin')), '2030-03-31T01:30:00Z');
  assert.equal(iso(localToUtcForward(2030, 3, 31, 2, 30, 'Europe/Berlin')), '2030-03-31T01:00:00Z');
  // a time that exists is the same with both, and a time that occurs twice too (New York's 01:30 in November: the first)
  assert.equal(iso(localToUtcForward(2030, 3, 10, 3, 30, 'America/New_York')), '2030-03-10T07:30:00Z');
  assert.equal(iso(localToUtcForward(2030, 11, 3, 1, 30, 'America/New_York')), iso(localToUtc(2030, 11, 3, 1, 30, 'America/New_York')));
  assert.equal(iso(localToUtcForward(2030, 11, 3, 1, 30, 'America/New_York')), '2030-11-03T05:30:00Z');
});

test('each day of a year starts on its own date, also where a clock change skips its midnight (the Game Master\'s weeks)', () => {
  for (const [tz] of SKIPPED_SUNDAYS) {
    for (let d = '2030-01-01'; d <= '2030-12-31'; d = addDays(d, 1)) {
      const t = dayStart(d, tz);
      assert.equal(localDate(t, tz), d, `${tz} ${d}`);
      assert.ok(localDate(t - MINUTE, tz) < d, `${tz} ${d}: the minute before is the day before`);
    }
  }
});

test('weekly boundaries: a Sunday whose midnight is skipped has its own, on that Sunday, so no week is missed', () => {
  for (const [tz, sunday, starts] of SKIPPED_SUNDAYS) {
    const all = weeklyBoundaries(Date.parse('2030-01-01T12:00:00Z'), Date.parse('2031-01-01T12:00:00Z'), 'sun', '00:00', tz);
    const weeks = all.map((t) => weekKey(t, 'sun', tz));
    assert.equal(all.length, 52, tz);
    assert.equal(new Set(weeks).size, 52, `${tz}: each in its own week`);
    assert.ok(all.every((t) => localParts(t, tz).wd === 'sun'), `${tz}: each on a Sunday`);
    assert.equal(weeks[all.map(iso).indexOf(starts)], sunday, tz);
  }
});
