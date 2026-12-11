// The setup's check of its own public address (reach.ts) and the plain words for a call that got no answer (log.ts):
// what answers at the address (this server, which saw the check; another one, even one that answers every address;
// a redirect, not followed; nothing), why a call failed (no DNS record, no connection,
// no time, a certificate), when the log says so (from the third check, again only when it changes, and once it works),
// and that it never checks this computer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { reachOnce, reachAdvice, watchReach, type Reached } from '../src/reach.ts';
import { log, plainError, netCode } from '../src/log.ts';

const failed = (code: string): Error => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });

async function listen(handler: Parameters<typeof createServer>[1]): Promise<{ url: string; srv: Server }> {
  const srv = createServer(handler);
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, srv };
}

test('plain words for a call that got no answer', () => {
  assert.equal(netCode(failed('ENOTFOUND')), 'ENOTFOUND');
  assert.equal(netCode(Object.assign(new Error('x'), { name: 'TimeoutError' })), 'TIMEOUT');
  assert.match(plainError(failed('ENOTFOUND'), 'GitHub'), /^This server could not look up GitHub \(no answer from DNS\)/);
  assert.match(plainError(failed('ECONNREFUSED'), 'GitHub'), /^This server could not connect to GitHub\. Check that it can make outgoing HTTPS connections/);
  assert.match(plainError(failed('UND_ERR_CONNECT_TIMEOUT'), 'GitHub'), /^GitHub did not answer in time/);
  assert.match(plainError(failed('SELF_SIGNED_CERT_IN_CHAIN'), 'GitHub'), /did not trust the HTTPS certificate of GitHub \(SELF_SIGNED_CERT_IN_CHAIN\)\. A proxy that reads HTTPS traffic/);
  // anything else: its own message
  assert.equal(plainError(new Error('GitHub refused (HTTP 403)')), 'GitHub refused (HTTP 403)');
});

test('one check: this server (it saw the check), another server, a redirect, nothing listening', async () => {
  const token = 'tok-' + Math.random().toString(36).slice(2);
  // this server counts the checks it answered (setup.ts does): OK is only a check it saw
  let pings = 0;
  const seen = (): number => pings;
  const mine = await listen((req, res) => { const ok = new URL(req.url || '/', 'http://x').searchParams.get('t') === token; if (ok) pings++; res.writeHead(ok ? 200 : 404).end(); });
  const other = await listen((_req, res) => { res.writeHead(404).end('not here'); });
  // another server that answers 200 to everything (a parked domain, another app's catch-all page)
  const any = await listen((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }).end('<h1>Welcome</h1>'); });
  // an address that sends visitors on, here even to this server: GitHub sends people back to the address itself
  const moved = await listen((req, res) => { res.writeHead(301, { location: mine.url + req.url }).end(); });
  const closed = await listen(() => {});
  const gone = closed.url;
  await new Promise<void>((r) => closed.srv.close(() => r()));
  try {
    assert.deepEqual(await reachOnce(mine.url, token, seen), { kind: 'ok' });
    assert.deepEqual(await reachOnce(other.url, token, seen), { kind: 'other', detail: 'HTTP 404' });
    assert.deepEqual(await reachOnce(any.url, token, seen), { kind: 'other', detail: 'HTTP 200' });
    assert.deepEqual(await reachOnce(moved.url, token, seen), { kind: 'moved', detail: `${mine.url}/setup/ping` }, 'where it goes, without the token');
    assert.equal(pings, 1, 'the redirect was not followed');
    assert.equal((await reachOnce(gone, token, seen)).kind, 'refused');
  } finally { mine.srv.close(); other.srv.close(); any.srv.close(); moved.srv.close(); }
});

test('why a check failed: no DNS record, no time, a certificate', async () => {
  const real = globalThis.fetch;
  const cases: Array<[Error, Reached['kind']]> = [[failed('ENOTFOUND'), 'dns'], [failed('EAI_AGAIN'), 'dns'], [Object.assign(new Error('t'), { name: 'TimeoutError' }), 'timeout'],
    [failed('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR'), 'cert'], [failed('CERT_HAS_EXPIRED'), 'cert'], [failed('EHOSTUNREACH'), 'refused'], [failed('EWHATEVER'), 'error']];
  try {
    for (const [e, kind] of cases) {
      globalThis.fetch = async () => { throw e; };
      assert.equal((await reachOnce('https://office.example.test', 't', () => 0)).kind, kind, String((e as { cause?: { code?: string } }).cause?.code || e.name));
    }
  } finally { globalThis.fetch = real; }
  // what each says: what happened, then what to do
  const base = 'https://office.example.test';
  assert.match(reachAdvice(base, { kind: 'dns' }), /office\.example\.test has no DNS record yet.*point office\.example\.test to this server's public IP address/);
  assert.match(reachAdvice(base, { kind: 'refused' }), /nothing answers at https:\/\/office\.example\.test.*ports 80 and 443/);
  assert.match(reachAdvice(base, { kind: 'cert', detail: 'X' }), /certificate for office\.example\.test is not ready \(X\).*docker compose logs caddy/);
  assert.match(reachAdvice(base, { kind: 'other', detail: 'HTTP 404' }), /answers \(HTTP 404\), but it is not this office server/);
  assert.match(reachAdvice('http://office.example.test', { kind: 'moved', detail: 'https://office.example.test/setup/ping' }),
    /^setup: http:\/\/office\.example\.test redirects to https:\/\/office\.example\.test\/setup\/ping\. GitHub sends people back to OFFICE_PUBLIC_URL itself, so set it to the address your team will use/);
  for (const kind of ['dns', 'refused', 'timeout', 'cert', 'other', 'moved', 'error'] as const) assert.match(reachAdvice(base, { kind, detail: 'd' }), /If the setup link opens in your browser anyway, ignore this/, kind);
  assert.match(reachAdvice(base, { kind: 'ok' }), /reaches this server, so the setup link can work/);
});

test('the checks: a problem is logged from the third check on and again only when it changes; it stops once the address answers or the setup is open', async () => {
  const got: string[] = [];
  log.setSink((l) => got.push(l));
  try {
    const run = (answers: Reached['kind'][], stopWhen = (): boolean => false): Promise<number> => new Promise((done) => {
      let n = 0;
      const stop = watchReach({ base: 'https://office.example.test', token: 't', seen: () => 0, stopWhen, delays: [1, 2, 3, 4, 5, 6, 7], check: async () => { const k = answers[Math.min(n++, answers.length - 1)]; return { kind: k }; } });
      setTimeout(() => { stop(); done(n); }, 150);
    });
    let n = await run(['cert', 'cert', 'dns', 'dns', 'dns', 'ok']);
    assert.equal(n, 6, 'it stops at the answer');
    const msgs = got.map((l) => JSON.parse(l) as { level: string; msg: string });
    assert.deepEqual(msgs.map((m) => [m.level, m.msg.split(' ').slice(0, 3).join(' ')]), [['warn', 'setup: office.example.test has'], ['info', 'setup: checked: https://office.example.test']]);
    got.length = 0;
    n = await run(['refused', 'refused', 'refused', 'refused', 'timeout', 'timeout', 'timeout']);
    assert.equal(n, 7, 'it stops after the last check');
    assert.deepEqual(got.map((l) => (JSON.parse(l) as { msg: string }).msg.split(' ').slice(0, 3).join(' ')), ['setup: nothing answers', 'setup: https://office.example.test did']);
    got.length = 0;
    // the setup is opened: no more checks, nothing logged
    let open = false;
    setTimeout(() => { open = true; }, 1);
    n = await run(['dns'], () => open);
    assert.ok(n <= 1, `${n} checks`);
    assert.deepEqual(got, []);
    // this computer: never checked
    for (const base of ['http://localhost:8080', 'https://office.localhost:8843', 'http://127.0.0.1:8080', 'http://[::1]:8080']) {
      let calls = 0;
      const stop = watchReach({ base, token: 't', seen: () => 0, stopWhen: () => false, delays: [1], check: async () => { calls++; return { kind: 'dns' }; } });
      await new Promise((r) => setTimeout(r, 20));
      stop();
      assert.equal(calls, 0, base);
    }
  } finally { log.setSink(null); }
});
