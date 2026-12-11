// One socket's message, or one upgrade request, never stops the server: JSON that is not an object gets the same
// "invalid" answer as text that is not JSON (before and after the hello), an error while the hub handles a socket's
// message, its hello's answer or its close closes only that socket (1011) with one log line that holds neither the
// message nor a token, and an upgrade whose handling fails is cut off (one warning a minute at most). The hub's timers
// (the sweep, a sign-in's expiry, a feed) keep the same guard. A socket the hub lets go leaves no watcher or shopper
// behind, even when a notice about it fails or its transport never reports the close. The other clients carry on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect as connectNet } from 'node:net';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import WebSocket from 'ws';
import YAML from 'yaml';
import { testOffice } from './helpers.ts';
import { Auth, type Session } from '../src/auth.ts';
import { LiveHub, type Sock } from '../src/live.ts';
import { startServer } from '../src/http.ts';
import { log, LogThrottle } from '../src/log.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, what: string, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) { if (Date.now() > end) throw new Error('timeout: ' + what); await sleep(5); }
}
/** A promise, or an error after `ms`: a test whose fix is undone fails, and still closes its server. */
function within<T>(p: Promise<T>, what: string, ms = 3000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout: ' + what)), ms); })]).finally(() => clearTimeout(timer));
}

/** Every log line of this file's tests (they run one at a time; each reads its own from where it started). */
const logged: string[] = [];
log.setSink((l) => logged.push(l));

/** A real server (node:http, the ws transport), and the log lines it writes. */
async function server() {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  const from = logged.length;
  const lines = () => logged.slice(from).map((l) => ({ line: l, ...JSON.parse(l) }));
  const failed = () => lines().filter((l) => l.msg === 'live socket failed');
  const close = async () => { await s.close(); t.office.close(); };
  return { ...t, live: s.live, url: s.url, lines, failed, close };
}

async function connect(url: string) {
  const ws = new WebSocket(url.replace(/^http/, 'ws') + '/v0/live');
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  await within(new Promise((r) => ws.once('open', r)), 'the socket opens');
  /** the first message after the first `from` that passes */
  const next = async (from: number, pred: (m: any) => boolean, what: string) => {
    await until(() => msgs.slice(from).some(pred), `${what}; got ${JSON.stringify(msgs.slice(from).map((m) => m.t))}`);
    return msgs.slice(from).find(pred);
  };
  const hello = async (person: string) => { const n = msgs.length; ws.send(JSON.stringify({ t: 'hello', token: person })); await next(n, (m) => m.t === 'welcome', `${person}'s welcome`); };
  return { ws, msgs, closed, next, hello };
}

/** A client that still gets what changes in the office: its next feed after a change. */
async function getsFeed(h: Awaited<ReturnType<typeof server>>, c: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const n = c.msgs.length;
  h.office.changed(['live']);
  await c.next(n, (m) => m.t === 'feed', 'a feed after the change');
}

const NOT_JSON = { t: 'error', code: 'invalid', message: 'Not JSON.' };

test('JSON that is not an object gets the "invalid" answer, before and after the hello, and the server carries on', async () => {
  const h = await server();
  try {
    const carol = await connect(h.url), waiting = await connect(h.url), bob = await connect(h.url);
    await carol.hello('carol');
    await bob.hello('bob');
    for (const text of ['null', '[]', '5', '"x"', 'true']) {
      for (const [c, when] of [[waiting, 'before the hello'], [bob, 'after the hello']] as const) {
        const n = c.msgs.length;
        c.ws.send(text);
        assert.deepEqual(await c.next(n, (m) => m.t === 'error', `the answer to ${text} ${when}`), NOT_JSON, `${text} ${when}`);
        assert.equal(c.ws.readyState, WebSocket.OPEN, `${text} ${when}: the socket stays open`);
      }
    }
    // the socket before its hello still gets in, the others still get the office's changes, and the server answers
    await waiting.hello('alice');
    await getsFeed(h, carol);
    await getsFeed(h, bob);
    const health = await (await fetch(h.url + '/health')).json() as { sockets: number };
    assert.equal(health.sockets, 3);
    assert.deepEqual(h.failed(), [], 'nothing failed');
  } finally { await h.close(); }
});

test('an error while the hub handles a message closes only that socket (1011): one log line, without the message or a token', async () => {
  const h = await server();
  try {
    const alice = await connect(h.url), bob = await connect(h.url);
    await alice.hello('alice');
    await bob.hello('bob');
    // the office's store fails while it looks a match up (a full disk, a file that is gone)
    const get = h.office.store.get;
    h.office.store.get = function (this: typeof h.office.store, sql, ...p) {
      if (sql.includes('FROM challenges')) throw new Error('disk I/O error');
      return get.call(this, sql, ...p);
    };
    const sent = JSON.stringify({ t: 'match', match: 'm_1', seq: 1, state: { note: 'words-only-the-sender-knows' } });
    alice.ws.send(sent);
    assert.equal(await within(alice.closed, 'the close'), 1011);
    h.office.store.get = get;
    assert.equal(bob.ws.readyState, WebSocket.OPEN, 'the other socket stays open');
    await getsFeed(h, bob);
    assert.equal(h.live.size, 1, 'the hub let the failed socket go');
    const f = h.failed();
    assert.equal(f.length, 1, 'one line');
    assert.equal(f[0].level, 'error');
    assert.deepEqual([f[0].at, f[0].type, f[0].bytes, f[0].error], ['message', 'match', Buffer.byteLength(sent), 'disk I/O error']);
    assert.ok(!f[0].line.includes('words-only-the-sender-knows') && !f[0].line.includes('alice'), 'neither the message nor the token');
  } finally { await h.close(); }
});

test('an error while the hub handles a socket\'s close stays in the hub: one log line, and the others carry on', async () => {
  const h = await server();
  try {
    const alice = await connect(h.url), bob = await connect(h.url);
    await alice.hello('alice');
    await bob.hello('bob');
    // alice's app watches (its hello says so): her socket's close tells the office she stopped, and that fails
    assert.equal(h.office.watchers.get('alice'), 1);
    const changed = h.office.changed;
    h.office.changed = () => { throw new Error('disk I/O error'); };
    alice.ws.close();
    await within(alice.closed, 'the close');
    await until(() => h.failed().length > 0, 'the log line');
    h.office.changed = changed;
    assert.equal(h.live.size, 1, 'the hub forgot the closed socket');
    assert.equal(bob.ws.readyState, WebSocket.OPEN);
    await getsFeed(h, bob);
    const f = h.failed();
    assert.equal(f.length, 1, 'one line');
    assert.deepEqual([f[0].at, f[0].error], ['close', 'disk I/O error']);
  } finally { await h.close(); }
});

/** A socket as a host other than Node gives it (it never reports its close to the hub): what it was sent, its pings,
 * and sends that fail when the test says. */
class FakeSock implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  code: number | null = null;
  failSend = false;
  sent: any[] = [];
  pings = 0;
  send(text: string): void { if (this.failSend) throw new Error('the socket is gone'); this.sent.push(JSON.parse(text)); }
  ping(): void { this.pings++; }
  close(code?: number): void { if (this.state !== 'open') return; this.state = 'closing'; this.code = code ?? 1005; }
  keep(record: string): void { this.record = record; }
}
/** A token check that fails with a server error (not a sign-in that is refused). */
class BrokenAuth extends Auth {
  async session(): Promise<Session> { throw new Error('the identity provider is down'); }
}

test('an error while the hub answers a failed hello stays in the hub too: that socket is closed (1011)', async () => {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const from = logged.length;
  const hub = new LiveHub(t.office, new BrokenAuth(t.office), { timers: false });
  try {
    const sock = new FakeSock(), other = new FakeSock();
    hub.opened(sock, 'http://localhost');
    hub.opened(other, 'http://localhost');
    sock.failSend = true;
    hub.received(sock, JSON.stringify({ t: 'hello', token: 'bob' }));
    await until(() => sock.code !== null, 'the close');
    assert.equal(sock.code, 1011);
    assert.equal(other.state, 'open', 'only that socket');
    const f = logged.slice(from).map((l) => JSON.parse(l)).filter((l) => l.msg === 'live socket failed');
    assert.deepEqual(f.map((l) => [l.at, l.type, l.error]), [['hello', 'hello', 'the socket is gone']]);
  } finally { hub.close(); t.office.close(); }
});

/** One upgrade request with this request target, as raw bytes: what came back before the server closed it. */
function upgrade(url: string, target: string): Promise<string> {
  const u = new URL(url);
  const s = connectNet(Number(u.port), u.hostname);
  let got = '';
  s.on('data', (d) => { got += d; });
  // a reset is a close too
  s.on('error', () => {});
  s.write(`GET ${target} HTTP/1.1\r\nHost: ${u.host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n\r\n`);
  return within(new Promise<string>((resolve) => s.on('close', () => resolve(got))), `the server closes ${target}`).finally(() => s.destroy());
}

test('an upgrade request whose handling fails is cut off, and the server carries on', async () => {
  const h = await server();
  try {
    const bob = await connect(h.url);
    await bob.hello('bob');
    // request targets that are not a URL
    log.setLevel('warn');
    for (const target of ['//[', 'http://[']) assert.equal(await upgrade(h.url, target), '', `${target}: cut off, no answer`);
    // anyone can send one: a warning, at most one line a minute (the next line says how many were held back)
    const lines = h.lines().filter((l) => l.msg === 'upgrade failed');
    assert.deepEqual(lines.map((l) => [l.level, l.path, l.held_back]), [['warn', '//[', undefined]]);
    // the live socket still works, old and new, and so does the rest
    await getsFeed(h, bob);
    const carol = await connect(h.url);
    await carol.hello('carol');
    assert.equal((await fetch(h.url + '/health')).status, 200);
  } finally { log.setLevel('error'); await h.close(); }
});

test('a log line that anyone can cause: at most one a minute, and the next one says how many were held back', () => {
  let now = 1_000;
  const t = new LogThrottle(60_000, () => now);
  assert.deepEqual(t.take(), {}, 'the first line');
  now += 59_999;
  assert.equal(t.take(), null);
  assert.equal(t.take(), null);
  now += 1;
  assert.deepEqual(t.take(), { held_back: 2 });
  now += 1;
  assert.equal(t.take(), null);
  now += 600_000;
  assert.deepEqual(t.take(), { held_back: 1 });
  now += 60_000;
  assert.deepEqual(t.take(), {}, 'none held back');
});

// ---- the hub's own timers, and the sockets it lets go (a hub on FakeSocks) ----

/** The office's sign-in, except that the sign-ins of the people the test names end this many ms after their hello. */
class SoonAuth extends Auth {
  ends = new Map<string, number>();
  async session(authorization: string | undefined, as?: string | null): Promise<Session> {
    const s = await super.session(authorization, as);
    const ms = s.viewer.person ? this.ends.get(s.viewer.person) : undefined;
    return ms === undefined ? s : { ...s, expiresAt: Date.now() + ms };
  }
}

/** A hub on FakeSocks (with its timers or without), its office, and its failed() lines from now on. */
function fakeHub(timers: boolean) {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const auth = new SoonAuth(t.office);
  const hub = new LiveHub(t.office, auth, { timers });
  const from = logged.length;
  const failed = () => logged.slice(from).map((l) => JSON.parse(l)).filter((l) => l.msg === 'live socket failed');
  /** A socket that said hello as this person (it watches the office, as the apps do). */
  const signIn = async (person: string): Promise<FakeSock> => {
    const sock = new FakeSock();
    hub.opened(sock, 'http://localhost');
    hub.received(sock, JSON.stringify({ t: 'hello', token: person }));
    await until(() => t.office.watchers.has(person) && sock.sent.some((m) => m.t === 'welcome'), `${person}'s welcome`);
    return sock;
  };
  /** The next notice of a change fails (the store's write of it: a disk error); the one after works again. */
  const failOnce = () => {
    const changed = t.office.changed;
    t.office.changed = () => { t.office.changed = changed; throw new Error('disk I/O error'); };
  };
  const close = () => { hub.close(); t.office.close(); };
  return { ...t, hub, auth, failed, signIn, failOnce, close };
}

test('a socket the hub lets go leaves no watcher or shopper behind, even when the notice that it stopped watching fails', async () => {
  const h = fakeHub(false);
  try {
    const alice = await h.signIn('alice'), bob = await h.signIn('bob');
    h.hub.received(alice, JSON.stringify({ t: 'shop', on: true }));
    assert.equal(h.office.shoppers.has('alice'), true);
    // Alice's socket closes, and the notice that she stopped watching fails
    h.failOnce();
    h.hub.closed(alice);
    assert.equal(h.hub.size, 1, 'only Bob is left');
    assert.equal(h.office.watchers.has('alice'), false, 'not watching');
    assert.equal(h.office.shoppers.has('alice'), false, 'not shopping');
    assert.ok(bob.sent.some((m) => m.t === 'shop' && m.person === 'alice' && m.on === false), 'Bob heard that she closed the shop');
    assert.deepEqual(h.failed().map((l) => [l.at, l.error]), [['close', 'disk I/O error']]);
  } finally { h.close(); }
});

test('a socket whose message fails is let go at once, also on a transport that never reports the close', async () => {
  const h = fakeHub(false);
  try {
    const alice = await h.signIn('alice'), bob = await h.signIn('bob');
    // Alice opens the shop, and the notice of it fails: her socket is closed (1011), and the hub lets her go itself
    h.failOnce();
    h.hub.received(alice, JSON.stringify({ t: 'shop', on: true }));
    assert.equal(alice.code, 1011);
    assert.equal(h.hub.size, 1, 'only Bob is left');
    assert.equal(h.office.watchers.has('alice'), false, 'not watching');
    assert.equal(h.office.shoppers.has('alice'), false, 'not shopping');
    assert.equal(bob.state, 'open');
    assert.deepEqual(h.failed().map((l) => [l.at, l.type, l.error]), [['message', 'shop', 'disk I/O error']]);
  } finally { h.close(); }
});

test('an error when a sign-in\'s expiry ends its socket stays in the hub: that socket is let go, the others carry on', async () => {
  const h = fakeHub(true);
  try {
    h.auth.ends.set('alice', 300);
    const alice = await h.signIn('alice'), bob = await h.signIn('bob');
    // at the expiry, the notice that Alice stopped watching fails
    h.failOnce();
    await until(() => h.failed().length > 0, 'the expiry');
    assert.equal(alice.code, 4401, 'closed as an expired sign-in');
    assert.ok(alice.sent.some((m) => m.t === 'error' && m.code === 'unauthorized'));
    assert.equal(h.hub.size, 1, 'only Bob is left');
    assert.equal(h.office.watchers.has('alice'), false, 'not watching');
    assert.deepEqual(h.failed().map((l) => [l.at, l.error]), [['expiry', 'disk I/O error']]);
    // Bob still gets what changes in the office
    const n = bob.sent.length;
    h.office.changed(['live']);
    await until(() => bob.sent.slice(n).some((m) => m.t === 'feed'), 'a feed for Bob');
  } finally { h.close(); }
});

test('an error with one socket in a sweep stays in the hub: that socket is let go, the sweep goes on with the others', async () => {
  const h = fakeHub(false);
  try {
    h.auth.ends.set('alice', 60_000);
    const alice = await h.signIn('alice'), bob = await h.signIn('bob');
    const quiet = new FakeSock();
    h.hub.opened(quiet, 'http://localhost');
    // two minutes later: Alice's sign-in has expired, and the notice that she stopped watching fails
    h.failOnce();
    h.hub.sweep(Date.now() + 120_000);
    assert.equal(quiet.code, 4408, 'the socket without a hello is closed');
    assert.equal(alice.code, 4401, 'closed as an expired sign-in');
    assert.equal(bob.pings, 1, 'Bob is pinged');
    assert.equal(h.hub.size, 1, 'only Bob is left');
    assert.equal(h.office.watchers.has('alice'), false, 'not watching');
    assert.deepEqual(h.failed().map((l) => [l.at, l.error]), [['sweep', 'disk I/O error']]);
  } finally { h.close(); }
});

test('an error in a feed timer stays in the hub: that socket is let go, the others carry on', async () => {
  const h = fakeHub(true);
  try {
    const carol = await h.signIn('carol'), bob = await h.signIn('bob');
    // Carol leaves the office: the feed timer after the change ends her socket, and the notice that she stopped
    // watching fails
    const cfg = YAML.parse(readFileSync(h.file, 'utf8'));
    cfg.people = cfg.people.filter((p: { id: string }) => p.id !== 'carol');
    writeFileSync(h.file, YAML.stringify(cfg));
    const n = bob.sent.length;
    h.office.reload();
    h.failOnce();
    await until(() => h.failed().length > 0, 'the feed timer');
    assert.equal(carol.code, 4403, 'closed: not in the office');
    assert.equal(h.hub.size, 1, 'only Bob is left');
    assert.equal(h.office.watchers.has('carol'), false, 'not watching');
    assert.deepEqual(h.failed().map((l) => [l.at, l.error]), [['feed', 'disk I/O error']]);
    await until(() => bob.sent.slice(n).some((m) => m.t === 'feed'), 'a feed for Bob');
  } finally { h.close(); }
});
