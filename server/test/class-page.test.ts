// The page for a class (/world in a classroom, src/world-page.ts): its signed-in members get it and all its files, and
// nobody else does: not somebody signed out, not a person who is not in the class, not a member of another class with the
// same page, not somebody who was taken out a moment ago. The class signs in through a provider (fake-oidc.ts), as the
// classes of a hosting service do. The build's id says what it is, so an office never opens it and a class never opens the
// Tower. A class without a sign-in opens it on its own computer only. /play stays as it is. Made-up classes and people.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { request } from 'node:http';
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import YAML from 'yaml';
import { appOffice, lines } from './onboarding-kit.ts';
import { Browser } from './browser.ts';
import { FakeOidc } from './fake-oidc.ts';
import { ROOT, tempConfig, testOffice } from './helpers.ts';
import { serve, officeApp, type Served } from '../src/http.ts';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { WEB_PAGE } from '../src/oauth.ts';
import { loadPlay, PLAY_HEADER } from '../src/play.ts';
import { fromClassManifest, fromWorldManifest, loadClassPage, loadWorld, worldLink, worldManifest, type WorldBuild } from '../src/world-page.ts';
import { isClassPage, worldCsp } from '../src/page-files.ts';

const CLASS = 'https://sunflowers.example.test', OTHER = 'https://dolphins.example.test', LOGIN = 'https://login.example.test';
const ADA = { sub: 'u-1001', name: 'Ada Park' }, WILLOW = { sub: 'u-1002', name: 'Willow Example' }, STRANGER = { sub: 'u-9009', name: 'Kim Lane' };
/** Every cookie the tests see: none may reach a log line. */
const secrets: string[] = [];

const PAGE = '<!doctype html>\n<title>The classroom</title>\n<link rel="stylesheet" href="./class/class.css">\n<script type="importmap">{ "imports": {} }</script>\n<script type="module" src="./start.js"></script>\n';
const FILES: Record<string, string> = { 'index.html': PAGE, 'start.js': "import './class/main.js'\n", 'class/main.js': `${'// a room\n'.repeat(60)}export const room = 1\n`, 'class/class.css': 'body { margin: 0 }\n', 'assets/light/class.bin': 'rays' };
/** The page's folder as the packer leaves it: its id, and a packed copy. */
function packed(id = '0123456789abcdef'): string {
  const dir = mkdtempSync(join(tmpdir(), 'class-page-'));
  for (const [path, data] of Object.entries({ ...FILES, 'build-id': `${id}\n`, 'manifest.json': '{}', '_files.json': '[]' })) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), data); }
  writeFileSync(join(dir, 'class/main.js.br'), brotliCompressSync(Buffer.from(FILES['class/main.js'])));
  return dir;
}
/** A made-up web build of the app, enough for /play. */
function playDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'class-page-play-'));
  writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><canvas id="canvas"></canvas><script src="index.js"></script><script>start()</script></html>');
  for (const n of ['index.js', 'index.wasm', 'index.pck']) writeFileSync(join(dir, n), 'x');
  return dir;
}
/** A GET with its own headers, the bytes as they came. */
function raw(url: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }> {
  return new Promise((ok, no) => {
    const q = request(url, { headers }, (res) => { const all: Buffer[] = []; res.on('data', (c: Buffer) => all.push(c)); res.on('end', () => ok({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(all) })); res.on('error', no); });
    q.on('error', no); q.end();
  });
}

interface Kit { idp: FakeOidc; office: Office; srv: Served; at: string; browser(): Browser; close(): Promise<void> }
/** A class at the address `at` with its teacher and one child, signed in through the provider. */
async function classAt(at: string, idp: FakeOidc, o: { world?: WorldBuild | null; play?: boolean; theme?: string; people?: Array<{ sub: string; name: string }> } = {}): Promise<Kit> {
  const dataDir = mkdtempSync(join(tmpdir(), 'class-page-data-')), theme = o.theme ?? 'school', people = o.people ?? [WILLOW, ADA];
  writeFileSync(join(dataDir, 'office.yaml'), YAML.stringify({
    office: { id: new URL(at).hostname.split('.')[0], name: 'Sunflower Class', theme, timezone: 'UTC', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '08:00', end: '16:00' } },
    ...(theme === 'school' ? { world: { teacher: people[0].sub } } : {}),
    people: people.map((p) => ({ id: p.sub, kind: 'human', name: p.name, identities: { oidc: p.sub } })), sources: [],
    auth: { type: 'oidc', issuer: LOGIN, client_id: 'office-app', audience: 'office-api', person_claim: 'sub', match: 'oidc', web_client_id: 'office-web', backchannel_url: idp.url },
    admins: [people[0].sub], server: { public_url: at, trust_proxy: true },
  }));
  const office = new Office(loadConfig(join(dataDir, 'office.yaml')), { dataDir });
  const srv = await serve(officeApp(office, { world: o.world === undefined ? loadClassPage(packed()) : o.world, play: o.play ? loadPlay(playDir()) : null }), { port: 0, host: '127.0.0.1' });
  return { idp, office, srv, at, browser: () => { const b = new Browser(); b.hosts.set(at, srv.url); b.hosts.set(LOGIN, idp.url); return b; }, close: async () => { await srv.close(); office.close(); } };
}
async function provider(): Promise<FakeOidc> {
  const idp = await new FakeOidc({ audience: 'office-api', issuer: LOGIN }).start();
  idp.clients.set('office-app', 'http://127.0.0.1'); idp.clients.set('office-web', '');
  idp.as = ADA;
  return idp;
}
const cookieOf = (b: Browser, at: string): string => b.cookie(at, '__Host-ao_play') || '';
/** Signs in from /world, as a child does: the browser, the trail and the page at its end. */
async function signedIn(k: Kit, b = k.browser(), query = ''): Promise<{ b: Browser; body: string; trail: string[]; cookie: string }> {
  const { res, trail } = await b.follow(`${k.at}/play/signin?go=world${query}`);
  assert.equal(res.status, 200, res.body.slice(0, 300));
  const cookie = cookieOf(b, k.at);
  assert.ok(cookie, 'the page session\'s cookie');
  secrets.push(cookie);
  return { b, body: res.body, trail, cookie };
}

describe('a class that signs in through a provider', () => {
  const id = 'class0123456789abcdef';
  let idp: FakeOidc, k: Kit, other: Kit;
  before(async () => { idp = await provider(); k = await classAt(CLASS, idp, { play: true }); other = await classAt(OTHER, idp, { people: [WILLOW, { sub: 'u-3003', name: 'Cy' }] }); });
  after(async () => { await k.close(); await other.close(); await idp.stop(); });

  test('signed out: a page to sign in from, and nothing of the page itself, not even which files it has', async () => {
    const b = k.browser(), start = await b.req(`${CLASS}/world?quality=low&x=1`, { headers: { origin: 'https://elsewhere.example' } });
    assert.equal(start.status, 200);
    assert.match(start.body, /<a class="button primary big" href="\/play\/signin\?quality=low&amp;go=world">Sign in<\/a>/);
    assert.doesNotMatch(start.body, /start\.js|class0123/, 'nothing of the page');
    assert.deepEqual([start.headers.get('cache-control'), start.headers.get('access-control-allow-origin')], ['no-store', null]);
    assert.equal((await b.req(`${CLASS}/world/${id}/?quality=low`)).location, '/world?quality=low');
    for (const f of ['start.js', 'class/main.js', 'assets/light/class.bin', 'gone.js', 'index.html', 'build-id']) {
      const r = await raw(`${k.srv.url}/world/${id}/${f}`);
      assert.deepEqual([r.status, JSON.parse(r.body.toString()).error, r.headers['cache-control']], [401, 'signed_out', 'no-store'], f);
    }
    for (const cookie of ['__Host-ao_play=x', '__Host-ao_play=', `__Host-ao_play=${'a'.repeat(43)}`, `ao_play=${'a'.repeat(43)}`]) assert.equal((await raw(`${k.srv.url}/world/${id}/start.js`, { cookie })).status, 401, cookie);
    // the invite page is for everybody, and says where it opens
    assert.match((await b.req(`${CLASS}/join`)).body, /<div class="stack on-computer"><a class="button primary big" href="\/play\/signin\?go=world">Open the classroom<\/a>\n<a class="button" href="\/play\/signin">Open in your browser<\/a>/);
    assert.doesNotMatch((await b.req(`${CLASS}/join`)).body, /Tower|Open the office/);
  });

  test('a child signs in, comes back to /world and is in: the page under its policy, and every file, asked for again each time', async () => {
    const { b, body, trail, cookie } = await signedIn(k, undefined, '&quality=low');
    assert.equal(body, PAGE);
    assert.deepEqual(trail.map((u) => new URL(u)).filter((u) => u.origin === CLASS).map((u) => u.pathname), ['/play/signin', '/play/callback', '/world', `/world/${id}/`]);
    assert.equal(trail.at(-1), `${CLASS}/world/${id}/?quality=low`);
    const page = await b.req(`${CLASS}/world/${id}/`);
    assert.equal(page.headers.get('content-security-policy'), worldCsp({ id, scripts: loadClassPage(packed())!.scripts, styles: [] }, CLASS));
    assert.ok(page.headers.get('content-security-policy')!.includes(`script-src ${CLASS}/world/${id}/ `));
    assert.equal(page.headers.get('cache-control'), 'no-store');
    const at = `${k.srv.url}/world/${id}/class/main.js`, mine = { cookie: `__Host-ao_play=${cookie}`, 'accept-encoding': 'br' };
    const r = await raw(at, mine);
    assert.deepEqual([r.status, r.headers['content-type'], r.headers['content-encoding'], r.headers['cache-control'], r.headers.vary, r.headers['access-control-allow-origin']], [200, 'text/javascript; charset=utf-8', 'br', 'private, no-cache', 'accept-encoding, cookie', undefined]);
    assert.equal(brotliDecompressSync(r.body).toString(), FILES['class/main.js']);
    // the browser has it and asks again: still the same file, but only for who is still in
    const tag = String(r.headers.etag);
    assert.equal((await raw(at, { ...mine, 'if-none-match': tag })).status, 304);
    assert.equal((await raw(at, { 'accept-encoding': 'br', 'if-none-match': tag })).status, 401);
    for (const f of ['gone.js', 'index.html', 'build-id', 'manifest.json', '_files.json', 'class/main.js.br', '%2e%2e/x.js']) assert.equal((await raw(`${k.srv.url}/world/${id}/${f}`, mine)).status, 404, f);
    // another build's address: no file, and the page goes on to this one
    for (const old of ['class00000000000000ff', '0123456789abcdef']) { assert.equal((await raw(`${k.srv.url}/world/${old}/start.js`, mine)).status, 404, old); assert.equal((await b.req(`${CLASS}/world/${old}/`)).location, '/world', old); }
    // signing out: at once, for the page and for its files
    const out = await b.req(`${CLASS}/play/signout`, { method: 'POST', headers: { origin: CLASS, [PLAY_HEADER]: 'play' } });
    assert.equal(out.status, 200);
    assert.equal((await raw(at, { ...mine, 'if-none-match': tag })).status, 401);
    assert.match((await b.req(`${CLASS}/world`)).body, /href="\/play\/signin\?go=world">Sign in/);
  });

  test('nobody else: a person who is not in the class, a member of another class, and a child who was taken out', async () => {
    idp.as = STRANGER;
    const b = k.browser();
    try {
      const { res } = await b.follow(`${CLASS}/play/signin?go=world`);
      assert.ok(res.status >= 400, String(res.status));
      assert.doesNotMatch(res.body, /start\.js/);
      assert.equal(cookieOf(b, CLASS), '');
      assert.equal((await b.req(`${CLASS}/world/${id}/start.js`)).status, 401);
      // a member of the other class, which has the very same page: their sign-in there is none here
      idp.as = { sub: 'u-3003', name: 'Cy' };
      const there = await signedIn(other);
      assert.equal(there.body, PAGE);
      const cookie = `__Host-ao_play=${there.cookie}`;
      assert.equal((await raw(`${other.srv.url}/world/${id}/start.js`, { cookie })).status, 200);
      assert.equal((await raw(`${k.srv.url}/world/${id}/start.js`, { cookie })).status, 401);
      assert.equal((await raw(`${k.srv.url}/world/${id}/`, { cookie })).status, 302);
      const { res: tried } = await k.browser().follow(`${CLASS}/play/signin?go=world`);
      assert.ok(tried.status >= 400);
    } finally { idp.as = ADA; }
    const { cookie } = await signedIn(k), mine = { cookie: `__Host-ao_play=${cookie}` };
    assert.equal((await raw(`${k.srv.url}/world/${id}/start.js`, mine)).status, 200);
    assert.ok(k.office.pages.endPerson(ADA.sub, 'taken out') >= 1);
    assert.equal((await raw(`${k.srv.url}/world/${id}/start.js`, mine)).status, 401);
    assert.equal((await raw(`${k.srv.url}/world/${id}/`, mine)).headers.location, '/world');
  });

  test('the sign-in is /play\'s, and /play stays as it is; without the app\'s build it leads to the classroom', async () => {
    const { b } = await signedIn(k);
    assert.match((await b.req(`${CLASS}/play`)).location!, /^\/play\/[a-f0-9]{16}\/$/);
    const t = await b.req(`${CLASS}/play/token`, { method: 'POST', headers: { origin: CLASS, [PLAY_HEADER]: 'play' } }), { access_token: token, person } = JSON.parse(t.body);
    secrets.push(token);
    assert.deepEqual([t.status, person], [200, ADA.sub]);
    const feed = await (await fetch(`${k.srv.url}/v0/feed`, { headers: { authorization: `Bearer ${token}` } })).json() as { office: { world: { theme: string } } };
    assert.equal(feed.office.world.theme, 'school');
    assert.equal((await other.browser().req(`${OTHER}/play?tv=1`)).location, '/world?tv=1');
    assert.match((await other.browser().req(`${OTHER}/world/a-b/`)).body, /<a href="\/world">Open the classroom<\/a>/);
  });
});

test('neither page opens in the other\'s place: an office never has a class\'s, a class never has the Tower, a club has none', async () => {
  const dir = packed(), tower = loadWorld(dir)!, room = loadClassPage(dir)!;
  assert.deepEqual([tower.id, room.id], ['0123456789abcdef', 'class0123456789abcdef']);
  assert.deepEqual([isClassPage(tower.id), isClassPage(room.id), isClassPage('class0123'), isClassPage(`${room.id}0`), isClassPage('CLASS0123456789abcdef')], [false, true, false, false, false]);
  const play = loadPlay(playDir())!;
  for (const [theme, build, opens] of [['office', tower, true], ['office', room, false], ['school', room, true], ['school', tower, false], ['padel', room, false], ['soccer', tower, false]] as const) {
    const { office } = testOffice({ office: { theme } }), srv = await serve(officeApp(office, { world: build, play }), { port: 0, host: '127.0.0.1' }), b = new Browser(), what = `${theme}: ${build.id}`;
    try {
      assert.equal((await b.req(`${srv.url}/world`)).location, opens ? `/world/${build.id}/` : '/play', what);
      assert.equal((await b.req(`${srv.url}/world/${build.id}/`)).status, opens ? 200 : 302, what);
      assert.equal((await b.req(`${srv.url}/world/${build.id}/start.js`)).status, opens ? 200 : 404, what);
      assert.equal(/Open the (?:office|classroom)/.test((await b.req(`${srv.url}/join`)).body), opens, what);
      assert.equal(worldLink(office, build, srv.url), opens ? '/world' : null, what);
    } finally { await srv.close(); office.close(); }
  }
  // by a manifest, for a server whose build files another server sends
  const m = JSON.parse(JSON.stringify(worldManifest(room))), built = fromClassManifest(m)!;
  assert.deepEqual([built.id, built.files.size, built.scripts], [room.id, 0, room.scripts]);
  assert.equal(fromClassManifest(JSON.parse(JSON.stringify(worldManifest(tower)))), null, 'a Tower\'s manifest is no class\'s');
  assert.equal(fromClassManifest({ ...m, html: m.html.replace('imports', 'evil') }), null);
  assert.equal(fromWorldManifest(m)!.id, room.id);
});

test('a class without a sign-in (a test class): the page opens on its own computer and nowhere else', async () => {
  const { office } = testOffice({ office: { theme: 'school' } }), build = loadClassPage(packed())!, srv = await serve(officeApp(office, { world: build }), { port: 0, host: '127.0.0.1' });
  const port = new URL(srv.url).port, page = `${srv.url}/world/${build.id}/`;
  try {
    assert.equal((await raw(page)).status, 200);
    const f = await raw(`${page}start.js`);
    assert.deepEqual([f.status, f.headers['cache-control']], [200, 'private, no-cache']);
    assert.equal((await raw(page, { host: `localhost:${port}` })).status, 200);
    // through a proxy or a tunnel that says "localhost" to the server: that caller is somewhere else
    for (const header of ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'via']) for (const at of [page, `${page}start.js`, `${srv.url}/world`]) assert.equal((await raw(at, { host: `localhost:${port}`, [header]: '10.0.0.7' })).status, 403, `${header} ${at}`);
    // by another name: browsers do not even run it there
    const named = await raw(page, { host: `class.example.test:${port}` });
    assert.equal(named.status, 404);
    assert.match(named.body.toString(), /only on a secure address/);
  } finally { await srv.close(); office.close(); }
  // at a public address
  const pub = testOffice({ office: { theme: 'school' }, server: { public_url: CLASS } }), far = await serve(officeApp(pub.office, { world: build }), { port: 0, host: '127.0.0.1' });
  try {
    for (const path of ['/world', `/world/${build.id}/`, `/world/${build.id}/start.js`]) { const r = await raw(far.url + path); assert.equal(r.status, 403, path); assert.match(r.body.toString(), /This class has no sign-in/); }
    assert.equal(worldLink(pub.office, build, CLASS), null);
    assert.doesNotMatch((await raw(`${far.url}/join`)).body.toString(), /Open the classroom/);
  } finally { await far.close(); pub.office.close(); }
});

test('a class that signs in with GitHub: while GitHub cannot say who is still a member, nobody is taken for one', async () => {
  const build = loadClassPage(packed())!, k = await appOffice({ world: build, office: { theme: 'school', layout: undefined } });
  try {
    const b = new Browser(), { res } = await b.follow(`${k.base}/play/signin?go=world`);
    assert.equal(res.body, PAGE);
    secrets.push(b.cookie(k.base, 'ao_play', '/world') || '');
    assert.equal((await b.req(`${k.base}/world/${build.id}/start.js`)).status, 200);
    k.office().store.run('UPDATE oauth_families SET checked = ? WHERE client_id = ?', Date.now() - 26 * 3600 * 1000, WEB_PAGE.id);
    k.fake.failMembers = true;
    assert.equal((await b.req(`${k.base}/world/${build.id}/`)).location, '/world');
    const wait = await b.req(`${k.base}/world`);
    assert.deepEqual([wait.status, wait.headers.get('retry-after')], [503, '60']);
    assert.match(wait.body, /The sign-in service did not answer/);
    k.fake.failMembers = false;
    assert.equal((await b.req(`${k.base}/world/${build.id}/`)).status, 200, 'the sign-in was kept');
    k.office().issuer.revokePerson('ada-park', 'test');
    assert.equal((await b.req(`${k.base}/world/${build.id}/start.js`)).status, 401);
  } finally { await k.close(); }
});

test('the server\'s own option: --class for a classroom, --world for an office, whichever folder has which name', async () => {
  const run = async (theme: string, args: string[], env: Record<string, string> = {}): Promise<string | null> => {
    const child = spawn(process.execPath, [join(ROOT, 'src', 'main.ts'), '--config', tempConfig({ office: { theme } }), '--data', mkdtempSync(join(tmpdir(), 'class-page-main-')), '--port', '0', '--host', '127.0.0.1', ...args], { env: { ...process.env, TEST_HOOK_SECRET: 'test-secret', OFFICE_LOG_LEVEL: 'info', OFFICE_WORLD_DIR: '', OFFICE_CLASS_DIR: '', OFFICE_PLAY_DIR: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const ended = new Promise((ok) => child.once('exit', ok));
    try {
      const url = await new Promise<string>((ok, no) => { let out = ''; const read = (c: Buffer): void => { out += c; const m = /office server started.*?"url":"([^"]+)"/.exec(out); if (m) ok(m[1]); }; child.stdout!.on('data', read); child.stderr!.on('data', read); child.once('exit', (c) => no(new Error(`exited ${c}: ${out}`))); });
      return (await new Browser().req(`${url}/world`)).location;
    } finally { child.kill('SIGTERM'); await ended; }
  };
  const dir = packed(), here = '/world/class0123456789abcdef/', tower = '/world/0123456789abcdef/';
  assert.deepEqual(await Promise.all([
    run('school', ['--class', dir, '--world', packed('ffffffffffffffff')]), run('school', ['--world', dir]), run('school', [], { OFFICE_CLASS_DIR: dir, OFFICE_WORLD_DIR: dir }), run('office', ['--class', dir]), run('office', [], { OFFICE_CLASS_DIR: dir, OFFICE_WORLD_DIR: dir }),
  ]), [here, '/play', here, '/play', tower]);
});

test('no token or session cookie in any log line', () => {
  const all = lines.join('\n');
  assert.ok(secrets.filter(Boolean).length >= 5, 'the tests saw tokens');
  for (const s of secrets.filter(Boolean)) assert.ok(!all.includes(s), 'a token or cookie reached the log');
});
