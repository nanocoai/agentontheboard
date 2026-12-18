// The office's own pages sign people in through the office's identity provider (auth.type oidc with
// auth.web_client_id; src/rp.ts): the office in a browser (/play) and the board page (/board). The provider is a
// stand-in (fake-oidc.ts) at a public name the office cannot reach, so the office calls it at auth.backchannel_url, as
// a hosting service's offices call the provider next to them. A first sign-in adds the person (auth.add_members), the
// app gets the provider's own tokens from /play/token (renewed with the refresh token, one renewal at a time), those
// tokens never open the admin page's API, signing out revokes the refresh token and closes the page's live sockets at
// once, and no token, code or cookie reaches a log, a page or the office's file. Made-up office and people.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import WebSocket from 'ws';
import { lines } from './onboarding-kit.ts';
import { Browser, csrfOf } from './browser.ts';
import { FakeOidc } from './fake-oidc.ts';
import { loadPlay, playLink, PLAY_HEADER, type PlayBuild } from '../src/play.ts';
import { serve, officeApp, type Served } from '../src/http.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';
import { backchannel, nameFromClaims, clientOf } from '../src/auth.ts';
import { adminEdit } from '../src/admin.ts';

const PUBLIC = 'https://office.example.test', LOGIN = 'https://login.example.test';
const ADA = { sub: 'u-1001', name: 'Ada Park', email: 'ada@example.com', email_verified: true };
/** Every cookie the tests see: none may reach a log line. */
const secrets: string[] = [];

/** A made-up web export, as Godot's "Web" preset writes it (served straight from the folder). */
function exportDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-oidc-export-'));
  writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><head><style>body{margin:0}</style></head><body><canvas id="canvas"></canvas><script src="index.js"></script><script>new Engine({}).startGame();</script></body></html>');
  writeFileSync(join(dir, 'index.js'), 'function Engine(c) { this.c = c; }\nEngine.prototype.startGame = function () { return 1; };\n');
  writeFileSync(join(dir, 'index.wasm'), Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
  writeFileSync(join(dir, 'index.pck'), Buffer.from('GDPC'));
  return dir;
}

interface Kit { idp: FakeOidc; office: Office; srv: Served; b: Browser; build: PlayBuild | null; live: ReturnType<typeof officeApp>['live']; close(): Promise<void> }

/** An office at PUBLIC that signs in through the stand-in provider at LOGIN (reached through the back channel). */
async function oidcOffice(o: { auth?: Record<string, unknown>; people?: unknown[]; play?: boolean } = {}): Promise<Kit> {
  const idp = await new FakeOidc({ audience: 'office-api', issuer: LOGIN }).start();
  idp.clients.set('office-app', 'http://127.0.0.1');
  idp.clients.set('office-web', `${PUBLIC}/`);
  const dataDir = mkdtempSync(join(tmpdir(), 'office-oidc-'));
  const cfg = {
    office: { id: 'test', name: 'Test Office', timezone: 'UTC', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' }, layout: { ref: 'default:studio' } },
    people: o.people || [{ id: 'ada', kind: 'human', name: 'Ada Park', avatar: { cast: 'default:bot-mint' }, identities: { oidc: ADA.sub } }],
    sources: [],
    auth: { type: 'oidc', issuer: LOGIN, client_id: 'office-app', audience: 'office-api', person_claim: 'sub', match: 'oidc', web_client_id: 'office-web', backchannel_url: idp.url, ...(o.auth || {}) },
    admins: ['ada'],
    server: { public_url: PUBLIC, trust_proxy: true },
  };
  writeFileSync(join(dataDir, 'office.yaml'), YAML.stringify(cfg));
  const office = new Office(loadConfig(join(dataDir, 'office.yaml')), { dataDir });
  const build = o.play === false ? null : loadPlay(exportDir());
  const app = officeApp(office, { play: build });
  const srv = await serve(app, { port: 0, host: '127.0.0.1' });
  const b = new Browser();
  b.hosts.set(PUBLIC, srv.url);
  b.hosts.set(LOGIN, idp.url);
  return { idp, office, srv, b, build, live: app.live, close: async () => { await srv.close(); office.close(); await idp.stop(); } };
}

/** A browser signed in at /play through the provider: the trail it took and its page session's cookie. */
async function signedIn(k: Kit, b = k.b): Promise<{ page: string; trail: string[]; cookie: string }> {
  const { res, trail } = await b.follow(`${PUBLIC}/play/signin`);
  assert.equal(res.status, 200, `${res.status} ${res.body.slice(0, 300)}`);
  const cookie = b.cookie(PUBLIC, '__Host-ao_play') || '';
  assert.ok(cookie, 'the page session\'s cookie');
  secrets.push(cookie);
  return { page: res.body, trail, cookie };
}

/** POST /play/token as the app sends it. */
async function tokenOf(b: Browser, headers: Record<string, string> = { origin: PUBLIC, [PLAY_HEADER]: 'play' }): Promise<{ status: number; body: any; headers: Headers }> {
  const r = await b.req(`${PUBLIC}/play/token`, { method: 'POST', headers });
  return { status: r.status, body: JSON.parse(r.body), headers: r.headers };
}

const claims = (jwt: string): Record<string, any> => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
const bearer = (t: string): Record<string, string> => ({ authorization: `Bearer ${t}` });

/** A live socket signed in with `token`: how it closed. */
async function socket(base: string, token: string): Promise<{ ws: WebSocket; closed: Promise<number>; welcome: Promise<unknown> }> {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/v0/live`);
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  const welcome = new Promise((r) => ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'welcome') r(m); }));
  await new Promise((r, no) => { ws.once('open', r); ws.once('error', no); });
  ws.send(JSON.stringify({ t: 'hello', token }));
  return { ws, closed, welcome };
}

describe('the office in a browser through the identity provider', () => {
  let k: Kit;
  before(async () => { k = await oidcOffice(); });
  after(async () => { await k.close(); });

  test('the invite page offers the browser; /play signs in at the provider and comes back to the app', async () => {
    assert.equal(playLink(k.office, k.build, PUBLIC), '/play/signin');
    const join = await new Browser().req(`${k.srv.url}/join`);
    assert.match(join.body, /href="\/play\/signin">Open in your browser<\/a>/);
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    const start = await b.req(`${PUBLIC}/play`);
    assert.equal(start.status, 200);
    assert.match(start.body, /href="\/play\/signin">Sign in<\/a>/);
    assert.doesNotMatch(start.body, /GitHub/);
    const { trail, page } = await signedIn(k, b);
    assert.match(page, /<canvas id="canvas">/);
    // to the provider's own address (never the back channel), as the pages' client, with PKCE and a state
    const at = new URL(trail.find((t) => t.startsWith(`${LOGIN}/authorize`))!);
    assert.equal(at.searchParams.get('client_id'), 'office-web');
    assert.equal(at.searchParams.get('redirect_uri'), `${PUBLIC}/play/callback`);
    assert.equal(at.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(at.searchParams.get('scope'), 'openid email profile offline_access');
    assert.equal(at.searchParams.get('audience'), 'office-api');
    assert.ok(trail.some((t) => t.startsWith(`${PUBLIC}/play/callback?`)), 'back at the office');
    assert.ok(!trail.some((t) => t.startsWith(k.idp.url)), 'the browser never goes to the back channel');
    // the office traded the code itself, at the back channel
    assert.ok(k.idp.calls.includes('/token') && k.idp.calls.includes('/.well-known/openid-configuration'));
  });

  test('the app\'s token is the provider\'s own: it works on the API and the live socket, never on the admin page\'s API', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    await signedIn(k, b);
    const t = await tokenOf(b);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    assert.equal(t.headers.get('cache-control'), 'no-store');
    assert.equal(t.headers.get('access-control-allow-origin'), null);
    const c = claims(t.body.access_token);
    assert.equal(c.iss, LOGIN);
    assert.equal(c.client_id, 'office-web');
    assert.equal(c.aud, 'office-api');
    assert.ok(t.body.expires_in > 500 && t.body.expires_in <= 600, String(t.body.expires_in));
    // kept while it is good: the same token again, no renewal
    const again = await tokenOf(b);
    assert.equal(again.body.access_token, t.body.access_token);
    assert.equal((await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t.body.access_token) })).status, 200);
    const admin = await fetch(`${k.srv.url}/admin/api/state`, { headers: bearer(t.body.access_token) });
    assert.equal(admin.status, 403, 'Ada is an admin, but not through the office in a browser');
    // the apps' own token (client office-app) opens it
    const app = await k.idp.accessToken(ADA, 'office-app');
    assert.equal((await fetch(`${k.srv.url}/admin/api/state`, { headers: bearer(app) })).status, 200);
    const s = await socket(k.srv.url, t.body.access_token);
    assert.equal(((await s.welcome) as { person: string }).person, 'ada');
    s.ws.close();
  });

  test('a token request from elsewhere is refused: another origin, no app header, a page of another site', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    await signedIn(k, b);
    assert.equal((await tokenOf(b, { origin: 'https://elsewhere.example.test', [PLAY_HEADER]: 'play' })).status, 403);
    assert.equal((await tokenOf(b, { origin: PUBLIC })).status, 403);
    assert.equal((await tokenOf(b, { origin: PUBLIC, [PLAY_HEADER]: 'play', 'sec-fetch-site': 'cross-site' })).status, 403);
    assert.equal((await tokenOf(b, { [PLAY_HEADER]: 'play' })).status, 403, 'no origin');
    const none = new Browser();
    none.hosts.set(PUBLIC, k.srv.url);
    const t = await tokenOf(none);
    assert.equal(t.status, 401);
    assert.equal(t.body.error, 'signed_out');
  });

  test('a short token is renewed with the refresh token, one renewal at a time; down: 503 and kept; ended: signed out', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    // a person of its own: their sign-ins end at the provider at the end of this test
    const sub = 'u-renew';
    k.office.addSignedIn('oidc', sub, 'Renew Person');
    k.idp.as = { sub, name: 'Renew Person' };
    k.idp.ttl = 90; // under the two minutes before its end when the office renews it
    try {
      await signedIn(k, b);
      const first = (await tokenOf(b)).body.access_token;
      const before = k.idp.refreshes;
      const [x, y] = await Promise.all([tokenOf(b), tokenOf(b)]);
      assert.equal(x.status, 200);
      assert.equal(y.status, 200);
      assert.equal(k.idp.refreshes, before + 1, 'two asks at once: one renewal');
      assert.equal(x.body.access_token, y.body.access_token);
      assert.notEqual(x.body.access_token, first);
      // the turned-over refresh token is the one kept: the next renewal works
      assert.equal((await tokenOf(b)).status, 200);
      assert.equal(k.idp.refreshes, before + 2);
      k.idp.down = true;
      const down = await tokenOf(b);
      assert.equal(down.status, 503);
      assert.equal(down.headers.get('retry-after'), '60');
      k.idp.down = false;
      assert.equal((await tokenOf(b)).status, 200, 'the sign-in was kept');
      k.idp.endSignIns(sub);
      const ended = await tokenOf(b);
      assert.equal(ended.status, 401);
      assert.equal(ended.body.error, 'signed_out');
      const page = await b.req(`${PUBLIC}/play`);
      assert.match(page.body, /Your sign-in has ended\. Sign in again\./);
    } finally { k.idp.ttl = 600; k.idp.down = false; k.idp.as = ADA; }
  });

  test('the token names its person, as that token\'s feed does: the kept one, a renewed one, and someone else\'s in the same browser', async () => {
    const viewerOf = async (t: string): Promise<string> => ((await (await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t) })).json()) as any).viewer.person;
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    const sub = 'u-names', other = k.office.addSignedIn('oidc', sub, 'Other Person');
    try {
      await signedIn(k, b);
      const ada = (await tokenOf(b)).body, kept = (await tokenOf(b)).body;
      assert.equal(kept.access_token, ada.access_token, 'no renewal');
      assert.deepEqual([ada.person, kept.person, await viewerOf(ada.access_token)], ['ada', 'ada', 'ada']);
      // in another tab Ada signs out and someone else signs in: this browser's page session is theirs now
      assert.equal((await b.req(`${PUBLIC}/play/signout`, { method: 'POST', headers: { origin: PUBLIC, [PLAY_HEADER]: 'play' } })).status, 200);
      k.idp.as = { sub, name: 'Other Person' };
      k.idp.ttl = 90; // so short that the office renews it before it hands it out
      const before = k.idp.refreshes;
      await signedIn(k, b);
      const renewed = (await tokenOf(b)).body;
      assert.equal(k.idp.refreshes, before + 1, 'a renewal');
      assert.deepEqual([renewed.person, await viewerOf(renewed.access_token)], [other, other]);
    } finally { k.idp.as = ADA; k.idp.ttl = 600; }
  });

  test('signing out ends the page\'s sign-in, revokes its refresh token and closes its live sockets at once', async () => {
    const idp = k.idp;
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, idp.url);
    const sub = 'u-out';
    k.office.addSignedIn('oidc', sub, 'Out Person');
    idp.as = { sub, name: 'Out Person' };
    try {
      await signedIn(k, b);
      const t = (await tokenOf(b)).body.access_token;
      const page = await socket(k.srv.url, t);
      await page.welcome;
      // the same person's app (another sign-in at the provider) stays connected
      const app = await socket(k.srv.url, await idp.accessToken({ sub }, 'office-app'));
      await app.welcome;
      const revokedBefore = idp.revoked.length;
      const out = await b.req(`${PUBLIC}/play/signout`, { method: 'POST', headers: { origin: PUBLIC, [PLAY_HEADER]: 'play' } });
      assert.equal(out.status, 200);
      assert.equal(await page.closed, 4401);
      assert.equal(idp.revoked.length, revokedBefore + 1, 'the refresh token is revoked at the provider');
      assert.equal(b.cookie(PUBLIC, '__Host-ao_play'), undefined, 'the cookie is gone');
      assert.equal(app.ws.readyState, WebSocket.OPEN, 'the app\'s socket stays');
      app.ws.close();
      const again = new Browser();
      again.hosts.set(PUBLIC, k.srv.url);
      assert.equal((await tokenOf(again)).status, 401);
    } finally { idp.as = ADA; }
  });

  test('the board page signs in through the provider too; each page\'s cookie is no sign-in on the other', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    const closed = await b.req(`${PUBLIC}/board`);
    assert.equal(closed.status, 200);
    assert.match(closed.body, /href="\/board\/signin">Sign in<\/a>/);
    assert.doesNotMatch(closed.body, /cannot do that yet/);
    const { res, trail } = await b.follow(`${PUBLIC}/board/signin`);
    assert.equal(res.status, 200, res.body.slice(0, 300));
    assert.ok(trail.some((t) => t.startsWith(`${LOGIN}/authorize?`) && t.includes(encodeURIComponent(`${PUBLIC}/board/callback`))));
    assert.match(res.body, /Signed in as <b><bdi>Ada Park<\/bdi><\/b>/);
    assert.match(res.body, /action="\/board\/signout"/);
    const board = b.cookie(PUBLIC, '__Host-ao_board')!;
    secrets.push(board);
    // the board's cookie under /play's name is nobody there, and the other way
    const p = new Browser();
    p.hosts.set(PUBLIC, k.srv.url);
    const asPlay = await p.req(`${PUBLIC}/play/token`, { method: 'POST', headers: { origin: PUBLIC, [PLAY_HEADER]: 'play', cookie: `__Host-ao_play=${board}` } });
    assert.equal(asPlay.status, 401);
    const { cookie } = await signedIn(k, b);
    const asBoard = await new Browser().req(`${k.srv.url}/board`, { headers: { cookie: `__Host-ao_board=${cookie}` } });
    assert.doesNotMatch(asBoard.body, /Signed in as/);
    // signing out of the board
    const list = await b.req(`${PUBLIC}/board`);
    const out = await b.req(`${PUBLIC}/board/signout`, { form: { csrf: csrfOf(list.body) }, headers: { origin: PUBLIC } });
    assert.equal(out.status, 303);
    assert.doesNotMatch((await b.req(`${PUBLIC}/board`)).body, /Signed in as/);
  });

  test('refused: the provider says no, an answer from another issuer, one from another browser, a used code', async () => {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url); b.hosts.set(LOGIN, k.idp.url);
    k.idp.as = null;
    try {
      const { res } = await b.follow(`${PUBLIC}/play/signin`);
      assert.equal(res.status, 403);
      assert.match(res.body, /You are not in this world\./);
    } finally { k.idp.as = ADA; }
    // an answer that names another issuer (RFC 9207)
    const go = await b.req(`${PUBLIC}/play/signin`);
    const state = new URL(go.location!).searchParams.get('state')!;
    const other = await b.req(`${PUBLIC}/play/callback?code=x&state=${state}&iss=${encodeURIComponent('https://other.example.test')}`);
    assert.equal(other.status, 400);
    assert.match(other.body, /another sign-in service/);
    // a state this browser never made
    const stray = await new Browser().req(`${k.srv.url}/play/callback?code=x&state=y`);
    assert.equal(stray.status, 400);
    // a code the provider gave already
    const go2 = await b.req(`${PUBLIC}/play/signin`);
    const back = await b.req(new URL(go2.location!).toString());
    const cb = new URL(back.location!);
    const keep = b.cookie(PUBLIC, '__Host-ao_play_signin')!;
    assert.equal((await b.follow(cb.toString())).res.status, 200);
    const replay = await new Browser().req(`${k.srv.url}${cb.pathname}${cb.search}`, { headers: { cookie: `__Host-ao_play_signin=${keep}` } });
    assert.equal(replay.status, 400);
    assert.match(replay.body, /already used or is too old/);
  });
});

test('a first sign-in adds the person (add_members), named from their sign-in; without it they are refused', async () => {
  const k = await oidcOffice({ auth: { add_members: true } });
  try {
    k.idp.as = { sub: 'u-2002', name: 'Ben\u0007 Ito', email: 'ben@example.com' };
    await signedIn(k);
    const ben = k.office.cfg.people.find((p) => p.identities?.oidc === 'u-2002');
    assert.ok(ben, 'added');
    assert.equal(ben.name, 'Ben Ito', 'no control characters');
    assert.equal(ben.kind, 'human');
    assert.match(ben.avatar!.cast, /^default:bot-/);
    // the apps' first sign-in adds a person too, once (two requests at once)
    const t = await k.idp.accessToken({ sub: 'u-3003', name: 'Cy Lane' }, 'office-app');
    const [r1, r2] = await Promise.all([fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t) }), fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t) })]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(k.office.cfg.people.filter((p) => p.identities?.oidc === 'u-3003').length, 1);
  } finally { await k.close(); }
  const closed = await oidcOffice();
  try {
    closed.idp.as = { sub: 'u-2002', name: 'Ben Ito' };
    const { res } = await closed.b.follow(`${PUBLIC}/play/signin`);
    assert.equal(res.status, 400);
    assert.match(res.body, /You are not a member of this office\./);
    assert.equal(closed.office.cfg.people.length, 1);
    const t = await closed.idp.accessToken({ sub: 'u-2002' }, 'office-app');
    assert.equal((await fetch(`${closed.srv.url}/v0/feed`, { headers: bearer(t) })).status, 403);
  } finally { await closed.close(); }
});

test('someone new with a removed member\'s name gets a new id: the removed member\'s board sign-in never comes back as them', async () => {
  const k = await oidcOffice({ auth: { add_members: true } });
  try {
    // Dana signs in on the board page: her first sign-in adds her
    k.idp.as = { sub: 'u-4004', name: 'Dana Lee' };
    const { res } = await k.b.follow(`${PUBLIC}/board/signin`);
    assert.equal(res.status, 200, res.body.slice(0, 300));
    assert.match(res.body, /Signed in as <b><bdi>Dana Lee<\/bdi><\/b>/);
    secrets.push(k.b.cookie(PUBLIC, '__Host-ao_board')!);
    assert.equal(k.office.cfg.people.find((p) => p.identities?.oidc === 'u-4004')?.id, 'dana-lee');
    // an admin removes her; her page's sign-in is nobody's now
    assert.equal(adminEdit(k.office, 'remove', { person: 'dana-lee' }), null);
    // another Dana Lee (another account at the provider) signs in to the apps for the first time: a new id
    const t = await k.idp.accessToken({ sub: 'u-5005', name: 'Dana Lee' }, 'office-app');
    assert.equal((await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t) })).status, 200);
    assert.equal(k.office.cfg.people.find((p) => p.identities?.oidc === 'u-5005')?.id, 'dana-lee-2');
    // the first Dana's board page stays signed out: it never acts as the new one
    assert.doesNotMatch((await k.b.req(`${PUBLIC}/board`)).body, /Signed in as/);
  } finally { k.idp.as = ADA; await k.close(); }
});

test('without the pages\' client the office offers the apps only, as before', async () => {
  const k = await oidcOffice({ auth: { web_client_id: undefined } });
  try {
    assert.equal(playLink(k.office, k.build, PUBLIC), null);
    const r = await k.b.req(`${PUBLIC}/play`);
    assert.equal(r.status, 404);
    assert.match(r.body, /cannot do that yet/);
    assert.equal((await k.b.req(`${PUBLIC}/play/signin`)).location, '/play');
    assert.match((await k.b.req(`${PUBLIC}/board`)).body, /this page cannot do that yet/);
  } finally { await k.close(); }
});

test('the admin page connects to this office and to where it signs in only: the issuer, and the token endpoint the provider names', async () => {
  const connect = async (k: Kit): Promise<string> => {
    const r = await k.b.req(`${PUBLIC}/admin`);
    assert.equal(r.status, 200);
    return /connect-src ([^;]+);/.exec(r.headers.get('content-security-policy') || '')?.[1] || '';
  };
  for (const [tokenAt, want] of [['', `'self' ${LOGIN}`], ['https://tokens.example.test', `'self' ${LOGIN} https://tokens.example.test`]]) {
    const k = await oidcOffice({ play: false });
    try {
      k.idp.tokenAt = tokenAt;   // a provider whose tokens come from another host: the page trades its code there
      assert.equal(await connect(k), want);
      assert.equal(await connect(k), want, 'with the document kept');
    } finally { await k.close(); }
  }
  // the provider out of reach before the office read its document: the issuer, and the page says so when it signs in
  const k = await oidcOffice({ play: false });
  try {
    await k.idp.stop();
    assert.equal(await connect(k), `'self' ${LOGIN}`);
  } finally { await k.close(); }
  // a provider that does not answer: the page comes after 2 seconds, not after the whole read (10 seconds), with the
  // issuer only; the read goes on, and the document that comes later is kept for the next load
  const slow = await oidcOffice({ play: false });
  let answer = (): void => {};
  try {
    slow.idp.tokenAt = 'https://tokens.example.test';
    slow.idp.metaWait = new Promise<void>((ok) => { answer = ok; });
    const t0 = Date.now();
    assert.equal(await connect(slow), `'self' ${LOGIN}`);
    assert.ok(Date.now() - t0 < 6_000, `the page came after ${Date.now() - t0} ms`);
    answer();
    const want = `'self' ${LOGIN} https://tokens.example.test`;
    let got = '';
    for (let i = 0; i < 50 && got !== want; i++) got = await connect(slow);
    assert.equal(got, want, 'the document that came later');
    assert.equal(slow.idp.calls.filter((c) => c === '/.well-known/openid-configuration').length, 1, 'one read');
  } finally { answer(); await slow.close(); }
});

test('a confidential pages\' client says who it is with its secret, from the environment', async () => {
  process.env.TEST_WEB_SECRET = 'made-up-web-secret';
  const k = await oidcOffice({ auth: { web_client_secret_env: 'TEST_WEB_SECRET' } });
  try {
    k.idp.secrets.set('office-web', 'made-up-web-secret');
    await signedIn(k);
    assert.equal((await tokenOf(k.b)).status, 200);
    secrets.push('made-up-web-secret');
  } finally { await k.close(); delete process.env.TEST_WEB_SECRET; }
});

test('with auth.token id the pages sign in with their ID token (its audience is the pages\' client); it never opens the admin page\'s API', async () => {
  const k = await oidcOffice({ auth: { token: 'id' } });
  try {
    await signedIn(k);
    const t = await tokenOf(k.b);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    const c = claims(t.body.access_token);
    assert.equal(c.aud, 'office-web');
    assert.equal(c.client_id, undefined);
    assert.equal((await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t.body.access_token) })).status, 200);
    const s = await socket(k.srv.url, t.body.access_token);
    assert.equal(((await s.welcome) as { person: string }).person, 'ada');
    const admin = await fetch(`${k.srv.url}/admin/api/state`, { headers: bearer(t.body.access_token) });
    assert.equal(admin.status, 403);
    assert.match(((await admin.json()) as { error: string }).error, /Use the admin page/);
    // the apps' ID token (audience: the apps' client) opens it; one for another client opens nothing
    assert.equal((await fetch(`${k.srv.url}/admin/api/state`, { headers: bearer(await k.idp.idToken(ADA, 'office-app')) })).status, 200);
    assert.equal((await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(await k.idp.idToken(ADA, 'another-client')) })).status, 401);
    // signing out closes the socket of that sign-in (its family: the pages' client and the sid)
    const out = await k.b.req(`${PUBLIC}/play/signout`, { method: 'POST', headers: { origin: PUBLIC, [PLAY_HEADER]: 'play' } });
    assert.equal(out.status, 200);
    assert.equal(await s.closed, 4401);
  } finally { for (const g of k.idp.given) secrets.push(g); await k.close(); }
});

test('a token that names no client never opens the admin page\'s API while the pages have a client of their own; the log says so once', async () => {
  const k = await oidcOffice();
  try {
    k.idp.clientClaim = false;
    const t = await k.idp.accessToken(ADA, 'office-app');
    assert.equal(claims(t).client_id, undefined);
    const before = lines.filter((l) => /names no client/.test(l)).length;
    assert.equal((await fetch(`${k.srv.url}/v0/feed`, { headers: bearer(t) })).status, 200, 'the API takes it');
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${k.srv.url}/admin/api/state`, { headers: bearer(t) });
      assert.equal(r.status, 403);
      assert.match(((await r.json()) as { error: string }).error, /does not say which app/);
    }
    assert.equal(lines.filter((l) => /names no client/.test(l)).length, before + 1, 'once in the log');
  } finally { for (const g of k.idp.given) secrets.push(g); await k.close(); }
  // without the pages' own client (or with the apps' one for them) nothing is refused for it
  for (const auth of [{ web_client_id: undefined }, { web_client_id: 'office-app' }]) {
    const k2 = await oidcOffice({ auth, play: false });
    try {
      k2.idp.clientClaim = false;
      assert.equal((await fetch(`${k2.srv.url}/admin/api/state`, { headers: bearer(await k2.idp.accessToken(ADA, 'office-app')) })).status, 200, JSON.stringify(auth));
    } finally { for (const g of k2.idp.given) secrets.push(g); await k2.close(); }
  }
  // the client claims providers use
  assert.equal(clientOf({ client_id: 'a', azp: 'b' }, false), 'a');
  assert.equal(clientOf({ azp: 'b' }, false), 'b');
  assert.equal(clientOf({ cid: 'okta-client' }, false), 'okta-client');
  assert.equal(clientOf({ appid: 'entra-client' }, false), 'entra-client');
  assert.equal(clientOf({ aud: 'office-api' }, false), undefined, 'an access token\'s audience is the API, not a client');
  assert.equal(clientOf({ aud: 'office-web' }, true), 'office-web');
  assert.equal(clientOf({ aud: ['office-web', 'other'] }, true), undefined);
});

test('a confidential pages\' client says who it is at sign-out too; a refused sign-out is logged', async () => {
  process.env.TEST_WEB_SECRET = 'made-up-web-secret-2';
  const k = await oidcOffice({ auth: { web_client_secret_env: 'TEST_WEB_SECRET' } });
  try {
    k.idp.secrets.set('office-web', 'made-up-web-secret-2');
    const signOut = (): Promise<{ status: number }> => k.b.req(`${PUBLIC}/play/signout`, { method: 'POST', headers: { origin: PUBLIC, [PLAY_HEADER]: 'play' } });
    await signedIn(k);
    assert.equal((await tokenOf(k.b)).status, 200);
    assert.equal((await signOut()).status, 200);
    assert.equal(k.idp.revoked.length, 1, 'the refresh token is revoked');
    assert.equal(k.idp.revokeRefused, 0);
    // the provider refuses it (here: the secret changed there): the page session ends all the same, and the log says so
    await signedIn(k);
    k.idp.secrets.set('office-web', 'another-made-up-secret');
    const before = lines.filter((l) => /the provider refused a sign-out/.test(l)).length;
    assert.equal((await signOut()).status, 200);
    assert.equal(k.idp.revokeRefused, 1);
    assert.equal(k.idp.revoked.length, 1);
    assert.equal(lines.filter((l) => /the provider refused a sign-out/.test(l)).length, before + 1);
    assert.equal((await tokenOf(k.b)).status, 401, 'signed out here');
    secrets.push('made-up-web-secret-2', 'another-made-up-secret');
  } finally { for (const g of k.idp.given) secrets.push(g); await k.close(); delete process.env.TEST_WEB_SECRET; }
});

test('the tokens at rest are sealed; no token, code, secret or cookie reaches a log line', async () => {
  const k = await oidcOffice();
  try {
    const { cookie } = await signedIn(k);
    const t = (await tokenOf(k.b)).body.access_token;
    assert.ok(t);
    const db = join(k.office.cfg.dir, `${k.office.cfg.office.id}.sqlite`);
    const file = readFileSync(db).toString('latin1') + (() => { try { return readFileSync(`${db}-wal`).toString('latin1'); } catch { return ''; } })();
    assert.ok(file.length > 0);
    for (const g of k.idp.given) assert.equal(file.includes(g), false, 'a token of the provider in the office\'s file');
    assert.equal(file.includes(cookie), false, 'the cookie\'s id is kept as a hash');
    for (const g of k.idp.given) secrets.push(g);
  } finally { await k.close(); }
  const all = lines.join('\n');
  assert.ok(all.length > 0);
  for (const s of secrets) assert.equal(all.includes(s), false, 'a secret in a log line');
});

test('config: the pages\' keys are for oidc only; the back channel takes only the issuer\'s own addresses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'office-oidc-cfg-'));
  const write = (auth: Record<string, unknown>): string => {
    const f = join(dir, `${Math.random().toString(36).slice(2)}.yaml`);
    writeFileSync(f, YAML.stringify({ office: { id: 'test', name: 'Test', timezone: 'UTC', layout: { ref: 'default:studio' } }, people: [], auth }));
    return f;
  };
  assert.throws(() => loadConfig(write({ type: 'none', web_client_id: 'x' })), /are for auth type oidc/);
  assert.throws(() => loadConfig(write({ type: 'none', add_members: true })), /are for auth type oidc/);
  assert.throws(() => loadConfig(write({ type: 'oidc', issuer: LOGIN, client_id: 'a', backchannel_url: 'ftp://x' })));
  assert.ok(loadConfig(write({ type: 'oidc', issuer: LOGIN, client_id: 'a', web_client_id: 'b', add_members: true, backchannel_url: 'http://127.0.0.1:9' })));
  const a = { type: 'oidc', issuer: LOGIN, backchannel_url: 'http://127.0.0.1:9' } as any;
  assert.equal(backchannel(a, `${LOGIN}/token?x=1`), 'http://127.0.0.1:9/token?x=1');
  assert.equal(backchannel(a, 'https://other.example.test/token'), 'https://other.example.test/token', 'another origin is called as it is');
  assert.equal(backchannel({ ...a, backchannel_url: undefined }, `${LOGIN}/token`), `${LOGIN}/token`);
  assert.equal(nameFromClaims({ email: 'dee@example.com' }), 'dee');
  assert.equal(nameFromClaims({ name: 'Eve\u2028Lane', email: 'eve@example.com' }), 'Eve Lane');
  assert.equal(nameFromClaims({ name: '  ', email: 'fay@example.com' }), 'fay');
  assert.equal(nameFromClaims({ preferred_username: 'gil' }), 'Player');
});
