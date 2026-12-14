// The live socket's sign-in: one hello per socket, nothing kept for a socket that closes while its hello is checked,
// a socket with no hello in time closed with 4408 (its sign-in may be fine), and a socket ends when its sign-in
// expires (at that moment) or its person leaves the office (no feed after that). A stop does not wait for a client
// that stays silent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect as connectNet, type AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import YAML from 'yaml';
import WebSocket from 'ws';
import { testOffice } from './helpers.ts';
import { Auth, type Session } from '../src/auth.ts';
import { LiveHub } from '../src/live.ts';
import { startServer } from '../src/http.ts';

/** Checks every token slowly (like a JWKS fetch), so a test can act while a hello is being checked. */
class SlowAuth extends Auth {
  delay = 150;
  expiresAt: number | null = null;
  async session(authorization: string | undefined, as?: string | null): Promise<Session> {
    await new Promise((r) => setTimeout(r, this.delay));
    const s = await super.session(authorization, as);
    return { ...s, expiresAt: this.expiresAt };
  }
}

async function hub() {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const auth = new SlowAuth(t.office);
  const live = new LiveHub(t.office, auth);
  const server = createServer();
  server.on('upgrade', (req, socket, head) => live.upgrade(req, socket, head, 'http://localhost'));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v0/live`;
  const close = () => { live.close(); server.closeAllConnections(); server.close(); t.office.close(); };
  return { ...t, auth, live, url, close };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function connect(url: string) {
  const ws = new WebSocket(url);
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  await new Promise((r) => ws.once('open', r));
  const waitFor = async (pred: (m: any) => boolean, ms = 3000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const hit = msgs.find(pred); if (hit) return hit; await sleep(10); }
    throw new Error('timeout; got ' + JSON.stringify(msgs.map((m) => m.t)));
  };
  return { ws, msgs, closed, waitFor };
}

test('a second hello while the first is checked registers nothing more', async () => {
  const h = await hub();
  try {
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    await c.waitFor((m) => m.t === 'welcome');
    await sleep(h.auth.delay * 2);
    assert.equal(h.live.size, 1, 'one client per socket');
    assert.equal(h.office.watchers.get('bob'), 1);
    c.ws.close();
    await c.closed;
    await sleep(50);
    assert.equal(h.live.size, 0, 'nothing left after the socket closed');
    assert.equal(h.office.watchers.get('bob'), undefined, 'bob does not stay "watching" after he left');
  } finally { h.close(); }
});

test('a socket that closes while its hello is checked leaves nothing behind', async () => {
  const h = await hub();
  try {
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    c.ws.close();
    await c.closed;
    await sleep(h.auth.delay * 2);
    assert.equal(h.live.size, 0);
    assert.equal(h.office.watchers.size, 0);
  } finally { h.close(); }
});

test('a socket that sends no hello in time is closed with 4408, not as a sign-in that ended', async () => {
  const h = await hub();
  try {
    h.live.helloMs = 100;
    const c = await connect(h.url);
    const code = await Promise.race([c.closed, sleep(2000).then(() => 0)]);
    assert.equal(code, 4408, 'closed for the late hello');
    assert.ok(!c.msgs.some((m) => m.t === 'error' && m.code === 'unauthorized'), 'no "unauthorized": apps would renew their token');
    assert.equal(h.live.size, 0);
  } finally { h.close(); }
});

test('a hello that is still being checked when the time is up is not cut off', async () => {
  const h = await hub();
  try {
    h.live.helloMs = 50;
    h.auth.delay = 300;
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    await c.waitFor((m) => m.t === 'welcome');
    await sleep(100);
    assert.equal(c.ws.readyState, WebSocket.OPEN, 'signed in although the check took longer than the hello time');
    assert.equal(h.live.size, 1);
  } finally { h.close(); }
});

test('a socket ends when its sign-in expires', async () => {
  const h = await hub();
  try {
    h.auth.expiresAt = Date.now() + 60_000;
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    await c.waitFor((m) => m.t === 'welcome');
    h.live.sweep(Date.now() + 30_000);
    await sleep(50);
    assert.equal(c.ws.readyState, WebSocket.OPEN, 'still signed in before the expiry');
    h.live.sweep(Date.now() + 120_000);
    assert.equal(await c.closed, 4401);
    assert.ok(c.msgs.some((m) => m.t === 'error' && m.code === 'unauthorized'));
    await sleep(50);
    assert.equal(h.live.size, 0);
  } finally { h.close(); }
});

test('a socket ends the moment its sign-in expires, not at the next sweep', async () => {
  const h = await hub();
  try {
    h.auth.expiresAt = Date.now() + h.auth.delay + 400;
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
    await c.waitFor((m) => m.t === 'welcome');
    assert.equal(c.ws.readyState, WebSocket.OPEN, 'signed in until the expiry');
    const code = await Promise.race([c.closed, sleep(2000).then(() => 0)]);
    assert.equal(code, 4401, 'closed when the sign-in expired (no sweep ran)');
    // a timer can fire a millisecond before its time on the clock (the hub then ends the socket all the same)
    assert.ok(Date.now() >= h.auth.expiresAt - 5, 'not before the expiry');
    assert.ok(c.msgs.some((m) => m.t === 'error' && m.code === 'unauthorized'));
    await sleep(50);
    assert.equal(h.live.size, 0);
  } finally { h.close(); }
});

test('a socket ends when its person leaves the office', async () => {
  const h = await hub();
  try {
    const c = await connect(h.url);
    c.ws.send(JSON.stringify({ t: 'hello', token: 'carol' }));
    await c.waitFor((m) => m.t === 'welcome');
    await c.waitFor((m) => m.t === 'feed');
    const before = c.msgs.length;
    const cfg = YAML.parse(readFileSync(h.file, 'utf8'));
    cfg.people = cfg.people.filter((p: { id: string }) => p.id !== 'carol');
    writeFileSync(h.file, YAML.stringify(cfg));
    h.office.reload();
    assert.equal(await c.closed, 4403);
    assert.ok(!c.msgs.slice(before).some((m) => m.t === 'feed'), 'no feed after the person left');
  } finally { h.close(); }
});

test('the shop: everyone hears a person open it and close it once, and a later socket finds them in live.shoppers', async () => {
  const h = await hub();
  h.auth.delay = 0;
  try {
    const bob = await connect(h.url), carol = await connect(h.url), bob2 = await connect(h.url);
    for (const [c, who] of [[bob, 'bob'], [carol, 'carol'], [bob2, 'bob']] as const) {
      c.ws.send(JSON.stringify({ t: 'hello', token: who }));
      await c.waitFor((m) => m.t === 'welcome');
    }
    const shops = () => carol.msgs.filter((m) => m.t === 'shop');
    bob.ws.send(JSON.stringify({ t: 'shop', on: true }));
    const heard = await carol.waitFor((m) => m.t === 'shop');
    assert.equal(heard.person, 'bob');
    assert.equal(heard.on, true);
    assert.ok(!Number.isNaN(Date.parse(heard.at)));
    bob2.ws.send(JSON.stringify({ t: 'shop', on: true }));
    await sleep(100);
    assert.equal(h.office.shoppers.get('bob'), 2);
    assert.equal(shops().length, 1, 'a second open by the same person is not told again');
    bob2.ws.send(JSON.stringify({ t: 'shop', on: true, item: 'top-hat' }));
    const tried = await carol.waitFor((m) => m.t === 'shop' && m.item === 'top-hat');
    assert.equal(tried.person, 'bob');
    bob2.ws.send(JSON.stringify({ t: 'shop', on: true, item: '<b>not an id</b>' }));
    await sleep(100);
    assert.equal(shops().length, 2, 'an item that is not an id is not told');
    const later = await connect(h.url);
    later.ws.send(JSON.stringify({ t: 'hello', token: 'carol' }));
    const f = await later.waitFor((m) => m.t === 'feed');
    assert.deepEqual(f.full.live.shoppers, ['bob']);
    bob.ws.close();
    await bob.closed;
    await sleep(100);
    assert.equal(shops().length, 2, 'bob still has the shop open on his other socket');
    bob2.ws.send(JSON.stringify({ t: 'shop', on: false }));
    const off = await carol.waitFor((m) => m.t === 'shop' && m.on === false);
    assert.equal(off.person, 'bob');
    assert.equal(h.office.shoppers.size, 0);
    bob2.ws.send(JSON.stringify({ t: 'shop', on: true }));
    await carol.waitFor(() => shops().length === 4);
    bob2.ws.close();
    await bob2.closed;
    await carol.waitFor(() => shops().length === 5);
    assert.equal(shops()[4].on, false);
    assert.equal(h.office.shoppers.size, 0, 'a closed socket leaves the shop');
    later.ws.close();
    carol.ws.close();
  } finally { h.close(); }
});

test('a stop does not wait for a silent client: sockets that do not answer the close are cut off', { timeout: 20_000 }, async () => {
  const t = testOffice({}, '2026-12-02T12:00:00Z');
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  s.live.closeMs = 300;
  const port = new URL(s.url).port;
  // a client that upgrades and then says nothing at all (no hello, no answer to a close)
  const raw = connectNet({ host: '127.0.0.1', port: Number(port) });
  const rawClosed = new Promise<void>((r) => raw.once('close', () => r()));
  await new Promise<void>((resolve, reject) => {
    raw.once('error', reject);
    raw.write(`GET /v0/live HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    raw.once('data', (d) => { if (String(d).startsWith('HTTP/1.1 101')) { raw.pause(); resolve(); } else reject(new Error(String(d))); });
  });
  // a signed-in client that then stops reading: it never answers the server's close either
  const c = await connect(s.url.replace('http:', 'ws:') + '/v0/live');
  c.ws.send(JSON.stringify({ t: 'hello', token: 'bob' }));
  await c.waitFor((m) => m.t === 'welcome');
  (c.ws as unknown as { _socket: { pause(): void } })._socket.pause();
  assert.equal(s.live.size, 1);
  const at = Date.now();
  await s.close();
  const took = Date.now() - at;
  assert.ok(took < 3000, `the stop took ${took} ms`);
  // the silent client reads again: the server has hung up on it
  raw.resume();
  await rawClosed;
  t.office.close();
});
