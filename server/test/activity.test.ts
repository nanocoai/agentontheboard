// Real activity in a sport world (spec/docs/activity.md) and the League numbers (spec/docs/league.md): the sport
// rules' arithmetic, points that top up and never go down, the pay window and the join date, the weekly bonus, the
// monthly award and what the world keeps, the HUD's numbers in the feed, /v0/activity with a person's own sign-in,
// and /api/league for the hosting service only. Every answer validates against the spec. Made-up people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors, BASE_CONFIG } from './helpers.ts';
import { snapshot, delta } from '../src/feed.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import type { Office } from '../src/office.ts';
import { countedMinutes, dayXp, defaultSport, isActive, mondayOf, lastOfMonth, prevMonthFirst, dayName, isDate, kindOf, addDays, sportValueProblem } from '../src/activity/sport.ts';
import { leagueDoc } from '../src/activity/league.ts';

const TUESDAY = '2026-12-08T10:00:00Z';
const sport = (over: Record<string, unknown> = {}, at = TUESDAY) => testOffice({ office: { theme: 'padel' }, ...over }, at);
const ctx = (office: Office, person = 'alice') => ({ office, viewer: { person, member: true, admin: person === 'alice' }, base: 'http://localhost', now: office.now() });
const xp = (office: Office, p: string): number => office.balances().get(p)?.xp ?? 0;
const hc = (date: string, active_minutes: number) => ({ date, active_minutes });

test('a day counts its sources at their percents, rounded down, up to the daily cap', () => {
  const r = defaultSport();
  assert.equal(countedMinutes({ health_connect: 45 }, r), 45);
  assert.equal(countedMinutes({ health_connect: 120 }, r), 90);
  assert.equal(countedMinutes({ photo: 50 }, r), 35, 'a photo minute counts 70 %');
  assert.equal(countedMinutes({ photo: 25, peer: 1 }, r), 18, '17.5 + 0.7, rounded down once');
  assert.equal(countedMinutes({ health_connect: 60, photo: 50 }, r), 90);
  assert.equal(dayXp(45, { ...r, per_minute: 2 }), 90);
  assert.equal(isActive(19, r), false);
  assert.equal(isActive(20, r), true);
  assert.equal(mondayOf('2026-12-08'), '2026-12-07');
  assert.equal(mondayOf('2026-12-13'), '2026-12-07', 'a Sunday ends its week');
  assert.equal(lastOfMonth('2028-02-10'), '2028-02-29');
  assert.equal(prevMonthFirst('2027-01-15'), '2026-12-01');
  assert.equal(dayName('2026-12-08'), 'Tue 8 Dec');
  assert.equal(isDate('2030-02-30'), false);
  assert.equal(kindOf('kitesurfing'), 'other');
  assert.equal(kindOf('padel'), 'padel');
});

test('a day pays its counted minutes; sending it again replaces the record, tops up and never takes back', () => {
  const { office } = sport();
  const A = office.activity, day = '2026-12-08';
  assert.deepEqual(A.save('alice', 'health_connect', [{ date: day, active_minutes: 45, sessions: [{ kind: 'padel', minutes: 45, avg_hr: 131 }] }]), { saved: [day], skipped: [] });
  assert.equal(xp(office, 'alice'), 45);
  A.save('alice', 'health_connect', [hc(day, 30)]);
  assert.equal(A.records('alice', day, day)[0].active_minutes, 30, 'the new record replaces the old one');
  assert.deepEqual(A.records('alice', day, day)[0].sessions, []);
  assert.equal(xp(office, 'alice'), 45, 'points never go down');
  A.save('alice', 'health_connect', [hc(day, 200)]);
  assert.equal(xp(office, 'alice'), 90, 'at most the daily cap');
  const b = office.balances().get('alice')!;
  const lines = b.history.filter((h) => h.rule === 'sport_day');
  assert.equal(lines.length, 1, 'one history line a day');
  assert.equal(lines[0].xp, 90);
  assert.equal(lines[0].text, 'Active 90 min, Tue 8 Dec');
  assert.equal(b.coins, 90, 'coins follow the points');
  // the feed's scores and activity sections are valid with it
  const doc = snapshot(ctx(office)) as any;
  assert.deepEqual(specErrors('feed', doc), []);
  assert.deepEqual(doc.activity.alice.today, { date: day, minutes: 200, counted: 90, active: true, xp: 90 });
  assert.equal(doc.office.levels[0].name, 'Rookie');
});

test('only the pay window changes and pays, and days since joining; uploads skip days after today and before the window', () => {
  const dave = { id: 'dave', kind: 'human', name: 'Dave Example', joined_at: '2026-12-07T09:00:00Z', identities: { demo: 'dave' } };
  const { office, clock } = sport({ people: [...BASE_CONFIG.people, dave] });
  const A = office.activity;
  const before = 'Before the pay window: only today and the 6 days before can change.';
  const r = A.save('bob', 'health_connect', [hc('2026-12-09', 30), hc('2026-11-03', 30), hc('2026-12-01', 30), hc('2026-12-02', 30)]);
  assert.deepEqual(r.saved, ['2026-12-02']);
  assert.deepEqual(r.skipped, [{ date: '2026-12-09', why: 'After today.' }, { date: '2026-11-03', why: before }, { date: '2026-12-01', why: before }]);
  assert.equal(A.records('bob', '2026-12-01', '2026-12-01').length, 0, 'eight days back: not saved');
  assert.equal(A.paid('bob', '2026-12-02'), 30, 'seven days back, today included: paid');
  A.save('dave', 'health_connect', [hc('2026-12-06', 50), hc('2026-12-07', 50)]);
  assert.equal(A.paid('dave', '2026-12-06'), 0, 'before dave joined');
  assert.equal(A.paid('dave', '2026-12-07'), 50);
  // a day the pay window has left cannot change any more, up or down
  clock.set('2026-12-09T10:00:00Z');
  const late = A.save('bob', 'health_connect', [hc('2026-12-02', 0), hc('2026-12-03', 40)]);
  assert.deepEqual(late.skipped, [{ date: '2026-12-02', why: before }]);
  assert.deepEqual(A.records('bob', '2026-12-02', '2026-12-02').map((x) => x.active_minutes), [30]);
  // a world's own sport values: own keys only ("constructor" is not one)
  assert.equal(sportValueProblem('constructor', 5), 'rules.sport.constructor is not a value an admin can set');
  assert.equal(sportValueProblem('__proto__', 5), 'rules.sport.__proto__ is not a value an admin can set');
  assert.equal(sportValueProblem('per_minute', 2), null);
  // an office world counts nothing
  const plain = testOffice({}, TUESDAY).office;
  plain.activity.save('alice', 'health_connect', [hc('2026-12-08', 60)]);
  assert.equal(plain.activity.paid('alice', '2026-12-08'), 0);
});

test('the weekly bonus: once, the day a week reaches its active days; the HUD counts the week and the streaks', () => {
  const { office, clock } = sport({}, '2026-12-03T20:00:00Z');
  const A = office.activity;
  // last week (Nov 23 to 29): five active days in a row up to Sunday
  clock.set('2026-11-29T20:00:00Z');
  A.save('alice', 'health_connect', ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'].map((d) => hc(d, 25)));
  assert.equal(A.paid('alice', '2026-11-29'), 25);
  const bonus = () => office.balances().get('alice')!.history.filter((h) => h.rule === 'sport_week');
  assert.equal(bonus().length, 1, 'four active days paid the bonus');
  assert.equal(bonus()[0].xp, 50);
  assert.equal(bonus()[0].text, 'Weekly goal: 4 active days');
  // this week: three days, then the fourth
  clock.set('2026-12-03T20:00:00Z');
  A.save('alice', 'health_connect', ['2026-11-30', '2026-12-01', '2026-12-02'].map((d) => hc(d, 30)));
  assert.equal(bonus().length, 1);
  let s = A.summary('alice');
  assert.deepEqual(s.week, { start: '2026-11-30', minutes: 90, counted: 90, active_days: 3, goal_days: 4, bonus: false });
  assert.deepEqual(s.streak, { days: 8, weeks: 1 }, 'today is not over: it does not break the streak');
  assert.equal(s.today.active, false);
  A.save('alice', 'health_connect', [hc('2026-12-03', 19)]);
  assert.equal(bonus().length, 1, '19 minutes is not an active day');
  A.save('alice', 'health_connect', [hc('2026-12-03', 21)]);
  assert.equal(bonus().length, 2);
  s = A.summary('alice');
  assert.equal(s.week.bonus, true);
  assert.deepEqual(s.streak, { days: 9, weeks: 2 });
  A.save('alice', 'health_connect', [hc('2026-12-03', 60)]);
  assert.equal(bonus().length, 2, 'once a week');
  // a day without activity breaks the streak the day after
  clock.set('2026-12-05T08:00:00Z');
  s = A.summary('alice');
  assert.equal(s.streak.days, 0);
  assert.equal(s.streak.weeks, 2, 'this week reached its goal');
});

test('the monthly award compares saved month totals once the pay window has left the month; the world keeps two months', () => {
  const { office, clock } = sport({}, '2026-10-20T20:00:00Z');
  const A = office.activity;
  /** The apps' upload each evening, from `from` to `to` (each day sent on the day). */
  const daily = (from: string, to: string, each: Record<string, (d: string) => number>): void => {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      clock.set(`${d}T20:00:00Z`);
      for (const [p, m] of Object.entries(each)) if (m(d)) A.save(p, 'health_connect', [hc(d, m(d))]);
      office.tick();
    }
  };
  daily('2026-10-20', '2026-10-22', { alice: () => 30, bob: (d) => (d === '2026-10-21' ? 30 : 0) });
  const nov = (list: string[], m: number) => (d: string) => (list.includes(d.slice(8)) ? m : 0);
  daily('2026-11-01', '2026-11-30', { alice: nov(['02', '03', '04', '05', '06', '07'], 60), bob: nov(['03', '04'], 40), carol: nov(['05', '06', '07', '08', '09'], 120) });
  assert.deepEqual(A.monthTotal('alice', '2026-10'), { minutes: 90, active: 3 }, 'October was saved when the pay window left it');
  const award = (p: string) => office.balances().get(p)!.history.filter((h) => h.rule === 'sport_month');
  clock.set('2026-12-06T10:00:00Z');
  office.tick();
  assert.equal(award('alice').length, 0, 'November 30 still pays: not yet');
  assert.equal(A.records('alice', '2026-10-01', '2026-10-31').length, 3, 'October stays until November\'s award');
  clock.set('2026-12-07T10:00:00Z');
  office.tick();
  assert.deepEqual(A.monthTotal('alice', '2026-11'), { minutes: 360, active: 6 });
  assert.equal(award('alice').length, 1);
  assert.equal(award('alice')[0].xp, 150);
  assert.equal(award('alice')[0].text, 'Most improved in November: +270 min');
  assert.equal(award('bob').length, 0, 'a gain of 50 is less than 60');
  assert.equal(award('carol').length, 0, 'no active day in October: nothing to improve on');
  assert.equal(A.records('alice', '2026-10-01', '2026-10-31').length, 0, 'October is gone');
  assert.equal(A.records('alice', '2026-11-01', '2026-11-30').length, 6);
  office.tick();
  assert.equal(award('alice').length, 1, 'once');
  // "Delete all my activity" takes the saved totals too
  A.deleteAll('alice');
  assert.deepEqual(A.monthTotal('alice', '2026-11'), { minutes: 0, active: 0 });
});

test('sending last month again, lower, does not win the monthly award', () => {
  // October: alice and bob play 60 minutes every day; November: alice 65, bob the same 60 as before
  const run = (cheat: boolean): { alice: string[]; bob: string[]; rewrite?: { saved: number; skipped: number } } => {
    const { office, clock } = sport({}, '2026-10-01T20:00:00Z');
    const A = office.activity;
    const daily = (from: string, to: string, m: Record<string, number>): void => {
      for (let d = from; d <= to; d = addDays(d, 1)) { clock.set(`${d}T20:00:00Z`); for (const [p, x] of Object.entries(m)) A.save(p, 'health_connect', [hc(d, x)]); office.tick(); }
    };
    daily('2026-10-01', '2026-10-31', { alice: 60, bob: 60 });
    let rewrite;
    if (cheat) {
      // 1 November: bob sends October again, 20 minutes on the 1st and nothing after (the last six days are still in
      // the pay window, so they change; the most they counted stays for the award)
      clock.set('2026-11-01T08:00:00Z');
      const r = A.save('bob', 'health_connect', Array.from({ length: 31 }, (_, i) => hc(addDays('2026-10-01', i), i === 0 ? 20 : 0)));
      rewrite = { saved: r.saved.length, skipped: r.skipped.length };
      assert.deepEqual(A.records('bob', '2026-10-31', '2026-10-31').map((x) => x.active_minutes), [0], 'the record itself changed');
    }
    daily('2026-11-01', '2026-11-30', { alice: 65, bob: 60 });
    clock.set('2026-12-07T10:00:00Z');
    office.tick();
    const award = (p: string) => office.balances().get(p)!.history.filter((h) => h.rule === 'sport_month').map((h) => h.text ?? '');
    return { alice: award('alice'), bob: award('bob'), ...(rewrite ? { rewrite } : {}) };
  };
  assert.deepEqual(run(false), { alice: ['Most improved in November: +90 min'], bob: [] });
  assert.deepEqual(run(true), { alice: ['Most improved in November: +90 min'], bob: [], rewrite: { saved: 6, skipped: 25 } });
});

test('after "Delete all my activity" the monthly award waits for a fair month: the world keeps only the day of the delete', () => {
  /** The award without the delete rule, to show that each case needs it: the deletes are put aside while it runs. */
  const withoutRule = (office: Office, award: (month: string, now?: number) => boolean) => (month: string, now?: number): boolean => {
    const S = office.store, kept = S.all('SELECT person, date FROM activity_deletes');
    S.run('DELETE FROM activity_deletes');
    try { return award(month, now); } finally { for (const r of kept) S.run('INSERT INTO activity_deletes (person, date) VALUES (?, ?)', String(r.person), String(r.date)); }
  };
  /** A world from `start`: each day's uploads at 20:00 and the world's tick, and each person's awards. */
  const world = (start: string, rule = true) => {
    const { office, clock } = sport({}, start);
    const A = office.activity;
    if (!rule) A.awardMonth = withoutRule(office, A.awardMonth.bind(A));
    const daily = (from: string, to: string, m: Record<string, number>): void => {
      for (let d = from; d <= to; d = addDays(d, 1)) { clock.set(`${d}T20:00:00Z`); for (const [p, x] of Object.entries(m)) A.save(p, 'health_connect', [hc(d, x)]); office.tick(); }
    };
    const tickOn = (at: string): void => { clock.set(at); office.tick(); };
    // each person's awards, oldest first (the history is newest first)
    const awards = () => Object.fromEntries(['alice', 'bob'].map((p) => [p, (office.balances().get(p)?.history || []).filter((h) => h.rule === 'sport_month').map((h) => h.text ?? '').reverse()]));
    const deletedOn = (p: string): string | undefined => office.store.get('SELECT date FROM activity_deletes WHERE person = ?', p)?.date as string | undefined;
    return { office, clock, A, daily, tickOn, awards, deletedOn };
  };

  // the review's case: both play 60 minutes a day in October; before October closes bob deletes all, and his phone
  // sends one day of the pay window again, with 20 minutes; in November alice plays 65 a day, bob his usual 60
  const probe = (rule: boolean) => {
    const w = world('2026-10-01T20:00:00Z', rule);
    w.daily('2026-10-01', '2026-10-31', { alice: 60, bob: 60 });
    w.clock.set('2026-10-31T21:00:00Z');
    w.A.deleteAll('bob');
    w.A.save('bob', 'health_connect', [hc('2026-10-31', 20)]);
    assert.equal(w.deletedOn('bob'), '2026-10-31', 'the day of the delete, and nothing else of it');
    w.daily('2026-11-01', '2026-11-30', { alice: 65, bob: 60 });
    w.tickOn('2026-12-07T10:00:00Z');
    assert.deepEqual(w.A.monthTotal('bob', '2026-10'), { minutes: 20, active: 1 }, 'the delete took October');
    return w.awards();
  };
  assert.deepEqual(probe(false), { alice: [], bob: ['Most improved in November: +1780 min'] }, 'without the rule bob wins');
  assert.deepEqual(probe(true), { alice: ['Most improved in November: +90 min'], bob: [] });

  // a delete on 2 November (inside October's pay window) blocks November's award and December's
  const twice = (rule: boolean) => {
    const w = world('2026-10-01T20:00:00Z', rule);
    w.daily('2026-10-01', '2026-10-31', { alice: 60, bob: 60 });
    w.daily('2026-11-01', '2026-11-02', { alice: 64, bob: 40 });
    w.clock.set('2026-11-02T21:00:00Z');
    w.A.deleteAll('bob');
    // his phone sends the pay window again: 27 to 31 October at 60, 1 and 2 November at 40
    w.A.save('bob', 'health_connect', [...['27', '28', '29', '30', '31'].map((d) => hc(`2026-10-${d}`, 60)), hc('2026-11-01', 40), hc('2026-11-02', 40)]);
    w.daily('2026-11-03', '2026-11-30', { alice: 64, bob: 40 });
    w.daily('2026-12-01', '2026-12-31', { alice: 66, bob: 80 });
    w.tickOn('2027-01-07T10:00:00Z');
    const out = w.awards();
    if (rule) {
      assert.equal(w.deletedOn('bob'), '2026-11-02', 'kept while it can block an award');
      w.tickOn('2027-02-07T10:00:00Z');
      assert.equal(w.deletedOn('bob'), '2026-11-02', 'it stays: it blocks no award still to come, but it says which ledger lines came from the deleted activity');
    }
    return out;
  };
  assert.deepEqual(twice(false), { alice: [], bob: ['Most improved in November: +900 min', 'Most improved in December: +1280 min'] }, 'without the rule bob wins both');
  assert.deepEqual(twice(true), { alice: ['Most improved in November: +60 min', 'Most improved in December: +126 min'], bob: [] });

  // a delete in August leaves September and October whole: October's award is bob's
  const w = world('2026-08-15T20:00:00Z');
  w.daily('2026-08-15', '2026-08-20', { bob: 30 });
  w.clock.set('2026-08-20T21:00:00Z');
  w.A.deleteAll('bob');
  w.daily('2026-08-21', '2026-08-31', {});
  w.daily('2026-09-01', '2026-09-30', { alice: 60, bob: 40 });
  w.daily('2026-10-01', '2026-10-31', { alice: 60, bob: 60 });
  w.tickOn('2026-11-07T10:00:00Z');
  assert.deepEqual(w.awards(), { alice: [], bob: ['Most improved in October: +660 min'] });
});

test('the activity section reaches the live socket as a replace; an office world has none', () => {
  const { office } = sport();
  const first = snapshot(ctx(office)) as any;
  office.activity.save('bob', 'health_connect', [hc('2026-12-08', 33)]);
  const d = delta(ctx(office), first.cursor) as any;
  assert.ok(d.replace.activity, 'activity');
  assert.ok(d.replace.scores, 'and scores, as it paid');
  assert.equal(d.replace.activity.bob.today.xp, 33);
  assert.deepEqual(specErrors('live', d), []);
  // a day's turn alone replaces it too
  const { office: o2, clock } = sport();
  o2.tick();
  const s2 = snapshot(ctx(o2)) as any;
  clock.set('2026-12-09T00:01:00Z');
  o2.tick();
  const d2 = delta(ctx(o2), s2.cursor) as any;
  assert.equal(d2.replace.activity.alice.today.date, '2026-12-09');
  // an office world
  const plain = testOffice({}, TUESDAY).office;
  const p0 = snapshot(ctx(plain)) as any;
  plain.changed(['activity']);
  const pd = delta(ctx(plain), p0.cursor) as any;
  assert.equal(pd?.replace?.activity, undefined);
});

// ---- /v0/activity and /api/league over HTTP ----

/** Runs `fn` with a server for `office`, and closes it whatever happens. */
async function serving(office: Office, fn: (s: OfficeServer) => Promise<void>): Promise<void> {
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try { await fn(s); } finally { await s.close(); }
}
async function call(s: OfficeServer, path: string, o: { as?: string; method?: string; body?: unknown; raw?: string; type?: string; auth?: string } = {}): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = { ...(o.as ? { 'x-office-as': o.as } : {}), ...(o.auth ? { authorization: o.auth } : {}), ...(o.body !== undefined || o.raw !== undefined ? { 'content-type': o.type || 'application/json' } : {}) };
  const res = await fetch(s.url + path, { method: o.method || (o.body !== undefined || o.raw !== undefined ? 'POST' : 'GET'), headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)) });
  const text = await res.text();
  let body: any = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body, headers: res.headers };
}

test('/v0/activity: a person sends, reads and deletes their own activity', async () => {
  const { office } = sport({ server: { port: 0 } });
  await serving(office, async (srv) => {
  const up = { source: 'health_connect', days: [{ date: '2026-12-07', active_minutes: 30, sessions: [{ kind: 'padel', minutes: 30, avg_hr: 128 }] }, { date: '2026-12-08', active_minutes: 52, sessions: [{ kind: 'kitesurfing', minutes: 40, distance_m: 5200.4 }] }] };
  assert.deepEqual(specErrors('activity', up, 'upload'), []);
  let r = await call(srv, '/v0/activity', { as: 'alice', body: up });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(specErrors('activity', r.body, 'saved'), []);
  assert.deepEqual(r.body.saved, ['2026-12-07', '2026-12-08']);
  assert.equal(r.body.summary.xp_today, 52);
  assert.equal(r.body.summary.week.active_days, 2);
  r = await call(srv, '/v0/activity?from=2026-12-01&to=2026-12-08', { as: 'alice' });
  assert.equal(r.status, 200);
  assert.deepEqual(specErrors('activity', r.body, 'list'), []);
  assert.equal(r.body.days.length, 2);
  assert.deepEqual(r.body.days[1].sessions, [{ kind: 'other', minutes: 40, distance_m: 5200 }], 'another word is kept as other');
  r = await call(srv, '/v0/activity', { as: 'alice' });
  assert.equal(r.body.from, '2026-11-04', '35 days up to today');
  // nobody reads another person's records: the list is always the caller's
  assert.equal((await call(srv, '/v0/activity', { as: 'bob' })).body.days.length, 0);
  // what is refused, in the spec's error shape
  const refused = async (o: Parameters<typeof call>[2], status: number, code: string, words?: RegExp): Promise<void> => {
    const x = await call(srv, '/v0/activity', o);
    assert.equal(x.status, status, JSON.stringify(x.body));
    assert.deepEqual(specErrors('activity', x.body, 'error'), []);
    assert.equal(x.body.error.code, code);
    if (words) assert.match(x.body.error.message, words);
  };
  await refused({ body: up }, 401, 'unauthorized');
  await refused({ as: 'alice-bot', body: up }, 403, 'forbidden', /Only people/);
  await refused({ as: 'alice', body: { ...up, source: 'photo' } }, 400, 'invalid', /proof posts on the board/);
  await refused({ as: 'alice', body: { ...up, extra: 1 } }, 400, 'invalid', /Unknown field: extra/);
  await refused({ as: 'alice', body: { source: 'health_connect', days: [{ date: '2026-12-08', active_minutes: 1441 }] } }, 400, 'invalid', /days\[0\]\.active_minutes/);
  await refused({ as: 'alice', body: { source: 'health_connect', days: [hc('2026-12-08', 5), hc('2026-12-08', 6)] } }, 400, 'invalid', /twice/);
  await refused({ as: 'alice', body: { source: 'health_connect', days: [{ date: '2026-12-08', active_minutes: 5, sessions: [{ kind: 'Padel!', minutes: 5 }] }] } }, 400, 'invalid', /kind/);
  await refused({ as: 'alice', raw: 'minutes=5', type: 'application/x-www-form-urlencoded' }, 415, 'invalid');
  await refused({ as: 'alice', method: 'PUT', raw: '{}' }, 405, 'method_not_allowed');
  // past the body cap the server stops reading (an answer of 413, or the connection ends before the client sees one)
  const big = await call(srv, '/v0/activity', { as: 'alice', raw: JSON.stringify({ source: 'health_connect', days: [{ date: '2026-12-08', active_minutes: 5, pad: 'x'.repeat(70_000) }] }) }).then((x) => x.status, () => 'closed');
  assert.ok(big === 413 || big === 'closed', String(big));
  // delete all my activity: the records go, the points stay
  const before = xp(office, 'alice');
  r = await call(srv, '/v0/activity', { as: 'alice', method: 'DELETE' });
  assert.equal(r.status, 200);
  assert.deepEqual(specErrors('activity', r.body, 'deleted'), []);
  assert.deepEqual(r.body, { deleted: { days: 2, photos: 0 } });
  assert.equal((await call(srv, '/v0/activity', { as: 'alice' })).body.days.length, 0);
  assert.equal(xp(office, 'alice'), before);
  // at most 20 requests a minute per person
  let last = 0;
  for (let i = 0; i < 21; i++) last = (await call(srv, '/v0/activity', { as: 'carol' })).status;
  assert.equal(last, 429);
  });
  // an office world has no activity
  await serving(testOffice({ server: { port: 0 } }, TUESDAY).office, async (srv) => {
    const p = await call(srv, '/v0/activity', { as: 'alice', body: { source: 'health_connect', days: [hc('2026-12-08', 5)] } });
    assert.equal(p.status, 404);
    assert.equal(p.body.error.code, 'not_found');
  });
});

test('the League numbers: default values, weeks and seasons, only totals', () => {
  const { office, clock } = sport({ office: { theme: 'soccer', max_players: 12 }, rules: { sport: { per_minute: 3 } } }, '2026-12-04T20:00:00Z');
  const A = office.activity;
  A.save('bob', 'health_connect', ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => hc(d, 25)));
  clock.set(TUESDAY);
  A.save('alice', 'health_connect', [hc('2026-12-07', 30), hc('2026-12-08', 120)]);
  const doc = leagueDoc(office) as any;
  assert.deepEqual(specErrors('league', doc), []);
  assert.deepEqual(doc.world, { id: 'test', name: 'Test Office', theme: 'soccer', timezone: 'UTC', players: 3, max_players: 12 });
  assert.equal(doc.activity, true);
  // the default per_minute (1), not the world's 3
  assert.deepEqual(doc.week, { start: '2026-12-07', end: '2026-12-13', players: 3, active_players: 1, points: 120, average_points: 120, active_minutes: 120, active_days: 2 });
  assert.deepEqual(doc.last_week, { start: '2026-11-30', end: '2026-12-06', players: 3, active_players: 1, points: 150, average_points: 150, active_minutes: 100, active_days: 4 });
  assert.deepEqual(doc.season, { start: '2026-12-01', end: '2026-12-31', month: '2026-12', players: 3, active_players: 2, points: 270, average_points: 135, active_minutes: 220, active_days: 6 });
  assert.deepEqual(doc.last_season, { start: '2026-11-01', end: '2026-11-30', month: '2026-11', players: 3, active_players: 0, points: 0, average_points: 0, active_minutes: 0, active_days: 0 });
  assert.equal(JSON.stringify(doc).includes('alice'), false, 'no names');
  // an office world answers with zeros
  const plain = leagueDoc(testOffice({}, TUESDAY).office) as any;
  assert.deepEqual(specErrors('league', plain), []);
  assert.equal(plain.activity, false);
  assert.equal(plain.season.points, 0);
});

test('/api/league answers the hosting service\'s token only', async () => {
  const { office } = sport({ server: { port: 0 } });
  await serving(office, async (srv) => {
  delete process.env.OFFICE_HUB_TOKEN;
  assert.equal((await call(srv, '/api/league', { auth: 'Bearer anything' })).status, 404, 'no token set: no League');
  process.env.OFFICE_HUB_TOKEN = 'hub-token-stand-in';
  const ok = await call(srv, '/api/league', { auth: 'Bearer hub-token-stand-in' });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.deepEqual(specErrors('league', ok.body), []);
  assert.equal((await call(srv, '/api/league', { auth: 'Bearer hub-token-stand-in', method: 'POST', raw: '{}' })).status, 405);
  assert.equal((await call(srv, '/api/league', { as: 'alice' })).status, 401, 'a person\'s sign-in is not the token');
  for (let i = 0; i < 9; i++) assert.equal((await call(srv, '/api/league', { auth: 'Bearer wrong' })).status, 401);
  const blocked = await call(srv, '/api/league', { auth: 'Bearer hub-token-stand-in' });
  assert.equal(blocked.status, 429, 'ten wrong tokens: this address waits a minute');
  }).finally(() => { delete process.env.OFFICE_HUB_TOKEN; });
});
