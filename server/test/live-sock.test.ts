// The live hub on a transport of its own (Sock), as a host whose sockets outlive the process's memory gives them (a
// Cloudflare Durable Object's hibernatable WebSockets): the hub holds no timers, each socket keeps a record that
// survives, and after a hibernation the clients are made again from the sockets and their records. A record over the
// limit is refused, and the apps' ping is answered with a text a host can send without waking the office.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { testOffice, ROOT } from './helpers.ts';
import { closeCodes } from './close-codes.ts';
import { Auth, AuthError, type Session } from '../src/auth.ts';
import { LiveHub, PING, PONG, RECORD_MAX_BYTES, SWEEP_MS, type Sock } from '../src/live.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';

/** A socket as a hibernating host keeps it: what was sent, how it was closed, the record kept with it. */
class FakeSock implements Sock {
  state: Sock['state'] = 'open';
  record: string | null = null;
  sent: string[] = [];
  code: number | null = null;
  send(text: string): void { assert.equal(this.state, 'open', 'the hub sends only while a socket is open'); this.sent.push(text); }
  close(code?: number): void { if (this.state !== 'open') return; this.state = 'closing'; this.code = code ?? 1005; }
  keep(record: string): void { this.record = record; }
  msgs(): any[] { return this.sent.map((s) => JSON.parse(s)); }
  kept(): any { return JSON.parse(this.record!); }
}

/** Sign-ins that expire when the test says (none mode: the token names the person). */
class TestAuth extends Auth {
  expiresAt: number | null = null;
  /** a sign-in the test refuses */
  refuse: string | null = null;
  async session(authorization: string | undefined, as?: string | null): Promise<Session> {
    if (this.refuse && as === this.refuse) throw new AuthError(403, 'You are not a member of this office.');
    return { ...(await super.session(authorization, as)), expiresAt: this.expiresAt };
  }
}

const BASE = 'http://localhost';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, what: string, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) { if (Date.now() > end) throw new Error('timeout: ' + what); await sleep(5); }
}
async function hello(hub: LiveHub, sock: FakeSock, person: string, more: Record<string, unknown> = {}): Promise<void> {
  hub.received(sock, JSON.stringify({ t: 'hello', token: person, ...more }));
  await until(() => sock.msgs().some((m) => m.t === 'welcome'), `${person}'s welcome`);
}
const timeouts = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;

test('after a hibernation the clients are made again from their sockets and records, and carry on where they were', async () => {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  t.office.store.run("INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES ('m_live', 'alice', 'bob', 10, ?, 'accepted')", '2026-12-02T11:50:00Z');
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  const alice = new FakeSock(), bob = new FakeSock(), carol = new FakeSock(), quiet = new FakeSock();
  for (const s of [alice, bob, carol, quiet]) hub.opened(s, BASE);
  assert.ok(Number.isFinite(quiet.kept().hello_by), 'a socket keeps its hello time before its hello');
  await hello(hub, alice, 'alice');
  await hello(hub, bob, 'bob', { watching: false });
  await hello(hub, carol, 'carol');
  hub.received(alice, JSON.stringify({ t: 'shop', on: true }));
  hub.received(carol, JSON.stringify({ t: 'match', match: 'm_live', seq: 1 }));
  hub.received(alice, JSON.stringify({ t: 'match', match: 'm_live', seq: 1, state: { x: 1 } }));
  const conn = bob.msgs().find((m) => m.t === 'match').conn;
  // the changes reach each client (coalesced), and each record keeps the cursor of the last feed sent
  await until(() => [alice, bob, carol].every((s) => s.kept().cursor === t.office.cursor()), 'each record has the last cursor');
  assert.deepEqual(carol.kept().denied, ['m_live']);
  assert.equal(alice.kept().conn, conn);

  // the object sleeps: the hub and the office leave memory; the sockets and their records stay
  t.office.close();
  const office = new Office(loadConfig(t.file), { clock: t.clock, dataDir: join(dirname(t.file), 'data') });
  const again = new LiveHub(office, new Auth(office), { timers: false });
  try {
    const socks = [alice, bob, carol, quiet];
    const said = socks.map((s) => s.sent.length);
    assert.equal(again.rebuild(socks), 3, 'three clients back');
    assert.equal(again.size, 3);
    assert.deepEqual(socks.map((s) => s.sent.length), said, 'a rebuild tells nobody anything: they heard it all before');
    assert.deepEqual([...office.watchers], [['alice', 1], ['carol', 1]], 'who watches is counted again (bob did not)');
    assert.deepEqual([...office.shoppers], [['alice', 1]]);
    assert.equal(again.rebuild(socks), 0, 'a socket the hub has is not made twice');

    // the relay keeps alice's conn, and carol is not told about m_live twice
    alice.sent.length = bob.sent.length = carol.sent.length = 0;
    again.received(alice, JSON.stringify({ t: 'match', match: 'm_live', seq: 2 }));
    assert.deepEqual(bob.msgs().map((m) => [m.t, m.seq, m.conn]), [['match', 2, conn]]);
    again.received(carol, JSON.stringify({ t: 'match', match: 'm_live', seq: 2 }));
    assert.deepEqual(carol.msgs(), [], 'told once, also across the hibernation');

    // the feed goes on from each client's own cursor
    office.changed(['scores']);
    await until(() => alice.msgs().some((m) => m.t === 'feed'), "alice's delta");
    const f = alice.msgs().find((m) => m.t === 'feed');
    assert.ok(f.replace?.scores && !f.full, 'what changed, not a full feed');
    assert.equal(f.cursor, office.cursor());
    assert.equal(alice.kept().cursor, office.cursor(), 'and the new cursor is kept');

    // the socket that had not said hello still must, by its time
    const by = quiet.kept().hello_by;
    assert.equal(again.nextDue(by - 1000), by, 'the next due time is its hello time');
    again.sweep(by);
    assert.equal(quiet.code, 4408);

    // a client that leaves after the wake: the others hear it, as before
    again.closed(alice);
    assert.deepEqual(carol.msgs().filter((m) => m.t === 'watch' || m.t === 'shop').map((m) => [m.t, m.person, m.watching ?? m.on]), [['watch', 'alice', false], ['shop', 'alice', false]]);
    assert.equal(office.watchers.has('alice'), false);
    assert.equal(again.size, 2);
  } finally { again.close(); office.close(); }
});

test('a socket whose record cannot be read is closed so its app connects again', () => {
  const t = testOffice();
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  try {
    const none = new FakeSock(), junk = new FakeSock(), newer = new FakeSock(), half = new FakeSock();
    junk.record = 'not json';
    newer.record = JSON.stringify({ v: 2, base: BASE, hello_by: Date.now() });
    half.record = JSON.stringify({ v: 1, base: BASE, viewer: { person: 'bob' } });
    assert.equal(hub.rebuild([none, junk, newer, half]), 0);
    assert.deepEqual([none, junk, newer, half].map((s) => s.code), [1012, 1012, 1012, 1012]);
    assert.equal(hub.nextDue(), null, 'nothing kept');
  } finally { hub.close(); t.office.close(); }
});

test('a record over the limit is refused: the socket is closed and nothing kept; records never grow over it', async () => {
  const t = testOffice();
  t.office.store.run("INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES ('m_live', 'alice', 'bob', 10, ?, 'accepted')", '2026-12-02T11:50:00Z');
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  try {
    assert.ok(RECORD_MAX_BYTES <= 16_384, 'within what a Durable Object keeps with a socket');
    // before its hello a record is the base address and the hello time: find what it adds to the address
    const probe = new FakeSock();
    hub.opened(probe, 'http://x');
    const extra = probe.record!.length - 'http://x'.length;
    const base = (n: number) => 'http://' + 'a'.repeat(n - 'http://'.length);
    const fits = new FakeSock(), over = new FakeSock(), huge = new FakeSock();
    hub.opened(fits, base(RECORD_MAX_BYTES - extra));
    assert.equal(fits.record!.length, RECORD_MAX_BYTES, 'a record of the limit is kept');
    hub.opened(over, base(RECORD_MAX_BYTES - extra + 1));
    hub.opened(huge, base(16_385));
    for (const s of [over, huge]) {
      assert.equal(s.record, null, 'a record over the limit is not kept');
      assert.equal(s.code, 1011);
      hub.received(s, JSON.stringify({ t: 'hello', token: 'bob' }));
    }
    await sleep(30);
    assert.deepEqual([over.sent, huge.sent], [[], []], 'the hub let them go');
    assert.equal(hub.size, 0);

    // the size is in bytes: characters beyond ASCII are escaped, and read back as they were
    const accent = new FakeSock();
    hub.opened(accent, 'http://café.example');
    assert.equal(Buffer.byteLength(accent.record!), accent.record!.length);
    assert.equal(accent.kept().base, 'http://café.example');

    // a client's record keeps the matches it was told about (to tell each once); when they would not fit, the oldest
    // go, and ids that no match has are not kept at all: the socket stays
    const bob = new FakeSock();
    hub.opened(bob, base(12_000));
    await hello(hub, bob, 'bob');
    for (let i = 0; i < 100; i++) {
      if (i % 40 === 0) t.clock.add(10_000);   // the relay budget fills again
      hub.received(bob, JSON.stringify({ t: 'match', match: i % 10 ? `m_${String(i).padStart(62, '0')}` : `not an id ${i}`, seq: i }));
    }
    assert.equal(bob.state, 'open');
    assert.equal(bob.msgs().filter((m) => m.t === 'error' && m.code === 'forbidden').length, 100, 'each told once');
    const denied: string[] = bob.kept().denied;
    assert.ok(bob.record!.length <= RECORD_MAX_BYTES, `${bob.record!.length} bytes`);
    assert.ok(denied.length > 0 && denied.length < 90, `${denied.length} ids kept`);
    assert.equal(denied.at(-1), `m_${'0'.repeat(60)}99`, 'the newest stay');
    assert.ok(denied.every((id) => id.startsWith('m_')));
  } finally { hub.close(); t.office.close(); }
});

test('the ping a host answers without waking the office: the app sends exactly {"t":"ping"}, the hub answers exactly {"t":"pong"}', async () => {
  assert.equal(PING, '{"t":"ping"}');
  assert.equal(PONG, '{"t":"pong"}');
  assert.equal(JSON.stringify({ t: 'ping' }), PING);
  // the app: office_link.gd pings with {"t": "ping"} through JSON.stringify, which Godot writes without spaces
  const gd = readFileSync(join(ROOT, '..', 'client', 'app', 'net', 'office_link.gd'), 'utf8');
  assert.match(gd, /_send\(\{"t": "ping"\}\)/, 'the app pings with t and nothing else');
  const send = gd.slice(gd.indexOf('\nfunc _send('), gd.indexOf('\nfunc ', gd.indexOf('\nfunc _send(') + 1));
  assert.match(send, /\.send_text\(JSON\.stringify\(m\)\)/, 'as one line of JSON (no indent)');

  // a ping that does reach the hub gets the same answer, byte for byte, as text or as bytes
  const t = testOffice();
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  try {
    const s = new FakeSock();
    hub.opened(s, BASE);
    await hello(hub, s, 'bob');
    hub.received(s, PING);
    assert.equal(s.sent.at(-1), PONG);
    const bytes = new ArrayBuffer(PING.length);
    new Uint8Array(bytes).set(new TextEncoder().encode(PING));
    hub.received(s, bytes);
    assert.equal(s.sent.at(-1), PONG);
  } finally { hub.close(); t.office.close(); }
});

test('without timers: a late hello and an expired sign-in are caught at the next message or sweep, and nextDue says when', async () => {
  const t = testOffice();
  const auth = new TestAuth(t.office);
  const before = timeouts();
  const hub = new LiveHub(t.office, auth, { timers: false });
  try {
    hub.helloMs = 50;
    assert.equal(hub.nextDue(), null, 'nothing due without sockets');
    const a = new FakeSock(), b = new FakeSock();
    hub.opened(a, BASE);
    hub.opened(b, BASE);
    const now = Date.now();
    assert.ok(hub.nextDue(now)! <= now + 50, 'due by the hello time');
    assert.equal(timeouts(), before, 'no timer for the hello');
    await sleep(80);
    assert.deepEqual([a.state, b.state], ['open', 'open'], 'no timer closed them');
    hub.received(a, JSON.stringify({ t: 'hello', token: 'bob' }));
    assert.equal(a.code, 4408, 'closed at its next message');
    await sleep(30);
    assert.deepEqual(a.msgs(), [], 'no welcome for a late hello');
    hub.sweep();
    assert.equal(b.code, 4408, 'or at the sweep');

    hub.helloMs = 10_000;
    // after the 200 ms coalescing of the hellos' notices (it checks the expiry too)
    auth.expiresAt = Date.now() + 1000;
    const c = new FakeSock(), d = new FakeSock();
    hub.opened(c, BASE);
    hub.opened(d, BASE);
    await hello(hub, c, 'carol');
    await hello(hub, d, 'alice');
    assert.equal(hub.nextDue(), auth.expiresAt, 'due by the sign-in expiry');
    await until(() => [c, d].every((s) => s.kept().cursor === t.office.cursor()), 'the coalesced notices');
    assert.equal(timeouts(), before, 'no timers left behind (the 200 ms coalescing is done)');
    await until(() => Date.now() > auth.expiresAt!, 'the expiry');
    assert.equal(c.state, 'open', 'no timer closed it at the expiry');
    hub.received(c, PING);
    assert.equal(c.code, 4401, 'closed at its next message');
    assert.ok(!c.sent.includes(PONG) && c.msgs().some((m) => m.t === 'error' && m.code === 'unauthorized'));
    hub.sweep();
    assert.equal(d.code, 4401, 'or at the sweep');
    assert.equal(hub.size, 0);
    assert.equal(hub.nextDue(), null);

    // with a client whose sign-in lasts, the sweep is due every 30 seconds
    auth.expiresAt = null;
    const e = new FakeSock();
    hub.opened(e, BASE);
    await hello(hub, e, 'bob');
    assert.equal(hub.nextDue(1000), 1000 + SWEEP_MS);

    // a hello gives its check's promise, so the host plans its next wake once the client is kept (its expiry), or
    // refused; any other message gives nothing
    auth.expiresAt = Date.now() + SWEEP_MS / 2;
    const f = new FakeSock(), g = new FakeSock();
    hub.opened(f, BASE);
    const checked = hub.received(f, JSON.stringify({ t: 'hello', token: 'carol' }));
    assert.ok(checked instanceof Promise, 'the hello\'s promise');
    assert.ok(!f.msgs().some((m) => m.t === 'welcome'), 'not checked yet');
    await checked;
    assert.ok(f.msgs().some((m) => m.t === 'welcome'), 'kept once it resolves');
    assert.equal(hub.nextDue(Date.now()), auth.expiresAt, 'its expiry is due (before the sweep)');
    assert.equal(hub.received(f, PING), undefined, 'any other message: nothing');
    hub.opened(g, BASE);
    auth.refuse = 'erin';
    const refused = hub.received(g, JSON.stringify({ t: 'hello', token: 'erin' }));
    await refused;
    assert.deepEqual([g.code, g.msgs().some((m) => m.t === 'welcome')], [4403, false], 'refused once it resolves (it never rejects)');
  } finally { hub.close(); t.office.close(); }
});

test('the close codes are read from every close call: a constant, a code on the next line, a file in any folder, and a function that closes for its caller', () => {
  const dir = mkdtempSync(join(tmpdir(), 'close-codes-'));
  try {
    mkdirSync(join(dir, 'deep'));
    writeFileSync(join(dir, 'a.ts'), [
      'const AGAIN = 1012;',
      'const CODES = { gone: 4410 } as const;',
      'export function f(s: { close(c?: number, r?: string): void }, x: boolean, c: number): void {',
      '  s.close(AGAIN);',
      '  s.close(',
      '    x ? CODES.gone : 4499,',
      "    'reason');",
      '  s.close(c);',
      '  server.close(() => done());',
      "  quietly(s, 4497, 'Quiet.');",
      '  quietly(s, x ? c : 1000, r);',
      '}',
      'function quietly(s: { close(c: number, r: string): void }, code: number, reason: string): void { s.close(code, reason); }',
    ].join('\n'));
    writeFileSync(join(dir, 'deep', 'b.ts'), 'export const g = (s: { close(c: number): void }): void => { s.close((4498)); };\n');
    const plain = closeCodes(dir);
    assert.deepEqual([...plain.codes].sort(), ['1012', '4410', '4498', '4499']);
    assert.deepEqual(plain.unread, ['a.ts: s.close(c)', 'a.ts: s.close(code, reason)']);
    const wrapped = closeCodes(dir, { quietly: 1 });
    assert.deepEqual([...wrapped.codes].sort(), ['1012', '4410', '4497', '4498', '4499']);
    assert.deepEqual(wrapped.unread, ['a.ts: s.close(c)', 'a.ts: quietly(s, x ? c : 1000, r)', 'a.ts: s.close(code, reason)']);
    assert.deepEqual(wrapped.reasons, [['4410', 'reason'], ['4499', 'reason'], ['4497', 'Quiet.']]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('transport.md lists every close code the server sends, and the app takes each one it does not name as a lost connection', () => {
  const doc = readFileSync(join(ROOT, '..', 'spec', 'docs', 'transport.md'), 'utf8');
  const at = doc.indexOf('\n- Close codes:'), part = doc.slice(at, doc.indexOf('\n- ', at + 1));
  // the codes of every close call in the server's code, and the WebSocket library's own for a message over its
  // maxPayload
  const { codes, unread } = closeCodes(join(ROOT, 'src'));
  // the two calls that pass a code on, not send one: the transport's stop (its argument is a wait in ms) and its socket
  assert.deepEqual(unread, ['live-ws.ts: this.ws.close(code, reason)', 'live.ts: this.ws?.close(this.closeMs)'],
    'a close call whose code this test cannot read: give it a number, or a const of its file');
  if (/maxPayload: 64 \* 1024\b/.test(readFileSync(join(ROOT, 'src', 'live-ws.ts'), 'utf8'))) codes.add('1009');
  const listed = new Set([...part.matchAll(/`(\d{4})`/g)].map((m) => m[1]));
  assert.deepEqual([...codes].sort(), [...listed].sort(), 'the codes the server sends, and the codes transport.md lists');
  assert.deepEqual([...codes].sort(), ['1001', '1009', '1011', '1012', '4401', '4403', '4408', '4429']);
  assert.match(part, /`1009` \(a message to the server was over 64 KiB/);
  // the app (office_link.gd) names the 44xx codes; any other is a lost connection: backoff, token and cursor kept
  const gd = readFileSync(join(ROOT, '..', 'client', 'app', 'net', 'office_link.gd'), 'utf8');
  const onClosed = gd.slice(gd.indexOf('\nfunc _on_closed('), gd.indexOf('\nfunc ', gd.indexOf('\nfunc _on_closed(') + 1));
  assert.deepEqual([...onClosed.matchAll(/code == (\d+)/g)].map((m) => m[1]).sort(), ['4401', '4403', '4408', '4429']);
  assert.match(onClosed, /else:\n\t\t_socket_failed\("The live connection closed \(%d\)\." % code\)/);
});

test('a stop closes every socket, before and after its hello, and forgets them', async () => {
  const t = testOffice();
  const hub = new LiveHub(t.office, new Auth(t.office), { timers: false });
  const early = new FakeSock(), bob = new FakeSock();
  hub.opened(early, BASE);
  hub.opened(bob, BASE);
  await hello(hub, bob, 'bob');
  hub.close();
  assert.deepEqual([early.code, bob.code], [1001, 1001]);
  assert.equal(hub.size, 0);
  assert.equal(hub.nextDue(), null);
  hub.closed(bob);
  assert.equal(t.office.watchers.size, 1, 'no notices after a stop (the office may be closed already)');
  t.office.close();
});
