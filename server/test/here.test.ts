// Who is here in a club (src/here.ts; spec/docs/model.md, Presence): a person whose app is open looks awake, at once
// and for everyone, as long as it is heard and for the rules' around_minutes after; then away, then offline. Several
// apps of one person, an app that goes silent, a restart, few writes, and nothing paid. An office that has only its
// board, or GitHub, is as a club; one with a source that says who was seen stays as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { testOffice, type TestClock } from './helpers.ts';
import { loadConfig, SPEC } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { Auth } from '../src/auth.ts';
import { Actions } from '../src/actions.ts';
import { adminEdit } from '../src/admin.ts';
import { LiveHub, PING, type Sock } from '../src/live.ts';
import { snapshot } from '../src/feed.ts';

const M = 60_000, H = 60 * M;

class FakeSock implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  sent: any[] = [];
  /** as a host that answers the pings by itself says when it last did */
  heard?: () => number | null;
  send(text: string): void { this.sent.push(JSON.parse(text)); }
  close(): void { if (this.state === 'open') this.state = 'closing'; }
  keep(record: string): void { this.record = record; }
  /** the states the feed messages told this socket of `person`, in order */
  told(person: string): string[] { return this.sent.filter((m) => m.t === 'feed' && m.replace?.presence).map((m) => m.replace.presence[person].state); }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, what: string, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) { if (Date.now() > end) throw new Error('timeout: ' + what); await sleep(5); }
}

/** A world and its live hub: a club, or with theme office an office; without sources it has only its board. */
function world(theme = 'padel', sources: Array<Record<string, unknown>> = []) {
  const t = testOffice({ office: { theme }, sources });
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  t.office.tick();
  return { ...t, ...on(t.office, hub, t.clock) };
}
function on(office: Office, hub: LiveHub, clock: TestClock) {
  const feed = (person: string) => snapshot({ office, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any;
  return {
    office, hub, clock, feed,
    async come(person: string, more: Record<string, unknown> = {}): Promise<FakeSock> {
      const s = new FakeSock();
      hub.opened(s, 'http://localhost');
      hub.received(s, JSON.stringify({ t: 'hello', token: person, ...more }));
      await until(() => s.sent.some((m) => m.t === 'feed'), `${person}'s feed`);
      return s;
    },
    leave(s: FakeSock): void { s.state = 'closed'; hub.closed(s); },
    /** `minutes` go by: every 30 seconds a ping from these sockets and a tick, as with an app that is open */
    pass(minutes: number, ...open: FakeSock[]): void {
      for (let i = 0; i < minutes * 2; i++) { clock.add(30_000); for (const s of open) hub.received(s, PING); office.tick(); }
    },
    state: (person: string): string => office.presence().get(person)!.state,
  };
}

test('a club: who opens the app is awake at once, for everyone, and for around_minutes after they left', async () => {
  const w = world();
  const P = w.office.cfg.rules.presence;
  try {
    assert.equal(w.feed('carol').presence.carol.state, 'offline', 'nobody was here yet');
    const carol = await w.come('carol');
    const bob = await w.come('bob');
    await until(() => carol.told('bob').length > 0, 'carol hears of bob');
    assert.equal(carol.told('bob').at(-1), 'around', 'the others see him awake at once, not at the next tick');
    assert.equal(bob.sent.find((m) => m.full).full.presence.bob.state, 'around', 'and he sees himself so in his first feed');
    const p = w.feed('alice').presence.bob;
    assert.deepEqual([p.state, p.watching, p.last_active_at], ['around', true, undefined], 'seen, not active');
    // hours later he is still here
    w.pass(3 * 60, carol, bob);
    assert.equal(w.state('bob'), 'around');
    assert.equal(w.office.presence().get('bob')!.since, p.since, 'since he came');
    // he leaves: around for a while, then away, then offline
    w.leave(bob);
    assert.equal(w.state('bob'), 'around');
    carol.sent.length = 0;
    w.pass(P.around_minutes - 1, carol);
    assert.equal(w.state('bob'), 'around');
    w.pass(2, carol);
    assert.equal(w.state('bob'), 'away');
    await until(() => carol.told('bob').length > 0, 'carol hears that he sleeps');
    assert.equal(carol.told('bob').at(-1), 'away');
    w.pass(P.away_hours * 60, carol);
    assert.equal(w.state('bob'), 'offline');
    assert.equal(w.state('carol'), 'around', 'carol was here all the time');
  } finally { w.hub.close(); w.office.close(); }
});

/** A source that says who was seen, as a chat does. */
const CHAT = { id: 'chat', type: 'webhook', secret_env: 'TEST_HOOK_SECRET', privacy: 'members' };

test('an office with a source that says who was seen is as it was: an open app is watching, not being seen', async () => {
  const w = world('office', [CHAT]);
  try {
    const bob = await w.come('bob');
    w.pass(5, bob);
    const p = w.feed('alice').presence.bob;
    assert.deepEqual([p.state, p.watching], ['offline', true]);
    assert.equal(w.office.seenAt('bob'), 0);
    // the chat says when he was seen, and nothing else does: his open app makes it no longer
    w.office.ingest('chat', { events: [], presence: [{ identity: 'demo:bob', lastSeen: w.clock.now() }] });
    assert.equal(w.state('bob'), 'around');
    w.pass(31, bob);
    assert.equal(w.state('bob'), 'away');
    w.leave(bob);
    assert.equal(w.state('bob'), 'away');
    assert.equal(w.office.store.get("SELECT 1 FROM kv WHERE key = 'presence:here:seen'"), undefined, 'nothing is kept of the app');
  } finally { w.hub.close(); w.office.close(); }
});

test('an office that has only its board, or GitHub, or a chat that is off: who opens the app is awake, as in a club', async () => {
  const github = { id: 'gh', type: 'github', token_env: 'TEST_NO_TOKEN', privacy: 'members', repos: ['example/repo'] };
  for (const [what, sources] of [['only its board', []], ['GitHub', [github]], ['a chat that is off', [{ ...CHAT, enabled: false }]]] as const) {
    const w = world('office', [...sources]);
    try {
      assert.ok(w.office.cfg.sources.some((s) => s.type === 'board'), what);
      const carol = await w.come('carol'), bob = await w.come('bob');
      await until(() => carol.told('bob').length > 0, `${what}: carol hears of bob`);
      assert.equal(carol.told('bob').at(-1), 'around', what);
      w.pass(60, carol, bob);
      assert.deepEqual([w.state('bob'), w.feed('alice').presence.bob.last_active_at], ['around', undefined], `${what}: seen, not active`);
      w.leave(bob);
      w.pass(31, carol);
      assert.deepEqual([w.state('bob'), w.state('carol')], ['away', 'around'], what);
    } finally { w.hub.close(); w.office.close(); }
  }
});

test('several apps of one person: they are here while one of them is, also with no window in front', async () => {
  const w = world('soccer');
  try {
    const phone = await w.come('bob'), computer = await w.come('bob', { watching: false });
    w.pass(40, phone, computer);
    w.leave(phone);
    w.pass(40, computer);
    const p = w.feed('alice').presence.bob;
    assert.deepEqual([p.state, p.watching], ['around', undefined], 'the window at the back is still an open app');
    w.leave(computer);
    w.pass(31);
    assert.equal(w.state('bob'), 'away');
  } finally { w.hub.close(); w.office.close(); }
});

test('an app that is not heard any more (a broken connection, a phone in a pocket): seen until its last ping', async () => {
  const w = world();
  try {
    const bob = await w.come('bob'), carol = await w.come('carol');
    w.pass(60, bob, carol);
    w.pass(29, carol);
    assert.equal(w.state('bob'), 'around');
    w.pass(2, carol);
    assert.equal(w.state('bob'), 'away', 'his socket is still open, and silent');
    assert.equal(w.hub.size, 2);
    // the phone is out of the pocket: its next ping is enough
    w.pass(1, bob, carol);
    assert.equal(w.state('bob'), 'around');
    // a close that comes long after the last ping does not make it later
    w.pass(45, carol);
    w.leave(bob);
    assert.equal(w.state('bob'), 'away');
  } finally { w.hub.close(); w.office.close(); }
});

test('a host that answers the pings by itself says when it did, also after a sleep', async () => {
  const w = world();
  const bob = await w.come('bob');
  let answered: number | null = null;
  bob.heard = () => answered;
  w.clock.add(50 * M);
  w.office.tick();
  assert.equal(w.state('bob'), 'away', 'no ping was answered');
  answered = w.clock.now() - 20_000;
  w.office.tick();
  assert.equal(w.state('bob'), 'around');
  // the world sleeps: the office and the hub leave memory, the socket and its record stay; the app pings on
  w.clock.add(8 * M);
  const office = new Office(loadConfig(w.file), { clock: w.clock, dataDir: join(dirname(w.file), 'data') });
  const hub = new LiveHub(office, new Auth(office), { timers: false });
  const woke = on(office, hub, w.clock);
  try {
    // it woke just after he came back and before a ping: what was kept says it
    assert.equal(hub.rebuild([bob]), 1);
    answered = null;
    office.tick();
    assert.equal(woke.state('bob'), 'around');
    w.clock.add(2 * H);
    answered = w.clock.now() - 25_000;
    office.tick();
    assert.equal(woke.state('bob'), 'around', 'two hours later, by the pings alone');
    w.clock.add(31 * M);
    office.tick();
    assert.equal(woke.state('bob'), 'away', 'and no ping since');
  } finally { hub.close(); office.close(); w.office.close(); }
});

test('a restart: who was here is still around after it, also when the server stopped without a word', async () => {
  const w = world();
  const again = (): Office => new Office(loadConfig(w.file), { clock: w.clock, dataDir: join(dirname(w.file), 'data') });
  const bob = await w.come('bob');
  w.pass(119, bob);
  // no close and no stop (a crash, a deploy): the times were kept while he was here
  const crashed = again();
  w.clock.add(19 * M);
  assert.equal(crashed.presence().get('bob')!.state, 'around', 'at most ten minutes of it are lost');
  crashed.close();
  w.clock.add(-19 * M);
  // a stop: kept to the minute
  w.hub.close();
  w.office.close();
  w.clock.add(28 * M);
  const stopped = again();
  assert.equal(stopped.presence().get('bob')!.state, 'around');
  w.clock.add(3 * M);
  assert.equal(stopped.presence().get('bob')!.state, 'away');
  stopped.close();
});

test('few writes: not one at each tick, and not one at each turn of a connection that breaks over and over', async () => {
  const w = world();
  const writes: string[] = [];
  const setKv = w.office.store.setKv.bind(w.office.store);
  w.office.store.setKv = (key, v) => { if (key.startsWith('presence:')) writes.push(key); setKv(key, v); };
  const count = (key: string): number => writes.filter((k) => k === key).length;
  try {
    const bob = await w.come('bob'), carol = await w.come('carol');
    assert.deepEqual([count('presence:states'), count('presence:here:seen')], [2, 2], 'once for each who came');
    w.feed('alice');
    w.pass(60, bob, carol);
    assert.equal(count('presence:states'), 2, 'an hour later nobody\'s state moved, and no feed writes one');
    assert.ok(count('presence:here:seen') - 2 <= 6, `the times about every ten minutes (${count('presence:here:seen') - 2} in an hour)`);
    writes.length = 0;
    for (let i = 0; i < 30; i++) { const s = await w.come('bob'); w.clock.add(1000); w.leave(s); w.clock.add(1000); }
    assert.ok(writes.length <= 2, `a minute of breaking and coming back (${writes.length})`);
  } finally { w.hub.close(); w.office.close(); }
});

test('being here pays nothing and is no activity; activity makes a person working, as before', async () => {
  const w = world();
  try {
    const paid = () => [w.office.store.all('SELECT * FROM ledger').length, JSON.stringify(w.feed('alice').scores), JSON.stringify(w.feed('alice').activity)];
    const before = paid();
    const bob = await w.come('bob');
    w.pass(90, bob);
    assert.deepEqual(paid(), before, 'no coins, no points, no active minutes');
    assert.equal(w.feed('alice').presence.bob.last_active_at, undefined);
    w.office.gameEvent({ id: 'smack:test', kind: 'smack', at: new Date(w.clock.now()).toISOString(), actor: 'bob', text: 'Bob did something' });
    assert.equal(w.state('bob'), 'working');
    w.pass(w.office.cfg.rules.presence.working_minutes + 1, bob);
    assert.equal(w.state('bob'), 'around', 'and then around again, as he is still here');
  } finally { w.hub.close(); w.office.close(); }
});

test('a ghost match does not open at once against someone who is here', async () => {
  const w = world();
  const A = new Actions(w.office);
  const ghost = async (to: string): Promise<any> => {
    w.office.store.run("INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES (?, 'alice', ?, 10, ?, 'open')", `m_${to}`, to, new Date(w.clock.now()).toISOString());
    return A.apply({ person: 'alice', member: true, admin: false }, { spec: SPEC, id: `result-of-${to}`, type: 'match_result', match: `m_${to}`, winner: 'alice' } as never);
  };
  try {
    const bob = await w.come('bob');
    w.pass(60, bob);
    const r = await ghost('bob');
    assert.deepEqual([r.ok, r.error?.message], [false, 'The ghost match is not open yet.'], 'he is here and can still say yes');
    assert.equal((await ghost('carol')).ok, true, 'carol is not here');
  } finally { w.hub.close(); w.office.close(); }
});

test('who left the world goes from what is kept', async () => {
  const w = world();
  try {
    const kept = () => Object.keys(w.office.store.kv('presence:here:seen', {})).sort();
    const states = () => Object.keys(w.office.store.kv('presence:states', {}));
    const fay = w.office.addSignedIn('oidc', 'sub-fay', 'Fay');
    await w.come('bob');
    await w.come(fay);
    assert.deepEqual(kept(), ['bob', 'fay']);
    assert.ok(states().includes('fay'));
    assert.equal(adminEdit(w.office, 'remove', { person: fay }), null);
    w.office.tick();
    assert.deepEqual([kept(), states().includes('fay')], [['bob'], false], 'at the next tick, also when nobody comes and no state moves');
    await w.come('carol');
    assert.deepEqual(kept(), ['bob', 'carol']);
    assert.ok(states().includes('carol') && !states().includes('fay'), 'and from the states');
  } finally { w.hub.close(); w.office.close(); }
});
