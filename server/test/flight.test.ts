// The flight (src/flight.ts, spec/docs/flight.md): everybody's points fill one tank, a full tank is launched once, who
// has the office open flies along, and no point is lost or counted twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { testOffice, specErrors, BASE_CONFIG, TestClock } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { Auth } from '../src/auth.ts';
import { ConfigError, loadConfig } from '../src/config.ts';
import { adminEdit } from '../src/admin.ts';
import { delta, etag, snapshot } from '../src/feed.ts';
import { choicesFor } from '../src/halls.ts';
import { LiveHub, type Sock } from '../src/live.ts';
import { Office } from '../src/office.ts';
import type { Viewer } from '../src/types.ts';

// (the halls come from the list: a new one in it changes no test)
const [FIRST] = choicesFor(1, []);

const SPEC = 'agent-office-feed/0.1', NOON = '2026-12-02T12:00:00Z', DAY = 86_400_000;
let n = 0;
const rid = (): string => `flight-action-${++n}`;
const who = (person: string | null): Viewer => ({ person, member: !!person, admin: person === 'alice' });
const ctx = (o: Office, person: string | null = 'bob') => ({ office: o, viewer: who(person), base: 'https://office.example.com', now: o.now() });
const feed = (o: Office, person: string | null = 'bob'): any => { const f = snapshot(ctx(o, person)); assert.deepEqual(specErrors('feed', f), []); return f; };
const flight = (o: Office, person: string | null = 'bob'): any => feed(o, person).flight;

/** Points for somebody (the default rules' claims: a source states them), at a time (default now). */
function earn(o: Office, actor: string, points: number, at = o.now()): void {
  const id = `claim-${++n}`;
  o.ingest('hook', { events: [{ id, kind: 'post', at: new Date(at).toISOString(), actor: `demo:${actor}`, data: { claim: 'press', url: id, points }, subject: { kind: 'doc', ref: id, title: id } }] });
}
/** The points of an activity in a club, as its scorer writes them (activity/activity.ts): there nothing else pays. */
function moved(o: Office, person: string, xp: number, rule = 'sport_day'): void {
  o.store.appendLedger({ id: `moved-${++n}`, person, at: new Date(o.now()).toISOString(), rule, kind: 'earn', xp, coins: 0, text: 'Active', group_key: null });
}
const press = async (o: Office, person: string, A = new Actions(o)): Promise<any> => {
  const r = await A.apply(who(person), { spec: SPEC, id: rid(), type: 'launch' } as never);
  assert.deepEqual(specErrors('actions', r), []);
  return r;
};
const coins = (o: Office, p: string): number => o.balances().get(p)?.coins ?? 0;
/** Every point earned (not a carried-over balance), and where it is: in the flights so far, or in the tank. */
const earned = (o: Office): number => Number(o.store.get("SELECT COALESCE(SUM(xp), 0) AS n FROM ledger WHERE xp > 0 AND rule <> 'opening'")!.n);
const held = (o: Office): number => { const f = flight(o); return f.fuel + f.flown.reduce((s: number, x: any) => s + x.fuel, 0); };
/** The same office after its process stopped: another one on its file. */
const restart = (o: Office, file: string, clock: TestClock): Office => { o.close(); return new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data') }); };

/** A client on the live hub: what it was sent. */
class FakeSock implements Sock {
  state: Sock['state'] = 'open'; record: string | null = null; sent: any[] = [];
  send(text: string): void { this.sent.push(JSON.parse(text)); }
  close(): void { this.state = 'closing'; }
  keep(record: string): void { this.record = record; }
  feeds(): any[] { return this.sent.filter((m) => m.t === 'feed'); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function open(hub: LiveHub, person: string, more: Record<string, unknown> = {}): Promise<FakeSock> {
  const s = new FakeSock();
  hub.opened(s, 'http://localhost');
  await hub.received(s, JSON.stringify({ t: 'hello', token: person, ...more }));
  assert.ok(s.sent.some((m) => m.t === 'welcome'), `${person} is in`);
  return s;
}

test('every point is a litre, whoever earns it; penalties, gifts, spending and a carried-over balance are not', async () => {
  const { office } = testOffice({ opening: { at: '2026-12-01T00:00:00Z', balances: { alice: { xp: 900, gifts: 500 } } } }, NOON);
  try {
    const empty = flight(office);
    assert.deepEqual(empty, { number: 1, goal: 40, fuel: 0, ready: false, since: NOON, by: {}, next: null, flown: [], choices: choicesFor(1, []), built: [] }, 'nobody has earned a point: the smallest goal');
    earn(office, 'bob', 12);
    earn(office, 'alice', 5);
    earn(office, 'alice/bot', 7);
    assert.deepEqual([flight(office).fuel, flight(office).by], [24, { alice: 12, bob: 12 }], "an agent's points are its owner's");
    office.store.appendLedger({ id: 'p1', person: 'bob', at: NOON, rule: 'wait_penalty', kind: 'penalty', xp: -6, coins: 0, group_key: 'w' });
    office.store.appendLedger({ id: 'g1', person: 'bob', at: NOON, rule: 'welcome', kind: 'gift', xp: 0, coins: 100, text: 'Welcome' });
    office.changed(['scores']);
    const A = new Actions(office);
    assert.equal((await A.apply(who('bob'), { spec: SPEC, id: rid(), type: 'buy', item: 'cap' } as never)).ok, true);
    assert.equal(flight(office).fuel, 24, 'a penalty takes no fuel away');
    earn(office, 'bob', 30);
    const full = flight(office);
    assert.deepEqual([full.fuel, full.goal, full.ready, full.by], [54, 40, true, { bob: 42, alice: 12 }], 'the real number, above the goal too');
    assert.deepEqual(feed(office).office.rules.flight, { min: 40, max: 5000, steeper: 10, countdown_seconds: 12, gift: 15 });
    assert.equal(feed(office).office.features.flight, true);
  } finally { office.close(); }
});

test('a launch: one button, a countdown, everybody with the office open flies, and the next tank fills', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    flight(office);
    earn(office, 'alice', 30);
    earn(office, 'bob', 25);
    office.watchers.set('carol', 2);
    office.watchers.set('alice-bot', 1);
    const before = { alice: coins(office, 'alice'), bob: coins(office, 'bob'), carol: coins(office, 'carol') };
    const r = await press(office, 'alice');
    assert.equal(r.ok, true);
    assert.deepEqual(flight(office).next, { id: 'flight-1', number: 1, at: '2026-12-02T12:00:12Z', left_ms: 12_000, by: 'alice', hall: FIRST });
    clock.add(5_000);
    assert.equal(flight(office).next.left_ms, 7_000);
    earn(office, 'carol', 4);
    // two presses make one flight, and the second one comes along
    const again = await press(office, 'bob');
    assert.equal(again.ok, true);
    assert.deepEqual(flight(office).next, { id: 'flight-1', number: 1, at: '2026-12-02T12:00:12Z', left_ms: 7_000, by: 'alice', hall: FIRST });
    assert.equal(office.store.all('SELECT 1 FROM events WHERE kind = ?', 'launched').length, 0, 'not gone yet');

    clock.add(7_000);
    const f = feed(office), t = f.flight;
    assert.deepEqual([t.number, t.goal, t.fuel, t.by, t.since, t.next], [2, 40, 19, { bob: 15, carol: 4 }, '2026-12-02T12:00:12Z', null], 'the oldest litres burned; the rest stays');
    assert.deepEqual(t.flown, [{ id: 'flight-1', number: 1, at: '2026-12-02T12:00:12Z', by: 'alice', crew: ['alice', 'carol', 'bob'], crew_count: 3, fuel: 40 }]);
    for (const p of ['alice', 'bob', 'carol']) assert.equal(coins(office, p) - before[p as keyof typeof before], 15 + (p === 'carol' ? 4 : 0), `${p}: the gift, once`);
    assert.equal(office.balances().get('alice')!.xp, 30, 'no points for flying');
    const gift = f.scores.bob.history.find((h: any) => h.rule === 'flight_gift');
    assert.deepEqual(gift, { at: '2026-12-02T12:00:12Z', rule: 'flight_gift', coins: 15, text: 'Build 1: team bonus' });
    assert.equal(office.store.hasLedger('gift:flight:1:alice-bot'), false, 'an agent is not aboard');

    const e = f.events.filter((x: any) => x.kind === 'launched');
    assert.equal(e.length, 1);
    assert.deepEqual({ ...e[0], id: '' }, { id: '', at: '2026-12-02T12:00:12Z', kind: 'launched', actor: 'alice', subject: { kind: 'other', ref: 'flight-1', title: 'Build 1: The Arcade' }, text: '\u2068Alice\u2069 started build 1: The Arcade. It passed.', source: 'office', visibility: 'public' });
    clock.add(60_000);
    office.tick();
    assert.equal(flight(office).flown.length, 1, 'gone once');
    assert.equal(coins(office, 'bob') - before.bob, 15);
    assert.equal(held(office), earned(office));
  } finally { office.close(); }
});

test('refused in plain words: not full, a guest, an agent, an office without flights', async () => {
  const { office } = testOffice({}, NOON);
  try {
    flight(office);
    earn(office, 'bob', 32);
    assert.deepEqual((await press(office, 'bob')).error, { code: 'locked', message: 'Not enough points to build yet: 32 of 40.' });
    earn(office, 'bob', 8);
    const A = new Actions(office), guest = await A.apply(who(null), { spec: SPEC, id: rid(), type: 'launch' } as never);
    assert.deepEqual(guest.error, { code: 'forbidden', message: 'Sign in as a member of this office to do that.' });
    assert.deepEqual((await press(office, 'alice-bot')).error, { code: 'forbidden', message: 'Agents fill the bar; only people press Build.' });
    assert.equal(flight(office).next, null);
    assert.equal(feed(office, 'bob').viewer.can.includes('launch'), true);
    assert.equal(feed(office, 'alice-bot').viewer.can.includes('launch'), false, 'an agent is not offered it');
    assert.equal(flight(office, null).ready, true, 'a guest sees the tank');
  } finally { office.close(); }

  const off = testOffice({ office: { features: { flight: false } } }, NOON);
  try {
    earn(off.office, 'bob', 100);
    off.office.tick();
    const f = feed(off.office);
    assert.deepEqual([f.flight, f.office.features.flight, f.office.rules.flight, f.viewer.can.includes('launch')], [undefined, false, undefined, false]);
    assert.deepEqual((await press(off.office, 'bob')).error, { code: 'forbidden', message: 'This office turned that off.' });
    assert.equal(off.office.store.kv('flight', null), null, 'nothing kept');
  } finally { off.office.close(); }
});

test('every world has the flight unless its office.yaml says no; only an office and a classroom have floors to walk on', () => {
  for (const [office, on, walk] of [[{ theme: 'soccer' }, true, false], [{ theme: 'padel' }, true, false], [{ theme: 'school' }, true, true], [{ theme: 'office' }, true, true],
    [{ theme: 'padel', features: { flight: false, walk: true } }, false, true]] as const) {
    const t = testOffice({ office }, NOON);
    try {
      const f = snapshot(ctx(t.office, 'alice')) as any; // (in a class only the teacher launches)
      assert.deepEqual([f.office.features.flight, !!f.flight, !!f.office.rules.flight, f.viewer.can.includes('launch'), f.office.features.walk], [on, on, on, on, walk], JSON.stringify(office));
    } finally { t.office.close(); }
  }
});

test("a club has words of its own: a padel club's Journey and its bell, a soccer club's Cup Night and its whistle", async () => {
  const say = (text: string): string => text.replace(/[\u2066-\u2069]/g, '');
  for (const [theme, early, name, told, alone] of [
    ['padel', "The whale's heart is not full yet: 28 of 40.", 'Journey', 'Alice rang the bell for Journey 1, with 3 aboard', 'Journey 2 began'],
    ['soccer', 'The stands are not full yet: 28 of 40.', 'Cup Night', 'Alice whistled for Cup Night 1, with 3 on the pitch', 'Cup Night 2 began'],
  ] as const) {
    const { office, clock, file } = testOffice({ office: { theme }, sources: [] }, NOON);
    let o = office;
    try {
      flight(o);
      moved(o, 'bob', 28); o.changed(['scores']);
      assert.deepEqual((await press(o, 'alice')).error, { code: 'locked', message: early });
      moved(o, 'carol', 28); o.changed(['scores']);
      o.watchers.set('bob', 1);
      o.watchers.set('carol', 1);
      assert.equal((await press(o, 'alice')).ok, true);
      clock.add(12_000);
      const f = feed(o), e = f.events.filter((x: any) => x.kind === 'launched');
      assert.deepEqual([e.length, say(e[0].text), e[0].subject], [1, told, { kind: 'other', ref: 'flight-1', title: `${name} 1` }]);
      for (const p of ['alice', 'bob', 'carol']) assert.deepEqual(f.scores[p].history.find((h: any) => h.rule === 'flight_gift'), { at: '2026-12-02T12:00:12Z', rule: 'flight_gift', coins: 15, text: `${name} 1` });
      assert.equal(held(o), earned(o));

      // who rang left the club before it began: it is told without a name
      moved(o, 'bob', 60); o.changed(['scores']);
      o.watchers.clear();
      assert.equal((await press(o, 'bob')).ok, true);
      writeFileSync(file, readFileSync(file, 'utf8').replace(/ {2}- id: bob\n(?: {4}.*\n)*/, ''));
      clock.add(12_000);
      o = restart(o, file, clock);
      assert.equal(o.ids.people.has('bob'), false);
      assert.equal(feed(o, 'carol').events.findLast((x: any) => x.kind === 'launched').text, alone);
    } finally { o.close(); }
  }
});

test('a club of 3, of 8 and of 12 people who move four times a week gets there about once in two weeks, and one of 50 too', async () => {
  for (const [people, points] of [[3, 28], [8, 28], [12, 28], [12, 40], [50, 40]] as const) {
    const ids = Array.from({ length: people }, (_, i) => `p${i}`);
    const { office, clock } = testOffice({ office: { theme: 'padel' }, sources: [], admins: ['p0'], people: ids.map((id) => ({ id, kind: 'human', name: `Player ${id}` })) }, NOON);
    try {
      const A = new Actions(office), days: number[] = [], tank = (): any => { office.changed(['scores']); office.flight.settle(); return office.flight.doc(who('p0'), office.now()); };
      tank();
      for (let day = 0; day < 16 * 7; day++) {
        // four evenings of forty minutes each week, everybody on their own days (a photo or a teammate's yes counts 70 %), and the week's bonus
        ids.forEach((p, i) => { const k = [0, 2, 3, 5].indexOf((day + i) % 7); if (k >= 0) moved(office, p, points); if (k === 3) moved(office, p, 50, 'sport_week'); });
        const full = tank().ready;
        if (full) { assert.equal((await press(office, 'p0', A)).ok, true); clock.add(12_000); assert.equal(tank().next, null); days.push(day); }
        clock.add(DAY - (full ? 12_000 : 0));
      }
      const what = `${people} people, ${points} points an evening: on the days ${days}`;
      // a new club's first journey is a matter of days: the wait grows with the club's own fortnight
      assert.ok(days[0] <= 1 && days.filter((d) => d < 14).length >= 3, what);
      const waits = days.filter((d) => d >= 21).map((d, i, l) => d - (l[i - 1] ?? days.findLast((x) => x < 21)!)).slice(1);
      assert.ok(waits.length >= 4 && waits.every((w) => w >= 11 && w <= 17), `${what}; the waits ${waits}`);
      const f = tank();
      assert.equal(f.fuel + f.flown.reduce((s: number, x: any) => s + x.fuel, 0), earned(office));
    } finally { office.close(); }
  }
});

test('an event that is scored late counts for the tank that fills now, and no point is ever lost or counted twice', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    flight(office);
    // a made-up year of an office: points of now and of days ago, presses whenever it is full, take-offs seen late
    let seed = 7;
    const dice = (k: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
    let flights = 0;
    for (let i = 0; i < 800; i++) {
      earn(office, ['alice', 'bob', 'carol'][dice(3)], 1 + dice(30), office.now() - dice(3) * DAY);
      clock.add(dice(4 * 3_600_000));
      if (!dice(5) && (await press(office, 'bob')).ok) flights++;
      if (!dice(40)) office.tick();
    }
    clock.add(60_000);
    const f = flight(office);
    assert.ok(flights >= 10 && f.flown.length === flights && f.number === flights + 1, `${flights} presses, tank ${f.number}`);
    assert.equal(f.fuel, f.by.alice + f.by.bob + f.by.carol, 'by adds up to the fuel');
    const all = office.store.all("SELECT id FROM events WHERE kind = 'launched'").length;
    assert.equal(all, f.number - 1, 'one event for each flight');
    assert.equal(held(office), earned(office));
    assert.deepEqual(f.flown.map((x: any) => x.number), f.flown.map((_: any, i: number) => f.number - 1 - i), 'newest first');
  } finally { office.close(); }
});

test('the goal: half of the last 14 days, to the nearest 10, within the limits; kept until the next take-off', async () => {
  const { office, clock, file } = testOffice({ people: BASE_CONFIG.people }, NOON);
  try {
    earn(office, 'bob', 333);
    assert.deepEqual([flight(office).goal, flight(office).fuel], [170, 170], 'the first tank: from the points so far, and full at most');
    earn(office, 'bob', 1000);
    assert.equal(flight(office).goal, 170, 'more points do not move it');
    await press(office, 'bob');
    clock.add(12_000);
    assert.deepEqual([flight(office).goal, flight(office).fuel], [730, 1000], '1,333 points in two weeks, and a tenth more for the floor that is there');
    assert.equal(adminEdit(office, 'rule', { path: 'flight.max', value: 500 }), null);
    assert.equal(flight(office).goal, 500, 'an admin\'s limits count at once');
    assert.match(String(adminEdit(office, 'rule', { path: 'flight.min', value: 501 })), /flight\.min is at most rules\.flight\.max/);
    assert.match(String(adminEdit(office, 'rule', { path: 'flight.countdown_seconds', value: 1 })), /from 5 to 120/);
    assert.match(String(adminEdit(office, 'rule', { path: 'flight.gift', value: 1.5 })), /whole number/);
    assert.equal(loadConfig(file).rules.flight.max, 500, 'the overrides file is still good');
    clock.add(20 * DAY);
    await press(office, 'bob');
    clock.add(12_000);
    assert.deepEqual([flight(office).goal, flight(office).fuel], [40, 500], 'nothing for two weeks: the smallest goal, and the rest is still there');
  } finally { office.close(); }
  for (const flightRules of [{ min: 0 }, { min: 900, max: 800 }, { gift: -1 }, { countdown_seconds: '12' }, null]) {
    assert.throws(() => testOffice({ rules: { flight: flightRules } }), (e: Error) => e instanceof ConfigError && /rules\.flight/.test(e.message), JSON.stringify(flightRules));
  }
});

test('each floor of an office makes the next one a bit more work: a tenth more for each, twice as much at most', async () => {
  const next = async (floors: number, rules = {}): Promise<number> => {
    const { office, clock } = testOffice({ people: BASE_CONFIG.people, rules: { flight: rules } }, NOON);
    try {
      flight(office);
      office.store.setKv('flight:built', Array.from({ length: floors - 1 }, (_, i) => ({ n: i + 1, hall: 'arcade', at: NOON })));
      earn(office, 'bob', 1000);
      await press(office, 'bob');
      clock.add(12_000);
      assert.equal(flight(office).built.length, floors);
      return flight(office).goal;
    } finally { office.close(); }
  };
  assert.deepEqual([await next(1), await next(2), await next(5), await next(10), await next(40)], [550, 600, 750, 1000, 1000]);
  assert.deepEqual([await next(5, { steeper: 0 }), await next(5, { steeper: 50 }), await next(5, { max: 700 })], [500, 1000, 700], 'a rule like the others');
});

test('an office that never flew: the first tank holds the last week, one full tank at most', () => {
  const { office } = testOffice({ office: { features: { flight: false } } }, NOON);
  const t = Date.parse(NOON);
  try {
    // from before the office could fly: the ledger has it all
    const put = (person: string, xp: number, daysAgo: number, rule = 'merge'): void => { office.store.appendLedger({ id: `old-${++n}`, person, at: new Date(t - daysAgo * DAY).toISOString().replace('.000', ''), rule, kind: 'earn', xp, coins: 0 }); };
    put('alice', 400, 20); put('alice', 60, 10); put('bob', 50, 6); put('carol', 30, 2); put('bob', 900, 1, 'opening'); put('carol', 5, 0);
    office.cfg.office.features = {};
    const f = flight(office);
    assert.deepEqual([f.goal, f.fuel, f.by, f.since, f.ready], [70, 70, { bob: 35, carol: 35 }, '2026-11-26T12:00:00Z', true], '145 points in 14 days make the goal; the newest 70 litres are in');
  } finally { office.close(); }
});

test('the server stops during the countdown: the flight goes when it is back, with the same people', async () => {
  const t = testOffice({}, NOON);
  let { office } = t;
  try {
    flight(office);
    earn(office, 'bob', 41);
    office.watchers.set('carol', 1);
    await press(office, 'bob');
    office = restart(office, t.file, t.clock);
    assert.equal(office.watchers.size, 0);
    assert.equal(flight(office).next.number, 1, 'still counting');
    office = restart(office, t.file, t.clock);
    t.clock.add(3 * 3_600_000);
    office.watchers.set('alice', 1);   // came too late
    office.tick();
    const f = flight(office);
    assert.deepEqual([f.number, f.fuel, f.flown[0].at, f.flown[0].crew], [2, 1, '2026-12-02T12:00:12Z', ['bob', 'carol']]);
    assert.equal(office.store.get("SELECT at FROM ledger WHERE id = 'gift:flight:1:carol'")!.at, '2026-12-02T12:00:12Z');
    office = restart(office, t.file, t.clock);
    assert.deepEqual(flight(office), f, 'the same again');
  } finally { office.close(); }
});

test('a clock that was ahead at the press and is set right: the next press counts as new, and the flight goes once', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    flight(office);
    earn(office, 'bob', 45);
    office.watchers.set('carol', 1);
    clock.add(3 * 3_600_000);
    await press(office, 'bob');
    clock.set(NOON);
    assert.deepEqual([flight(office).next.id, flight(office).next.left_ms], ['flight-1', 3 * 3_600_000 + 12_000], 'it would hang for three hours');
    office.watchers.delete('carol');
    clock.add(60_000);
    assert.equal((await press(office, 'alice')).ok, true);
    const next = { id: 'flight-1-1796212872', number: 1, at: '2026-12-02T12:01:12Z', left_ms: 12_000, by: 'alice', hall: FIRST };
    assert.deepEqual(flight(office).next, next);
    // from here on as every flight: a second press comes along, one take-off, one gift each, and nothing at the old time
    clock.add(1_000);
    await press(office, 'bob');
    assert.deepEqual(flight(office).next, { ...next, left_ms: 11_000 });
    clock.add(11_000);
    const f = flight(office);
    assert.deepEqual([f.number, f.fuel, f.next, f.flown.length, f.flown[0].id, f.flown[0].crew], [2, 5, null, 1, next.id, ['alice', 'bob']]);
    clock.add(4 * 3_600_000);
    office.tick();
    assert.deepEqual([flight(office).number, flight(office).flown.length, office.store.all('SELECT 1 FROM events WHERE kind = ?', 'launched').length], [2, 1, 1]);
    assert.equal(office.store.all("SELECT 1 FROM ledger WHERE rule = 'flight_gift'").length, 2);
    assert.equal(held(office), earned(office));
    // the longest countdown that the rules allow is still one that waits
    office.cfg.rules.flight.countdown_seconds = 120;
    earn(office, 'bob', 60);
    await press(office, 'bob');
    office.cfg.rules.flight.countdown_seconds = 12;
    await press(office, 'alice');
    assert.deepEqual([flight(office).next.id, flight(office).next.left_ms, flight(office).next.by], ['flight-2', 120_000, 'bob']);
  } finally { office.close(); }
});

test('two offices keep their own time: each counts by its own clock, never by the machine\'s', async () => {
  const a = testOffice({}, NOON), b = testOffice({ office: { timezone: 'Asia/Tokyo' } }, '2027-03-05T03:00:00Z');
  try {
    for (const t of [a, b]) { flight(t.office); earn(t.office, 'bob', 40); await press(t.office, 'bob'); }
    assert.deepEqual([flight(a.office).next.at, flight(b.office).next.at], ['2026-12-02T12:00:12Z', '2027-03-05T03:00:12Z']);
    a.clock.add(12_000);
    assert.deepEqual([flight(a.office).number, flight(b.office).number], [2, 1], 'one has left, the other still counts down');
    // a press between two seconds: never less time than the countdown says
    b.clock.add(12_000);
    earn(b.office, 'bob', 40);
    b.clock.add(250);
    await press(b.office, 'bob');
    assert.deepEqual(flight(b.office).next, { id: 'flight-2', number: 2, at: '2027-03-05T03:00:25Z', left_ms: 12_750, by: 'bob', hall: choicesFor(2, [FIRST])[0] });
  } finally { a.office.close(); b.office.close(); }
});

test('somebody who leaves the office: their litres stay, their name goes', async () => {
  const { office, clock } = testOffice({ people: [...BASE_CONFIG.people, { id: 'dana', kind: 'human', name: 'Dana Example', identities: { demo: 'dana' } }] }, NOON);
  try {
    flight(office);
    earn(office, 'dana', 45);
    earn(office, 'bob', 5);
    office.watchers.set('carol', 1);
    await press(office, 'dana');
    const leave = (): void => { const people = office.cfg.people.filter((p) => p.id !== 'dana'); office.ids.people.delete('dana'); office.cfg = { ...office.cfg, people, hash: 'without-dana' }; };
    leave();
    let f = flight(office);
    assert.deepEqual([f.fuel, f.by, f.others, f.next.by], [50, { bob: 5 }, 45, undefined]);
    clock.add(12_000);
    f = feed(office);
    assert.deepEqual(f.flight.flown[0], { id: 'flight-1', number: 1, at: '2026-12-02T12:00:12Z', crew: ['carol'], crew_count: 1, fuel: 40 });
    assert.deepEqual([f.flight.fuel, f.flight.by, f.flight.others], [10, { bob: 5 }, 5]);
    const e = f.events.find((x: any) => x.kind === 'launched');
    assert.deepEqual([e.actor, e.text], [undefined, 'Build 1: The Arcade. It passed.']);
    assert.equal(office.store.hasLedger('gift:flight:1:dana'), false);
    assert.equal(held(office), earned(office));
  } finally { office.close(); }
});

test('activity that somebody deleted stays in the tank without their name', () => {
  const { office } = testOffice({ office: { theme: 'soccer', features: { flight: true } } }, NOON);
  try {
    flight(office);
    office.store.appendLedger({ id: 'd1', person: 'bob', at: NOON, rule: 'sport_day', kind: 'earn', xp: 20, coins: 0, group_key: 'd' });
    office.store.appendLedger({ id: 'd2', person: 'bob', at: NOON, rule: 'match', kind: 'earn', xp: 3, coins: 0 });
    office.changed(['scores']);
    assert.deepEqual(flight(office).by, { bob: 23 });
    office.store.run('INSERT INTO activity_deletes (person, date, at, seq) VALUES (?,?,?,?)', 'bob', '2026-12-02', NOON, office.store.ledgerSeq());
    const at = office.cursor();
    office.changed(['scores', 'activity']);
    const f = flight(office);
    assert.deepEqual([f.fuel, f.by, f.others], [23, { bob: 3 }, 20]);
    assert.ok((delta(ctx(office), at) as any).replace.flight, 'and everybody hears it');
  } finally { office.close(); }
});

test('a big office: the section stays small, everything adds up, and one finds oneself in it', async () => {
  const people = Array.from({ length: 1500 }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `Person ${i}`, identities: { demo: `p${i}` } }));
  const { office, clock } = testOffice({ people, admins: ['p0'], rules: { flight: { max: 100 } } }, NOON);
  try {
    flight(office, 'p1');
    office.store.tx(() => { for (let i = 0; i < 1500; i++) office.store.appendLedger({ id: `m${i}`, person: `p${i}`, at: NOON, rule: 'merge', kind: 'earn', xp: 2 + (i % 7), coins: 0 }); });
    office.changed(['scores']);
    for (let i = 0; i < 1500; i++) office.watchers.set(`p${i}`, 1);
    const weak = 'p1400', f = flight(office, weak);
    assert.equal(Object.keys(f.by).length, 201, 'the 200 who put in most, and oneself');
    assert.equal(f.by[weak], 2);
    assert.equal(Object.keys(flight(office, 'p6').by).length, 200);
    assert.equal(Object.values(f.by as Record<string, number>).reduce((a, b) => a + b, 0) + f.others, f.fuel);
    for (let i = 0; i < 60; i++) { assert.equal((await press(office, `p${i}`)).ok, true); clock.add(12_000); }
    const g = flight(office, weak);
    assert.equal(g.flown.length, 50);
    assert.deepEqual([g.flown[0].crew.length, g.flown[0].crew_count, g.flown[0].crew[0], g.flown[0].by], [50, 1500, 'p59', 'p59']);
    assert.ok(g.flown[0].crew.length === 50 && flight(office, 'p120').flown[0].crew.includes('p120'), 'the viewer is among the names');
    const bytes = JSON.stringify(g).length;
    assert.ok(bytes < 40_000, `${bytes} bytes`);
    assert.ok(JSON.stringify(office.store.kv('flight:flown', null)).length < 120_000);
    assert.equal(Number(office.store.get("SELECT COUNT(*) AS n FROM ledger WHERE rule = 'flight_gift'")!.n), 60 * 1500);
  } finally { office.close(); }
});

test('the live clients hear of it: points, the press at once, who comes aboard, the lift-off; not a purchase', async () => {
  const { office, clock } = testOffice({}, NOON);
  const hub = new LiveHub(office, new Auth(office), { timers: false });
  try {
    const bob = await open(hub, 'bob');
    earn(office, 'bob', 60);
    await sleep(260);
    assert.deepEqual([bob.feeds().at(-1).replace.flight.fuel, bob.feeds().at(-1).replace.flight.ready], [60, true]);
    bob.sent = [];
    const A = new Actions(office);
    assert.equal((await A.apply(who('bob'), { spec: SPEC, id: rid(), type: 'buy', item: 'cap' } as never)).ok, true);
    await sleep(260);
    assert.ok(bob.feeds().some((m) => m.replace.scores) && !bob.feeds().some((m) => m.replace.flight), 'a purchase moves scores, not the tank');

    bob.sent = [];
    const pressed = Date.now();
    assert.equal((await press(office, 'bob', A)).ok, true);
    while (!bob.feeds().length && Date.now() - pressed < 2000) await sleep(5);
    assert.ok(Date.now() - pressed < 1000, 'at once');
    assert.equal(bob.feeds()[0].replace.flight.next.number, 1);
    assert.deepEqual(specErrors('live', bob.feeds()[0]), []);
    assert.equal(office.nextDue(), office.now() + 12_000, 'a host that sleeps between its jobs wakes for the lift-off');

    clock.add(11_000);
    const carol = await open(hub, 'carol');
    assert.equal(carol.feeds()[0].full.flight.next.left_ms, 1000);
    const quiet = await open(hub, 'alice', { watching: false });
    clock.add(1000);
    // the lift-off, found by a client that connects: it hears of it once, in its first feed
    bob.sent = [];
    const late = await open(hub, 'alice');
    assert.deepEqual(late.feeds()[0].full.flight.flown[0].crew, ['bob', 'carol'], 'alice had the office in the background, and came too late');
    await sleep(260);
    assert.equal(late.feeds().filter((m) => m.events?.some((e: any) => e.kind === 'launched')).length, 0, 'not a second time');
    const m = bob.feeds().find((x) => x.events?.some((e: any) => e.kind === 'launched'));
    assert.deepEqual([m.replace.flight.number, m.replace.scores.bob.coins], [2, 60 - 25 + 15], 'the new tank, the gift and the event together');
    assert.ok(quiet.feeds().length > 0);
  } finally { hub.close(); office.close(); }
});

test('nobody reads a flight that should be gone: the tag and a delta take it off first', async () => {
  const { office, clock } = testOffice({}, NOON);
  try {
    flight(office);
    earn(office, 'bob', 40);
    await press(office, 'bob');
    const at = office.cursor(), tag = etag(ctx(office));
    clock.add(11_999);
    assert.equal(etag(ctx(office)), tag);
    clock.add(1);
    const d = delta(ctx(office), at) as any;
    assert.deepEqual([d.replace.flight.number, d.events.map((e: any) => e.kind)], [2, ['launched']]);
    assert.equal(d.cursor, office.cursor(), 'its cursor has it too');
    assert.notEqual(etag(ctx(office)), tag);
    assert.equal(delta(ctx(office), d.cursor), null);
    // a press after the time: the old flight leaves first, and the new tank is not full
    earn(office, 'bob', 40);
    await press(office, 'bob');
    clock.add(12_000);
    assert.deepEqual((await press(office, 'bob')).error?.message, 'Not enough points to build yet: 0 of 50.');
    assert.equal(flight(office).number, 3, 'the refusal undid nothing');
  } finally { office.close(); }
});
