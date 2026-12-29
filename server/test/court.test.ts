// People of a club play together: the server's rooms, over the same hub as on the wire, with a clock that the test turns.
// How the game itself looks on several pages over bad lines: web/clubs/test/server-line.test.mjs.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Actions } from '../src/actions.ts';
import { Auth } from '../src/auth.ts';
import { version } from '../src/court/rules/line.js';
import { LEVELS, rules as padel } from '../src/court/rules/padel.js';
import { rules as soccer } from '../src/court/rules/soccer.js';
import { snapshot } from '../src/feed.ts';
import { LiveHub, RELAY_LIMITS, type Sock } from '../src/live.ts';
import type { Office } from '../src/office.ts';
import { iso } from '../src/time.ts';
import { BASE_CONFIG, specErrors, testOffice } from './helpers.ts';

class Socket implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  bufferedAmount = 0;
  code = 0;
  messages: any[] = [];
  keep(record: string): void { this.record = record; }
  close(code = 1000): void { this.state = 'closed'; this.code = code; }
  send(text: string): void { this.messages.push(JSON.parse(text)); }
  /** what came of the game since the last look */
  get play(): any[] { const l = this.messages.filter((m) => m.t === 'play'); this.messages = this.messages.filter((m) => m.t !== 'play'); return l; }
  of(op: string): any[] { return this.messages.filter((m) => m.t === 'play' && m.op === op); }
}
const PEOPLE = [...BASE_CONFIG.people, ...['dora', 'eli', 'fern', 'gus', 'hana', 'ivan'].map((id) => ({ id, kind: 'human', name: id, joined_at: '2026-01-01T00:00:00Z' })),
  { id: 'coach', kind: 'human', name: 'Coach', player: false }, { id: 'robot', kind: 'agent', name: 'Robot', player: true }, { id: 'hidden', kind: 'human', name: 'Hidden', shown: false }];
const V = { padel: version(padel), soccer: version(soccer) };

function club(t: TestContext, theme: 'padel' | 'soccer' | 'office' = 'padel', over: Record<string, unknown> = {}) {
  const { office, clock } = testOffice({ office: { theme }, people: PEOPLE, ...over }), time = { t: 0, work: null as null | (() => void), begun: 0 };
  const turn = { now: () => time.t, every: (_ms: number, work: () => void) => { time.work = work; time.begun++; return () => { if (time.work === work) time.work = null; }; } };
  const auth = new Auth(office), hub = () => new LiveHub(office, auth, { timers: false, clock: turn }), actions = new Actions(office);
  let live = hub(), n = 0;
  t.after(() => { live.close(); office.close(); });
  const open = async (token: string) => {
    const s = new Socket();
    live.opened(s, 'http://localhost');
    await live.received(s, JSON.stringify({ t: 'hello', token, watching: false }));
    assert.equal(s.messages[0]?.t, 'welcome');
    return s;
  };
  const send = (s: Socket, op: string, more = {}) => live.received(s, JSON.stringify({ t: 'play', op, ...more }));
  const join = (s: Socket, room = 'open', more = {}) => send(s, 'join', { v: theme === 'soccer' ? V.soccer : V.padel, room, ...more });
  /** the time goes on; people show that they are there */
  const run = (seconds: number, here: Socket[] = [], until?: () => boolean) => {
    for (let ms = 0; ms < seconds * 1000 && !until?.(); ms += 16) {
      time.t += 16;
      clock.add(16);
      if (ms % 512 === 0) for (const s of here) send(s, 'h', { k: 0 });
      time.work?.();
    }
  };
  const act = async (person: string, a: Record<string, unknown>) => actions.apply({ person, member: true, admin: false }, { spec: 'agent-office-feed/0.1', id: `action-${String(++n).padStart(6, '0')}`, ...a } as never);
  const coins = (p: string) => office.balances().get(p)?.coins ?? 0;
  const give = (p: string, c: number) => { office.store.appendLedger({ id: `test:${p}:${++n}`, person: p, at: iso(clock.now()), rule: 'gift', kind: 'gift', xp: 0, coins: c, text: 'A gift', group_key: null }); office.changed(['scores']); };
  /** alice asks bob, and he says yes */
  const bet = async (stake: number, a = 'alice', b = 'bob') => {
    assert.equal((await act(a, { type: 'challenge', person: b, stake })).ok, true);
    const id = String(office.store.get("SELECT id FROM challenges WHERE state = 'open' AND from_p = ?", a)!.id);
    assert.equal((await act(b, { type: 'accept', challenge: id })).ok, true);
    return id;
  };
  const state = (id: string) => String(office.store.get('SELECT state FROM challenges WHERE id = ?', id)!.state);
  const rows = (id: string) => ({
    result: office.store.all('SELECT * FROM match_results WHERE challenge = ?', id).map((r) => ({ ...r })),
    ledger: office.store.all('SELECT id, person, rule, kind, xp, coins, text FROM ledger WHERE id LIKE ?', `match:${id}%`).map((r) => ({ ...r })),
    owes: office.store.all('SELECT person, to_p, state FROM owes WHERE id = ?', `o_${id}`).map((r) => ({ ...r })),
    reports: office.store.all('SELECT * FROM match_reports WHERE challenge = ?', id).length,
  });
  const news = (kind: string) => office.store.all('SELECT * FROM events WHERE kind = ?', kind).length;
  const courts = () => office.courts;
  /** the server starts again: another hub on the same store, and nobody's socket is known any more */
  const restart = () => { live.close(); live = hub(); };
  return { office, clock, time, open, send, join, run, act, coins, give, bet, state, rows, news, courts, restart, get live() { return live; } };
}
/** the whole feed, as somebody gets it */
const feed = (office: Office, person = 'alice') => snapshot({ office, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any;

for (const theme of ['padel', 'soccer'] as const) test(`${theme}: everybody of the club sits down in the open room, side by side against each other, and all of it is as the spec says`, async (t) => {
  const { open, join, run, send, courts, time, office } = club(t, theme), rules = theme === 'padel' ? padel : soccer, a = await open('alice'), b = await open('bob');
  assert.equal(time.work, null, 'no timer while nobody plays');
  join(a);
  const [hello, people] = a.play;
  assert.equal(hello.op, 'hello');
  assert.deepEqual([hello.room, hello.id, hello.level, hello.able.filter(Boolean).length], ['open', 'open', 'normal', 1]);
  assert.deepEqual(people, { t: 'play', op: 'people', list: [{ person: 'alice', seats: hello.seats }] });
  assert.ok(time.work, 'now it runs');
  join(b);
  run(1, [a, b]);
  const second = b.play, [hi] = second;
  assert.equal(hi.op, 'hello');
  assert.notEqual(rules.sides[hi.seats[0]], rules.sides[hello.seats[0]], 'on the other side');
  assert.ok(hi.tick > hello.tick);
  const words = second.filter((m) => m.op === 'now');
  assert.ok(words.length >= 18 && words.length <= 21, `${words.length} words in a second`);
  assert.ok(words.filter((m) => m.game).length <= 3, 'the whole game only now and then');
  send(a, 'h', { k: hi.tick, r: hi.tick, l: [[hi.tick, [100, -100, 1]]] });
  send(a, 'mood', { k: 3 });
  run(0.2, [a, b]);
  const all = [hello, people, ...second, ...a.play, ...b.play];
  assert.ok(all.some((m) => m.h?.some((c: number[]) => c[1] === hello.seats[0])), 'everybody hears of her hands');
  assert.deepEqual(all.find((m) => m.op === 'mood'), { t: 'play', op: 'mood', seat: hello.seats[0], k: 3 });
  for (const m of all) assert.deepEqual(specErrors('live', m), [], JSON.stringify(m).slice(0, 200));
  assert.deepEqual(courts()[0].seats.filter(Boolean), ['alice']);
  run(4, [a, b]);
  assert.deepEqual(courts()[0].seats.filter(Boolean).sort(), ['alice', 'bob'], 'the feed knows it a few seconds later');
  assert.deepEqual(specErrors('feed', feed(office)), []);
  assert.deepEqual(feed(office, 'carol').live.courts, courts());
  send(b, 'leave');
  send(a, 'leave');
  assert.equal(time.work, null, 'nobody plays: no timer');
  assert.deepEqual(courts(), []);
  assert.equal(feed(office).live.courts, undefined);
});

test('who may not play: guests, robots, whoever the club does not show, and nobody outside a club', async (t) => {
  const c = club(t), code = async (who: string, room?: string, more = {}) => { const s = await c.open(who); c.join(s, room, more); const [m] = s.play; assert.deepEqual(specErrors('live', m), []); return m.op === 'no' ? m.code : m.op; };
  for (const who of ['nobody', 'coach', 'robot', 'hidden']) assert.equal(await code(who), 'forbidden', who);
  assert.equal(await code('alice', 'open', { v: 'padel-0.1' }), 'old');
  for (const room of ['', 'open-1', 'open-13', 'closed', 'bet:', 'bet:../x', 'alone', 5 as unknown as string]) assert.equal(await code('alice', room), 'forbidden', String(room));
  assert.equal(await code('alice', 'open-12'), 'hello');
  const office = club(t, 'office'), s = await office.open('alice');
  office.join(s);
  assert.equal(s.play[0].code, 'unavailable');
  const off = club(t, 'padel', { office: { theme: 'padel', features: { matches: false } } }), q = await off.open('alice');
  off.join(q);
  assert.equal(q.play[0].code, 'unavailable');
});

test('a full room: the next one opens, and later people fill the fullest', async (t) => {
  const { open, join, run, send, courts, clock, live, time } = club(t), names = ['alice', 'bob', 'carol', 'dora', 'eli'], s = await Promise.all(names.map(open));
  for (const x of s) { join(x); run(0.1); }
  assert.deepEqual(s.map((x) => x.of('hello')[0].id), ['open', 'open', 'open', 'open', 'open-2']);
  assert.deepEqual(s.map((x) => x.of('hello')[0].seats[0]), [0, 2, 1, 3, 0], 'the side with fewer people first');
  send(s[1], 'leave');
  const f = await open('fern');
  join(f);
  run(0.1);
  assert.deepEqual([f.of('hello')[0].id, f.of('hello')[0].seats], ['open', [2]], 'there a place is free again');
  const g = await open('gus');
  join(g, 'open-2');
  run(5, [...s, f, g]);
  assert.equal(g.of('hello')[0].id, 'open-2');
  assert.deepEqual(courts().map((c) => [c.id, c.seats]), [['open', ['alice', 'carol', 'fern', 'dora']], ['open-2', ['eli', null, 'gus', null]]]);
  for (const x of [...s, f, g]) send(x, 'leave');
  // a minute without people, and the game is gone: the next one begins anew
  clock.add(61_000);
  live.sweep();
  const h = await open('hana');
  time.t += 61_000;
  join(h);
  assert.deepEqual([h.of('hello')[0].tick, h.of('hello')[0].id], [0, 'open']);
});

test('twelve rooms at most, then the club is full', async (t) => {
  const { office, open, join } = club(t), s = await open('alice');
  for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) office.ids.people.set(`x${i}-${k}`, { ...office.ids.people.get('bob')!, id: `x${i}-${k}` });
  for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) { const x = await open(`x${i}-${k}`); join(x); assert.equal(x.of('no').length, 0); }
  join(s);
  assert.equal(s.play[0].code, 'full');
});

test('one place for one person: the newest device has it, at the same seat', async (t) => {
  const { open, join, run, live, courts } = club(t), b = await open('bob'), one = await open('alice'), two = await open('alice');
  join(b);
  join(one);
  run(0.1);
  const { seats } = one.of('hello')[0];
  join(two);
  run(0.1);
  assert.deepEqual(two.of('hello')[0].seats, seats);
  assert.equal(one.play.at(-1).code, 'busy');
  one.messages = [];
  run(1, [one, b, two]);
  assert.deepEqual(one.play.map((m) => m.code), ['lost'], 'it hears no more of the game');
  live.closed(one);
  run(5, [b, two]);
  assert.deepEqual(courts()[0].seats.filter(Boolean).sort(), ['alice', 'bob']);
  // the line breaks and comes back: the same seat again
  live.closed(two);
  run(5, [b]);
  assert.deepEqual(courts()[0].seats.filter(Boolean), ['bob']);
  const three = await open('alice');
  join(three);
  run(0.1);
  assert.deepEqual(three.of('hello')[0].seats, seats);
  // asked again on the same socket: the whole game again, nothing else
  three.messages = [];
  join(three);
  run(0.1);
  assert.deepEqual(three.of('hello')[0].seats, seats);
  assert.equal(three.of('no').length, 0);
});

test('two people at one screen in the open room, never in a bet', async (t) => {
  const { open, join, send, run, bet, give } = club(t), a = await open('alice'), b = await open('bob');
  join(a, 'open', { count: 2, side: 1 });
  assert.deepEqual(a.of('hello')[0].seats, [2, 3]);
  join(b);
  run(0.1);
  assert.deepEqual(b.of('hello')[0].seats, [0]);
  send(b, 'more');
  send(b, 'more');
  run(0.1);
  assert.deepEqual(b.of('people').at(-1).list, [{ person: 'alice', seats: [2, 3] }, { person: 'bob', seats: [0, 1] }]);
  send(a, 'less');
  send(b, 'less');
  send(b, 'seat', { seat: 2 });
  send(b, 'seat', { seat: 3 });
  run(0.1);
  assert.deepEqual(b.of('people').at(-1).list, [{ person: 'alice', seats: [2] }, { person: 'bob', seats: [3] }], 'a free seat, and only that');
  give('alice', 100);
  give('bob', 100);
  const id = await bet(10);
  for (const x of [a, b]) { x.messages = []; join(x, `bet:${id}`, { count: 2, side: 1 }); }
  for (const op of ['more', 'less', 'seat']) send(a, op, { seat: 1 });
  run(0.1);
  assert.deepEqual([a.of('hello')[0].seats, b.of('hello')[0].seats], [[0], [2]], 'whoever asked first stands on side 0');
  assert.deepEqual(a.of('people').at(-1).list, [{ person: 'alice', seats: [0] }, { person: 'bob', seats: [2] }]);
});

test('too many or too big messages are dropped, and whoever floods is closed', async (t) => {
  const { open, join, send, run, live, clock } = club(t), a = await open('alice'), b = await open('bob');
  join(a);
  join(b);
  run(0.1);
  await live.received(b, JSON.stringify({ t: 'play', op: 'h', k: 1, l: 'x'.repeat(RELAY_LIMITS.playBytes) }));
  assert.equal(b.messages.at(-1).t, 'error');
  for (let i = 0; i < 400 && a.state === 'open'; i++) { send(a, 'h', { k: 5 }); if (i % 20 === 0) clock.add(10); }
  assert.equal(a.code, 4429);
  run(5, [b]);
  assert.equal(b.state, 'open');
  assert.deepEqual(b.of('people').at(-1).list, [{ person: 'bob', seats: [2] }]);
});

test('whoever does nothing for five minutes gives the seat to a robot; whoever leaves the club goes at once', async (t) => {
  const { open, join, run, live, office, courts } = club(t), a = await open('alice'), b = await open('bob');
  join(a);
  join(b);
  let k = 0, told = 0;
  const last = () => b.of('now').at(-1)?.tick ?? 0;
  // a page says all the time which words it has: without that the server leaves words out
  const move = () => live.received(b, JSON.stringify({ t: 'play', op: 'h', k: last(), r: last(), l: [[last(), [++k % 100, 0, 0]]] }));
  for (let m = 0; m < 21; m++) { for (let i = 0; i < 15; i++) { run(1, [a]); move(); b.messages = b.messages.slice(-30); } live.sweep(); if (a.of('no').some((x) => x.code === 'nobody')) told ||= m + 1; a.messages = []; b.messages = b.messages.slice(-30); }
  assert.equal(told, 20, 'after five minutes, not before');
  assert.deepEqual(courts()[0].seats.filter(Boolean), ['bob'], 'he moved');
  office.ids.people.delete('bob');
  live.sweep();
  assert.deepEqual(courts(), []);
});

test('a bet: both must be here; the server plays it to the end and settles it once, just as a told result does', async (t) => {
  const c = club(t), { open, join, run, bet, give, coins, state, rows, courts, office, act, news, send, time } = c, a = await open('alice'), b = await open('bob'), x = await open('carol');
  give('alice', 100);
  give('bob', 100);
  const id = await bet(30), room = `bet:${id}`;
  join(x, room);
  assert.equal(x.play[0].code, 'forbidden', 'only the two');
  join(b, room);
  const [wait] = b.play;
  assert.deepEqual([wait.op, Date.parse(wait.until)], ['wait', office.now() + 180_000]);
  assert.deepEqual(specErrors('live', wait), []);
  assert.deepEqual(courts(), [{ id: room, seats: [null, null, 'bob', null], score: [0, 0], waiting: true }]);
  assert.deepEqual(specErrors('feed', feed(office)), []);
  assert.equal(time.work, null, 'nobody plays yet');
  join(b, room);
  assert.equal(b.play[0].op, 'wait', 'asked again: still waiting');
  join(a, room);
  run(0.1);
  assert.deepEqual([a.of('hello')[0].seats, b.of('hello')[0].seats, b.of('hello')[0].tick], [[0], [2], 0]);
  assert.equal((await act('alice', { type: 'match_result', match: id, winner: 'alice', score: '5–0', mode: 'live' })).error?.message, 'This match is on the court now: the server keeps the score.');
  c.clock.add(80 * 3_600_000);
  office.tick();
  assert.equal(state(id), 'accepted', 'a game that is on does not expire');
  const over = () => a.of('over').length > 0;
  run(1800, [a, b], over);
  assert.ok(over(), 'it has an end');
  const { result, coins: won } = a.of('over')[0], loss = b.of('over')[0].coins, win = result.side === 0 ? 'alice' : 'bob', lose = win === 'alice' ? 'bob' : 'alice';
  assert.deepEqual(specErrors('live', a.of('over')[0]), []);
  assert.deepEqual([won, loss], win === 'alice' ? [30, -30] : [-30, 30]);
  assert.deepEqual([coins(win), coins(lose)], [130, 70]);
  assert.equal(state(id), 'played');
  const first = rows(id), score = `${Math.max(...result.score)}–${Math.min(...result.score)}`;
  assert.deepEqual(first.result.map(({ winner, loser, score: s, ghost, live, pot }) => ({ winner, loser, s, ghost, live, pot })), [{ winner: win, loser: lose, s: score, ghost: 0, live: 1, pot: 30 }]);
  assert.equal(first.reports, 0);
  assert.equal(news('match_result'), 1);
  assert.equal(feed(office).matches.champion, win);
  assert.deepEqual(specErrors('feed', feed(office)), []);
  // they go on for fun: another end changes nothing
  for (const s of [a, b]) { send(s, 'h', { k: 0 }); s.messages = []; }
  run(1800, [a, b], over);
  assert.ok(over());
  assert.equal(a.of('over')[0].coins, 0);
  assert.deepEqual(rows(id), first);
  assert.equal(coins('alice') + coins('bob'), 200);
  assert.equal((await act(lose, { type: 'match_result', match: id, winner: lose })).error?.message, 'This match is already settled.');
  // the same bet told by a player makes the same rows
  const d = club(t);
  d.give('alice', 100);
  d.give('bob', 100);
  const told = await d.bet(30);
  assert.equal((await d.act('alice', { type: 'match_result', match: told, winner: win, score, mode: 'live' })).ok, true);
  const other = JSON.parse(JSON.stringify(d.rows(told)).replaceAll(told, id));
  assert.deepEqual({ ...first, result: first.result.map((r) => ({ ...r, at: '' })) }, { ...other, reports: 0, result: other.result.map((r: object) => ({ ...r, at: '' })) });
});

test('the server starts again in the middle of a bet: nobody loses a coin, and they play it anew', async (t) => {
  const c = club(t), { open, join, run, bet, give, coins, state, rows, send, office } = c;
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), room = `bet:${id}`;
  let a = await open('alice'), b = await open('bob');
  join(a, room);
  join(b, room);
  run(40, [a, b]); // (one bet in a thousand is over within a minute)
  assert.deepEqual([...office.playing], [id]);
  c.restart();
  assert.deepEqual([state(id), coins('alice'), coins('bob'), rows(id).result.length, office.playing.size, office.courts.length], ['accepted', 100, 100, 0, 0, 0]);
  a = await open('alice');
  b = await open('bob');
  send(a, 'h', { k: 2400 });
  send(a, 'h', { k: 2406 });
  assert.deepEqual(a.play.map((m) => m.code), ['lost'], 'the page hears it once, and asks again');
  join(a, room);
  assert.equal(a.play[0].op, 'wait');
  join(b, room);
  run(1800, [a, b], () => a.of('over').length > 0);
  assert.equal(a.of('hello')[0].tick, 0);
  assert.equal(rows(id).result.length, 1);
  assert.equal(coins('alice') + coins('bob'), 200);
  assert.equal(Math.abs(coins('alice') - 100), 20);
});

test('in a bet somebody goes: a robot plays for them, and they may come back; both go: it waits two minutes, then it never was', async (t) => {
  const c = club(t), { open, join, run, bet, give, coins, state, live, clock, courts, time, rows, office, send } = c;
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), room = `bet:${id}`, a = await open('alice');
  let b = await open('bob');
  join(a, room);
  join(b, room);
  run(5, [a, b]);
  live.closed(b);
  run(5, [a]);
  assert.deepEqual(courts()[0].seats, ['alice', null, null, null]);
  assert.ok(time.work, 'it goes on');
  b = await open('bob');
  join(b, room);
  run(5, [a, b]);
  const { tick, seats } = b.of('hello')[0];
  assert.ok(tick > 500);
  assert.deepEqual(seats, [2]);
  live.closed(b);
  send(a, 'leave');
  assert.equal(time.work, null, 'nobody is here: the game stands still');
  clock.add(100_000);
  live.sweep();
  b = await open('bob');
  join(b, room);
  const [back] = b.play;
  assert.ok(back.tick > 700 && back.tick < 1000, `it goes on where it was: ${back.tick}`);
  live.closed(b);
  clock.add(121_000);
  live.sweep();
  assert.deepEqual([state(id), coins('alice'), coins('bob'), rows(id).result.length, office.playing.size], ['accepted', 100, 100, 0, 0]);
  // the loser cannot get out of it by going: the other one plays on, and it counts
  b = await open('bob');
  join(b, room);
  join(a, room);
  run(1, [a, b]);
  live.closed(b);
  a.messages = [];
  run(1800, [a], () => a.of('over').length > 0);
  assert.equal(rows(id).result.length, 1);
  assert.equal(coins('alice') + coins('bob'), 200);
  assert.notEqual(coins('alice'), 100);
});

for (const theme of ['padel', 'soccer'] as const) test(`${theme}: whoever leaves a bet has only easy robots, however good the club's robots are`, async (t) => {
  const { open, join, run, send, bet, live } = club(t, theme, { world: { bots: { level: 'hard' } } }), [a, b, x] = await Promise.all(['alice', 'bob', 'carol'].map(open)), id = await bet(0);
  join(x);
  join(a, `bet:${id}`);
  join(b, `bet:${id}`);
  run(1, [a, b, x]);
  assert.deepEqual([x, a, b].map((s) => s.of('hello')[0].level), ['hard', 'easy', 'easy']);
  // (until somebody's first hands are here, a robot plays for them)
  for (const s of [a, x]) send(s, 'h', { k: 60, l: [[60, [0, 0, 0]]] });
  live.closed(b);
  run(1, [a, x]);
  const game = (name: string) => (live as any).courts.courts.get(name).room.game;
  if (theme === 'soccer') return assert.deepEqual([game('open').level, game(`bet:${id}`).level], ['hard', 'easy']);
  const robots = (name: string) => { const g = game(name); return [1, 2, 3].map((i) => Object.entries(LEVELS).find(([, l]) => l === g.robot(g.players[i]))![0]); };
  assert.deepEqual(robots(`bet:${id}`), ['normal', 'easy', 'easy'], 'beside a person a robot is a good partner all the same');
  assert.deepEqual(robots('open'), ['normal', 'hard', 'hard']);
});

test('an admin ends somebody\'s sign-ins while they play: their line ends and a robot has the seat; a bet is played to its end and settled once all the same', async (t) => {
  const { open, join, run, bet, give, coins, state, courts, time, rows, live } = club(t);
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), a = await open('alice');
  for (const room of ['open', `bet:${id}`]) {
    const b = await open('bob');
    join(a, room);
    join(b, room);
    run(5, [a, b]);
    assert.deepEqual(courts().flatMap((c) => c.seats).filter(Boolean).sort(), ['alice', 'bob'], room);
    assert.equal(live.endPerson('bob'), 1);
    assert.deepEqual([b.state, b.code], ['closed', 4401]);
    run(5, [a]);
    assert.deepEqual(courts().flatMap((c) => c.seats).filter(Boolean), ['alice'], room);
    assert.ok(time.work, 'it goes on');
  }
  run(3000, [a], () => state(id) === 'played');
  assert.deepEqual([state(id), rows(id).result.length, rows(id).ledger.length, coins('alice') + coins('bob')], ['played', 1, 2, 200]);
});

test('in a bet one never comes: after three minutes the server says so, and the challenge ends as it always did', async (t) => {
  const { open, join, bet, state, live, clock, courts, office, time } = club(t), id = await bet(0), a = await open('alice');
  join(a, `bet:${id}`);
  clock.add(100_000);
  live.sweep();
  join(a, `bet:${id}`);
  assert.deepEqual(a.play.map((m) => m.op), ['wait', 'wait']);
  clock.add(81_000);
  live.sweep();
  assert.equal(a.play.at(-1).code, 'nobody');
  assert.deepEqual([state(id), courts().length, time.begun], ['accepted', 0, 0]);
  clock.add(80 * 3_600_000);
  office.tick();
  assert.equal(state(id), 'expired');
  join(a, `bet:${id}`);
  assert.equal(a.play.at(-1).message, 'This match is over.');
});

test('a bet waits for whoever does not look: both hear it, the time begins anew once, and the game begins when they are back', async (t) => {
  const { open, join, run, bet, give, live, clock, courts, office, time } = club(t), left = (m: any) => Date.parse(m.until) - office.now();
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), room = `bet:${id}`, b = await open('bob');
  let a = await open('alice');
  const heard = (s: Socket) => s.play.map(({ op, here, away }) => [op, here, away].filter((x) => x !== undefined).join(' '));
  join(b, room);
  join(b, room, { away: true });
  assert.deepEqual(heard(b), ['wait', 'wait'], 'he writes to her in another window');
  clock.add(170_000);
  live.sweep();
  join(a, room);
  const first = [...a.messages, ...b.messages].filter((m) => m.op === 'wait');
  assert.deepEqual(first.map(left), [180_000, 180_000], 'not the ten seconds that were left');
  assert.deepEqual(first.flatMap((m) => specErrors('live', m)), []);
  assert.deepEqual([heard(a), heard(b)], [['wait bob true'], ['wait alice']], 'she reads that he looks elsewhere, his page can call him');
  assert.deepEqual([time.work, office.playing.size, courts()], [null, 0, [{ id: room, seats: ['alice', null, 'bob', null], score: [0, 0], waiting: true }]]);
  // she goes, and he hears it; she comes back, and the time runs on
  clock.add(60_000);
  live.closed(a);
  assert.deepEqual(heard(b), ['wait']);
  a = await open('alice');
  join(a, room, { away: true });
  assert.deepEqual([left(a.of('wait')[0]), heard(a), heard(b)], [120_000, ['wait bob true'], ['wait alice true']], 'nobody looks');
  join(b, room);
  assert.deepEqual([heard(a), heard(b), time.work], [['wait bob'], ['wait alice true'], null], 'one of them does');
  join(a, room);
  run(12, [a, b]);
  assert.deepEqual([a.of('hello')[0].seats, b.of('hello')[0].seats, a.of('no'), [...office.playing]], [[0], [2], [], [id]], 'both show their hands: it goes on');
});

test('a bet of two who never look at the same time: both hear that they missed each other, and may try again', async (t) => {
  const { open, join, bet, live, clock, courts, state, time } = club(t), id = await bet(0), room = `bet:${id}`, [a, b] = await Promise.all(['alice', 'bob'].map(open));
  join(b, room, { away: true });
  join(a, room);
  for (let s = 0; s < 176; s += 4) { clock.add(4000); live.sweep(); join(a, room); join(b, room, { away: true }); }
  assert.ok([a, b].every((s) => s.play.every((m) => m.op === 'wait')));
  clock.add(5000);
  live.sweep();
  assert.deepEqual([a, b].map((s) => s.play.map((m) => [m.code, m.message])), Array(2).fill([['nobody', 'You two missed each other. Your challenge stays: try again when you are both here.']]));
  assert.deepEqual([state(id), courts().length, time.begun], ['accepted', 0, 0]);
  join(b, room);
  join(a, room);
  assert.ok(time.work, 'both look');
});

test('a bet that began while nobody is at one of the pages: after ten seconds without any hands it never was', async (t) => {
  const { open, join, run, bet, give, coins, state, rows, courts, office, time } = club(t);
  give('alice', 100);
  give('bob', 100);
  const id = await bet(30), room = `bet:${id}`, [a, b] = await Promise.all(['alice', 'bob'].map(open));
  join(b, room);
  join(a, room);
  run(9.9, [a]);
  assert.deepEqual([a.of('no').length, office.playing.size], [0, 1], 'a slow computer has time to show its first picture');
  run(0.3, [a]);
  assert.deepEqual([a, b].map((s) => s.of('no').map((m) => m.code)), [['nobody'], ['nobody']]);
  assert.deepEqual([state(id), coins('alice'), coins('bob'), rows(id).result.length, office.playing.size, courts().length, time.work], ['accepted', 100, 100, 0, 0, 0, null]);
  // whoever was there and goes has no such way out: a robot plays for them, and it counts
  for (const s of [a, b]) { s.messages = []; join(s, room); }
  run(1, [a, b]);
  run(1800, [a], () => state(id) === 'played');
  assert.deepEqual([rows(id).result.length, Math.abs(coins('alice') - 100), coins('alice') + coins('bob')], [1, 30, 200]);
});

test('nobody begins a bet anew, also while the other one is away for a moment; after its result they may', async (t) => {
  const { open, join, run, send, bet, give, coins, state, rows, live } = club(t);
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), room = `bet:${id}`, [a, b] = await Promise.all(['alice', 'bob'].map(open)), AGAIN = 32;
  join(a, room);
  join(b, room);
  const court = (live as any).courts.courts.get(room).room, hands = (s: Socket, buttons: number) => send(s, 'h', { k: court.tick, r: court.tick, l: [[court.tick + 1, [0, 0, buttons]]] });
  const press = () => { hands(b, AGAIN); run(0.1, [b]); hands(b, 0); run(0.1, [b]); return [...court.game.score]; };
  run(0.5, [a, b]);
  hands(a, 0);
  hands(b, 0);
  run(1, [a, b]);
  court.game.score[0] = 4;
  run(2.7, [b]);
  assert.equal(court.game.persons, 1, 'her page is silent for a moment');
  assert.ok(state(id) === 'played' || press()[0] >= 4, 'she has her points');
  live.closed(a);
  run(0.2, [b]);
  assert.ok(state(id) === 'played' || press()[0] >= 4, 'and so when her line is gone');
  run(1800, [b], () => state(id) === 'played');
  const [first] = rows(id).result;
  run(1, [b]);
  assert.deepEqual([press(), court.result], [[0, 0], null], 'for fun he begins another one at once');
  run(1800, [b], () => !!court.result);
  assert.deepEqual([rows(id).result, coins('alice') + coins('bob')], [[first], 200]);
});

for (const how of ['an admin ends their sign-ins too', 'their line had broken before', 'nobody notices before the last point']) test(`one of the two is taken out of the club during their bet (${how}): the match is off, no coin moves, and the other one hears it`, async (t) => {
  const { office, open, join, run, bet, give, coins, state, rows, courts, live, act } = club(t);
  give('alice', 100);
  give('bob', 100);
  const id = await bet(20), room = `bet:${id}`, [a, b] = await Promise.all(['alice', 'bob'].map(open));
  join(a, room);
  join(b, room);
  run(5, [a, b]);
  a.play;
  if (how.startsWith('their line')) { live.closed(b); run(5, [a]); }
  office.ids.people.delete('bob');
  if (how.startsWith('an admin')) live.endPerson('bob'); else if (how.startsWith('their line')) live.sweep(); else run(1800, [a], () => state(id) !== 'accepted');
  const [off, ...more] = a.play.filter((m) => m.op !== 'now' && m.op !== 'people');
  assert.deepEqual([off, more], [{ t: 'play', op: 'no', code: 'gone', message: 'The other one is not in this club any more. This match is off, and no coins moved.' }, []]);
  assert.deepEqual(specErrors('live', off), []);
  assert.deepEqual([state(id), rows(id).result, rows(id).ledger, rows(id).owes, coins('alice'), [...office.playing], courts()], ['expired', [], [], [], 100, [], []]);
  assert.deepEqual(feed(office).matches.challenges.map((c: any) => c.state), ['expired'], 'the pages know that it is over');
  assert.equal((await act('alice', { type: 'match_result', challenge: id, winner: 'alice' })).ok, false, 'and nobody tells its result');
  run(5, [a]);
  assert.deepEqual(a.play.map((m) => m.code), ['lost', 'lost', 'lost', 'lost', 'lost'], 'nothing is played for them any more');
});

test('somebody who waits for a person that is taken out of the club hears it, and so does whoever comes later; a bet that is decided stays as it is', async (t) => {
  const { office, open, join, run, bet, give, coins, state, rows, live } = club(t), gone = (s: Socket) => s.of('no').map((m) => m.code);
  for (const p of ['alice', 'bob', 'dora', 'eli', 'fern', 'gus']) give(p, 100);
  const [first, later, done] = [await bet(20), await bet(20, 'dora', 'eli'), await bet(20, 'fern', 'gus')], [a, d, f, g] = await Promise.all(['alice', 'dora', 'fern', 'gus'].map(open));
  join(f, `bet:${done}`);
  join(g, `bet:${done}`);
  run(1800, [f, g], () => state(done) === 'played');
  const paid = coins('fern');
  join(a, `bet:${first}`);
  for (const p of ['bob', 'eli', 'gus']) office.ids.people.delete(p);
  live.sweep();
  join(d, `bet:${later}`);
  assert.deepEqual([gone(a), gone(d), gone(f)], [['gone'], ['gone'], []]);
  assert.deepEqual([first, later, done].map(state), ['expired', 'expired', 'played']);
  assert.deepEqual([coins('alice'), coins('dora'), coins('fern'), rows(done).result.length], [100, 100, paid, 1]);
  assert.ok(paid === 120 || paid === 80);
  run(3, [f]);
  assert.ok(f.of('now').length > 3, 'she plays on for fun');
});

test('a bet that is not accepted, or that ended while somebody waited for it', async (t) => {
  const { open, join, bet, act, office, courts } = club(t), a = await open('alice'), b = await open('bob');
  assert.equal((await act('alice', { type: 'challenge', person: 'bob', stake: 0 })).ok, true);
  const open1 = String(office.store.get('SELECT id FROM challenges')!.id);
  join(a, `bet:${open1}`);
  assert.equal(a.play[0].message, 'The challenge is not accepted yet.');
  join(a, 'bet:m_nothing');
  assert.equal(a.play[0].message, 'There is no such match.');
  assert.equal((await act('bob', { type: 'decline', challenge: open1 })).ok, true);
  const id = await bet(0);
  join(a, `bet:${id}`);
  assert.equal((await act('alice', { type: 'match_result', match: id, winner: 'bob', mode: 'live' })).ok, true, 'they played it in the app instead');
  join(b, `bet:${id}`);
  assert.deepEqual([a.play.at(-1).message, b.play.at(-1).message, courts().length], ['This match is over.', 'This match is over.', 0]);
});

test('a bet: whoever has fewer coins by then pays what there is, and without a bet nobody pays', async (t) => {
  const { open, join, run, bet, give, coins, rows, office } = club(t);
  for (const p of ['alice', 'bob', 'carol', 'dora']) give(p, 40);
  const [a, b, x, y] = await Promise.all(['alice', 'bob', 'carol', 'dora'].map(open)), id = await bet(40), fun = await bet(0, 'carol', 'dora');
  join(a, `bet:${id}`);
  join(b, `bet:${id}`);
  // meanwhile both give coins away
  for (const p of ['alice', 'bob']) office.store.appendLedger({ id: `spent:${p}`, person: p, at: iso(office.now()), rule: 'gift', kind: 'gift', xp: 0, coins: -33, text: 'A present for somebody', group_key: null });
  office.changed(['scores']);
  join(x, `bet:${fun}`);
  join(y, `bet:${fun}`);
  run(1800, [a, b, x, y], () => a.of('over').length > 0 && x.of('over').length > 0);
  assert.equal(rows(id).result[0].pot, 7);
  assert.deepEqual([coins('alice'), coins('bob')].sort((p, q) => p - q), [0, 14]);
  assert.deepEqual([rows(fun).result.length, rows(fun).result[0].pot, rows(fun).ledger, rows(fun).owes], [1, 0, [], []]);
  assert.deepEqual([coins('carol'), coins('dora')], [40, 40]);
});

test('a store that fails, or rules that break, end one game and nothing else', async (t) => {
  const { open, join, run, bet, state, coins, give, office, courts, rows } = club(t);
  give('alice', 50);
  give('bob', 50);
  const id = await bet(10), [a, b, x] = await Promise.all(['alice', 'bob', 'carol'].map(open));
  join(x);
  join(a, `bet:${id}`);
  join(b, `bet:${id}`);
  const { appendLedger } = office.store;
  office.store.appendLedger = () => { throw new Error('test: the disk is full'); };
  run(1800, [a, b, x], () => a.of('no').length > 0);
  office.store.appendLedger = appendLedger;
  assert.deepEqual([a.of('no').at(-1).code, b.of('no').at(-1).code, x.of('no').length], ['unavailable', 'unavailable', 0]);
  assert.deepEqual([state(id), rows(id).result.length, coins('alice'), coins('bob'), office.playing.size], ['accepted', 0, 50, 50, 0], 'all of it or nothing');
  run(5, [x]);
  assert.deepEqual(courts().map((c) => c.id), ['open'], 'the others play on');
});

test('a slow line gets fewer words, and the old messages of soccer are as before', async (t) => {
  const { open, join, run, live } = club(t, 'soccer'), a = await open('alice'), b = await open('bob');
  join(a);
  join(b);
  run(1, [a, b]);
  a.messages = [];
  a.bufferedAmount = 1e6;
  run(2, [a, b]);
  assert.equal(a.play.length, 0);
  a.bufferedAmount = 0;
  const last = b.of('now').at(-1).tick;
  await live.received(a, JSON.stringify({ t: 'play', op: 'h', k: last, r: 60 }));
  run(1, [a, b]);
  assert.ok(a.of('now')[0].game && a.of('now')[0].able, 'it goes on with the whole game');
  await live.received(b, JSON.stringify({ t: 'kickoff', op: 'join', team: -1 }));
  assert.equal(b.messages.at(-1).op, 'roster');
});
