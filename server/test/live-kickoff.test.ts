// The same hello, game messages, sweep and disconnects as on the wire, with a controllable clock for stale peers.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Auth } from '../src/auth.ts';
import { LiveHub, PING, RELAY_LIMITS, type Sock } from '../src/live.ts';
import { BASE_CONFIG, specErrors, testOffice } from './helpers.ts';

class Socket implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  bufferedAmount = 0;
  broken = false;
  code = 0;
  messages: any[] = [];
  keep(record: string): void { this.record = record; }
  close(code = 1000): void { this.state = 'closed'; this.code = code; }
  send(text: string): void {
    if (this.broken) throw new Error('test receiver is gone');
    this.messages.push(JSON.parse(text));
  }
  get game(): any[] { return this.messages.filter((m) => m.t === 'kickoff'); }
  last(): any { return this.game.at(-1); }
}

const join = (team = -1) => ({ t: 'kickoff', op: 'join', team });
const leave = { t: 'kickoff', op: 'leave' };
const packet = (op: 'input' | 'frame', { room, rev }: { room: string; rev: number }, seq: number, state = [1, 0]) =>
  ({ t: 'kickoff', op, room, rev, seq, state });
const error = (code: string) => ({ t: 'kickoff', op: 'error', code });

function game(t: TestContext, theme = 'soccer') {
  const people = [...BASE_CONFIG.people, ...['dani', 'eli', 'fern', 'gus', 'hana', 'ivan'].map((id) => ({ id, kind: 'human', name: id })),
    { id: 'ref', kind: 'human', name: 'Referee', player: false }, { id: 'robot', kind: 'agent', name: 'Robot', player: true },
    { id: 'hidden', kind: 'human', name: 'Hidden', shown: false }];
  const { office, clock } = testOffice({ office: { theme }, people });
  const auth = new Auth(office), live = new LiveHub(office, auth, { timers: false });
  t.after(() => { live.close(); office.close(); });
  const open = async (token: string) => {
    const s = new Socket();
    live.opened(s, 'http://localhost');
    await live.received(s, JSON.stringify({ t: 'hello', token, watching: false }));
    assert.equal(s.messages[0]?.t, 'welcome');
    return s;
  };
  const send = (s: Socket, m: unknown) => live.received(s, typeof m === 'string' ? m : JSON.stringify(m));
  return { live, office, auth, clock, open, send };
}

test('eight stable positions, one per account, balanced or by preference, and a private roster on a repeat join', async (t) => {
  const { open, send, live } = game(t);
  const ids = ['alice', 'bob', 'carol', 'dani', 'eli', 'fern', 'gus', 'hana', 'ivan', 'alice'];
  const players = await Promise.all(ids.map(open));
  const [a, b, c] = players;
  send(a, join());
  const room = a.last().room;
  assert.match(room, /^[a-f0-9]{24}$/);
  assert.deepEqual(a.last(), { t: 'kickoff', op: 'roster', room, rev: 1, host: 0, slots: ['alice', '', '', '', '', '', '', ''] });
  send(b, join());
  send(c, join(1));
  assert.deepEqual(a.last().slots, ['alice', '', '', '', 'bob', 'carol', '', '']);
  const before = players.map((s) => s.game.length);
  send(b, join(0));
  assert.deepEqual(b.last(), a.last());
  assert.deepEqual(players.map((s) => s.game.length), before.map((n, i) => i === 1 ? n + 1 : n));
  for (const p of players.slice(3, 8)) send(p, join(1));
  assert.deepEqual(a.last().slots, ['alice', 'fern', 'gus', 'hana', 'bob', 'carol', 'dani', 'eli']);
  assert.equal(a.last().rev, 8);
  for (const p of players.slice(0, 8)) assert.deepEqual(p.last(), a.last());
  send(players[8], join());
  send(players[9], join());
  assert.deepEqual(players[8].game, [error('full')]);
  assert.deepEqual(players[9].game, [error('duplicate')]);
  send(players[9], leave);
  assert.equal(a.last().rev, 8, 'a second device cannot remove the first');
  live.closed(a);
  assert.equal(b.last().host, 4, 'the longest present player becomes host even if a lower slot is filled');
  assert.equal(b.last().rev, 9);
  send(players[9], join());
  assert.equal(b.last().rev, 10);
  assert.equal(b.last().room, room);
  assert.equal(b.last().host, 4);
  assert.equal(b.last().slots[0], 'alice');
  for (const m of [join(), leave, b.last(), error('duplicate'), error('full')]) assert.deepEqual(specErrors('live', m), []);
});

test('20 updates per second from eight players go only to the right sockets, without changing the office or socket records', async (t) => {
  const { open, send, clock, office } = game(t);
  const players = await Promise.all(['alice', 'bob', 'carol', 'dani', 'eli', 'fern', 'gus', 'hana'].map(open));
  const watcher = await open('ivan'), other = await open('alice'), [host, ...guests] = players;
  const cursor = office.cursor(), ledger = office.store.ledgerSeq(), records = players.map((s) => s.record);
  for (const p of players) send(p, join());
  const roster = host.last();
  assert.deepEqual(roster.slots, ['alice', 'carol', 'eli', 'gus', 'bob', 'dani', 'fern', 'hana']);
  const state = Array.from({ length: 450 }, (_, i) => i * 0.125);
  const ticks = 180;
  for (let seq = 1; seq <= ticks; seq++) {
    clock.add(50);
    if (seq % 44 === 0) for (const s of players) send(s, join());
    assert.equal(send(host, packet('frame', roster, seq, state)), true);
    for (const g of guests) assert.equal(send(g, packet('input', roster, seq, [1, 1, 0.5, -0.5, seq, 0])), true);
  }
  const inputs = host.game.filter((m) => m.op !== 'roster');
  assert.equal(inputs.length, ticks * 7);
  assert.deepEqual(inputs.slice(0, 7).map((m) => m.slot), [4, 1, 5, 2, 6, 3, 7]);
  assert.deepEqual(inputs.at(-1), { ...packet('input', roster, ticks, [1, 1, 0.5, -0.5, ticks, 0]), slot: 7 });
  for (const g of guests) {
    assert.equal(g.game.filter((m) => m.op !== 'roster').length, ticks);
    assert.deepEqual(g.last(), { ...packet('frame', roster, ticks, state), slot: 0 });
  }
  assert.deepEqual([watcher.game, other.game], [[], []]);
  for (const m of [host.last(), guests[0].last()]) assert.deepEqual(specErrors('live', m), []);
  assert.deepEqual(players.map((s) => s.record), records);
  assert.equal(office.cursor(), cursor);
  assert.equal(office.store.ledgerSeq(), ledger);
  assert.deepEqual(office.store.all('SELECT id FROM challenges'), []);
  assert.deepEqual(office.store.all('SELECT id FROM match_results'), []);
  assert.deepEqual(office.store.all('SELECT id FROM world_matches'), []);
});

test('stale host, heartbeat, leave and rejoin, delayed packets and promotion preserve the room and sequence until empty', async (t) => {
  const { open, send, clock, live } = game(t);
  const a = await open('alice'), b = await open('bob'), c = await open('carol'), replacement = await open('alice');
  send(a, join(1)); send(b, join()); send(c, join());
  const old = a.last();
  assert.equal(old.host, 4);
  send(b, packet('input', old, 17));
  clock.add(7999);
  send(b, join()); send(c, join()); send(a, PING);
  send(replacement, join());
  assert.deepEqual(replacement.last(), error('duplicate'));
  clock.add(1);
  send(replacement, join(1));
  const roster = replacement.last();
  assert.equal(roster.room, old.room);
  assert.equal(roster.rev, old.rev + 2, 'the old socket left before the new one took that same position');
  assert.equal(roster.host, 0);
  assert.deepEqual(roster.slots, old.slots);
  send(a, packet('frame', old, 1));
  assert.deepEqual(a.last(), error('resync'));
  send(b, packet('frame', old, 18));
  assert.deepEqual(b.last(), error('resync'));
  send(b, packet('frame', roster, 17));
  assert.deepEqual(c.last(), roster, 'a host cannot repeat its earlier input sequence');
  send(b, packet('frame', roster, 18));
  assert.deepEqual(c.last(), { ...packet('frame', roster, 18), slot: 0 });
  send(b, leave); send(b, leave);
  assert.equal(c.last().rev, roster.rev + 1);
  assert.equal(c.last().host, 1);
  send(b, join());
  send(b, packet('input', b.last(), 18));
  assert.equal(c.last().op, 'roster', 'a rejoin also keeps the connection sequence');
  send(b, packet('input', b.last(), 19));
  assert.equal(c.last().seq, 19);
  clock.add(8000);
  live.sweep();
  send(a, join());
  assert.notEqual(a.last().room, old.room);
  assert.equal(a.last().rev, 1);
  assert.equal(live.size, 4, 'leaving the game keeps each office connection');
});

test('only human players in a soccer club may join and changes in eligibility take effect before any further relay', async (t) => {
  for (const theme of ['padel', 'office', 'school']) {
    const h = game(t, theme), p = await h.open('alice');
    h.send(p, join());
    assert.deepEqual(p.game, [error('unavailable')]);
    assert.equal(p.code, 0);
  }
  const { open, send, office, live } = game(t);
  for (const token of ['unknown', 'alice-bot', 'robot', 'ref', 'hidden']) {
    const s = await open(token);
    send(s, join());
    assert.deepEqual(s.game, [error('forbidden')]);
    assert.equal(s.code, 0);
  }
  const a = await open('alice'), b = await open('bob'), c = await open('carol');
  send(a, join()); send(b, join()); send(c, join());
  const before = b.game.length;
  office.ids.people.get('bob')!.player = false;
  send(a, packet('frame', a.last(), 1));
  assert.equal(b.game.length, before, 'a removed player hears neither the frame nor the new roster');
  assert.equal(c.last().slots[4], '');
  assert.equal(live.endPerson('alice'), 1);
  assert.equal(c.last().host, 1);
  assert.equal(a.code, 4401);
  office.cfg.office.features = { matches: false };
  send(c, join());
  assert.deepEqual(c.last(), error('unavailable'));
  office.cfg.office.features.matches = true;
  send(c, join());
  assert.equal(c.last().rev, 1, 'turning matches off emptied the room');
});

test('a receiver with an expired sign-in gets no more data even before the next office sweep', async (t) => {
  const { open, send, auth } = game(t);
  const until = Date.now() + 60_000, session = auth.session.bind(auth);
  auth.session = async (token, as) => ({ ...await session(token, as), expiresAt: as === 'bob' ? until : null });
  const a = await open('alice'), b = await open('bob'), c = await open('carol');
  send(a, join()); send(b, join()); send(c, join());
  const before = b.game.length;
  t.mock.method(Date, 'now', () => until);
  send(a, packet('frame', a.last(), 1));
  assert.equal(c.last().slots[4], '');
  send(a, packet('frame', c.last(), 2));
  assert.equal(c.last().seq, 2);
  assert.equal(b.game.length, before);
  send(b, join());
  assert.equal(b.code, 4401);
});

test('malformed, oversized, out-of-order and spoofed game data never reaches another player', async (t) => {
  const { open, send, live } = game(t);
  const a = await open('alice'), b = await open('bob'), c = await open('carol');
  send(a, join()); send(b, join());
  const r = a.last(), frame = packet('frame', r, 1), input = packet('input', r, 1);
  send(c, { ...join(), person: 'alice' });
  assert.deepEqual(c.last(), error('forbidden'));
  send(c, input);
  assert.deepEqual(c.last(), error('resync'));
  send(a, input); send(b, frame);
  assert.deepEqual([a.last(), b.last()], [error('forbidden'), error('forbidden')]);
  const before = b.game.length;
  for (const state of [[], [null], ['1'], [true], [{ x: 1 }], [[1]], [2147483648], [-2147483648], Array(451).fill(1)]) {
    send(a, { ...frame, state });
    assert.ok(specErrors('live', { ...frame, state }).length);
  }
  for (const seq of [0, -1, 1.2, '1', 2147483648]) send(a, { ...frame, seq });
  for (const extra of [{ slot: 4 }, { sender: 'bob' }, { rev: r.rev + 1 }, { room: 'other' }]) send(a, { ...frame, ...extra });
  send(a, JSON.stringify(frame).replace('[1,0]', '[1e400,0]'));
  send(a, JSON.stringify(frame).padEnd(6145));
  // Short numbers can expand after JSON.parse and JSON.stringify. The outgoing bytes also have a cap.
  send(a, JSON.stringify(frame).replace('[1,0]', '[' + Array(450).fill('1.234567e-6').join(',') + ']'));
  assert.equal(b.game.length, before);
  const hostBefore = a.game.length;
  send(b, { ...input, slot: 0 }); send(b, { ...input, state: Array(9).fill(1) });
  live.received(b, Buffer.from(JSON.stringify(input).padEnd(513)));
  assert.equal(a.game.length, hostBefore);
  const valid = packet('input', r, 1, [1, 1, -0.25, 0.25, 0, 0, -2147483647, 2147483647]);
  live.received(b, Buffer.from(JSON.stringify(valid).padEnd(512)));
  assert.deepEqual(a.last(), { ...valid, slot: 4 });
  send(a, JSON.stringify(frame).padEnd(6144));
  send(a, frame);
  assert.equal(b.game.filter((m) => m.op === 'frame').length, 1);
  assert.deepEqual(b.last(), { ...frame, slot: 0 });
  assert.ok([a, b, c].every((p) => p.code === 0));
});

test('a slow or broken receiver cannot block other sockets, and repeated joins are limited separately from data', async (t) => {
  const { open, send, clock } = game(t);
  const a = await open('alice'), b = await open('bob'), c = await open('carol');
  send(a, join()); send(b, join()); send(c, join());
  b.bufferedAmount = 1_000_000;
  send(a, packet('frame', a.last(), 1));
  assert.equal(b.last().op, 'roster');
  assert.equal(c.last().seq, 1);
  b.bufferedAmount = 0; b.broken = true;
  send(a, packet('frame', a.last(), 2));
  assert.equal(b.code, 1011);
  assert.equal(c.last().seq, 2);
  for (let i = 0; i < RELAY_LIMITS.kickoffJoin.socket.burst; i++) send(a, join());
  assert.equal(a.last().slots[4], '');
  assert.ok(a.messages.some((m) => m.code === 'rate_limited'));
  send(a, packet('frame', a.last(), 3));
  assert.equal(c.last().seq, 3);
  for (let seq = 4; seq <= RELAY_LIMITS.kickoff.socket.burst; seq++) send(a, packet('frame', a.last(), seq));
  send(a, leave);
  assert.equal(c.last().host, 1, 'a leave works even at the end of the data budget');
  const next = await open('alice');
  send(next, join());
  const move = packet('input', next.last(), 1);
  send(next, move);
  assert.equal(next.messages.at(-1).code, 'rate_limited', 'a second device shares the same person budget');
  clock.add(34);
  send(next, move);
  assert.equal(c.last().op, 'input', 'one more packet after the budget refills at 30 Hz');
  assert.deepEqual([a.code, c.code], [0, 0]);
});
