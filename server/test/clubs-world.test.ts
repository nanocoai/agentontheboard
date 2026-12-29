// The page of a club at /world (src/world-page.ts): a padel club has its own, a soccer club another one, each only in its own
// kind of world and only for its signed-in people, on the same sign-in as the Tower's. Without its page a club opens in
// the app, as before; with it the app is "the old app" and still there. Made-up clubs, people and pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { appOffice, lines } from './onboarding-kit.ts';
import { Browser } from './browser.ts';
import { ROOT, tempConfig, testOffice } from './helpers.ts';
import { serve, officeApp } from '../src/http.ts';
import { loadPlay, PLAY_HEADER } from '../src/play.ts';
import { fromPageManifest, fromWorldManifest, loadPage, worldLink, worldManifest, type WorldBuild } from '../src/world-page.ts';
import { pageId, pageOf, worldCsp, type WorldPage } from '../src/page-files.ts';
import { THEME_PAGE, THEMES } from '../src/world.ts';

const PAGES: WorldPage[] = ['tower', 'padel', 'soccer', 'class'], ID = '0123456789abcdef';
const secrets: string[] = [];
const page = (name: string): string => `<!doctype html>\n<title>${name}</title>\n<link rel="stylesheet" href="./panels/panels.css">\n<script type="importmap">{ "imports": {} }</script>\n<script type="module" src="./${name}.js"></script>\n`;
/** A page's folder as the packer leaves it. */
function packed(name: string, id = ID): string {
  const dir = mkdtempSync(join(tmpdir(), 'clubs-world-'));
  for (const [path, data] of Object.entries({ 'index.html': page(name), [`${name}.js`]: "import './play/live.js'\n", 'play/live.js': 'export const HZ = 60\n', 'panels/panels.css': 'body { margin: 0 }\n', 'build-id': `${id}\n`, 'manifest.json': '{}', '_files.json': '[]' })) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), data); }
  return dir;
}
const built = (p: WorldPage): WorldBuild => loadPage(p, packed(p))!;
/** A made-up web build of the app, enough for /play. */
function playDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'clubs-world-play-'));
  writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><canvas id="canvas"></canvas><script src="index.js"></script><script>start()</script></html>');
  for (const n of ['index.js', 'index.wasm', 'index.pck']) writeFileSync(join(dir, n), 'x');
  return dir;
}

test('a build\'s id says which page it is, and nothing else counts as one', () => {
  assert.deepEqual(PAGES.map((p) => pageId(p, ID)), [ID, `padel${ID}`, `soccer${ID}`, `class${ID}`]);
  for (const p of PAGES) { assert.equal(pageOf(pageId(p, ID)), p); assert.equal(built(p).id, pageId(p, ID)); }
  for (const x of ['', 'padel', `padel${ID}0`, `PADEL${ID}`, `padel${ID.slice(1)}`, `tennis${ID}`, `soccerpadel${ID}`]) assert.equal(pageOf(x), 'tower', x);
});

test('each kind of world opens its own page and never another one\'s; without it, the app\'s', async () => {
  const play = loadPlay(playDir())!;
  for (const theme of THEMES) for (const p of PAGES) {
    const { office } = testOffice({ office: { theme } }), b = built(p), srv = await serve(officeApp(office, { world: b, play }), { port: 0, host: '127.0.0.1' }), web = new Browser(), what = `${theme}: ${b.id}`, opens = THEME_PAGE[theme] === p;
    try {
      assert.equal((await web.req(`${srv.url}/world?quality=low&room=1`)).location, opens ? `/world/${b.id}/?quality=low` : '/play?quality=low', what);
      const r = await web.req(`${srv.url}/world/${b.id}/`);
      assert.equal(r.status, opens ? 200 : 302, what);
      if (opens) { assert.equal(r.body, page(p)); assert.equal(r.headers.get('content-security-policy'), worldCsp(b, srv.url)); }
      assert.equal((await web.req(`${srv.url}/world/${b.id}/play/live.js`)).status, opens ? 200 : 404, what);
      assert.equal(worldLink(office, b, srv.url), opens ? '/world' : null, what);
    } finally { await srv.close(); office.close(); }
  }
});

for (const club of ['padel', 'soccer'] as const) test(`a ${club} club: "Open the club" first and "The old app" after it; its page and its files are for its signed-in people`, async () => {
  const b = built(club), k = await appOffice({ world: b, play: loadPlay(playDir()), office: { theme: club, layout: undefined }, server: { download_url: 'https://example.com/apps' } }), at = `/world/${b.id}`;
  try {
    const join = (await new Browser().req(`${k.base}/join`)).body;
    assert.match(join, /<div class="stack on-computer"><a class="button primary big" href="\/play\/signin\?go=world">Open the club<\/a>\n<a class="button" href="\/play\/signin">The old app<\/a>\n<a class="button" href="agentoffice:/);
    assert.match(join, /<div class="stack on-phone"><a class="button primary big" href="\/play\/signin\?go=world">Open the club<\/a>/);
    assert.doesNotMatch(join, /Tower|Open the office|classroom/);
    // signed out: a page to sign in from, and nothing of the page
    const out = new Browser(), start = await out.req(`${k.base}/world?quality=high`);
    assert.equal(start.status, 200);
    assert.match(start.body, /href="\/play\/signin\?quality=high&amp;go=world">Sign in with GitHub<\/a>/);
    assert.match(start.body, /and the world opens in this tab/);
    assert.equal((await out.req(`${k.base}${at}/`)).location, '/world');
    assert.equal((await out.req(`${k.base}${at}/play/live.js`)).status, 401);
    // signed in
    const web = new Browser(), { res, trail } = await web.follow(`${k.base}/play/signin?go=world`);
    secrets.push(web.cookie(k.base, 'ao_play', '/world') || '');
    assert.equal(res.body, page(club));
    assert.equal(trail.at(-1), `${k.base}${at}/`);
    const f = await web.req(`${k.base}${at}/play/live.js`);
    assert.deepEqual([f.status, f.headers.get('cache-control')], [200, 'private, max-age=31536000, immutable']);
    assert.match((await web.req(`${k.base}/world/a-b/`)).body, /<a href="\/world">Open the club<\/a>/);
    // the app is as it was, with the same sign-in
    assert.match((await web.req(`${k.base}/play`)).location!, /^\/play\/[a-f0-9]{16}\/$/);
    const t = await web.req(`${k.base}/play/token`, { method: 'POST', headers: { origin: k.base, [PLAY_HEADER]: 'play' } }), token = JSON.parse(t.body).access_token;
    secrets.push(token);
    const feed = await (await fetch(`${k.srv.url}/v0/feed`, { headers: { authorization: `Bearer ${token}` } })).json() as any;
    assert.equal(feed.office.world.theme, club);
  } finally { await k.close(); }
});

test('a club on a server without the app\'s build: every way leads to its page', async () => {
  const { office } = testOffice({ office: { theme: 'padel' } }), b = built('padel'), srv = await serve(officeApp(office, { world: b }), { port: 0, host: '127.0.0.1' }), web = new Browser();
  try {
    assert.equal((await web.req(`${srv.url}/play?tv=1`)).location, '/world?tv=1');
    const { body } = await web.req(`${srv.url}/join`);
    assert.match(body, /<a class="button primary big" href="\/world">Open the club<\/a>/);
    assert.doesNotMatch(body, /The old app/);
  } finally { await srv.close(); office.close(); }
});

test('a page from its manifest: only as the page that it is', () => {
  for (const p of PAGES) {
    const b = built(p), m = JSON.parse(JSON.stringify(worldManifest(b)));
    for (const q of PAGES) assert.equal(fromPageManifest(q, m)?.id ?? null, p === q ? b.id : null, `${p} as ${q}`);
    assert.equal(fromPageManifest(p, { ...m, html: m.html.replace('imports', 'evil') }), null);
  }
  assert.equal(fromWorldManifest(JSON.parse(JSON.stringify(worldManifest(built('tower')))))!.id, ID);
});

test('the server\'s own options: a folder for each page, and each world takes only its own', async () => {
  const run = async (theme: string, args: string[], env: Record<string, string> = {}): Promise<string | null> => {
    const child = spawn(process.execPath, [join(ROOT, 'src', 'main.ts'), '--config', tempConfig({ office: { theme } }), '--data', mkdtempSync(join(tmpdir(), 'clubs-world-main-')), '--port', '0', '--host', '127.0.0.1', ...args], { env: { ...process.env, TEST_HOOK_SECRET: 'x', OFFICE_WORLD_DIR: '', OFFICE_PADEL_DIR: '', OFFICE_SOCCER_DIR: '', OFFICE_CLASS_DIR: '', OFFICE_PLAY_DIR: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const ended = new Promise((ok) => child.once('exit', ok));
    try {
      const url = await new Promise<string>((ok, no) => { let out = ''; const read = (c: Buffer): void => { out += c; const m = /office server started.*?"url":"([^"]+)"/.exec(out); if (m) ok(m[1]); }; child.stdout!.on('data', read); child.stderr!.on('data', read); child.once('exit', () => no(new Error(out))); });
      return (await new Browser().req(`${url}/world`)).location;
    } finally { child.kill('SIGTERM'); await ended; }
  };
  const padel = packed('padel'), soccer = packed('soccer'), tower = packed('tower'), all = ['--world', tower, '--padel', padel, '--soccer', soccer];
  assert.deepEqual([
    await run('padel', all), await run('soccer', all), await run('office', all), await run('padel', [], { OFFICE_PADEL_DIR: padel, OFFICE_SOCCER_DIR: soccer }), await run('soccer', ['--padel', padel, '--world', tower]),
  ], [`/world/padel${ID}/`, `/world/soccer${ID}/`, `/world/${ID}/`, `/world/padel${ID}/`, '/play']);
});

test('no token or session cookie in any log line', () => {
  const all = lines.join('\n');
  assert.ok(secrets.filter(Boolean).length >= 4, 'the tests saw tokens');
  for (const s of secrets.filter(Boolean)) assert.ok(!all.includes(s), 'a token or cookie reached the log');
});
