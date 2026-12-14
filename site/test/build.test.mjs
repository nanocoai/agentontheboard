// SPDX-License-Identifier: Apache-2.0
// The site builds with its switches off and on ("hosting": the section, its deploy buttons, the buttons that lead to
// it and the sections after it numbered one down; "browser": the office in a browser; "install_guide": opening the
// apps the first time, by each download that has a link; "worlds": the "Start a world" section and its pictures, and
// the sections after it numbered one down; "worlds_open": the section's button to worlds_hub, or "Opening soon" and
// no link to the hub), as committed (the page has no trace of what is not out yet, and the worlds say "Opening
// soon"), and as the launch preview. Each build runs in a copy of site/, with its own site.config.json.
//   node --test site/test/build.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const CONFIG = JSON.parse(readFileSync(join(SITE, 'site.config.json'), 'utf8'));

/** Builds a copy of the site with these config changes: { status, out (what the build printed), html, dir files, and
 * files: every path in the build, with / between folders }. */
function build(changes, args = []) {
  const dir = mkdtempSync(join(tmpdir(), 'office-site-'));
  try {
    cpSync(SITE, dir, { recursive: true, filter: (from) => from !== join(SITE, 'dist') && from !== join(SITE, 'dist-preview') });
    writeFileSync(join(dir, 'site.config.json'), JSON.stringify({ ...CONFIG, ...changes }, null, 2));
    const r = spawnSync(process.execPath, [join(dir, 'build.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
    const outDir = join(dir, args.includes('--launch-preview') ? 'dist-preview' : 'dist');
    const read = (f) => (existsSync(join(outDir, f)) ? readFileSync(join(outDir, f), 'utf8') : null);
    const html = r.status === 0 ? read('index.html') : '';
    const files = existsSync(outDir) ? readdirSync(outDir, { recursive: true }).map((f) => String(f).split(sep).join('/')).sort() : [];
    return { status: r.status, out: r.stdout + r.stderr, html, robots: read('robots.txt'), sitemap: read('sitemap.xml'), dist: existsSync(join(dir, 'dist')), files };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const eyebrows = (html) => [...html.matchAll(/<p class="eyebrow[^"]*"><span>(\d+)<\/span>([^<]+)<\/p>/g)].map((m) => `${m[1]} ${m[2]}`);
const hostButtons = (html) => [...html.matchAll(/href="([^"]*)"><svg class="i" aria-hidden="true"><use href="#i-server"\/><\/svg>Host your office/g)].map((m) => m[1]);
const section = (html, id) => new RegExp(`<section [^>]*id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] || '';
const doc = (p) => `${CONFIG.repo}/blob/${CONFIG.branch}/${p}`;
const OFF = { hosting: false, browser: false, install_guide: false, worlds: false, worlds_open: false };
const HUB = 'https://app.example.com';
const WORLDS = { ...OFF, worlds: true, worlds_open: true, worlds_hub: HUB };
const SOON = { ...OFF, worlds: true, worlds_open: false, worlds_hub: HUB };
const DL = { mac: 'https://example.com/agent-office-macos.dmg', windows: 'https://example.com/agent-office-windows-setup.exe', ios: '', android: '' };
// the install steps: the box before the clips, and its columns
const firstOpen = (html) => /<div class="first-open" id="first-open">[\s\S]*?<\/div>\s*(?=\s*<div class="duo">)/.exec(html)?.[0] || '';
const installCols = (html) => /<div class="first-open-cols">([\s\S]*?)<p class="first-open-foot">/.exec(html)?.[1] || '';
// a JPEG's [width, height], from its frame header
function jpegSize(b) {
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

test('the committed config: hosting, browser and listed off; the worlds on but not open yet, with the hub\'s address; the install guide on, with no download links yet', () => {
  assert.equal(CONFIG.hosting, false);
  assert.equal(CONFIG.browser, false);
  assert.equal(CONFIG.worlds, true);
  assert.equal(CONFIG.worlds_open, false);
  assert.equal(CONFIG.worlds_hub, 'https://app.agentontheboard.dev');
  assert.equal(CONFIG.install_guide, true);
  assert.equal(CONFIG.listed, false);
  assert.equal(CONFIG.railway_template, '');
  assert.deepEqual([CONFIG.downloads.mac, CONFIG.downloads.windows], ['', '']);
});

test('as committed: no install steps while the apps are "coming soon"', () => {
  const { status, out, html } = build({});
  assert.equal(status, 0, out);
  assert.match(out, /"install_guide" is on: the steps for opening an app the first time show once its download has a link \(empty: downloads\.mac, downloads\.windows\)/);
  for (const s of ['first-open', 'install-note', 'install-apps.md', 'How to install', 'Open Anyway', 'Run anyway'])
    assert.ok(!html.includes(s), `the page has ${s}`);
  assert.match(section(html, 'apps'), /<span class="tag">Mac: coming soon<\/span><span class="tag">Windows: coming soon<\/span><\/p>/);
});

test('off: no "Host your office" section, the browser "coming soon", no install guide, no "Start a world" section', () => {
  const { status, out, html, files } = build(OFF);
  assert.equal(status, 0, out);
  assert.match(out, /"hosting" is false/);
  assert.match(out, /"browser" is false/);
  assert.match(out, /"install_guide" is false/);
  assert.match(out, /"worlds" is false/);
  for (const s of ['id="worlds"', 'href="#worlds"', 'Start a world', 'Opening soon', 'media/worlds', 'i-soccer', 'athletes packs', 'ambientCG', 'and clubs'])
    assert.ok(!html.includes(s), `the page has ${s}`);
  assert.deepEqual(files.filter((f) => f.startsWith('media/worlds')), [], 'the section\'s own pictures stay out of the build');
  for (const s of ['id="host"', 'steps-title', 'class="cards steps"', 'step-', 'render.com/deploy', 'Deploy to Render', 'deploy/', 'host-deploy', 'host-setup', 'host-invite'])
    assert.ok(!html.includes(s), `the page has ${s}`);
  assert.deepEqual(hostButtons(html), ['#self-host', '#self-host']);
  assert.match(html, /<a class="chip" href="#self-host">.*?Server <small>Docker<\/small>/);
  assert.deepEqual(eyebrows(html), ['01 The office', '02 Coins and XP', '03 The board', '04 The shop', '05 Padel', '06 Office Server', '07 Apps', '08 Content packs', '09 Open source', '10 FAQ']);
  // the browser: a "coming soon" card and chip, no picture, no word of it in the FAQ
  assert.match(section(html, 'apps'), /<span class="tag">Browser: coming soon<\/span>/);
  assert.match(html, /<span class="chip is-soon">.*?Browser <small>soon<\/small><\/span>/);
  for (const s of ['browser-shot', 'media/browser', 'From your invite link', 'Desktop browsers too']) assert.ok(!html.includes(s), `the page has ${s}`);
  assert.ok(!html.includes('install-apps.md') && !html.includes('install-note') && !html.includes('first-open'), 'no install guide');
  assert.ok(!html.includes('Launch preview'), 'no preview bar');
  // the server section's code: the demo only (the hosting guide starts with the platforms and Compose, which are
  // in deploy/), and never a bare docker run
  const code = /<pre id="code-host">[\s\S]*?<\/pre>/.exec(html)?.[0] || '';
  assert.ok(code.includes('docker compose -f server/compose.yaml up --build'), 'the demo');
  for (const s of ['docker run', 'docker build', 'office.yaml']) assert.ok(!code.includes(s), `the code has ${s}`);
});

test('the board section: the two pictures, the four points and the agent\'s command', () => {
  const { status, out, html } = build(OFF);
  assert.equal(status, 0, out);
  const board = section(html, 'board');
  assert.ok(board, 'the section is on the page');
  assert.ok(html.indexOf('id="earn"') < html.indexOf('id="board"') && html.indexOf('id="board"') < html.indexOf('id="shop"'));
  for (const f of ['board-app.jpg', 'board-app.webp', 'board-app-960.webp', 'board-phone.jpg', 'board-phone.webp']) {
    assert.ok(board.includes(`media/${f}`), f);
    assert.ok(existsSync(join(SITE, 'src', 'media', f)), `site/src/media/${f}`);
  }
  for (const img of board.match(/<img [^>]+>/g)) assert.match(img, /alt="[^"]{40,}"/, 'each picture says what it shows');
  assert.equal(board.match(/<li><span class="pt-icon/g)?.length, 4);
  assert.match(board, /claude mcp add --transport http office-board \\\n  https:\/\/office\.example\.com\/mcp \\\n  --header "Authorization: Bearer aot_…"/);
  assert.ok(board.includes(`href="${doc('docs/board.md')}"`));
  assert.match(html, /<nav class="nav-links"[\s\S]*?<a href="#board">Board<\/a>/);
});

test('on: the section with three steps, the Render button and the guides, after the server section', () => {
  const { status, out, html } = build({ ...OFF, hosting: true });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /"hosting" is false/);
  assert.match(out, /not set in site\.config\.json.*railway_template/);
  const host = section(html, 'host');
  assert.ok(host, 'the section is on the page');
  assert.ok(html.indexOf('id="self-host"') < html.indexOf('id="host"') && html.indexOf('id="host"') < html.indexOf('id="apps"'));
  assert.equal(host.match(/<li class="card">/g)?.length, 3);
  for (const h of ['Deploy', 'Open the setup link', 'Set up and invite']) assert.ok(host.includes(`<h3>${h}</h3>`), h);
  assert.ok(host.includes(`href="https://render.com/deploy?repo=${CONFIG.repo}"`));
  assert.ok(!host.includes('Deploy on Railway'));
  for (const p of ['railway', 'fly', 'compose']) assert.ok(host.includes(`<a class="chip" href="${doc(`deploy/${p}/README.md`)}">`), p);
  assert.ok(!host.includes(doc('deploy/render/README.md')), 'Render has its button');
  assert.ok(host.includes(`href="${doc('docs/self-hosting.md')}"`) && host.includes(`href="${doc('deploy/README.md')}"`));
  // the server section's code: the demo, then the guide's order: the platforms first, then Compose with Caddy
  const code = /<pre id="code-host">[\s\S]*?<\/pre>/.exec(html)?.[0] || '';
  for (const s of ['docker compose -f server/compose.yaml up --build', 'Render, Railway or Fly.io', 'cd deploy/compose && cp .env.example .env', 'docker compose logs office'])
    assert.ok(code.includes(s), s);
  for (const s of ['docker run', 'docker build']) assert.ok(!code.includes(s), `the code has ${s}`);
  // a step's clip is there when its files are (site/src/media/host-*.mp4)
  for (const c of ['host-deploy', 'host-setup', 'host-invite'])
    assert.equal(host.includes(`media/${c}.mp4`), existsSync(join(SITE, 'src', 'media', `${c}.mp4`)), c);
  assert.match(host, /your team gets the app, and\s+the app opens your office\./);
  assert.deepEqual(hostButtons(html), ['#host', '#host']);
  assert.match(html, /<a class="chip" href="#host">.*?Server <small>Docker<\/small>/);
  assert.deepEqual(eyebrows(html).slice(5), ['06 Office Server', '07 Host your office', '08 Apps', '09 Content packs', '10 Open source', '11 FAQ']);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'every id once');
});

test('browser on: the card, the chip, the picture, and the words in the steps (an {{#if}} inside an {{#if}}) and the FAQ', () => {
  const { status, out, html } = build({ ...OFF, hosting: true, browser: true });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /"browser" is false/);
  const apps = section(html, 'apps');
  assert.match(apps, /<span class="tag tag-in">From your invite link<\/span>/);
  assert.ok(!apps.includes('Browser: coming soon'));
  assert.match(apps, /<figure class="browser-shot">[\s\S]*?media\/browser\.webp 1440w[\s\S]*?<img src="media\/browser\.jpg"[^>]* alt="[^"]{40,}"/);
  assert.match(html, /<a class="chip" href="#apps">.*?Browser <small>no install<\/small><\/a>/);
  assert.match(section(html, 'host'), /your\s+team opens the office in a browser, or gets the app and opens it there\./);
  assert.match(section(html, 'faq'), /Desktop browsers too/);
  assert.ok(!/\{\{|\}\}/.test(html), 'no template left');
});

test('install_guide on, with the downloads: how to open each app the first time, by the downloads, with the guide', () => {
  const { status, out, html } = build({ ...OFF, install_guide: true, downloads: DL });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /"install_guide"/);
  const box = firstOpen(html);
  assert.ok(box, 'the words are on the page, before the clips');
  for (const s of ['<h4>Mac</h4>', '<h4>Windows</h4>', 'Open Anyway', 'about an hour', 'Run anyway', 'Open in Agent Office',
    'On a Mac this matters', 'a zip for Windows']) assert.ok(box.includes(s), s);
  assert.equal((box.match(new RegExp(`href="${doc('docs/install-apps.md')}"`, 'g')) || []).length, 1, 'the guide, once');
  assert.equal((html.match(/href="#first-open"/g) || []).length, 2, 'under the hero\'s downloads and in the Mac and Windows card');
});

test('install_guide on, with one download: only that app\'s steps', () => {
  const mac = build({ ...OFF, install_guide: true, downloads: { ...DL, windows: '' } });
  assert.equal(mac.status, 0, mac.out);
  assert.match(mac.out, /\(empty: downloads\.windows\)/);
  const m = firstOpen(mac.html);
  assert.ok(m.includes('<h4>Mac</h4>') && m.includes('On a Mac this matters'), 'the Mac steps');
  for (const s of ['<h4>Windows</h4>', 'Run anyway', 'zip']) assert.ok(!m.includes(s), `the Mac-only box has ${s}`);
  const win = build({ ...OFF, install_guide: true, downloads: { ...DL, mac: '' } });
  assert.equal(win.status, 0, win.out);
  const w = firstOpen(win.html);
  assert.ok(w.includes('<h4>Windows</h4>') && w.includes('a zip for Windows'), 'the Windows steps');
  for (const s of ['<h4>Mac</h4>', 'Open Anyway', 'On a Mac']) assert.ok(!w.includes(s), `the Windows-only box has ${s}`);
});

test('the install steps follow docs/install-apps.md: the same buttons and places, in the same order', () => {
  const md = readFileSync(join(SITE, '..', 'docs', 'install-apps.md'), 'utf8');
  const part = /^## Words for the web site's download area\n([\s\S]*?)\n## /m.exec(md)?.[1] || '';
  const fromDoc = [...part.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]).filter((t) => t !== 'Mac' && t !== 'Windows');
  const { html } = build({ ...OFF, install_guide: true, downloads: DL });
  const fromSite = [...installCols(html).matchAll(/<strong>([^<]+)<\/strong>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  assert.ok(fromDoc.length >= 10, 'the doc has its words for the site');
  assert.deepEqual(fromSite, fromDoc);
});

// The "Start a world" section, the same with the worlds open or not but for its end: the three kinds of world with
// their pictures, what friends do, and how it starts. Returns the section.
function worldsSection(r) {
  const { status, out, html, files } = r;
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /"worlds" is false/);
  const worlds = section(html, 'worlds');
  assert.ok(worlds, 'the section is on the page');
  assert.ok(html.indexOf('id="play"') < html.indexOf('id="worlds"') && html.indexOf('id="worlds"') < html.indexOf('id="self-host"'));
  assert.deepEqual([...worlds.matchAll(/<li class="world-kind">[\s\S]*?<h3>([^<]+)<\/h3>/g)].map((m) => m[1]), ['A soccer club', 'A padel club', 'An office']);
  assert.deepEqual([...worlds.matchAll(/<li><span class="pt-icon[\s\S]*?<h3>([^<]+)<\/h3>/g)].map((m) => m[1]),
    ['Real minutes earn points', 'Matches on the pitch and the court', 'Bots fill in', 'A league every month']);
  assert.deepEqual([...worlds.matchAll(/<li><span class="world-step" aria-hidden="true">(\d)<\/span><p><b>([^<]+)<\/b>/g)].map((m) => `${m[1]} ${m[2]}`),
    ['1 Sign in', '2 Make a world.', '3 Send the link', '4 Open the app']);
  // only what the hosted worlds have: the hub signs people in with Google, not by email; a hosted office has no GitHub,
  // so no merge or review earns points there; and the League ranks clubs (an office counts no active minutes)
  assert.match(worlds, /<b>Sign in<\/b> with your Google\s+account\./);
  assert.doesNotMatch(worlds, /\be-?mail\b|\bmerges?\b|\breviews?\b|ranks worlds/i);
  assert.match(worlds, /The League ranks clubs /);
  // each kind's picture says what it shows, waits until it is near the screen, and is in the source and in the build
  // (a picture in media/worlds/ is in the build only with the switch on)
  const imgs = worlds.match(/<img [^>]+>/g);
  assert.equal(imgs.length, 3);
  assert.equal(worlds.match(/<div class="world-pic"><picture>/g)?.length, 3);
  for (const img of imgs) {
    assert.match(img, /alt="[^"]{40,}"/, 'each picture says what it shows');
    assert.match(img, /loading="lazy"/);
    const [, src, w, h] = /src="media\/([^"]+\.jpg)" width="(\d+)" height="(\d+)"/.exec(img);
    assert.deepEqual(jpegSize(readFileSync(join(SITE, 'src', 'media', src))), [Number(w), Number(h)], `${src}: its size in WORLD_PICTURES`);
  }
  const media = [...new Set([...worlds.matchAll(/media\/([\w./-]+\.(?:jpg|webp))/g)].map((m) => m[1]))];
  for (const f of media) {
    assert.ok(existsSync(join(SITE, 'src', 'media', f)), `site/src/media/${f}`);
    assert.ok(files.includes(`media/${f}`), `the build has media/${f}`);
  }
  assert.deepEqual(eyebrows(html), ['01 The office', '02 Coins and XP', '03 The board', '04 The shop', '05 Padel', '06 Worlds', '07 Office Server', '08 Apps', '09 Content packs', '10 Open source', '11 FAQ']);
  assert.match(html, /<a href="#play">Padel<\/a><a href="#worlds">Worlds<\/a><a href="#apps">Apps<\/a>/);
  assert.match(html, /from the default pack,\s+and the soccer club, the padel club and their players from the soccer, padel and athletes packs, by\s+Agent Office contributors/);
  assert.match(html, /with CC0\s+textures from Poly Haven and ambientCG\. The pictures show made-up offices and clubs:/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'every id once');
  for (const id of [...worlds.matchAll(/<use href="#(i-[\w-]+)"/g)].map((m) => m[1])) assert.ok(html.includes(`<symbol id="${id}"`), `the icon ${id}`);
  assert.ok(!/\{\{|\}\}/.test(html), 'no template left');
  return worlds;
}
// a link whose words end with "Start a world": the section's button
const startButtons = (html) => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*Start a world<\/a>/g)].map((m) => m[1]);
const OPEN_END = /<a class="btn btn-primary btn-lg" href="[^"]*">(?:(?!<\/a>)[\s\S])*Start a world<\/a>/;
const SOON_END = /<p class="world-soon">[\s\S]*?<\/p>/;

test('as committed: the "Start a world" section is on and says "Opening soon", with no link to the hub', () => {
  const r = build({});
  const worlds = worldsSection(r);
  assert.match(r.out, /"worlds_open" is false: the "Start a world" section says "Opening soon" and links no hub/);
  assert.deepEqual(startButtons(r.html), [], 'no "Start a world" button');
  assert.ok(!r.html.includes(CONFIG.worlds_hub), 'the hub\'s address is nowhere in the page');
  assert.ok(!worlds.includes('<a '), 'no link in the section');
  assert.equal(worlds.match(/Opening soon/g)?.length, 1);
  assert.match(worlds, /<p class="world-soon"><span class="tag tag-soon">[\s\S]*?Opening soon<\/span>\s*<span>[^<]+<\/span><\/p>/);
  // until then the hub lets a new person in with an invite link only, and the page says so
  assert.match(worlds, /Until then, you need an invite link\./);
});

test('worlds on and open: the same section, and its "Start a world" button leads to worlds_hub', () => {
  const open = build(WORLDS);
  const worlds = worldsSection(open);
  assert.doesNotMatch(open.out, /"worlds_open"/);
  // the one "Start a world" button leads to the config's hub address, and nothing says "Opening soon"
  assert.deepEqual(startButtons(open.html), [HUB]);
  assert.equal(worlds.match(/<a /g)?.length, 1, 'the button is the section\'s one link');
  assert.ok(!open.html.includes('Opening soon'));
  assert.doesNotMatch(worlds, /need an invite/, 'open to everyone: no invite needed');
  // not open yet: the same section, with "Opening soon" at its end instead of the button
  const soon = build(SOON);
  const waiting = worldsSection(soon);
  assert.ok(!soon.html.includes(HUB), 'no link to the hub');
  assert.equal(waiting.replace(SOON_END, '(end)'), worlds.replace(OPEN_END, '(end)'));
  assert.equal(soon.html.replace(SOON_END, '(end)'), open.html.replace(OPEN_END, '(end)'), 'the rest of the page is the same');
});

test('worlds and hosting on: both sections, and the numbers follow the page', () => {
  const { status, out, html } = build({ ...WORLDS, hosting: true });
  assert.equal(status, 0, out);
  assert.deepEqual(eyebrows(html).slice(4), ['05 Padel', '06 Worlds', '07 Office Server', '08 Host your office', '09 Apps', '10 Content packs', '11 Open source', '12 FAQ']);
});

test('worlds off: the page and its files are the same with or without a worlds_hub and worlds_open', () => {
  const plain = build(OFF);
  for (const changes of [{ worlds_hub: HUB }, { worlds_hub: HUB, worlds_open: true }]) {
    const other = build({ ...OFF, ...changes });
    assert.equal(other.status, 0, other.out);
    assert.equal(other.html, plain.html);
    assert.deepEqual(other.files, plain.files);
  }
  assert.match(build({ ...OFF, worlds_open: true }).out, /"worlds_open" is true, but "worlds" is false/);
});

test('the worlds open with no worlds_hub, or one that is not https, stops the build; not open yet, it needs none', () => {
  const none = build({ worlds: true, worlds_open: true, worlds_hub: '' });
  assert.notEqual(none.status, 0);
  assert.match(none.out, /"worlds" and "worlds_open" are true, but worlds_hub is empty/);
  const http = build({ worlds: true, worlds_hub: 'http://app.example.com' });
  assert.notEqual(http.status, 0);
  assert.match(http.out, /worlds_hub must be an https:\/\/ URL or empty/);
  const soon = build({ worlds: true, worlds_open: false, worlds_hub: '' });
  worldsSection(soon);
  assert.match(section(soon.html, 'worlds'), /Opening soon/);
});

test('on, with a Railway template: its button, and no Railway guide chip', () => {
  const { status, out, html } = build({ hosting: true, railway_template: 'https://railway.com/deploy/agent-office' });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /railway_template/);
  assert.ok(html.includes('<a class="btn btn-ghost btn-sm" href="https://railway.com/deploy/agent-office">'));
  assert.ok(!html.includes('deploy/railway/README.md'));
});

test('a railway_template that is not an https address stops the build', () => {
  const { status, out } = build({ hosting: true, railway_template: 'http://railway.com/deploy/x' });
  assert.notEqual(status, 0);
  assert.match(out, /railway_template must be an https:\/\/ URL or empty/);
});

test('the videos: each still is a picture under its video (lazy below the hero), never a poster the page loads at once', () => {
  const { status, out, html } = build(OFF);
  assert.equal(status, 0, out);
  assert.ok(!/<video[^>]* poster=/.test(html), 'no video has a poster attribute');
  // controls with no frame draw a grey box over the still: site.js adds them, with the still as poster, when needed
  assert.ok(!/<video[^>]* controls/.test(html), 'no video has controls in the HTML');
  const js = readFileSync(join(SITE, 'src', 'site.js'), 'utf8');
  assert.match(js, /setAttribute\('controls', ''\)[\s\S]*?v\.poster = img\.currentSrc/);
  // a video that plays by itself has a pause button; less motion asked for later stops them all
  assert.match(js, /className = 'vid-toggle'/);
  assert.match(js, /'Play the video' : 'Pause the video'/);
  assert.match(js, /calm\.addEventListener\('change', still\)/);
  const videos = [...html.matchAll(/<div class="media">(<picture class="still">[\s\S]*?<\/picture>)<video [^>]*>/g)];
  assert.equal(videos.length, html.match(/<video /g)?.length, 'each video has its still');
  for (const [, still] of videos.slice(1)) assert.match(still, /<img [^>]*loading="lazy"/);
  assert.doesNotMatch(videos[0][1], /loading="lazy"/, 'the hero\'s still loads at once');
  assert.match(videos[0][1], /srcset="media\/hero-poster-960\.webp 960w, media\/hero-poster\.webp 1600w"/);
});

test('the launch preview: everything on in site/dist-preview, with stand-in downloads and a bar that says so', () => {
  const { status, out, html, robots, sitemap, dist } = build({}, ['--launch-preview']);
  assert.equal(status, 0, out);
  assert.match(out, /the launch preview: listed, hosting, browser, install_guide, worlds and worlds_open on; stand-in download links: Mac, Windows \(not for publishing\)/);
  assert.equal(dist, false, 'site/dist is left alone');
  assert.match(html, /<div role="note"[^>]*>Launch preview, not the page that is out:[^<]*, the "Start a world" section and its button are on, and the Mac and Windows download links are stand-ins\.<\/div>/);
  // the worlds open, and the button leads to the config's own hub address
  assert.deepEqual(startButtons(html), [CONFIG.worlds_hub]);
  assert.ok(!html.includes('Opening soon'));
  assert.ok(html.includes('id="host"') && html.includes('browser-shot') && html.includes('install-apps.md'));
  assert.ok(html.includes('href="https://example.com/placeholder/agent-office-mac"'));
  // the nav's "Download" names no platform: it leads to the Apps section, never to the Mac file
  assert.match(html, /<a class="btn btn-primary btn-sm" href="#apps">.*?Download<\/a>/);
  assert.match(html, /<span class="tag">iPhone: coming soon<\/span>/);
  assert.ok(!html.includes('name="robots"'), 'listed');
  assert.match(robots, /Allow: \//);
  assert.ok(sitemap);
});

test('the launch preview of a config with no hub address: a stand-in one, and the bar says so', () => {
  const { status, out, html } = build({ worlds_hub: '' }, ['--launch-preview']);
  assert.equal(status, 0, out);
  assert.match(out, /stand-in download links: Mac, Windows; a stand-in worlds_hub/);
  assert.match(html, /, and the Mac and Windows download links and the hub's address are stand-ins\.<\/div>/);
  assert.deepEqual(startButtons(html), ['https://example.com/placeholder/worlds']);
});
