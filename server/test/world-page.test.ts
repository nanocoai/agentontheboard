// The Tower (/world, src/world-page.ts): the office's page of many small files, beside /play and on its sign-in. A
// teammate signs in (GitHub, a stand-in) and comes back to /world with the address's own options; the page has a CSP
// from its own inline blocks (the import map too: in headless Chrome the map, the page's modules and a worker run), its
// files lie in folders and are kept a year, and signing out ends both pages' cookies. Another theme, and a server
// without the build, go on to /play. Made-up office, people and page.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';
import { appOffice, setupKit, walkSetup, lines, type Kit } from './onboarding-kit.ts';
import { Browser } from './browser.ts';
import { testOffice } from './helpers.ts';
import { findChrome, launch } from './chrome.ts';
import { serve, officeApp } from '../src/http.ts';
import { WEB_PAGE } from '../src/oauth.ts';
import { loadPlay, PLAY_HEADER, worldQuery } from '../src/play.ts';
import { fromWorldManifest, loadWorld, worldLink, worldManifest, WORLD_FILES_PER_MINUTE, type WorldBuild } from '../src/world-page.ts';
import { worldCsp, worldType, WORLD_FOLDERS } from '../src/page-files.ts';
import type { Office } from '../src/office.ts';

const PUBLIC = 'https://office.example.test';
/** The deepest file of the real page: six folders, and then the file. */
const DEEPEST = 'vendor/three/examples/jsm/tsl/display/BloomNode.js';
const secrets: string[] = [];
const sha = (t: string): string => createHash('sha256').update(t, 'utf8').digest('base64');

const MAP = `\n{ "imports": { "three": "./vendor/three/build/three.webgpu.js", "three/addons/": "./vendor/three/examples/jsm/" } }\n`;
const PAGE = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>The Tower</title><link rel="icon" href="data:,">
<link rel="stylesheet" href="./engine/page.css">
<style>body { margin: 0 }</style>
<script type="importmap">${MAP}</script>
<style id="soft">#first { background-image: url(data:image/png;base64,iVBORw0KGgo=) }</style>
<p id="says">nothing yet</p>
<script type="module" src="./office/main.js"></script>
</html>
`;
const FILES: Record<string, string | Buffer> = {
  'index.html': PAGE,
  'engine/page.css': '#says { color: rgb(1, 2, 3) }\n'.repeat(40),
  'office/main.js': `import { name } from 'three'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
const at = new URL('../assets/', import.meta.url), bytes = await (await fetch(new URL('light/office.bin', at))).arrayBuffer()
const worker = new Worker(new URL('./count-worker.js', import.meta.url), { type: 'module' })
const counted = await new Promise((ok) => { worker.onmessage = (e) => ok(e.data); worker.onerror = () => ok('no worker'); worker.postMessage(bytes) })
document.getElementById('says').textContent = [name, bloom, counted].join(' ')
`,
  // a worker counts, with a script and a file that it loads itself
  'office/count-worker.js': `import { count } from './count.js'
onmessage = async (e) => postMessage(await count(e.data))
`,
  'office/count.js': `export const count = async (b) => b.byteLength + (await (await fetch(new URL('../assets/robots/club.json', import.meta.url))).json()).robots.length
`,
  'vendor/three/build/three.webgpu.js': `export const name = 'three'\n`.repeat(1),
  [DEEPEST]: `export const bloom = 'bloom'\n`,
  'vendor/three/LICENSE.txt': 'Read me.\n',
  'assets/light/office.bin': Buffer.alloc(5000, 7),
  'assets/robots/club.json': '{"robots":["mint","blue"]}',
  'assets/skin/oak.webp': Buffer.from('524946460400000057454250', 'hex'),
};
/** The page's folder, as web/public is; `salt` makes another build. `more`: files of it, or null for one that is gone. */
function pageDir(salt = '', more: Record<string, string | Buffer | null> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-world-'));
  for (const [path, text] of Object.entries({ ...FILES, ...(salt ? { 'office/salt.js': `export const salt = '${salt}'\n` } : {}), ...more })) {
    if (text === null) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
/** The same folder with packed copies and an id, as the packer leaves it. */
function packedDir(salt = ''): string {
  const dir = pageDir(salt, { 'manifest.json': '{}', '_files.json': '[]', 'build-id': `${sha('one' + salt).replace(/[^a-f0-9]/g, '').padEnd(16, '0').slice(0, 16)}\n` });
  for (const p of ['engine/page.css', 'assets/light/office.bin', DEEPEST]) {
    const b = readFileSync(join(dir, p));
    writeFileSync(join(dir, `${p}.br`), brotliCompressSync(b));
    writeFileSync(join(dir, `${p}.gz`), gzipSync(b));
  }
  return dir;
}

/** The page as the packer itself makes it (web/tools/pack.mjs): its folder, and what the packer says of it. */
async function packedReally(): Promise<{ out: string; made: { id: string } }> {
  // (by its address: the packer is plain JavaScript, without types)
  const { pack } = await import(new URL('../../web/tools/pack.mjs', import.meta.url).href), out = join(mkdtempSync(join(tmpdir(), 'office-world-made-')), 'tower');
  // the packer takes only what the page names
  const from = pageDir('', { 'office/main.js': `${FILES['office/main.js']}export const later = ['robots/club.json', 'skin/oak.webp']\n` });
  return { out, made: await pack({ from, out }) };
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
/** A made-up web build of the app, enough for /play. */
function playDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-world-play-'));
  writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><canvas id="canvas"></canvas><script src="index.js"></script><script>start()</script></html>');
  for (const n of ['index.js', 'index.wasm', 'index.pck']) writeFileSync(join(dir, n), 'x');
  return dir;
}
async function signedIn(k: Kit, b = new Browser(), from = k.base, query = ''): Promise<{ b: Browser; page: string; trail: string[] }> {
  const { res, trail } = await b.follow(`${from}/play/signin?go=world${query}`);
  assert.equal(res.status, 200, `${res.status} ${res.body.slice(0, 300)}`);
  const cookie = b.cookie(from, from.startsWith('https:') ? '__Host-ao_play' : 'ao_play') || '';
  assert.ok(cookie, 'the page session\'s cookie');
  secrets.push(cookie);
  return { b, page: res.body, trail };
}
async function tokenOf(b: Browser, base: string): Promise<{ status: number; body: any }> {
  const r = await b.req(`${base}/play/token`, { method: 'POST', headers: { origin: new URL(base).origin, [PLAY_HEADER]: 'play' } });
  const body = JSON.parse(r.body);
  if (typeof body.access_token === 'string') secrets.push(body.access_token);
  return { status: r.status, body };
}

describe('the Tower on a GitHub office', () => {
  let k: Kit, build: WorldBuild;
  before(async () => {
    build = loadWorld(packedDir())!;
    assert.ok(build, 'the packed page loads');
    k = await appOffice({ world: build, play: loadPlay(playDir()), server: { cors_origins: ['*'], download_url: 'https://example.com/apps' } });
  });
  after(async () => { await k.close(); });

  test('the invite page: one button, "Open the office", on a computer and on a phone; the older app is folded away below it', async () => {
    const r = await new Browser().req(`${k.base}/join`);
    const [open, older] = r.body.split('<details class="help no-ios"><summary>The older app</summary>');
    assert.match(open, /<div class="stack"><a class="button primary big" href="\/play\/signin\?go=world">Open the office<\/a>\n<\/div>\n$/);
    assert.equal(r.body.match(/class="button primary/g)?.length, 1, 'one loud button');
    assert.doesNotMatch(open, /<a [^>]*href="(agentoffice:|\/play\/signin")|id="addr"/);
    assert.match(older, /<div class="stack on-computer"><a class="button" href="\/play\/signin">The app in your browser<\/a>\n<a class="button" href="agentoffice:[^"]+">Open in the app<\/a>\n<a class="button" href="https:\/\/example.com\/apps">Download the app<\/a><\/div>/);
    assert.match(older, /<div class="stack on-phone"><a class="button" href="agentoffice:[^"]+">Open in Agent Office<\/a>[^]*id="addr"[^]*<\/details>/);
  });

  test('signed out: /world is a page to sign in from; the page and its files are not served', async () => {
    const b = new Browser();
    const r = await b.req(`${k.base}/world?tv=1&floor=07&x=1`, { headers: { origin: 'https://elsewhere.example' } });
    assert.equal(r.status, 200);
    assert.match(r.body, /<a class="button primary big" href="\/play\/signin\?tv=1&amp;floor=7&amp;go=world">Sign in with GitHub<\/a>/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('access-control-allow-origin'), null, 'no CORS on /world');
    assert.equal((await b.req(`${k.base}/world/${build.id}/?tv=1&x=1`)).location, '/world?tv=1');
    const file = await b.req(`${k.base}/world/${build.id}/office/main.js`);
    assert.equal(file.status, 401);
    assert.equal(JSON.parse(file.body).error, 'signed_out');
  });

  test('sign in with GitHub: back to the page, with its own CSP; its token is the app\'s', async () => {
    const { b, page, trail } = await signedIn(k, undefined, undefined, '&quality=low&floor=3&view=broadcast');
    assert.deepEqual(trail.map((u) => new URL(u).pathname), ['/play/signin', '/oauth/authorize', '/login/oauth/authorize', '/oauth/github/callback', '/play/callback', '/world', `/world/${build.id}/`]);
    assert.equal(trail.at(-1), `${k.base}/world/${build.id}/?quality=low&floor=3`, 'the page\'s own options come back with it');
    assert.equal(page, PAGE);
    const r = await b.req(`${k.base}/world/${build.id}/`);
    const own = `${k.base}/world/${build.id}/`;
    assert.equal(r.headers.get('content-security-policy'), [
      "default-src 'none'", `script-src ${own} 'sha256-${sha(MAP)}' 'wasm-unsafe-eval'`,
      `style-src ${own} 'sha256-${sha('body { margin: 0 }')}' 'sha256-${sha('#first { background-image: url(data:image/png;base64,iVBORw0KGgo=) }')}'`,
      `font-src ${own}`, "img-src 'self' data: blob:", `connect-src 'self' ${k.base.replace(/^http/, 'ws')}`,
      "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
    ].join('; '));
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    // an older build's page goes to the new one; the address needs its slash; /world and the sign-in know who is in
    assert.equal((await b.req(`${k.base}/world/0123456789abcdef/?floor=2`)).location, '/world?floor=2');
    assert.equal((await b.req(`${k.base}/world/${build.id}?floor=2`)).location, `/world/${build.id}/?floor=2`);
    assert.equal((await b.req(`${k.base}/world`)).location, `/world/${build.id}/`);
    assert.equal((await b.req(`${k.base}/play/signin?go=world&floor=-1`)).location, '/world?floor=-1');
    // one sign-in for both pages, and one kind of token
    assert.match((await b.req(`${k.base}/play`)).location!, /^\/play\/[a-f0-9]{16}\/$/);
    const t = await tokenOf(b, k.base);
    assert.equal(t.status, 200);
    assert.equal(t.body.person, 'ada-park');
    assert.equal((await fetch(`${k.base}/v0/feed`, { headers: { authorization: `Bearer ${t.body.access_token}` } })).status, 200);
  });

  test('over plain http the session\'s cookie is on both pages\' paths, and signing out drops both', async () => {
    const { b } = await signedIn(k);
    for (const path of ['/play', '/world']) assert.ok(b.cookie(k.base, 'ao_play', path), path);
    const out = await b.req(`${k.base}/play/signout`, { method: 'POST', headers: { origin: new URL(k.base).origin, [PLAY_HEADER]: 'play' } });
    assert.deepEqual(out.headers.getSetCookie().map((c) => c.replace(/;.*Path=([^;]+).*/, ' $1')), ['ao_play= /play', 'ao_play= /world']);
    assert.match((await b.req(`${k.base}/world`)).body, /Sign in with GitHub/);
    // signed in before the office had the Tower (a cookie on /play only): the sign-in puts it on /world too
    const { b: old } = await signedIn(k);
    const only = new Browser(), cookie = old.cookie(k.base, 'ao_play', '/play')!;
    const r = await only.req(`${k.base}/play/signin?go=world`, { headers: { cookie: `ao_play=${cookie}` } });
    assert.equal(r.location, '/world');
    assert.equal(only.cookie(k.base, 'ao_play', '/world'), cookie);
    assert.equal((await only.req(`${k.base}/world`)).location, `/world/${build.id}/`);
  });

  test('a sign-in that ended says so, and "Sign in again" comes back to the Tower', async () => {
    const { b } = await signedIn(k);
    k.office().issuer.revokePerson('ada-park', 'test');
    const r = await b.req(`${k.base}/world`);
    assert.match(r.body, /Your sign-in has ended\. Sign in again\./);
    assert.match(r.body, /href="\/play\/signin\?go=world"/);
    assert.deepEqual([b.cookie(k.base, 'ao_play', '/play'), b.cookie(k.base, 'ao_play', '/world')], [undefined, undefined]);
    // an answer of a sign-in that this browser did not start
    const start = await b.req(`${k.base}/play/signin?go=world&floor=4`);
    const { res } = await b.follow(new URL(start.location!, k.base).toString(), {}, (next) => new URL(next).pathname === '/play/callback');
    await b.req(new URL(res.location!, k.base).toString().replace(/state=[^&]+/, 'state=other'));
    const again = await b.req(new URL(res.location!, k.base).toString());
    assert.equal(again.status, 400);
  });

  test('the files: by their paths in folders, packed as the browser takes them, kept a year, private', async () => {
    const { b } = await signedIn(k);
    const cookie = `ao_play=${b.cookie(k.base, 'ao_play', '/world')}`, at = (p: string): string => `${k.base}/world/${build.id}/${p}`;
    let r = await raw(at(DEEPEST), { cookie, 'accept-encoding': 'gzip, br' });
    assert.equal(r.status, 200, 'six folders, and then the file');
    assert.equal(r.headers['content-type'], 'text/javascript; charset=utf-8');
    assert.equal(r.headers['content-encoding'], 'br');
    assert.equal(brotliDecompressSync(r.body).toString(), FILES[DEEPEST]);
    assert.equal(r.headers['cache-control'], 'private, max-age=31536000, immutable');
    assert.equal(r.headers.vary, 'accept-encoding');
    assert.equal(r.headers['cross-origin-resource-policy'], 'same-origin');
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    assert.equal((await raw(at(DEEPEST), { cookie, 'accept-encoding': 'br', 'if-none-match': String(r.headers.etag) })).status, 304);
    r = await raw(at('assets/light/office.bin'), { cookie, 'accept-encoding': 'gzip' });
    assert.equal(r.headers['content-encoding'], 'gzip');
    assert.ok(gunzipSync(r.body).equals(FILES['assets/light/office.bin'] as Buffer));
    const types: Record<string, string> = { 'engine/page.css': 'text/css; charset=utf-8', 'assets/robots/club.json': 'application/json', 'assets/skin/oak.webp': 'image/webp', 'vendor/three/LICENSE.txt': 'text/plain; charset=utf-8', 'assets/light/office.bin': 'application/octet-stream' };
    for (const [p, type] of Object.entries(types)) {
      const f = await raw(at(p), { cookie });
      assert.deepEqual([f.status, f.headers['content-type'], f.headers['content-encoding']], [200, type, undefined], p);
      assert.ok(f.body.equals(Buffer.from(FILES[p])), p);
    }
    const head = await raw(at('engine/page.css'), { cookie, 'accept-encoding': 'br' }, 'HEAD');
    assert.deepEqual([head.status, head.body.length], [200, 0]);
    // nothing else: the page's own file, the packer's, a packed copy by its name, another build, a way out of the folder
    for (const p of ['index.html', 'build-id', 'manifest.json', '_files.json', 'engine/page.css.br', 'engine', 'engine/', 'nothing.js', 'office//main.js', '%2e%2e/x.js', '..%2Fx.js', 'office%2Fmain.js']) {
      assert.equal((await raw(at(p), { cookie })).status, 404, p);
    }
    assert.equal((await raw(`${k.base}/world/0123456789abcdef/office/main.js`, { cookie })).status, 404);
    assert.equal((await b.req(`${k.base}/world/${build.id}/`, { method: 'POST' })).status, 405);
    assert.equal((await b.req(`${k.base}/world/a-b/`)).status, 404);
  });

  test('the files ask GitHub nothing: a page that takes two hundred at once opens while GitHub is down', async () => {
    const { b } = await signedIn(k), cookie = `ao_play=${b.cookie(k.base, 'ao_play')}`;
    k.office().store.run('UPDATE oauth_families SET checked = ? WHERE client_id = ?', Date.now() - 3600 * 1000, WEB_PAGE.id);
    k.fake.failMembers = true;
    try {
      const before = k.fake.calls.length;
      const got = await Promise.all(Array.from({ length: 200 }, () => raw(`${k.base}/world/${build.id}/office/main.js`, { cookie })));
      assert.deepEqual([...new Set(got.map((r) => r.status))], [200]);
      assert.equal(k.fake.calls.length, before, 'no question to GitHub');
      assert.equal((await b.req(`${k.base}/world/${build.id}/`)).status, 200);
      assert.ok(k.fake.calls.length > before, 'the page asks');
    } finally { k.fake.failMembers = false; }
  });

  // (a first sign-in has a limit of its own: 30 a minute per address, play.ts signIn)
  test('250 people behind one address who are signed in already come in at the same minute, each with the page and a token', async () => {
    const { b } = await signedIn(k), seen = new Set<number>();
    for (let i = 0; i < 250; i++) {
      for (const path of ['/world', `/world/${build.id}/`]) seen.add((await b.req(k.base + path)).status);
      seen.add((await tokenOf(b, k.base)).status);
    }
    assert.deepEqual([...seen].sort(), [200, 302], 'nobody is asked to wait');
    // the real page has about 230 files for a first visit: too many to ask for here
    assert.ok(WORLD_FILES_PER_MINUTE >= 250 * 230);
  });
});

test('on https: one cookie for both pages, and the CSP names the public address', async () => {
  const build = loadWorld(pageDir())!, k = await appOffice({ publicUrl: PUBLIC, world: build });
  try {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url);
    await signedIn(k, b, PUBLIC);
    assert.ok(b.cookie(PUBLIC, '__Host-ao_play', '/'));
    const csp = (await b.req(`${PUBLIC}/world/${build.id}/`)).headers.get('content-security-policy') || '';
    assert.match(csp, new RegExp(`script-src ${PUBLIC}/world/${build.id}/ 'sha256-`));
    assert.match(csp, /connect-src 'self' wss:\/\/office\.example\.test;/);
    // this server has the Tower only: /play leads there
    assert.equal((await b.req(`${PUBLIC}/play?tv=1`)).location, '/world?tv=1');
  } finally { await k.close(); }
});

test('an office on plain http elsewhere, and one with a provider but no pages\' client: no Tower, and the page says why', async () => {
  const PLAIN = 'http://office.example.test', build = loadWorld(pageDir())!;
  const k = await appOffice({ publicUrl: PLAIN, world: build });
  try {
    const b = new Browser();
    b.hosts.set(PLAIN, k.srv.url);
    assert.doesNotMatch((await b.req(`${PLAIN}/join`)).body, /Open the office/);
    for (const path of ['/world', `/world/${build.id}/`, `/world/${build.id}/office/main.js`, '/play', '/play/signin?go=world']) {
      const r = await b.req(`${PLAIN}${path}`);
      assert.equal(r.status, 404, path);
      assert.match(r.body, /only on a secure address \(https\)/, path);
      assert.deepEqual(r.headers.getSetCookie(), [], path);
    }
  } finally { await k.close(); }
  const office = (type: string, web = false, theme = 'office'): Office => ({ cfg: { auth: { type }, world: { theme } }, pages: { on: () => web } }) as unknown as Office;
  assert.equal(worldLink(office('oidc'), build, PUBLIC), null);
  assert.equal(worldLink(office('oidc', true), build, PUBLIC), '/play/signin?go=world');
  assert.equal(worldLink(office('github'), build, PUBLIC), '/play/signin?go=world');
  assert.equal(worldLink(office('github'), build, PLAIN), null);
  assert.equal(worldLink(office('github', false, 'padel'), build, PUBLIC), null);
  assert.equal(worldLink(office('github'), null, PUBLIC), null);
  assert.equal(worldLink(office('none'), build, 'http://localhost:8080'), '/world');
});

test('an office without sign-in: /world opens the page at once, and its files are public', async () => {
  const { office } = testOffice(), build = loadWorld(pageDir())!;
  const srv = await serve(officeApp(office, { world: build }), { port: 0, host: '127.0.0.1' });
  try {
    const b = new Browser();
    // everybody may choose who they are here (impersonate): "be Bob in a second window" is a link. Elsewhere the name is dropped
    assert.equal((await b.req(`${srv.url}/world?lang=he&as=ada`)).location, `/world/${build.id}/?lang=he&as=ada`);
    assert.equal((await b.req(`${srv.url}/world?as=%3Cb%3E`)).location, `/world/${build.id}/`);
    for (const auth of [{ type: 'none' }, { type: 'none', impersonate: false }, { type: 'github', impersonate: true }]) assert.equal(worldQuery('?as=ada&floor=2', { cfg: { auth } } as unknown as Office), '?floor=2');
    assert.equal((await b.req(`${srv.url}/world?home=ada-l_2`)).location, `/world/${build.id}/?home=ada-l_2`, 'a link to somebody\'s room');
    assert.equal((await b.req(`${srv.url}/world?desk=beep`)).location, `/world/${build.id}/?desk=beep`, 'the link that an agent gives its person: to build its desk');
    for (const look of ['house', 'tower']) assert.equal((await b.req(`${srv.url}/world?look=${look}&floor=2`)).location, `/world/${build.id}/?look=${look}&floor=2`, 'which look of the office');
    assert.equal((await b.req(`${srv.url}/world/${build.id}/?as=ada`)).status, 200);
    const f = await raw(`${srv.url}/world/${build.id}/office/main.js`);
    assert.deepEqual([f.status, f.headers['cache-control']], [200, 'public, max-age=31536000, immutable']);
    assert.match((await b.req(`${srv.url}/join`)).body, /<div class="stack"><a class="button primary big" href="\/world">Open the office<\/a>\n<\/div>\n<details class="help no-ios"><summary>The older app<\/summary>\n<div class="stack"><a class="button" href="agentoffice:/);
    for (const q of ['floor=401', 'floor=-3', 'floor=1.5', 'floor=x', 'floor=', 'quality=ultra', 'lang=xx', 'look=castle', 'tv=0', 'go=world', 'home=', 'home=Ada%20L', 'home=..%2Fadmin', 'home=%0d%0ax', 'desk=', 'desk=Beep', 'desk=..%2Fadmin']) assert.equal((await b.req(`${srv.url}/world?${q}`)).location, `/world/${build.id}/`, q);
  } finally { await srv.close(); office.close(); }
});

test('another theme, and a server without the page: /world goes on to /play, with what /play takes of the options', async () => {
  const play = loadPlay(playDir())!, world = loadWorld(pageDir())!;
  for (const [what, over, builds] of [
    ['a club', { office: { theme: 'padel' } }, { play, world }], ['a classroom', { office: { theme: 'school' } }, { play, world }], ['no page', {}, { play }],
  ] as Array<[string, Record<string, unknown>, { play: WorldBuild; world?: WorldBuild }]>) {
    const { office } = testOffice(over), srv = await serve(officeApp(office, builds), { port: 0, host: '127.0.0.1' });
    try {
      const b = new Browser();
      assert.equal((await b.req(`${srv.url}/world?tv=1&floor=3`)).location, '/play?tv=1', what);
      assert.equal((await b.req(`${srv.url}/world/${world.id}/`)).location, '/play', what);
      assert.equal((await b.req(`${srv.url}/world/${world.id}/office/main.js`)).status, 404, what);
      assert.equal((await b.req(`${srv.url}/play?go=world`)).location, `/play/${play.id}/`, what);
      assert.doesNotMatch((await b.req(`${srv.url}/join`)).body, /Open the office/, what);
    } finally { await srv.close(); office.close(); }
  }
});

test('a build from its manifest: the same page, CSP and redirects as from its folder; and one that changes while the server runs', async () => {
  const folder = loadWorld(packedDir())!, manifest = JSON.parse(JSON.stringify(worldManifest(folder))), built = fromWorldManifest(manifest)!;
  assert.deepEqual(Object.keys(manifest).sort(), ['html', 'id', 'scripts', 'styles']);
  assert.deepEqual([built.dir, built.id, built.scripts, built.styles, built.files.size], [null, folder.id, folder.scripts, folder.styles, 0]);
  assert.equal(worldCsp(built, PUBLIC), worldCsp(folder, PUBLIC));
  for (const bad of [null, 'x', {}, { ...manifest, id: "a'; script-src *" }, { ...manifest, html: '' }, { ...manifest, html: manifest.html.replace('"three":', '"evil":') }, { ...manifest, styles: [] }]) assert.equal(fromWorldManifest(bad), null, JSON.stringify(bad)?.slice(0, 60));
  const two = fromWorldManifest(JSON.parse(JSON.stringify(worldManifest(loadWorld(packedDir('two'))!))))!;
  let now: WorldBuild | null = null;
  const { office } = testOffice(), srv = await serve(officeApp(office, { world: () => now }), { port: 0, host: '127.0.0.1' });
  try {
    const b = new Browser();
    assert.equal((await b.req(`${srv.url}/world`)).location, '/play');
    assert.equal((await b.req(`${srv.url}/play`)).status, 404, 'neither page is live');
    now = built;
    assert.equal((await b.req(`${srv.url}/world`)).location, `/world/${folder.id}/`);
    assert.equal((await b.req(`${srv.url}/world/${folder.id}/`)).body, PAGE);
    assert.equal((await b.req(`${srv.url}/world/${folder.id}/office/main.js`)).status, 404, 'its files are elsewhere');
    now = two;
    assert.equal((await b.req(`${srv.url}/world/${folder.id}/`)).location, '/world');
    assert.equal((await b.req(`${srv.url}/world`)).location, `/world/${two.id}/`);
  } finally { await srv.close(); office.close(); }
});

test('setup\'s done page offers the office\'s page first', async () => {
  const k = await setupKit({ world: loadWorld(pageDir()), play: loadPlay(playDir()) });
  try {
    const { done } = await walkSetup(k);
    assert.match(done.body, /<div class="stack"><a class="button primary big" href="\/play\/signin\?go=world">Open the office<\/a>\n<\/div>\n<details class="help no-ios"><summary>The older app<\/summary>\n<div class="stack on-computer"><a class="button" href="\/play\/signin">The app in your browser<\/a>/);
    assert.match(done.body, /It opens the office in their browser\./);
    assert.equal((await k.browser.req(`${k.base}/world`)).status, 200);
  } finally { await k.close(); }
});

test('the build: which paths it has, what makes its id, and what is no build', () => {
  assert.equal(WORLD_FOLDERS, 6);
  assert.equal(DEEPEST.split('/').length, 7);
  assert.equal(worldType(DEEPEST), 'text/javascript; charset=utf-8');
  assert.equal(worldType(`deeper/${DEEPEST}`), null, 'seven folders');
  for (const p of ['a.js', 'A-b_c.9.css', '_a/x.bin', 'a/x.svg', 'x.wasm', 'x.woff2', 'x.png', 'a/manifest.json']) assert.ok(worldType(p), p);
  for (const p of ['', '.js', '.a/x.js', 'a/.x.js', 'a/../x.js', 'a//x.js', '/a.js', 'a/', 'x.html', 'x.map', 'x.md', 'x.jpg', 'x.JS', 'LICENSE', 'x', 'a b.js', 'ä.js', 'x.js.br', 'manifest.json', '_files.json', 'build-id', 'x.constructor']) assert.equal(worldType(p), null, p);
  // straight from web/public: every file as it is, an id of its own; notes, hidden files and broken links left out
  const dir = pageDir('', { 'README.md': 'x', 'office/.hidden.js': 'x', 'office/x.js.map': '{}', 'CRLF.txt': 'x' });
  symlinkSync(join(dir, 'gone.js'), join(dir, 'office', 'gone.js'));
  const b = loadWorld(dir)!;
  assert.match(b.id, /^[a-f0-9]{16}$/);
  assert.deepEqual([...b.files.keys()].sort(), [...Object.keys(FILES).filter((p) => p !== 'index.html'), 'CRLF.txt'].sort());
  // a page written with CR LF line ends: hashed as a browser reads it
  assert.deepEqual(loadWorld(pageDir('', { 'index.html': PAGE.replace(/\n/g, '\r\n') }))!.scripts, [sha(MAP)]);
  // no build: no folder, an empty one, or one without a file that the page names
  for (const none of [undefined, join(tmpdir(), 'office-world-missing'), mkdtempSync(join(tmpdir(), 'office-world-empty-')), pageDir('', { 'office/main.js': null }), pageDir('', { 'engine/page.css': null })]) assert.equal(loadWorld(none), null, String(none));
  // a Host header that is no plain address, and one that a policy cannot name, add nothing to the policy
  for (const odd of ["http://x;script-src 'unsafe-inline'", 'http://x;y', 'http://[::1]:8080', 'null']) {
    const csp = worldCsp(b, odd);
    assert.match(csp, /script-src 'self' 'sha256-[^']+' 'wasm-unsafe-eval'; style-src 'self' /, odd);
    assert.match(csp, /connect-src 'self';/, odd);
  }
});

test('a build as the packer leaves it (web/tools/pack.mjs): this server reads the same id, manifest and objects', async () => {
  const { out, made } = await packedReally(), b = loadWorld(out)!, text = (n: string): string => readFileSync(join(out, n), 'utf8');
  assert.equal(b.id, made.id);
  assert.equal(text('build-id'), `${b.id}\n`);
  assert.equal(text('manifest.json'), JSON.stringify(worldManifest(b)));
  assert.equal(fromWorldManifest(JSON.parse(text('manifest.json')))?.id, b.id);
  assert.deepEqual([...b.files.keys()].sort(), Object.keys(FILES).filter((p) => p !== 'index.html').sort());
  const end = { identity: '', br: '.br', gzip: '.gz' }, objects = [...b.files].flatMap(([path, f]) => (Object.keys(f.variants) as Array<keyof typeof end>).map((enc) => path + end[enc]));
  assert.deepEqual(JSON.parse(text('_files.json')), objects.sort());
  const { office } = testOffice(), srv = await serve(officeApp(office, { world: b }), { port: 0, host: '127.0.0.1' });
  try {
    const css = Buffer.from(FILES['engine/page.css']);
    for (const [takes, open] of [['br', brotliDecompressSync], ['gzip', gunzipSync], ['identity', (x: Buffer) => x]] as const) {
      const r = await raw(`${srv.url}/world/${b.id}/engine/page.css`, { 'accept-encoding': takes });
      assert.deepEqual([r.status, r.headers['content-encoding'] ?? 'identity'], [200, takes]);
      assert.deepEqual(open(r.body), css, takes);
    }
  } finally { await srv.close(); office.close(); }
});

const program = findChrome();
test('in Chrome: the import map, the modules, a worker, the styles and the files of the page run under its policy', { skip: program || process.env.GITHUB_ACTIONS === 'true' ? false : 'Chrome is not installed here (set CHROME_PATH to its program to run this)' }, async () => {
  assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)');
  const build = loadWorld((await packedReally()).out)!, k = await appOffice({ world: build }), chrome = await launch(program);
  try {
    const t = await chrome.tab();
    await t.goto(`${k.base}/join`);
    await t.click('a[href="/play/signin?go=world"]');
    await t.until(`location.pathname === '/world/${build.id}/' && ![undefined, 'nothing yet'].includes(document.getElementById('says')?.textContent)`, 'the page\'s modules');
    assert.equal(await t.eval('document.getElementById("says").textContent'), 'three bloom 5002', 'the worker counted 5,000 bytes of light and two robots');
    assert.equal(await t.eval('getComputedStyle(document.getElementById("says")).color'), 'rgb(1, 2, 3)', 'the folder\'s style sheet');
    assert.equal(await t.eval('getComputedStyle(document.body).margin'), '0px', 'the page\'s inline style');
    assert.deepEqual(t.problems, [], 'nothing was refused');
    // the packer's lines for the scripts that the page loads at once: the browser asked for what main.js imports before
    // main.js itself was here, and for each script only once
    const asked = JSON.parse(await t.eval<string>(`JSON.stringify(performance.getEntriesByType('resource').map((e) => [new URL(e.name).pathname.slice('/world/${build.id}/'.length), e.startTime, e.responseEnd]).filter(([p]) => p.endsWith('.js')))`)) as Array<[string, number, number]>;
    const main = asked.find(([p]) => p === 'office/main.js')!;
    for (const one of ['vendor/three/build/three.webgpu.js', DEEPEST]) assert.ok(asked.find(([p]) => p === one)![1] < main[2], `${one} together with office/main.js: ${JSON.stringify(asked)}`);
    assert.equal(new Set(asked.map(([p]) => p)).size, asked.length, `each script once: ${JSON.stringify(asked)}`);
    // the policy holds: a script and a style that are not the build's, and a call to another place, are refused
    assert.equal(await t.eval(`(() => { const s = document.createElement('script'); s.textContent = 'window.evil = 1'; document.head.append(s); const e = document.createElement('style'); e.textContent = '#says { color: red }'; document.head.append(e); return [window.evil, getComputedStyle(document.getElementById('says')).color].join(' ') })()`), ' rgb(1, 2, 3)');
    assert.equal(await t.eval(`fetch('http://localhost:1/').then(() => 'sent', () => 'refused')`), 'refused');
    // the token as the page asks for it, and the live socket
    assert.equal(await t.eval(`(async () => { const r = await fetch('/play/token', { method: 'POST', headers: { 'x-agent-office': 'play' } }), { access_token: token } = await r.json(); const ws = new WebSocket(location.origin.replace('http', 'ws') + '/v0/live'); return new Promise((ok) => { ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token })); ws.onmessage = (m) => ok(JSON.parse(m.data).t); ws.onerror = () => ok('error') }) })()`), 'welcome');
  } finally { await chrome.close(); await k.close(); }
});

test('no token or session cookie in any log line', () => {
  const all = lines.join('\n');
  assert.ok(secrets.filter(Boolean).length >= 5, 'the tests saw tokens');
  for (const s of secrets.filter(Boolean)) assert.ok(!all.includes(s), 'a token or cookie reached the log');
});
