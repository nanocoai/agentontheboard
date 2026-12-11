// Player stats (spec/docs/matches.md, contract 4): from the 28 office days before the day, and the weekly streak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats, paceOf, addDays, statsFrom, type DayActivity } from '../src/matches/stats.ts';
import { specErrors } from './helpers.ts';

const AS_OF = '2030-01-14';   // a Monday
const day = (back: number, kind: string, minutes: number): DayActivity => ({ date: addDays(AS_OF, -back), minutes, sessions: [{ kind, minutes }] });
/** n weeks before AS_OF of the same plan: [day of week from Monday, kind, minutes]. */
function weeks(plan: Array<[number, string, number]>, n = 4): DayActivity[] {
  const out: DayActivity[] = [];
  for (let w = 1; w <= n; w++) for (const [dow, kind, min] of plan) out.push({ date: addDays(AS_OF, -7 * w + dow), minutes: min, sessions: [{ kind, minutes: min }] });
  return out;
}

test('stats: nothing done is 15 everywhere; 150 minutes a week of mixed exercise is about 65 to 75', () => {
  assert.deepEqual(computeStats([], AS_OF), { stamina: 15, speed: 15, power: 15, form: 15, overall: 15, streak: 0, minutes: 0, active_days: 0, as_of: AS_OF });
  const mixed = computeStats(weeks([[0, 'running', 30], [2, 'cycling', 45], [4, 'running', 30], [5, 'strength', 45]]), AS_OF);
  assert.ok(mixed.overall >= 65 && mixed.overall <= 75, JSON.stringify(mixed));
  assert.equal(mixed.minutes, 600);
  assert.equal(mixed.active_days, 16);
  assert.equal(mixed.streak, 4);
  assert.deepEqual(specErrors('feed', mixed, 'playerStats'), []);
  const lots = computeStats(weeks([[0, 'soccer', 60], [1, 'running', 60], [3, 'padel', 90], [5, 'strength', 60], [6, 'running', 30]]), AS_OF);
  assert.ok(lots.overall > 80 && lots.overall <= 99 && Object.values(lots).every((v) => typeof v !== 'number' || v >= 0));
  for (const k of ['stamina', 'speed', 'power', 'form', 'overall'] as const) assert.ok(lots[k] >= 1 && lots[k] <= 99);
});

test('stats: quick sports make speed, strength makes power; minutes outside a session count half for speed', () => {
  const run = computeStats([day(1, 'running', 60), day(2, 'running', 60), day(3, 'running', 60)], AS_OF);
  const walk = computeStats([day(1, 'walking', 60), day(2, 'walking', 60), day(3, 'walking', 60)], AS_OF);
  const gym = computeStats([day(1, 'strength', 60), day(2, 'strength', 60), day(3, 'strength', 60)], AS_OF);
  const loose = computeStats([{ date: addDays(AS_OF, -1), minutes: 60 }, { date: addDays(AS_OF, -2), minutes: 60 }, { date: addDays(AS_OF, -3), minutes: 60 }], AS_OF);
  assert.equal(run.stamina, walk.stamina, 'the same minutes, the same stamina');
  assert.ok(run.speed > loose.speed && loose.speed > walk.speed, `${run.speed} > ${loose.speed} > ${walk.speed}`);
  assert.ok(gym.power > run.power, 'strength counts extra for power');
  assert.equal(paceOf('running_treadmill'), 'quick');
  assert.equal(paceOf('Strength Training'), 'strength');
  assert.equal(paceOf('walking'), 'slow');
  assert.equal(paceOf('cycling'), 'steady');
  assert.equal(paceOf('other'), 'steady');
});

test('stats: the window is the 28 days before as_of; today and older days are left out; a day counts 120 at most', () => {
  const base = computeStats([day(1, 'running', 60)], AS_OF);
  assert.deepEqual(computeStats([day(1, 'running', 60), day(0, 'running', 600), day(-3, 'running', 60)], AS_OF), base, 'today and later days do not count');
  assert.deepEqual(computeStats([day(1, 'running', 60), day(29, 'running', 300)], AS_OF).stamina, base.stamina, 'older than 28 days: not in the window');
  assert.equal(computeStats([day(1, 'running', 60), day(28, 'running', 60)], AS_OF).minutes, 120, 'the 28th day before is in');
  assert.equal(computeStats([day(1, 'running', 500)], AS_OF).minutes, 120, 'a day counts at most 120 minutes');
  // two records for one day (two sources) add up
  assert.equal(computeStats([day(1, 'running', 30), day(1, 'padel', 40)], AS_OF).minutes, 70);
  // the stats look back 27 weeks for the streak
  assert.equal(statsFrom(AS_OF), addDays(AS_OF, -189));
});

test('stats: the streak is full weeks with 4 active days; the running week counts once it has them, and never breaks it', () => {
  const four: Array<[number, string, number]> = [[0, 'running', 30], [1, 'running', 30], [2, 'running', 30], [3, 'running', 30]];
  assert.equal(computeStats(weeks(four, 3), AS_OF).streak, 3);
  // as_of on a Thursday: this week has Mon to Wed (3 days): the streak is the 3 full weeks before
  const thu = addDays(AS_OF, 3);
  const days = [...weeks(four, 3), day(0, 'running', 30), day(-1, 'running', 30), day(-2, 'running', 30)];
  assert.equal(computeStats(days, thu).streak, 3);
  // and once this week has its 4 days, it counts
  assert.equal(computeStats([...days, { date: thu, minutes: 30 }], addDays(thu, 1)).streak, 4);
  // a week with too few days ends it
  const broken = [...weeks(four, 1), ...weeks([[0, 'running', 30]], 2).filter((d) => d.date < addDays(AS_OF, -7)), ...weeks(four, 4).filter((d) => d.date < addDays(AS_OF, -14))];
  assert.equal(computeStats(broken, AS_OF).streak, 1);
  // a short day is not active (under 20 minutes), and the rules may set the active day and the week's days
  assert.equal(computeStats(weeks([[0, 'running', 15], [1, 'running', 15], [2, 'running', 15], [3, 'running', 15]], 2), AS_OF).streak, 0);
  assert.equal(computeStats(weeks([[0, 'running', 15], [1, 'running', 15]], 2), AS_OF, { day_cap: 120, active_minutes: 10, week_days: 2 }).streak, 2);
});

test('stats: form follows the last week and the streak', () => {
  const lately = computeStats([day(1, 'running', 60), day(2, 'running', 60), day(3, 'running', 60)], AS_OF);
  const before = computeStats([day(15, 'running', 60), day(16, 'running', 60), day(17, 'running', 60)], AS_OF);
  assert.equal(lately.stamina, before.stamina);
  assert.ok(lately.form > before.form + 20, `${lately.form} vs ${before.form}`);
});
