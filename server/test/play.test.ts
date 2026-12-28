// The office in a browser (/play, src/play.ts): the app's web build served by the office, its sign-in and its tokens.
// A teammate signs in with the office's own sign-in (GitHub, a stand-in), gets the app's page and files, and the app
// gets short access tokens from /play/token: from this office's own page only (its Origin, Sec-Fetch-Site and the
// app's header), never with CORS headers, never for the admin page's API. Signing out ends the sign-in, its tokens and
// its live sockets. The page's headers (a CSP from its own inline script and style, 'wasm-unsafe-eval' and no
// 'unsafe-eval'), the files' (pre-compressed, kept a year, only for a signed-in browser), an office without a web build,
// an office without sign-in, and the image's packer (server/docker/pack-play.ts). Made-up office and people.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import WebSocket from 'ws';
import { appOffice, setupKit, walkSetup, signIn, lines, type Kit } from './onboarding-kit.ts';
import { Browser } from './browser.ts';
import { ROOT, testOffice } from './helpers.ts';
import { loadPlay, playLink, playCsp, accepted, playManifest, fromManifest, PLAY_HEADER, type PlayBuild } from '../src/play.ts';
import { serve, officeApp } from '../src/http.ts';
import { WEB_PAGE } from '../src/oauth.ts';
import type { Office } from '../src/office.ts';

const PUBLIC = 'https://office.example.test';
const PACKER = join(ROOT, 'docker', 'pack-play.ts');
/** Every token and cookie the tests see: none may reach a log line. */
const secrets: string[] = [];

/** A made-up web export: the files Godot's "Web" preset writes (the page with one inline script and one inline style,
 * the engine, the wasm, the pack, the worklets and the icons), and one file the server never serves. */
function exportDir(salt = ''): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-play-export-'));
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Test Office</title>
<style>body{margin:0;background:#111}</style>
<link rel="icon" type="image/png" href="index.icon.png"></head>
<body><canvas id="canvas"></canvas><script src="index.js"></script>
<script>const engine = new Engine({}); engine.startGame();${salt}</script></body></html>`);
  writeFileSync(join(dir, 'index.js'), 'function Engine(c) { this.c = c; }\nEngine.prototype.startGame = function () { return 1; };\n'.repeat(300));
  writeFileSync(join(dir, 'index.audio.worklet.js'), 'class P extends AudioWorkletProcessor { process() { return true; } }\n'.repeat(20));
  writeFileSync(join(dir, 'index.wasm'), Buffer.concat([Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), Buffer.alloc(60_000, 7)]));
  writeFileSync(join(dir, 'index.pck'), Buffer.concat([Buffer.from('GDPC'), Buffer.alloc(90_000, 3)]));
  writeFileSync(join(dir, 'index.icon.png'), Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
  writeFileSync(join(dir, 'notes.txt'), 'not served');
  return dir;
}

/** pack-play.ts over a folder: the out folder and what it printed. */
function pack(from: string): { out: string; printed: string } {
  const out = join(mkdtempSync(join(tmpdir(), 'office-play-packed-')), 'play');
  const r = spawnSync(process.execPath, [PACKER, from, out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { out, printed: r.stdout };
}

/** A GET with the bytes as they came (fetch would unpack them). */
function raw(url: string, headers: Record<string, string> = {}, method = 'GET'): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }> {
  return new Promise((ok, no) => {
    const q = request(url, { method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => ok({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', no);
    });
    q.on('error', no);
    q.end();
  });
}

/** A browser signed in to the office in a browser: /play/signin through GitHub (a stand-in) to the app's page. */
async function signedIn(k: Kit, b = new Browser(), from = k.base): Promise<{ b: Browser; page: string; trail: string[]; cookie: string }> {
  const { res, trail } = await b.follow(`${from}/play/signin`);
  assert.equal(res.status, 200, `${res.status} ${res.body.slice(0, 300)}`);
  const cookie = b.cookie(from, from.startsWith('https:') ? '__Host-ao_play' : 'ao_play') || '';
  assert.ok(cookie, 'the page session\'s cookie');
  secrets.push(cookie);
  return { b, page: res.body, trail, cookie };
}

/** POST /play/token as the app sends it (its office's Origin and the app's header), or with other headers. */
async function tokenOf(b: Browser, base: string, headers?: Record<string, string>): Promise<{ status: number; body: any; headers: Headers }> {
  const r = await b.req(`${base}/play/token`, { method: 'POST', headers: headers ?? { origin: new URL(base).origin, [PLAY_HEADER]: 'play' } });
  const body = JSON.parse(r.body);
  if (typeof body.access_token === 'string') secrets.push(body.access_token);
  return { status: r.status, body, headers: r.headers };
}

const claims = (jwt: string): Record<string, any> => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
const bearer = (t: string): Record<string, string> => ({ authorization: `Bearer ${t}` });

/** A live socket signed in with `token`: its messages, and how it closed. */
async function socket(base: string, token: string): Promise<{ ws: WebSocket; closed: Promise<number>; welcome: Promise<unknown> }> {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/v0/live`);
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  const welcome = new Promise((r) => ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'welcome') r(m); }));
  await new Promise((r, no) => { ws.once('open', r); ws.once('error', no); });
  ws.send(JSON.stringify({ t: 'hello', token }));
  return { ws, closed, welcome };
}

describe('the office in a browser on a GitHub office', () => {
  let k: Kit, build: PlayBuild, exported: string, origin = '';
  before(async () => {
    exported = exportDir();
    const p = loadPlay(pack(exported).out);
    assert.ok(p, 'the packed build loads');
    build = p;
    // cors_origins '*': /play answers with no CORS headers whatever it says
    k = await appOffice({ play: build, server: { cors_origins: ['*'], download_url: 'https://example.com/apps' } });
    origin = new URL(k.base).origin;
  });
  after(async () => { await k.close(); });

  test('the invite page offers the browser first and biggest on a computer, and keeps the phone\'s buttons', async () => {
    const r = await new Browser().req(`${k.base}/join`);
    assert.equal(r.status, 200);
    const at = (s: string): number => r.body.indexOf(s);
    assert.match(r.body, /<div class="stack on-computer"><a class="button primary big" href="\/play\/signin">Open in your browser<\/a>/);
    assert.ok(at('>Open in your browser<') < at('>Open in the app<') && at('>Open in the app<') < at('>Download the app<'), 'browser, app, download');
    assert.match(r.body, /<a class="button" href="agentoffice:\/\/connect\?office=[^"]+">Open in the app<\/a>/);
    // a phone: the app and its download, as before
    assert.match(r.body, /<div class="stack on-phone"><a class="button primary big" href="agentoffice:\/\/connect\?office=[^"]+">Open in Agent Office<\/a>\n<a class="button" href="https:\/\/example.com\/apps">Download Agent Office<\/a><\/div>/);
    assert.match(r.body, /@media \(pointer:coarse\)\{\.on-computer\{display:none\}\.on-phone\{display:block\}\}/);
  });

  test('signed out: /play is a page to sign in from; the app\'s page and files are not served', async () => {
    const b = new Browser();
    const r = await b.req(`${k.base}/play`, { headers: { origin: 'https://elsewhere.example' } });
    assert.equal(r.status, 200);
    assert.match(r.body, /<h1>Open <bdi>Test Office<\/bdi> in your browser<\/h1>/);
    assert.match(r.body, /<a class="button primary big" href="\/play\/signin">Sign in with GitHub<\/a>/);
    assert.doesNotMatch(r.body, /Your sign-in has ended/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-security-policy') || '', /default-src 'none'/);
    assert.equal(r.headers.get('access-control-allow-origin'), null, 'no CORS on /play');
    const page = await b.req(`${k.base}/play/${build.id}/`);
    assert.equal(page.status, 302);
    assert.equal(page.location, '/play');
    const wasm = await b.req(`${k.base}/play/${build.id}/index.wasm`);
    assert.equal(wasm.status, 401);
    assert.equal(JSON.parse(wasm.body).error, 'signed_out');
  });

  test('sign in with GitHub: back to the app\'s page, with its own CSP and no CORS', async () => {
    const { b, page, trail } = await signedIn(k);
    assert.deepEqual(trail.map((u) => new URL(u).pathname), ['/play/signin', '/oauth/authorize', '/login/oauth/authorize', '/oauth/github/callback', '/play/callback', '/play', `/play/${build.id}/`]);
    assert.ok(trail.every((u) => !/token/i.test(new URL(u).search)), 'no token in an address');
    assert.match(page, /<canvas id="canvas">/);
    const r = await b.req(`${k.base}/play/${build.id}/`, { headers: { origin: 'https://elsewhere.example' } });
    const csp = r.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, new RegExp(`script-src ${k.base}/play/${build.id}/ 'sha256-[A-Za-z0-9+/=]+' 'wasm-unsafe-eval'`));
    assert.doesNotMatch(csp, /'unsafe-eval'|'unsafe-inline'/);
    assert.match(csp, /style-src 'sha256-[A-Za-z0-9+/=]+'/);
    assert.match(csp, new RegExp(`connect-src 'self' ${k.base.replace(/^http/, 'ws')}`));
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /form-action 'none'/);
    // the hashes are those of the page's own inline script and style
    const sha = (s: string): string => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
    const script = /<script>([\s\S]*?)<\/script>/.exec(page)![1], style = /<style>([\s\S]*?)<\/style>/.exec(page)![1];
    assert.ok(csp.includes(sha(script)) && csp.includes(sha(style)), csp);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('referrer-policy'), 'same-origin');
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    // the page session's cookie: HttpOnly, SameSite=Lax, on /play only (plain http: no __Host- prefix)
    const set = (await b.req(`${k.base}/play`)).headers.getSetCookie();
    assert.deepEqual(set, [], 'signed in: no new cookie');
    // a page of an older build goes to the new one; the address needs its slash
    assert.equal((await b.req(`${k.base}/play/0123456789abcdef/`)).location, '/play');
    assert.equal((await b.req(`${k.base}/play/${build.id}`)).location, `/play/${build.id}/`);
    assert.equal((await b.req(`${k.base}/play`)).location, `/play/${build.id}/`);
    assert.ok(k.office().issuer.liveSignins()['ada-park'] >= 1, 'a sign-in the admin page can end');
  });

  test('the sign-in cookie and the session cookie: HttpOnly, SameSite=Lax, on /play paths', async () => {
    const b = new Browser();
    const start = await b.req(`${k.base}/play/signin`);
    assert.equal(start.status, 302);
    const c = start.headers.getSetCookie().find((x) => x.startsWith('ao_play_signin='));
    assert.ok(c && /; Path=\/play\/callback;/.test(c) && /; HttpOnly; SameSite=Lax/.test(c) && /Max-Age=600/.test(c), c);
    const to = new URL(start.location!, k.base);
    assert.equal(to.pathname, '/oauth/authorize');
    assert.equal(to.searchParams.get('redirect_uri'), `${k.base}/play/callback`);
    assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(to.searchParams.get('scope'), 'openid');
    const { res } = await b.follow(to.toString(), {}, (next) => new URL(next).pathname === '/play/callback');
    const back = await b.req(new URL(res.location!, k.base).toString());
    assert.equal(back.status, 303);
    const s = back.headers.getSetCookie().find((x) => x.startsWith('ao_play='));
    assert.ok(s && /; Path=\/play;/.test(s) && /; HttpOnly; SameSite=Lax/.test(s) && new RegExp(`Max-Age=${WEB_PAGE.maxAgeS}`).test(s), s);
    secrets.push(b.cookie(k.base, 'ao_play') || '');
  });

  test('a sign-in answer for another browser, or a used one, is refused', async () => {
    const b = new Browser();
    const start = await b.req(`${k.base}/play/signin`);
    const { res } = await b.follow(new URL(start.location!, k.base).toString(), {}, (next) => new URL(next).pathname === '/play/callback');
    const answer = new URL(res.location!, k.base).toString();
    const other = await new Browser().req(answer);
    assert.equal(other.status, 400);
    assert.match(other.body, /started in another browser/);
    assert.match(other.body, /href="\/play\/signin">Sign in again<\/a>/);
    assert.equal((await b.req(answer)).status, 303);
    assert.equal((await b.req(answer)).status, 400, 'once');
  });

  test('the app\'s token: short, in memory, from this office\'s page only', async () => {
    const { b } = await signedIn(k);
    const t = await tokenOf(b, k.base);
    assert.equal(t.status, 200, JSON.stringify(t.body));
    assert.equal(t.body.token_type, 'Bearer');
    assert.ok(t.body.expires_in > 0 && t.body.expires_in <= 600, String(t.body.expires_in));
    assert.equal(t.body.refresh_token, undefined, 'no refresh token: the page asks again');
    assert.equal(t.headers.get('cache-control'), 'no-store');
    assert.equal(t.headers.get('access-control-allow-origin'), null);
    const c = claims(t.body.access_token);
    assert.equal(c.client_id, WEB_PAGE.id);
    assert.equal(c.scope, 'openid profile');
    assert.equal(c.aud, 'agent-office');
    assert.equal(c.sub, 'ada-park');
    assert.ok(c.exp - c.iat <= 600);
    assert.equal(typeof c.sid, 'string');
    // refused: another site's page, no Origin, Origin null, a cross-site fetch, without the app's header, a GET
    const h = { origin, [PLAY_HEADER]: 'play' };
    for (const [what, headers] of [
      ['another site', { ...h, origin: 'https://elsewhere.example' }],
      ['no Origin', { [PLAY_HEADER]: 'play' }],
      ['Origin null', { ...h, origin: 'null' }],
      ['a cross-site fetch', { ...h, 'sec-fetch-site': 'cross-site' }],
      ['a same-site fetch', { ...h, 'sec-fetch-site': 'same-site' }],
      ['no app header', { origin }],
      ['another app header', { ...h, [PLAY_HEADER]: 'other' }],
    ] as Array<[string, Record<string, string>]>) {
      const r = await tokenOf(b, k.base, headers);
      assert.equal(r.status, 403, what);
      assert.equal(r.body.access_token, undefined, what);
      assert.equal(r.headers.get('access-control-allow-origin'), null, what);
    }
    assert.equal((await tokenOf(b, k.base, { ...h, 'sec-fetch-site': 'same-origin' })).status, 200, 'Sec-Fetch-Site same-origin');
    const get = await b.req(`${k.base}/play/token`);
    assert.equal(get.status, 405);
    const preflight = await b.req(`${k.base}/play/token`, { method: 'OPTIONS', headers: { origin: 'https://elsewhere.example', 'access-control-request-method': 'POST', 'access-control-request-headers': PLAY_HEADER } });
    assert.equal(preflight.headers.get('access-control-allow-origin'), null, 'a preflight gets no yes');
    assert.equal(preflight.headers.get('access-control-allow-headers'), null);
    // a browser that is not signed in
    const none = await tokenOf(new Browser(), k.base);
    assert.equal(none.status, 401);
    assert.equal(none.body.error, 'signed_out');
  });

  test('the token names its person, as that token\'s feed does, also after someone else signed in in the same browser', async () => {
    const viewerOf = async (t: string): Promise<string> => ((await (await fetch(`${k.base}/v0/feed`, { headers: bearer(t) })).json()) as any).viewer.person;
    const { b } = await signedIn(k);
    const ada = (await tokenOf(b, k.base)).body;
    assert.deepEqual([ada.person, await viewerOf(ada.access_token)], ['ada-park', 'ada-park']);
    // in another tab Ada signs out and Ben signs in: this browser's page session is his now
    assert.equal((await b.req(`${k.base}/play/signout`, { method: 'POST', headers: { origin, [PLAY_HEADER]: 'play' } })).status, 200);
    k.fake.signedIn = 'ben-ito';
    try {
      await signedIn(k, b);
      const ben = (await tokenOf(b, k.base)).body;
      assert.deepEqual([ben.person, await viewerOf(ben.access_token)], ['ben-ito', 'ben-ito']);
    } finally { k.fake.signedIn = 'ada-park'; }
  });

  test('the token works where the board page and the apps work, never on the admin page\'s API', async () => {
    const { b } = await signedIn(k);
    const t = (await tokenOf(b, k.base)).body.access_token as string;
    assert.equal((await fetch(`${k.base}/v0/feed`, { headers: bearer(t) })).status, 200);
    assert.equal((await fetch(`${k.base}/v0/board/threads?filter=all`, { headers: bearer(t) })).status, 200);
    const posted = await fetch(`${k.base}/v0/board/threads`, {
      method: 'POST', headers: { ...bearer(t), 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Can someone check the release notes?', body: 'Two lines are out of date.' }),
    });
    assert.equal(posted.status, 201, await posted.clone().text());
    // Ada is an admin, but not through the office in a browser
    const admin = await fetch(`${k.base}/admin/api/state`, { headers: bearer(t) });
    assert.equal(admin.status, 403);
    assert.match(((await admin.json()) as any).error, /Use the admin page/);
    const app = await signIn(new Browser(), k.base);
    secrets.push(app.body.access_token, app.body.refresh_token);
    assert.equal((await fetch(`${k.base}/admin/api/state`, { headers: bearer(app.body.access_token) })).status, 200, 'the app\'s own sign-in still can');
    // nor the admin page's edits: Remove, with the web token, takes nobody out
    const edit = (what: string, body: unknown, token: string): Promise<Response> => fetch(`${k.base}/admin/api/${what}`, { method: 'POST', headers: { ...bearer(token), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await edit('person', { login: 'cy-moss' }, app.body.access_token)).status, 200);
    const removed = await edit('remove', { person: 'cy-moss' }, t);
    assert.equal(removed.status, 403);
    assert.match(((await removed.json()) as any).error, /Use the admin page/);
    assert.ok(k.office().cfg.people.some((p) => p.id === 'cy-moss'), 'still in the office');
    assert.equal((await edit('remove', { person: 'cy-moss' }, app.body.access_token)).status, 200, 'the app\'s own sign-in still can');
    // the page session's cookie is no key to the API
    const cookie = `ao_play=${b.cookie(k.base, 'ao_play')}`;
    assert.equal((await fetch(`${k.base}/v0/feed`, { headers: { cookie } })).status, 401);
  });

  test('the token works on the live socket; signing out ends the sign-in, its tokens and its socket at once', async () => {
    const { b } = await signedIn(k);
    const t = (await tokenOf(b, k.base)).body.access_token as string;
    const s = await socket(k.base, t);
    await s.welcome;
    const out = await b.req(`${k.base}/play/signout`, { method: 'POST', headers: { origin, [PLAY_HEADER]: 'play' } });
    assert.equal(out.status, 200);
    assert.deepEqual(JSON.parse(out.body), { ok: true });
    assert.ok(out.headers.getSetCookie().some((c) => c.startsWith('ao_play=;') && /Max-Age=0/.test(c)), 'the cookie goes');
    assert.equal(await s.closed, 4401, 'the socket closed at once');
    assert.equal((await fetch(`${k.base}/v0/feed`, { headers: bearer(t) })).status, 401, 'the token is refused');
    assert.equal((await tokenOf(b, k.base)).status, 401, 'no new token');
    const page = await b.req(`${k.base}/play`);
    assert.match(page.body, /Sign in with GitHub/);
    assert.doesNotMatch(page.body, /Your sign-in has ended/, 'signed out here: nothing to explain');
    // a sign-out from another site's page is refused
    const again = await signedIn(k);
    const refused = await again.b.req(`${k.base}/play/signout`, { method: 'POST', headers: { origin: 'https://elsewhere.example', [PLAY_HEADER]: 'play' } });
    assert.equal(refused.status, 403);
    assert.equal((await tokenOf(again.b, k.base)).status, 200, 'still signed in');
  });

  test('a sign-in ended elsewhere: the page says so, and the live socket ends at the next sweep', async () => {
    const { b } = await signedIn(k);
    const t = (await tokenOf(b, k.base)).body.access_token as string;
    const s = await socket(k.base, t);
    await s.welcome;
    // the sign-in's family ends without the hub hearing of it (another server process, say): the sweep ends the socket
    k.office().issuer.revokeFamily(claims(t).sid, 'test');
    k.live!.sweep();
    assert.equal(await s.closed, 4401);
    // the page: "Your sign-in has ended", and the old cookie goes
    const r = await b.req(`${k.base}/play`);
    assert.equal(r.status, 200);
    assert.match(r.body, /Your sign-in has ended\. Sign in again\./);
    assert.ok(r.headers.getSetCookie().some((c) => c.startsWith('ao_play=;')), 'the old cookie goes');
    // an admin's "End sign-ins" ends the page session too
    const other = await signedIn(k);
    k.office().issuer.revokePerson('ada-park', 'test');
    assert.equal((await tokenOf(other.b, k.base)).status, 401);
    assert.equal(await k.office().issuer.pageSession(WEB_PAGE, other.cookie), null, 'the same cookie stays ended');
    // a token never outlives its page session
    const short = await k.office().issuer.webToken(k.base, { person: 'ada-park', family: 'f', login: 'ada-park', ghid: 101, until: Date.now() + 30_000 });
    assert.ok(short.expires_in <= 30, String(short.expires_in));
    secrets.push(short.access_token);
  });

  test('the board page\'s cookie is no sign-in here, and this one is none there', async () => {
    const board = new Browser();
    const { res } = await board.follow(`${k.base}/board/signin`);
    assert.equal(res.status, 200);
    secrets.push(board.cookie(k.base, 'ao_board') || '');
    assert.equal((await tokenOf(board, k.base)).status, 401, 'the board page\'s sign-in gives no token');
    const { b, cookie } = await signedIn(k);
    assert.equal(await k.office().issuer.boardSession(cookie), null);
    assert.match((await b.req(`${k.base}/board`)).body, /Sign in with GitHub/);
  });

  test('the files: pre-compressed as the browser takes them, kept a year, private', async () => {
    const { b } = await signedIn(k);
    const cookie = `ao_play=${b.cookie(k.base, 'ao_play')}`;
    const at = (name: string): string => `${k.base}/play/${build.id}/${name}`;
    const wasm = readFileSync(join(exported, 'index.wasm')), js = readFileSync(join(exported, 'index.js')), pck = readFileSync(join(exported, 'index.pck'));
    let r = await raw(at('index.wasm'), { cookie, 'accept-encoding': 'gzip, deflate, br, zstd' });
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-encoding'], 'br');
    assert.equal(r.headers['content-type'], 'application/wasm');
    assert.equal(r.headers['cache-control'], 'private, max-age=31536000, immutable');
    assert.equal(r.headers.vary, 'accept-encoding');
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['cross-origin-resource-policy'], 'same-origin');
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    assert.equal(Number(r.headers['content-length']), r.body.length);
    assert.ok(brotliDecompressSync(r.body).equals(wasm));
    r = await raw(at('index.wasm'), { cookie, 'accept-encoding': 'gzip' });
    assert.equal(r.headers['content-encoding'], 'gzip');
    assert.ok(gunzipSync(r.body).equals(wasm));
    // a browser that takes neither (or refuses both): the wasm unpacked as it goes
    r = await raw(at('index.wasm'), { cookie, 'accept-encoding': 'br;q=0, gzip;q=0' });
    assert.equal(r.headers['content-encoding'], undefined);
    assert.ok(r.body.equals(wasm));
    r = await raw(at('index.js'), { cookie });
    assert.equal(r.headers['content-type'], 'text/javascript; charset=utf-8');
    assert.equal(r.headers['content-encoding'], undefined);
    assert.ok(r.body.equals(js));
    r = await raw(at('index.pck'), { cookie, 'accept-encoding': 'br, gzip' });
    assert.equal(r.headers['content-encoding'], 'gzip', 'the pack has gzip only');
    assert.ok(gunzipSync(r.body).equals(pck));
    // the same file again: 304; HEAD: the headers only
    const tag = String(r.headers.etag);
    assert.equal((await raw(at('index.pck'), { cookie, 'accept-encoding': 'br, gzip', 'if-none-match': tag })).status, 304);
    const head = await raw(at('index.wasm'), { cookie, 'accept-encoding': 'br' }, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.ok(Number(head.headers['content-length']) > 0);
    // nothing else: a file not in the build, another build's, a name that tries to leave the folder
    for (const name of ['notes.txt', 'index.html', 'build-id', 'index.wasm.br', '..%2F..%2Fpackage.json', '%2e%2e/x.js', 'a/index.js']) {
      assert.equal((await raw(at(name), { cookie })).status, 404, name);
    }
    assert.equal((await raw(`${k.base}/play/0123456789abcdef/index.js`, { cookie })).status, 404);
    // only a signed-in browser
    assert.equal((await raw(at('index.js'), {})).status, 401);
  });

  test('the address\'s own options (tv, quality, evening, view) go through every redirect and the sign-in; no others', async () => {
    const b = new Browser();
    const all = '?tv=1&quality=low&evening=day&view=broadcast&demo=1&connect=1&world=padel&server=https%3A%2F%2Felsewhere.example&x=1';
    const page = await b.req(`${k.base}/play${all}`);
    assert.equal(page.status, 200);
    assert.match(page.body, /href="\/play\/signin\?tv=1&amp;quality=low&amp;evening=day&amp;view=broadcast"/, 'the sign-in link keeps them');
    assert.equal((await b.req(`${k.base}/play/${build.id}/${all}`)).location, '/play?tv=1&quality=low&evening=day&view=broadcast', 'signed out');
    assert.equal((await b.req(`${k.base}/play/0123456789abcdef/?tv=yes&quality=ultra&view=sky`)).location, '/play?tv=1', 'an older build');
    assert.equal((await b.req(`${k.base}/play/${build.id}?evening=auto&tv=off`)).location, `/play/${build.id}/?evening=auto`, 'the slash');
    assert.equal((await b.req(`${k.base}/play/${build.id}/?lang=he&shop=squishies`)).location, '/play?lang=he',
      'a classroom or padel language preference survives sign-in, the demo shelf shortcut stays local');
    assert.equal((await b.req(`${k.base}/play/${build.id}/?lang=invalid&tv=1`)).location, '/play?tv=1');
    // the sign-in keeps them through GitHub and back: a TV on the broadcast view comes back to it
    const { res, trail } = await b.follow(`${k.base}/play/signin?quality=low&tv=1&view=broadcast&demo=1`);
    assert.equal(res.status, 200, res.body.slice(0, 300));
    assert.equal(trail[trail.length - 1], `${k.base}/play/${build.id}/?tv=1&quality=low&view=broadcast`);
    secrets.push(b.cookie(k.base, 'ao_play') || '');
    // signed in
    assert.equal((await b.req(`${k.base}/play?quality=medium&server=x`)).location, `/play/${build.id}/?quality=medium`);
    assert.equal((await b.req(`${k.base}/play/signin?tv=1`)).location, '/play?tv=1');
  });

  test('GitHub out of reach and the last member check over a day old: 503, and the sign-in is kept', async () => {
    const { b, cookie } = await signedIn(k);
    k.office().store.run('UPDATE oauth_families SET checked = ? WHERE client_id = ?', Date.now() - 2 * 24 * 3600 * 1000, WEB_PAGE.id);
    k.fake.failMembers = true;
    try {
      const t = await tokenOf(b, k.base);
      assert.equal(t.status, 503);
      assert.equal(t.headers.get('retry-after'), '60');
      assert.match(t.body.message, /GitHub did not answer/);
      assert.equal(t.body.access_token, undefined);
      // /play goes on to the app (which says why, with Try again) and keeps the cookie; the page and its files load
      const start = await b.req(`${k.base}/play`);
      assert.equal(start.location, `/play/${build.id}/`);
      assert.deepEqual(start.headers.getSetCookie(), [], 'the cookie is kept');
      assert.equal(b.cookie(k.base, 'ao_play'), cookie);
      assert.equal((await b.req(`${k.base}/play/${build.id}/`)).status, 200);
      assert.equal((await raw(`${k.base}/play/${build.id}/index.js`, { cookie: `ao_play=${cookie}` })).status, 200);
    } finally { k.fake.failMembers = false; }
    // GitHub answers again: tokens again
    assert.equal((await tokenOf(b, k.base)).status, 200);
  });
});

test('on https the cookies are __Host- cookies; the CSP and the guard name the public address', async () => {
  const k = await appOffice({ publicUrl: PUBLIC, play: loadPlay(pack(exportDir()).out) });
  try {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url);
    const start = await b.req(`${PUBLIC}/play/signin`);
    const c = start.headers.getSetCookie().find((x) => x.includes('ao_play_signin'));
    assert.ok(c && /^__Host-ao_play_signin=/.test(c) && /; Path=\/;/.test(c) && /; Secure/.test(c) && !/Domain=/i.test(c), c);
    assert.match(start.location!, /redirect_uri=https%3A%2F%2Foffice.example.test%2Fplay%2Fcallback/);
    const { page } = await signedIn(k, b, PUBLIC);
    assert.match(page, /<canvas id="canvas">/);
    const id = /\/play\/([a-f0-9]{16})\//.exec((await b.req(`${PUBLIC}/play`)).location!)![1];
    const csp = (await b.req(`${PUBLIC}/play/${id}/`)).headers.get('content-security-policy') || '';
    assert.match(csp, new RegExp(`script-src ${PUBLIC}/play/${id}/ `));
    assert.match(csp, /connect-src 'self' wss:\/\/office\.example\.test/);
    assert.equal((await tokenOf(b, PUBLIC, { origin: PUBLIC, [PLAY_HEADER]: 'play' })).status, 200);
    assert.equal((await tokenOf(b, PUBLIC, { origin: k.srv.url, [PLAY_HEADER]: 'play' })).status, 403, 'the server\'s own address is not the office\'s');
  } finally { await k.close(); }
});

test('a plain-http office on another name: no "Open in your browser", and /play says why', async () => {
  const PLAIN = 'http://office.example.test';
  const build = loadPlay(pack(exportDir()).out)!;
  const k = await appOffice({ publicUrl: PLAIN, play: build });
  try {
    const b = new Browser();
    b.hosts.set(PLAIN, k.srv.url);
    const join = await b.req(`${PLAIN}/join`);
    assert.equal(join.status, 200);
    assert.doesNotMatch(join.body, /Open in your browser|class="stack on-computer"/);
    for (const path of ['/play', '/play/signin', `/play/${build.id}/`, `/play/${build.id}/index.js`]) {
      const r = await b.req(`${PLAIN}${path}`);
      assert.equal(r.status, 404, path);
      assert.match(r.body, /only on a secure address \(https\)/, path);
      assert.deepEqual(r.headers.getSetCookie(), [], `${path}: no cookie over plain http`);
    }
    const t = await tokenOf(b, PLAIN, { origin: PLAIN, [PLAY_HEADER]: 'play' });
    assert.equal(t.status, 403);
    assert.match(t.body.message, /https/);
  } finally { await k.close(); }
  const office = { cfg: { auth: { type: 'github' } } } as unknown as Office;
  assert.equal(playLink(office, build, 'http://office.example.test'), null);
  assert.equal(playLink(office, build, 'http://localhost:8080'), '/play/signin');
  assert.equal(playLink(office, build, 'http://127.0.0.1:8080'), '/play/signin');
  assert.equal(playLink(office, build, 'http://[::1]:8080'), '/play/signin');
  assert.equal(playLink(office, build, 'https://office.example.test'), '/play/signin');
  // setup's done page at such an address: the apps only
  const s = await setupKit({ publicUrl: PLAIN, play: loadPlay(pack(exportDir()).out) });
  try {
    const { done } = await walkSetup(s);
    assert.doesNotMatch(done.body, /Open in your browser/);
    assert.match(done.body, /It opens the office in the app, or helps them get it\./);
  } finally { await s.close(); }
});

test('packs hosted elsewhere: the app\'s page may fetch from exactly their origins', async () => {
  const sha = 'a'.repeat(64);
  const k = await appOffice({ play: loadPlay(pack(exportDir()).out), office: { packs: [
    { id: 'cast', version: '1.0.0', url: 'https://cdn.example.com/packs/cast-1.0.0.pck', sha256: sha },
    { id: 'rooms', version: '2.0.0', builds: {
      desktop: { url: 'https://dl.example.net/rooms/desktop.pck', sha256: sha, size: 10 },
      mobile: { url: 'https://dl.example.net/rooms/mobile.pck', sha256: sha, size: 10 },
    } },
    // a host with a ; would end the directive and add its own: left out
    { id: 'odd', version: '1.0.0', url: "https://odd.example;script-src;x.example/odd.pck", sha256: sha },
  ] } });
  try {
    const { b } = await signedIn(k);
    const id = /\/play\/([a-f0-9]{16})\//.exec((await b.req(`${k.base}/play`)).location!)![1];
    const csp = (await b.req(`${k.base}/play/${id}/`)).headers.get('content-security-policy') || '';
    assert.deepEqual(/connect-src ([^;]+)/.exec(csp)![1].split(' '), ["'self'", k.base.replace(/^http/, 'ws'), 'https://cdn.example.com', 'https://dl.example.net']);
    assert.equal(csp.includes('odd.example'), false, csp);
  } finally { await k.close(); }
});

test('a local --play folder: CRLF line ends hash as a browser reads them; a broken link is left out, with a warning', () => {
  const dir = exportDir();
  const script = '\nconst engine = new Engine({});\nengine.startGame();\n', style = '\nbody{margin:0}\n';
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html><head><style>${style}</style></head>
<body><canvas id="canvas"></canvas><script src="index.js"></script><script>${script}</script></body></html>`.replace(/\n/g, '\r\n'));
  symlinkSync(join(dir, 'gone.wasm'), join(dir, 'index.side.wasm'));
  const before = lines.length;
  const b = loadPlay(dir);
  assert.ok(b, 'the build loads');
  const hash = (t: string): string => createHash('sha256').update(t, 'utf8').digest('base64');
  assert.deepEqual(b.scripts, [hash(script)], 'the script\'s hash from its text with LF line ends');
  assert.deepEqual(b.styles, [hash(style)]);
  assert.equal(b.files.has('index.side.wasm'), false);
  assert.ok(b.files.has('index.wasm'));
  assert.ok(lines.slice(before).some((l) => /index\.side\.wasm/.test(l)), 'a warning names the broken link');
});

test('an office without a web build: /play says so, and the invite page offers the apps only', async () => {
  const k = await appOffice();
  try {
    const b = new Browser();
    const r = await b.req(`${k.base}/play`);
    assert.equal(r.status, 404);
    assert.match(r.body, /Not in your browser yet/);
    assert.match(r.body, /href="\/join">Invite page<\/a>/);
    assert.equal((await b.req(`${k.base}/play/signin`)).location, '/play');
    const join = await b.req(`${k.base}/join`);
    assert.doesNotMatch(join.body, /Open in your browser|class="stack on-computer"/);
    assert.match(join.body, /<div class="stack"><a class="button primary big" href="agentoffice:[^"]+">Open in Agent Office<\/a>/);
  } finally { await k.close(); }
});

test('setup\'s done page: the browser first on a computer when the office has a web build', async () => {
  const k = await setupKit({ play: loadPlay(pack(exportDir()).out) });
  try {
    const { done } = await walkSetup(k);
    assert.match(done.body, /<div class="stack on-computer"><a class="button primary big" href="\/play\/signin">Open in your browser<\/a>/);
    assert.match(done.body, /It opens the office in their browser or in the app\./);
    assert.match(done.body, /<div class="stack on-phone"><a class="button primary big" href="agentoffice:[^"]+">Open the office in the app<\/a>/);
    // and the office it starts serves /play
    assert.equal((await k.browser.req(`${k.base}/play`)).status, 200);
  } finally { await k.close(); }
  const plain = await setupKit();
  try {
    const { done } = await walkSetup(plain);
    assert.doesNotMatch(done.body, /Open in your browser/);
    assert.match(done.body, /It opens the office in the app, or helps them get it\./);
  } finally { await plain.close(); }
});

test('an office without sign-in: /play opens the app at once, its files are public, and there are no tokens', async () => {
  const { office } = testOffice();
  const build = loadPlay(pack(exportDir()).out)!;
  const srv = await serve(officeApp(office, { play: build }), { port: 0, host: '127.0.0.1' });
  try {
    assert.equal(playLink(office, build, srv.url), '/play');
    const b = new Browser();
    assert.equal((await b.req(`${srv.url}/play`)).location, `/play/${build.id}/`);
    assert.equal((await b.req(`${srv.url}/play?tv=1&demo=1`)).location, `/play/${build.id}/?tv=1`, 'the address\'s own options go along');
    assert.equal((await b.req(`${srv.url}/play/signin`)).location, '/play');
    const page = await b.req(`${srv.url}/play/${build.id}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy') || '', /'wasm-unsafe-eval'/);
    const js = await raw(`${srv.url}/play/${build.id}/index.js`);
    assert.equal(js.status, 200);
    assert.equal(js.headers['cache-control'], 'public, max-age=31536000, immutable');
    const t = await tokenOf(b, srv.url);
    assert.equal(t.status, 400);
    assert.equal(t.body.error, 'no_sign_in');
    assert.match((await b.req(`${srv.url}/join`)).body, /href="\/play">Open in your browser<\/a>/);
  } finally { await srv.close(); office.close(); }
});

test('a build that changes while the server runs (a hosted world\'s, from its manifest): /play, its page and the invite page follow it at each request', async () => {
  const { office } = testOffice({ office: { theme: 'padel' } });
  const one = fromManifest(JSON.parse(JSON.stringify(playManifest(loadPlay(pack(exportDir('one')).out)!))))!;
  const two = fromManifest(JSON.parse(JSON.stringify(playManifest(loadPlay(pack(exportDir('two')).out)!))))!;
  assert.notEqual(one.id, two.id);
  let now: PlayBuild | null = null;
  const srv = await serve(officeApp(office, { play: () => now }), { port: 0, host: '127.0.0.1' });
  try {
    const b = new Browser();
    // none yet: /play says so in plain words, for a world; the invite page offers the apps only
    const none = await b.req(`${srv.url}/play`);
    assert.equal(none.status, 404);
    assert.match(none.body, /Not in your browser yet/);
    assert.match(none.body, /This world does not open in a browser yet\. Open it in the app\./);
    assert.doesNotMatch((await b.req(`${srv.url}/join`)).body, /Open in your browser/);
    // one goes live: the next request has it
    now = one;
    assert.equal((await b.req(`${srv.url}/play`)).location, `/play/${one.id}/`);
    assert.equal((await b.req(`${srv.url}/play/${one.id}/`)).status, 200);
    assert.match((await b.req(`${srv.url}/join`)).body, /href="\/play">Open in your browser<\/a>/);
    // another: the page of the first goes to the new one, whose page and CSP are its own
    now = two;
    assert.equal((await b.req(`${srv.url}/play`)).location, `/play/${two.id}/`);
    assert.equal((await b.req(`${srv.url}/play/${one.id}/`)).location, '/play');
    const page = await b.req(`${srv.url}/play/${two.id}/`);
    assert.equal(page.status, 200);
    assert.equal(page.body, two.html.toString('utf8'));
    assert.match(page.headers.get('content-security-policy') || '', new RegExp(`script-src ${srv.url}/play/${two.id}/ 'sha256-`));
    // and none again
    now = null;
    assert.equal((await b.req(`${srv.url}/play/${two.id}/`)).status, 404);
  } finally { await srv.close(); office.close(); }
});

test('an office that signs in through its identity provider opens in a browser with the pages\' client only', () => {
  const build = loadPlay(pack(exportDir()).out)!;
  // web: the pages' client (auth.web_client_id) is set: they sign in through the provider (oidc-pages.test.ts)
  const office = (type: string, web = false): Office => ({ cfg: { auth: { type } }, pages: { on: () => web } }) as unknown as Office;
  assert.equal(playLink(office('oidc'), build, PUBLIC), null);
  assert.equal(playLink(office('oidc', true), build, PUBLIC), '/play/signin');
  assert.equal(playLink(office('oidc', true), build, 'http://office.example.test'), null, 'plain http elsewhere');
  assert.equal(playLink(office('github'), build, PUBLIC), '/play/signin');
  assert.equal(playLink(office('github'), null, PUBLIC), null);
});

test('the web build: loaded once from a packed folder or straight from the export; a folder without one is none', () => {
  assert.equal(loadPlay(undefined), null);
  assert.equal(loadPlay(join(tmpdir(), 'office-play-missing-folder')), null);
  const empty = mkdtempSync(join(tmpdir(), 'office-play-empty-'));
  assert.equal(loadPlay(empty), null);
  const lacking = mkdtempSync(join(tmpdir(), 'office-play-lacking-'));
  writeFileSync(join(lacking, 'index.html'), '<html></html>');
  writeFileSync(join(lacking, 'index.js'), 'x');
  assert.equal(loadPlay(lacking), null, 'no wasm and no pack: not whole');
  // straight from the export: files as they are, an id from their names, sizes and times
  const exported = loadPlay(exportDir())!;
  assert.match(exported.id, /^[a-f0-9]{16}$/);
  assert.deepEqual(Object.keys(exported.files.get('index.wasm')!.variants), ['identity']);
  assert.equal(exported.files.has('notes.txt'), false);
  assert.equal(exported.scripts.length, 1);
  assert.equal(exported.styles.length, 1);
  const csp = playCsp(exported, 'http://127.0.0.1:9');
  assert.match(csp, /script-src http:\/\/127\.0\.0\.1:9\/play\/[a-f0-9]{16}\/ 'sha256-[^']+' 'wasm-unsafe-eval'/);
  assert.match(csp, /connect-src 'self' ws:\/\/127\.0\.0\.1:9/);
  // a Host header that is not a plain address (an office without public_url) adds nothing to the policy
  const odd = playCsp(exported, "http://x; script-src 'unsafe-inline'");
  assert.doesNotMatch(odd, /unsafe-inline|x;/);
  assert.match(odd, /script-src 'self' 'sha256-[^']+' 'wasm-unsafe-eval'/);
  assert.match(odd, /connect-src 'self';/);
  assert.deepEqual([...accepted('gzip, deflate, br;q=1.0, zstd;q=0')].sort(), ['br', 'deflate', 'gzip']);
});

test('the image\'s packer: brotli and gzip where they pay, the id from the contents, nothing else', () => {
  const from = exportDir();
  const { out, printed } = pack(from);
  assert.deepEqual(readdirSync(out).sort(), [
    'build-id', 'index.audio.worklet.js', 'index.audio.worklet.js.br', 'index.audio.worklet.js.gz', 'index.html', 'index.icon.png',
    'index.js', 'index.js.br', 'index.js.gz', 'index.pck.gz', 'index.wasm.br', 'index.wasm.gz',
  ]);
  assert.match(printed, /left out notes\.txt/);
  const id = readFileSync(join(out, 'build-id'), 'utf8').trim();
  assert.match(id, /^[a-f0-9]{16}$/);
  assert.equal(loadPlay(out)!.id, id);
  assert.equal(readFileSync(join(pack(from).out, 'build-id'), 'utf8').trim(), id, 'the same build, the same id');
  assert.notEqual(readFileSync(join(pack(exportDir('/* new */')).out, 'build-id'), 'utf8').trim(), id, 'another build, another id');
  // no web build (an image built without one): an empty folder, and /play is off
  const none = mkdtempSync(join(tmpdir(), 'office-play-none-'));
  mkdirSync(join(none, 'in'));
  const r = pack(join(none, 'in'));
  assert.deepEqual(readdirSync(r.out), []);
  assert.match(r.printed, /no web build/);
  assert.equal(loadPlay(r.out), null);
});

test('a build from its manifest: the same page, CSP and redirects as from its folder; its files are elsewhere', async () => {
  const folder = loadPlay(pack(exportDir()).out)!;
  // the manifest as JSON goes (made where the build is, read where the files are not)
  const manifest = JSON.parse(JSON.stringify(playManifest(folder)));
  assert.deepEqual(Object.keys(manifest).sort(), ['html', 'id', 'scripts', 'styles']);
  const built = fromManifest(manifest)!;
  assert.ok(built, 'the manifest\'s build');
  assert.deepEqual([built.dir, built.id, built.scripts, built.styles, built.files.size], [null, folder.id, folder.scripts, folder.styles, 0]);
  assert.ok(built.html.equals(folder.html));
  const id = folder.id;
  /** What a browser gets at each address, with the server's own address and the page nonces made the same. */
  const answers = async (base: string, b: Browser, paths: string[]): Promise<unknown[]> => {
    const same = (t: string): string => t.split(base).join('BASE').split(base.replace(/^http/, 'ws')).join('WS-BASE').replace(/nonce-[A-Za-z0-9+/=]+/g, 'nonce-N').replace(/nonce="[A-Za-z0-9+/=]+"/g, 'nonce="N"');
    const out: unknown[] = [];
    for (const p of paths) {
      const r = await b.req(base + p);
      out.push([p, r.status, r.location, r.headers.get('cache-control'), same(r.headers.get('content-security-policy') || ''), r.headers.get('cross-origin-opener-policy'), same(r.body)]);
    }
    return out;
  };
  const pages = ['/play', '/play/', '/play?tv=1&demo=1', `/play/${id}`, `/play/${id}/`, `/play/${id}/?quality=low&x=1`, '/play/0123456789abcdef/', '/play/0123456789abcdef/index.js', '/play/no/such/thing', '/play/callback'];
  // an office without sign-in
  const served: Array<{ url: string; close(): Promise<void>; office: Office }> = [];
  try {
    for (const play of [folder, built]) {
      const { office } = testOffice();
      served.push({ ...(await serve(officeApp(office, { play }), { port: 0, host: '127.0.0.1' })), office });
    }
    const [a, b] = await Promise.all(served.map((x) => answers(x.url, new Browser(), [...pages, '/play/signin'])));
    assert.deepEqual(b, a);
    assert.equal((a[4] as unknown[])[1], 200, 'the page');
    assert.match(String((a[4] as unknown[])[4]), /script-src BASE\/play\/[a-f0-9]{16}\/ 'sha256-/);
    // the build's files: from the folder here, from elsewhere with the manifest
    assert.equal((await raw(`${served[0].url}/play/${id}/index.js`)).status, 200);
    const elsewhere = await raw(`${served[1].url}/play/${id}/index.js`);
    assert.equal(elsewhere.status, 404);
    assert.equal(JSON.parse(elsewhere.body.toString('utf8')).error, 'not_found');
  } finally { for (const x of served) { await x.close(); x.office.close(); } }
  // a GitHub office: signed out, then signed in
  const kits: Kit[] = [];
  try {
    for (const play of [folder, built]) kits.push(await appOffice({ play }));
    const signedOut = await Promise.all(kits.map((k) => answers(k.base, new Browser(), pages)));
    assert.deepEqual(signedOut[1], signedOut[0]);
    const signedInto = await Promise.all(kits.map(async (k) => answers(k.base, (await signedIn(k)).b, pages)));
    assert.deepEqual(signedInto[1], signedInto[0]);
    assert.equal((signedInto[0][4] as unknown[])[1], 200, 'the page, signed in');
  } finally { for (const k of kits) await k.close(); }
  // not a manifest: no id (or one that is not letters and digits), no page, or hashes that are not its page's
  for (const bad of [null, 'x', {}, { ...manifest, id: '' }, { ...manifest, id: "abc'; script-src *" }, { ...manifest, html: '' }, { ...manifest, scripts: 'x' },
    { ...manifest, html: manifest.html.replace('engine.startGame();', 'engine.startGame(); steal();') }, { ...manifest, styles: [] }]) {
    assert.equal(fromManifest(bad), null, JSON.stringify(bad)?.slice(0, 80));
  }
});

test('no token or session cookie in any log line', () => {
  const all = lines.join('\n');
  assert.ok(secrets.filter(Boolean).length >= 5, 'the tests saw tokens');
  for (const s of secrets.filter(Boolean)) assert.ok(!all.includes(s), 'a token or cookie reached the log');
  assert.ok(lines.some((l) => l.includes('sign-in: office in a browser')), 'the sign-ins are logged');
});
