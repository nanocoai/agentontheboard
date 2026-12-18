// End to end: start the server, feed events through the signed webhook, read the feed (snapshot, delta, ETag)
// and the live socket, send actions, and validate every document against the spec schemas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import { testOffice, specErrors } from './helpers.ts';
import { startServer, type OfficeServer } from '../src/http.ts';
import { signedHeaders } from '../src/connectors/webhook.ts';
import { log } from '../src/log.ts';
import type { Office } from '../src/office.ts';

let srv: OfficeServer, office: Office, packSha = '';
const now = Date.parse('2026-12-02T12:00:00Z');
const at = (min: number) => new Date(now - min * 60_000).toISOString();

before(async () => {
  const t = testOffice({ office: { packs: [{ id: 'extra', version: '1.0.0', file: 'packs/extra-1.0.0.pck', license: 'CC0-1.0' }, { id: 'open', version: '1.0.0', file: 'packs/open-1.0.0.pck', public: true }] }, server: { port: 0 } }, '2026-12-02T12:00:00Z');
  office = t.office;
  const dir = join(dirname(t.file), 'packs');
  mkdirSync(dir, { recursive: true });
  const bytes = Buffer.from('made-up pack bytes');
  writeFileSync(join(dir, 'extra-1.0.0.pck'), bytes);
  writeFileSync(join(dir, 'open-1.0.0.pck'), 'made-up public pack bytes');
  packSha = createHash('sha256').update(bytes).digest('hex');
  srv = await startServer(office, { port: 0, host: '127.0.0.1' });
});
after(async () => { await srv.close(); office.close(); });

const hook = (doc: unknown, secret = 'test-secret') => {
  const body = JSON.stringify(doc);
  return fetch(`${srv.url}/v0/hooks/hook`, { method: 'POST', headers: { 'content-type': 'application/json', ...signedHeaders(secret, body, { timestamp: Math.floor(office.now() / 1000) }) }, body });
};
const get = (path: string, as = 'bob', headers: Record<string, string> = {}) => fetch(srv.url + path, { headers: { 'x-office-as': as, ...headers } });
const act = async (as: string, body: Record<string, unknown>) => {
  const res = await fetch(srv.url + '/v0/actions', { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-as': as }, body: JSON.stringify({ spec: 'agent-office-feed/0.1', ...body }) });
  assert.equal(res.status, 200);
  const j = await res.json() as any;
  assert.deepEqual(specErrors('actions', j), [], 'action result must validate');
  return j as Record<string, any>;
};

test('discovery validates', async () => {
  const res = await fetch(srv.url + '/.well-known/agent-office');
  const d = await res.json() as any;
  assert.deepEqual(specErrors('discovery', d), []);
  assert.equal(d.auth.type, 'none');
});

test('webhook refuses bad signatures and bad documents', async () => {
  assert.equal((await hook({ id: 'x1', kind: 'post', at: at(1) }, 'wrong')).status, 401);
  assert.equal((await hook({ id: 'x2', kind: 'gift', at: at(1) })).status, 400);
});

test('events in, feed out, live socket follows', async () => {
  const batch = {
    events: [
      { id: 'pr-1-merged', kind: 'merged', at: at(120), actor: 'github:alice-gh', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#1', title: 'Fix the login page', author: 'github:alice-gh' }, text: 'Merged web#1' },
      { id: 'pr-1-approved', kind: 'approved', at: at(130), actor: 'demo:bob', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#1', title: 'Fix the login page', author: 'github:alice-gh' }, text: 'Approved web#1' },
      { id: 'secret-post', kind: 'post', at: at(90), actor: 'demo:alice/bot', scope: 'secret-room', subject: { kind: 'thread', ref: 't-9', title: 'Secret plan' }, text: 'The secret plan' },
      { id: 'secret-merge', kind: 'merged', at: at(80), actor: 'demo:carol', scope: 'secret-room', subject: { kind: 'pull_request', ref: 'core#7', title: 'Secret fix', author: 'demo:carol' }, text: 'Merged core#7' },
    ],
    waits: { open: [{ id: 'w1', from: 'demo:alice', to: ['demo:bob'], since: at(60 * 30), kind: 'review', scope: 'open-room', subject: { kind: 'pull_request', ref: 'web#2', title: 'Review the checkout' }, text: 'Review the checkout' }] },
    presence: [{ identity: 'demo:alice/bot', last_active: at(5) }],
  };
  const r = await hook(batch);
  assert.equal(r.status, 200, await r.clone().text());
  // the same batch again changes nothing (idempotent)
  const again = await (await hook(batch)).json() as any;
  assert.equal(again.new, 0);

  const res = await get('/v0/feed', 'bob');
  assert.equal(res.status, 200);
  const feed = await res.json() as any;
  assert.deepEqual(specErrors('feed', feed), []);
  assert.equal(feed.scores.alice.xp, 5, 'merge pays the author');
  assert.equal(feed.scores.bob.earned, 4, 'approval pays the reviewer');
  // two penalty steps of the old wait came after the approval (the steps before it found 0 XP and were forgiven)
  assert.equal(feed.scores.bob.xp, 2);
  assert.equal(feed.scores.carol.xp, 5, 'a private merge still pays');
  const secret = feed.events.filter((e: any) => e.redacted);
  assert.equal(secret.length, 2, 'bob cannot read the secret room');
  for (const e of secret) { assert.equal(e.text, undefined); assert.equal(e.subject?.title, undefined); assert.equal(e.subject?.ref, undefined); assert.equal(e.visibility, 'restricted'); }
  assert.ok(!JSON.stringify(feed).includes('Secret'), 'no private text anywhere in bob\'s feed');
  assert.equal(feed.waits.length, 1);
  assert.equal(feed.waits[0].penalty.now > 0, true, 'an old wait costs points');
  assert.equal(feed.presence.alice.state, 'working', 'agent work shows on the owner');
  // alice reads the secret room
  const fa = await (await get('/v0/feed', 'alice')).json() as any;
  assert.ok(JSON.stringify(fa).includes('Secret plan'));

  // ETag and ?since=
  const tag = res.headers.get('etag')!;
  assert.equal((await get('/v0/feed', 'bob', { 'if-none-match': tag })).status, 304);
  assert.equal((await get('/v0/feed?since=' + encodeURIComponent(feed.cursor), 'bob')).status, 304);

  // the live socket: hello, welcome, full feed, then a delta after a new event
  const ws = new WebSocket(srv.url.replace('http', 'ws') + '/v0/live');
  const msgs: any[] = [];
  const waitFor = (pred: (m: any) => boolean, ms = 4000) => new Promise<any>((resolve, reject) => {
    const hit = msgs.find(pred); if (hit) return resolve(hit);
    const t = setTimeout(() => reject(new Error('timeout; got ' + JSON.stringify(msgs.map((m) => m.t)))), ms);
    ws.on('message', () => { const h = msgs.find(pred); if (h) { clearTimeout(t); resolve(h); } });
  });
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', token: 'bob', cursor: feed.cursor }));
  const welcome = await waitFor((m) => m.t === 'welcome');
  assert.deepEqual(specErrors('live', welcome), []);
  await hook({ events: [{ id: 'new-post', kind: 'post', at: at(1), actor: 'demo:carol', scope: 'open-room', subject: { kind: 'thread', ref: 't-10', title: 'Hello' }, text: 'Hello office' }] });
  const upd = await waitFor((m) => m.t === 'feed' && (m.events || []).some((e: any) => e.text === 'Hello office'));
  assert.deepEqual(specErrors('live', upd), []);
  for (const e of upd.events) assert.deepEqual(specErrors('feed', e, 'event'), []);
  ws.send(JSON.stringify({ t: 'ping' }));
  assert.ok(await waitFor((m) => m.t === 'pong'));
  ws.send(JSON.stringify({ t: 'clap', target: 'alice' }));
  const clap = await waitFor((m) => m.t === 'clap');
  assert.deepEqual(specErrors('live', clap), []);
  ws.close();

  const d = await (await get('/v0/feed?since=' + encodeURIComponent(feed.cursor), 'bob')).json() as any;
  assert.deepEqual(specErrors('live', d), []);
  assert.ok(d.events.some((e: any) => e.text === 'Hello office'));
});

test('actions: refusals, buying, idempotency', async () => {
  const low = await act('carol', { id: 'act-00000001', type: 'buy', item: 'crown' });
  assert.equal(low.ok, false);
  assert.equal(low.error.code, 'level_too_low');
  const buy = await act('alice', { id: 'act-00000002', type: 'buy', item: 'rubber-duck' });
  assert.equal(buy.ok, false, 'alice has 5 coins only');
  assert.equal(buy.error.code, 'not_enough_coins');
  const req = await act('bob', { id: 'act-00000003', type: 'request', kind: 'feature', text: 'A coffee machine please' });
  assert.equal(req.ok, true);
  const dup = await act('bob', { id: 'act-00000003', type: 'request', kind: 'feature', text: 'A coffee machine please' });
  assert.equal(dup.duplicate, true);
  const bad = await act('bob', { id: 'short', type: 'buy', item: 'cap' });
  assert.equal(bad.ok, false);
  assert.equal(bad.error.code, 'invalid');
  const feed = await (await get('/v0/feed', 'bob')).json() as any;
  assert.deepEqual(specErrors('feed', feed), []);
  assert.ok(feed.whats_new.some((n: any) => n.kind === 'request'));
});

test('packs are served with their sha256', async () => {
  const feed = await (await get('/v0/feed', 'bob')).json() as any;
  const p = feed.office.packs.find((x: any) => x.id === 'extra');
  assert.equal(p.sha256, packSha);
  const res = await fetch(p.url, { headers: { 'x-office-as': 'bob' } });
  assert.equal(res.status, 200);
  const body = Buffer.from(await res.arrayBuffer());
  assert.equal(createHash('sha256').update(body).digest('hex'), packSha);
  assert.equal((await fetch(srv.url + '/v0/packs/extra/1.0.0/..%2F..%2Foffice.yaml')).status, 404);
});

test('a members-only pack may not be kept by shared caches (a CDN would hand it to anyone); a public pack may', async () => {
  for (const headers of [{}, { 'if-none-match': `"${packSha}"` }] as Array<Record<string, string>>) {
    const res = await get('/v0/packs/extra/1.0.0/extra-1.0.0.pck', 'bob', headers);
    const cc = res.headers.get('cache-control') || '';
    assert.ok(/\bprivate\b/.test(cc) && !/\bpublic\b/.test(cc), `members-only pack (HTTP ${res.status}): ${cc}`);
  }
  const open = await fetch(srv.url + '/v0/packs/open/1.0.0/open-1.0.0.pck');
  assert.equal(open.status, 200);
  assert.match(open.headers.get('cache-control') || '', /\bpublic\b/);
});

test('a pack path with a bad percent sign is a bad request (400), not a server error', async () => {
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  try {
    for (const path of ['/v0/packs/extra/1.0.0/%E0%A4%A', '/v0/packs/%ZZ/1.0.0/extra-1.0.0.pck', '/v0/packs/extra/%/extra-1.0.0.pck']) {
      const res = await get(path);
      assert.equal(res.status, 400, path);
      assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    }
  } finally { log.setSink(null); }
  assert.deepEqual(lines.filter((l) => l.includes('request failed')), [], 'no server error is logged');
});

test('health and admin', async () => {
  const h = await (await fetch(srv.url + '/healthz')).json() as any;
  assert.equal(h.ok, true);
  assert.equal((await fetch(srv.url + '/admin/api/state', { headers: { 'x-office-as': 'bob' } })).status, 403);
  const s = await (await fetch(srv.url + '/admin/api/state', { headers: { 'x-office-as': 'alice' } })).json() as any;
  assert.ok(Array.isArray(s.sources));
  const res = await fetch(srv.url + '/admin');
  const page = await res.text();
  assert.ok(page.includes('Office admin'));
  // the office's page frame and policy: a fresh nonce for its one script and style, no inline code without it; the
  // script connects to this office only (an office without a provider: oidc-pages.test.ts has one)
  const csp = res.headers.get('content-security-policy') || '';
  const n = /script-src 'nonce-([^']+)'/.exec(csp)?.[1] || '';
  assert.ok(n && page.includes(`<script nonce="${n}">`) && page.includes(`<style nonce="${n}">`), csp);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self';/);
  assert.equal(res.headers.get('referrer-policy'), 'same-origin');
  const again = (await fetch(srv.url + '/admin')).headers.get('content-security-policy') || '';
  assert.notEqual(again, csp, 'a new nonce each time');
});
