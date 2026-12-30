// Walking together (src/walk.ts, spec/docs/transport.md): the live hub passes people's steps on between the sockets that
// said on, checked field by field, within limits, also in a crowd, on slow lines and across a hibernation.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import WebSocket from 'ws';
import { BASE_CONFIG, specErrors, testOffice } from './helpers.ts';
import { Auth } from '../src/auth.ts';
import { loadConfig } from '../src/config.ts';
import { startServer } from '../src/http.ts';
import { LiveHub, RELAY_LIMITS, type Sock } from '../src/live.ts';
import { Office } from '../src/office.ts';
import { readStep } from '../src/walk.ts';

class FakeSock implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  bufferedAmount = 0;
  broken = false;
  code = 0;
  all: any[] = [];
  keep(record: string): void { this.record = record; }
  close(code = 1000): void { this.state = 'closed'; this.code = code; }
  send(text: string): void { if (this.broken) throw new Error('test receiver is gone'); this.all.push(JSON.parse(text)); }
  /** The walk messages since the last look, each valid by the spec. */
  walk(): any[] { const w = this.all.filter((m) => m.t === 'walk'); for (const m of w) assert.deepEqual(specErrors('live', m), [], JSON.stringify(m)); this.all = []; return w; }
  /** How many messages since the last look. */
  count(): number { const n = this.all.length; this.all = []; return n; }
  errors(): any[] { const e = this.all.filter((m) => m.t === 'error'); this.all = []; return e; }
}
type Msg = Record<string, unknown>;
const step = (f: number, x: number, z: number, does = 'walk', more: Msg = {}): Msg => ({ t: 'walk', f, p: [x, f * 4.2, z, 0], do: does, ...more });

function hub(t: TestContext, over: Record<string, unknown> = {}) {
  const w = testOffice(over);
  const live = new LiveHub(w.office, new Auth(w.office), { timers: false });
  t.after(() => { live.close(); try { w.office.close(); } catch { /* the test closed it */ } });
  const open = async (token: string, on = true): Promise<FakeSock> => {
    const s = new FakeSock();
    live.opened(s, 'http://localhost');
    await live.received(s, JSON.stringify({ t: 'hello', token, watching: false }));
    assert.equal(s.all[0]?.t, 'welcome');
    s.all = [];
    if (on) say(s, { t: 'walk', on: true });
    return s;
  };
  const say = (s: FakeSock, m: unknown): Promise<void> | true | undefined => live.received(s, JSON.stringify(m));
  return { ...w, live, open, say };
}
/** Many people of an office, all human. */
const many = (n: number) => ({ people: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `Person ${i}`, identities: { demo: `p${i}` } })), admins: ['p0'] });

test('who said on sees the others, and is seen; the sender\'s own socket and those that did not say on get nothing', async (t) => {
  const { open, say, office } = hub(t);
  const alice = await open('alice'), bob = await open('bob', false), carol = await open('carol', false);
  assert.deepEqual(alice.walk(), [], 'nobody is there yet');
  say(bob, { t: 'walk', on: true });
  assert.deepEqual(alice.walk(), [{ t: 'walk', person: 'bob', on: true }]);
  assert.deepEqual(bob.walk(), [{ t: 'walk', person: 'alice', on: true }], 'alice has not moved yet');

  const version = office.store.version();
  assert.equal(say(alice, step(2, -4.21, 3.02)), true, 'a step changes nothing but the memory: a host plans no new wake for it');
  assert.deepEqual(bob.walk(), [{ t: 'walk', person: 'alice', f: 2, p: [-4.21, 8.4, 3.02, 0], do: 'walk' }]);
  say(alice, step(2, -4.2, 3, 'throw', { n: 3, to: 'bob', v: [1, 2.5, -3] }));
  assert.deepEqual(bob.walk(), [{ t: 'walk', person: 'alice', f: 2, p: [-4.2, 8.4, 3, 0], do: 'throw', n: 3, to: 'bob', v: [1, 2.5, -3] }]);
  assert.deepEqual([alice.walk(), carol.walk()], [[], []]);
  assert.equal(office.store.version(), version, 'nothing in the store');

  // a newcomer hears where everybody is; and the others that they came
  say(carol, { t: 'walk', on: true });
  assert.deepEqual(carol.walk(), [{ t: 'walk', person: 'alice', f: 2, p: [-4.2, 8.4, 3, 0], do: 'throw', n: 3, to: 'bob', v: [1, 2.5, -3] }, { t: 'walk', person: 'bob', on: true }]);
  assert.deepEqual([alice.walk(), bob.walk()], [[{ t: 'walk', person: 'carol', on: true }], [{ t: 'walk', person: 'carol', on: true }]]);
  // said again on the same socket: who is there again, and the others hear nothing
  say(carol, { t: 'walk', on: true });
  assert.deepEqual([carol.walk().length, alice.walk().length], [2, 0]);
});

test('off, or a socket that ends: the others hear it when it was the person\'s last one', async (t) => {
  const { open, say, live } = hub(t);
  const alice = await open('alice'), phone = await open('bob'), desk = await open('bob');
  assert.deepEqual(alice.walk(), [{ t: 'walk', person: 'bob', on: true }], 'once, not for each socket');
  assert.deepEqual(desk.walk(), [{ t: 'walk', person: 'alice', on: true }, { t: 'walk', person: 'bob', on: true }], 'also one\'s own other socket');
  phone.walk();
  say(desk, step(3, 1, 1, 'sit'));
  assert.equal(phone.walk().length, 1, 'only the sender\'s own socket is left out');
  say(phone, step(0, 5, 5));
  alice.walk(); desk.walk();
  live.closed(phone);
  assert.deepEqual(alice.walk(), [{ t: 'walk', person: 'bob', f: 3, p: [1, 12.6, 1, 0], do: 'sit' }], 'bob is where his other socket has him');
  assert.deepEqual(desk.walk(), [], 'which knows that itself');
  say(desk, { t: 'walk', on: false });
  assert.deepEqual([alice.walk(), desk.walk()], [[{ t: 'walk', person: 'bob', on: false }], []]);
  say(desk, { t: 'walk', on: false });
  say(alice, step(1, 0, 0));
  assert.deepEqual([alice.walk(), desk.walk()], [[], []], 'off twice is off once, and one hears nothing any more');
  say(desk, step(1, 0, 0));
  assert.deepEqual(desk.errors(), [{ t: 'error', code: 'invalid', message: 'Say on first.' }]);

  // the person leaves the office: their socket ends, and the others hear it
  say(desk, { t: 'walk', on: true });
  alice.walk();
  const people = BASE_CONFIG.people.filter((p) => p.id !== 'bob');
  const o = (live as any).o as Office;
  o.ids.people.delete('bob');
  o.cfg = { ...o.cfg, people: o.cfg.people.filter((p) => people.some((q) => q.id === p.id)) };
  live.sweep();
  assert.equal(desk.code, 4403);
  assert.deepEqual(alice.walk(), [{ t: 'walk', person: 'bob', on: false }]);
});

test('a step is made anew from the fields it may have; anything wrong is refused, and nobody sees it', async (t) => {
  const { open, say, clock } = hub(t);
  const alice = await open('alice'), bob = await open('bob');
  alice.walk(); bob.walk();
  say(alice, { t: 'walk', f: 1, p: [0.12345, -0.00001, 1e-9, 7], do: 'stand', person: 'carol', text: 'hello', html: '<b>', on_: 1, n: 0 });
  const [m] = bob.walk();
  assert.deepEqual(m, { t: 'walk', person: 'alice', f: 1, p: [0.123, 0, 0, 0.717], do: 'stand', n: 0 }, 'no other field, and nobody speaks for another');

  const ok = { t: 'walk', f: 1, p: [0, 4.2, 0, 0], do: 'walk' };
  const wrong: Array<[Msg, RegExp]> = [
    [{ ...ok, f: 1.5 }, /^f /], [{ ...ok, f: -3 }, /^f /], [{ ...ok, f: 401 }, /^f /], [{ ...ok, f: '1' }, /^f /], [{ ...ok, f: undefined }, /^f /],
    [{ ...ok, p: [0, 0, 0] }, /^p /], [{ ...ok, p: [0, 0, 0, 0, 0] }, /^p /], [{ ...ok, p: [201, 0, 0, 0] }, /^p /], [{ ...ok, p: [0, 2001, 0, 0] }, /^p /], [{ ...ok, p: [0, 0, -200.1, 0] }, /^p /],
    [{ ...ok, p: [0, 0, 0, null] }, /^p /], [{ ...ok, p: ['0', 0, 0, 0] }, /^p /], [{ ...ok, p: 'here' }, /^p /], [{ ...ok, p: undefined }, /^p /],
    [{ ...ok, do: 'fly' }, /^do is one of stand, walk/], [{ ...ok, do: '' }, /^do /], [{ ...ok, do: 7 }, /^do /], [{ ...ok, do: 'constructor' }, /^do /],
    [{ ...ok, n: -1 }, /^n /], [{ ...ok, n: 10_000 }, /^n /], [{ ...ok, n: 1.2 }, /^n /], [{ ...ok, n: null }, /^n /],
    [{ ...ok, to: 'nobody' }, /^to /], [{ ...ok, to: ['bob'] }, /^to /], [{ ...ok, to: 'toString' }, /^to /],
    [{ ...ok, v: [1, 2] }, /^v /], [{ ...ok, v: [1, 2, 101] }, /^v /], [{ ...ok, v: [1, 2, '3'] }, /^v /], [{ ...ok, v: {} }, /^v /],
    [{ t: 'walk', on: 'yes' }, /^on is true or false/], [{ t: 'walk' }, /^f /],
  ];
  for (const [w, why] of wrong) {
    clock.add(1000);
    say(alice, w);
    const said = alice.errors();
    assert.deepEqual([said.length, said[0]?.code], [1, 'invalid'], JSON.stringify(w));
    assert.match(said[0].message, why, JSON.stringify(w));
    assert.deepEqual(specErrors('live', said[0]), []);
  }
  assert.deepEqual(readStep({ ...ok, f: 400, p: [-200, 1680, 200, -1000] }, () => true), { f: 400, p: [-200, 1680, 200, -0.974], do: 'walk' }, 'the top of the highest tower');
  // JSON can say a number that is not finite
  assert.equal(typeof readStep(JSON.parse('{"f":1,"p":[0,0,0,1e999],"do":"walk"}'), () => true), 'string');
  assert.deepEqual(bob.walk(), []);
});

test('only people of the office walk, and only where the office has it', async (t) => {
  const hidden = { id: 'hidden', kind: 'human', name: 'Hidden Example', shown: false, identities: { demo: 'hidden' } };
  const h = hub(t, { people: [...BASE_CONFIG.people, hidden] });
  const alice = await h.open('alice');
  for (const who of ['guest', 'alice-bot', 'hidden']) {
    const s = await h.open(who);
    assert.deepEqual(s.errors(), [{ t: 'error', code: 'forbidden', message: 'Only people of this office walk in it.' }], who);
    h.say(alice, step(1, 0, 0));
    assert.deepEqual(s.walk(), [], who);
  }
  assert.deepEqual(alice.walk(), []);

  for (const office of [{ theme: 'padel' }, { features: { walk: false } }]) {
    const off = hub(t, { office });
    const bob = await off.open('bob');
    assert.deepEqual(bob.errors(), [{ t: 'error', code: 'forbidden', message: 'This office turned that off.' }], JSON.stringify(office));
  }
});

test('eight steps a second for a socket, a little more for a person; off is always heard; a flood ends the socket', async (t) => {
  const { open, say, clock } = hub(t);
  const L = RELAY_LIMITS;
  const alice = await open('alice'), bob = await open('bob');
  alice.walk(); bob.walk();
  let seen = 0;
  // a minute of walking at eight a second: every step arrives
  for (let i = 0; i < 480; i++) { say(alice, step(0, i % 100, 0)); clock.add(125); }
  seen = bob.walk().length;
  assert.deepEqual([seen, alice.errors()], [480, []]);
  // too fast: the burst, then eight a second
  for (let i = 0; i < 60; i++) { say(alice, step(0, i, 0)); clock.add(20); }
  seen = bob.walk().length;
  assert.ok(seen >= L.walk.socket.burst + 8 && seen <= L.walk.socket.burst + 10, `${seen} of 60 in 1.2 seconds`);
  assert.equal(alice.errors()[0].code, 'rate_limited');
  // a person with two windows: a little more than one, not twice as much
  clock.add(60_000);
  const second = await open('alice');
  bob.walk();
  for (let i = 0; i < 40; i++) { say(alice, step(0, i, 0)); say(second, step(0, i, 1)); }
  assert.equal(bob.walk().length, L.walk.person.burst);
  // too big
  clock.add(60_000);
  say(alice, step(0, 1, 1, 'walk', { note: 'x'.repeat(L.walkBytes) }));
  assert.deepEqual(bob.walk(), []);
  // off, with nothing left of the budget
  for (let i = 0; i < 40; i++) say(alice, step(0, i, 0));
  say(second, { t: 'walk', on: false });
  bob.walk();
  say(alice, { t: 'walk', on: false });
  assert.deepEqual(bob.walk(), [{ t: 'walk', person: 'alice', on: false }]);
  // a flood
  clock.add(60_000);
  for (let i = 0; i < 200 && bob.state === 'open'; i++) say(bob, step(0, i, 0));
  assert.equal(bob.code, 4429);
  // and "on" again and again costs its own budget
  clock.add(60_000);
  second.all = [];
  for (let i = 0; i < L.walkOn.socket.burst + 5; i++) say(second, { t: 'walk', on: true });
  assert.equal(second.errors().filter((e) => e.code === 'rate_limited').length, 1);
});

test('a crowd: what somebody does reaches everybody at once, and mere moves are thinned so that the office keeps up', async (t) => {
  const { open, say, clock, live } = hub(t, many(120));
  const all = await Promise.all(Array.from({ length: 100 }, (_, i) => open(`p${i}`)));
  const quiet = (): void => { for (const s of all) s.all = []; };
  // 60 people on floor 1, 40 on floor 2
  all.forEach((s, i) => say(s, step(i < 60 ? 1 : 2, 0, 0, 'stand')));
  quiet();
  clock.add(10_000);
  say(all[0], step(1, 1, 0, 'walk'));
  assert.equal(all.filter((s) => s.count() === 1).length, 99, 'she starts to walk: everybody sees it');
  // ten seconds of walking, eight steps a second
  let near = 0, far = 0;
  for (let i = 0; i < 80; i++) { clock.add(125); say(all[0], step(1, i % 50, 1, 'walk')); }
  near = all[1].count(); far = all[70].count();
  assert.ok(near >= 15 && near <= 17, `${near} of 80 on her floor (one each 0.6 seconds)`);
  assert.ok(far >= 8 && far <= 10, `${far} of 80 on the other`);
  quiet();
  // every other thing she does arrives at once: she stops, waves, throws, takes the lift, and is on another floor
  for (const s of [step(1, 9, 9, 'stand'), step(1, 9, 9, 'wave'), step(1, 9, 9, 'throw', { v: [1, 1, 1] }), step(1, 9, 9, 'ride'), step(2, 9, 9, 'ride'), step(2, 9, 9, 'ride', { n: 1 })]) say(all[0], s);
  assert.deepEqual([all[1].count(), all[70].count()], [6, 6]);

  // what the whole crowd costs: everybody walks, for four seconds
  quiet();
  for (let i = 0; i < 32; i++) { clock.add(125); all.forEach((s, j) => say(s, step(j < 60 ? 1 : 2, i % 50, j % 50, 'walk'))); }
  const sent = all.reduce((n, s) => n + s.count(), 0);
  assert.ok(sent < 4 * 16_000 + 100 * 99, `${sent} messages in four seconds (without it: ${100 * 99 * 32})`);
  assert.equal(live.size, 100);

  // a small crowd is never thinned
  const small = hub(t);
  const a = await small.open('alice'), b = await small.open('bob');
  say(a, step(1, 0, 0));
  small.say(a, step(1, 0, 0, 'walk'));
  b.walk();
  for (let i = 0; i < 10; i++) small.say(a, step(1, i, 0, 'walk'));
  assert.equal(b.walk().length, 10);
});

test('in rooms of people\'s own: each room is a place of its own, though all of them are on the floor -1', async (t) => {
  const { open, say, clock } = hub(t, many(100));
  const all = await Promise.all(Array.from({ length: 100 }, (_, i) => open(`p${i}`)));
  // ten are in p0's room, the others in p99's
  const room = (i: number): string => (i < 10 ? 'p0' : 'p99');
  all.forEach((s, i) => say(s, step(-1, 0, 0, 'stand', { to: room(i) })));
  for (const s of all) s.all = [];
  clock.add(10_000);
  say(all[1], step(-1, 1, 0, 'walk', { to: 'p0' }));
  assert.deepEqual(all[2].walk(), [{ t: 'walk', person: 'p1', f: -1, p: [1, -4.2, 0, 0], do: 'walk', to: 'p0' }]);
  all[50].all = [];
  for (let i = 0; i < 80; i++) { clock.add(125); say(all[1], step(-1, i % 8, 1, 'walk', { to: 'p0' })); }
  const near = all[2].count(), far = all[50].count();
  assert.ok(near >= 78, `${near} of 80 in the room: ten people are no crowd`);
  assert.ok(far >= 5 && far <= 6, `${far} of 80 in the other room (one each 1.8 seconds, for ninety people)`);
  // over to the other room: everybody hears that at once
  say(all[1], step(-1, 0, 0, 'walk', { to: 'p99' }));
  assert.deepEqual([all[2].count(), all[50].count()], [1, 1]);
});

test('a slow line misses moves, never what somebody does; a broken one ends only itself', async (t) => {
  const { open, say, live } = hub(t);
  const alice = await open('alice'), bob = await open('bob'), carol = await open('carol');
  say(alice, step(1, 0, 0));
  for (const s of [alice, bob, carol]) s.all = [];
  bob.bufferedAmount = 40 * 1024;
  say(alice, step(1, 1, 0));
  say(alice, step(1, 2, 0));
  say(alice, step(1, 2, 0, 'stand'));
  assert.deepEqual([bob.walk().map((m) => m.do), carol.walk().map((m) => m.do)], [['stand'], ['walk', 'walk', 'stand']]);
  bob.broken = true;
  bob.bufferedAmount = 0;
  assert.equal(say(alice, step(1, 3, 0)), true);
  assert.deepEqual([alice.state, bob.code, carol.walk().length], ['open', 1011, 1]);
  live.closed(bob);
  assert.deepEqual(carol.walk(), [{ t: 'walk', person: 'bob', on: false }]);
});

test('after a hibernation everybody who said on still is, and a newcomer finds them where they rest', async (t) => {
  const { office, clock, file, live, open, say } = hub(t);
  const alice = await open('alice'), bob = await open('bob'), carol = await open('carol', false), old = await open('carol', false);
  assert.deepEqual(['walking' in JSON.parse(carol.record!), 'step' in JSON.parse(carol.record!)], [false, false], 'the record of a socket that is not on has no word of it');
  say(alice, step(4, 1, 2, 'walk'));
  say(alice, step(4, 3, 2, 'sit', { n: 2 }));
  say(bob, step(1, 5, 5, 'walk'));
  assert.deepEqual(JSON.parse(alice.record!).step, { f: 4, p: [3, 16.8, 2, 0], do: 'sit', n: 2 });
  // a record as a hub before this one wrote it, and one whose step no hub would write
  const before = JSON.parse(old.record!);
  delete before.walking;
  old.record = JSON.stringify(before);
  bob.record = JSON.stringify({ ...JSON.parse(bob.record!), step: { f: 1, p: ['5'], do: 'walk' } });
  for (const s of [alice, bob, carol, old]) s.all = [];

  office.close();
  const o = new Office(loadConfig(file), { clock, dataDir: join(dirname(file), 'data') });
  const again = new LiveHub(o, new Auth(o), { timers: false });
  try {
    assert.equal(again.rebuild([alice, bob, carol, old]), 4);
    assert.deepEqual([alice, bob, carol, old].flatMap((s) => s.walk()), [], 'nobody is told what they know');
    again.received(carol, JSON.stringify({ t: 'walk', on: true }));
    assert.deepEqual(carol.walk(), [{ t: 'walk', person: 'alice', f: 4, p: [3, 16.8, 2, 0], do: 'sit', n: 2 }, { t: 'walk', person: 'bob', on: true }]);
    assert.deepEqual([alice.walk().length, bob.walk().length, old.walk().length], [1, 1, 0]);
    again.received(bob, JSON.stringify(step(1, 6, 5)));
    assert.deepEqual([alice.walk().length, carol.walk().length, bob.walk().length, old.walk().length], [1, 1, 0, 0], 'and they walk on');
    again.closed(alice);
    assert.deepEqual(bob.walk(), [{ t: 'walk', person: 'alice', on: false }]);
  } finally { again.close(); o.close(); }
  assert.equal(live.size, 4, 'the hub that slept');
});

test('on real sockets, while the feed goes on', async () => {
  const w = testOffice({}, new Date().toISOString().slice(0, 19) + 'Z');
  const srv = await startServer(w.office, { port: 0, host: '127.0.0.1' });
  const open = async (token: string): Promise<{ ws: WebSocket; got: any[]; until: (ok: (m: any) => boolean) => Promise<any> }> => {
    const ws = new WebSocket(srv.url.replace('http', 'ws') + '/v0/live'), got: any[] = [];
    ws.on('message', (d) => got.push(JSON.parse(String(d))));
    await new Promise((r) => ws.once('open', r));
    ws.send(JSON.stringify({ t: 'hello', token }));
    const until = async (ok: (m: any) => boolean): Promise<any> => {
      for (const end = Date.now() + 3000; Date.now() < end; await new Promise((r) => setTimeout(r, 5))) { const hit = got.find(ok); if (hit) return hit; }
      throw new Error('timeout; got ' + JSON.stringify(got.map((m) => m.t)));
    };
    const full = await until((m) => m.t === 'feed' && m.full);
    assert.equal(full.full.office.features.walk, true);
    ws.send(JSON.stringify({ t: 'walk', on: true }));
    return { ws, got, until };
  };
  try {
    const alice = await open('alice'), bob = await open('bob');
    await alice.until((m) => m.t === 'walk' && m.person === 'bob' && m.on === true);
    alice.ws.send(JSON.stringify(step(2, 1, 1, 'dance')));
    assert.deepEqual(await bob.until((m) => m.t === 'walk' && m.do), { t: 'walk', person: 'alice', f: 2, p: [1, 8.4, 1, 0], do: 'dance' });
    alice.ws.close();
    assert.deepEqual(await bob.until((m) => m.t === 'walk' && m.on === false), { t: 'walk', person: 'alice', on: false });
    bob.ws.close();
  } finally { await srv.close(); w.office.close(); }
});
