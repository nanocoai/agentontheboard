// SPDX-License-Identifier: Apache-2.0
// The site builds with its switches off and on ("hosting": the three steps to an office of one's own, with the deploy
// buttons; "install_guide": opening the apps the first time, by each download that has a link; "worlds": the clubs and
// their pictures; "worlds_open": the buttons to worlds_hub, or "By invitation for now" and no link to the hub), as
// committed (the page has no trace of what is not out yet), and as the launch preview. Each build runs in a copy of
// site/, with its own site.config.json, and without "Walk in" (--no-tower), which has a test of its own.
//   node --test site/test/build.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const REPO = dirname(SITE);
const CONFIG = JSON.parse(readFileSync(join(SITE, 'site.config.json'), 'utf8'));
const MEDIA = join(SITE, 'src', 'media');

/** Builds a copy of the site with these config changes: { status, out (what the build printed), html, dir files, and
 * files: every path in the build, with / between folders }. The big films are links in the copy: the build only reads
 * them, and its own dist is gone with the folder (look(dist) sees it before). */
function build(changes, args = [], { without, tower = false, look, film } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'office-site-'));
  try {
    cpSync(SITE, dir, { recursive: true, filter: (from) => from !== join(SITE, 'dist') && from !== join(SITE, 'dist-preview') && from !== join(SITE, 'film') && (!without || !from.endsWith(without)) });
    writeFileSync(join(dir, 'site.config.json'), JSON.stringify({ ...CONFIG, ...changes }, null, 2));
    if (film) { mkdirSync(join(dir, 'film')); for (const [name, bytes] of Object.entries(film)) writeFileSync(join(dir, 'film', name), bytes); }
    const r = spawnSync(process.execPath, [join(dir, 'build.mjs'), ...args, ...(tower ? [] : ['--no-tower'])], { cwd: dir, encoding: 'utf8', env: { ...process.env, OFFICE_WEB: join(REPO, 'web') } });
    const outDir = join(dir, args.includes('--launch-preview') ? 'dist-preview' : 'dist');
    const read = (f) => (existsSync(join(outDir, f)) ? readFileSync(join(outDir, f), 'utf8') : null);
    const html = r.status === 0 ? read('index.html') : '';
    const files = existsSync(outDir) ? readdirSync(outDir, { recursive: true }).map((f) => String(f).split(sep).join('/')).sort() : [];
    if (look && r.status === 0) look(outDir);
    return { status: r.status, out: r.stdout + r.stderr, html, robots: read('robots.txt'), sitemap: read('sitemap.xml'), dist: existsSync(join(dir, 'dist')), files };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const headings = (html) => [...html.matchAll(/<h2 id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]);
const section = (html, id) => new RegExp(`<section [^>]*id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] || '';
const doc = (p) => `${CONFIG.repo}/blob/${CONFIG.branch}/${p}`;
const OFF = { hosting: false, install_guide: false, worlds: false, worlds_open: false };
const HUB = 'https://app.example.com';
const DL = { mac: 'https://example.com/agent-office-macos.dmg', windows: 'https://example.com/agent-office-windows-setup.exe', ios: '', android: '' };
const CLUBS = 'Off work, it is a club.';
const PARTS = ['Every robot in here is somebody.', 'Who waits for you stands at your desk.', 'One person or 1,500.', 'Work is the fuel.',
  'Then somebody presses the red button.', 'Every flight goes further.', 'Coins are earned, never bought.', 'Or take the tower.', CLUBS,
  'Agents get a desk, too.', 'Your office runs on your server.', 'Nothing to install.', 'Good questions.', 'The desks are ready.'];
// the install steps, and their columns
const firstOpen = (html) => /<div class="first-open" id="first-open">[\s\S]*?<p class="first-open-foot">[\s\S]*?<\/p>/.exec(html)?.[0] || '';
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

// What every state of the page has to be: its parts in order, no template left, every id once and every link on the
// page to a place there is, and each file it names in the build.
function sound(r, parts = PARTS) {
  const { status, out, html, files } = r;
  assert.equal(status, 0, out);
  assert.deepEqual(headings(html), parts);
  assert.ok(!/\{\{|\}\}/.test(html), 'no template left');
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'every id once');
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(ids.includes(id), `a place for #${id}`);
  for (const [, id] of html.matchAll(/<use href="#(i-[\w-]+)"/g)) assert.ok(html.includes(`<symbol id="${id}"`), `the icon ${id}`);
  for (const [, f] of html.matchAll(/(?:src|srcset|href)="(media\/[^" ]+)/g)) assert.ok(files.includes(f), `the build has ${f}`);
  for (const [, set] of html.matchAll(/srcset="([^"]+)"/g)) for (const f of set.split(',').map((x) => x.trim().split(' ')[0])) assert.ok(files.includes(f), `the build has ${f}`);
  // each picture that says something says what it shows, and is as big as its file
  for (const [img, src, w, h] of html.matchAll(/<img src="(media\/[^"]+\.jpg)"[^>]*? width="(\d+)" height="(\d+)"[^>]*>/g)) {
    assert.match(img, / alt="(?:[^"]{25,})?"/, `${src} says what it shows`);
    assert.deepEqual(jpegSize(readFileSync(join(SITE, 'src', src))), [Number(w), Number(h)], `${src}: its size`);
  }
  return html;
}

test('the committed config: hosting and listed off; the worlds on but not open yet, with the hub\'s address; the install guide on, with no download links yet', () => {
  assert.equal(CONFIG.hosting, false);
  assert.equal(CONFIG.worlds, true);
  assert.equal(CONFIG.worlds_open, false);
  assert.equal(CONFIG.worlds_hub, 'https://app.agentontheboard.dev');
  assert.equal(CONFIG.install_guide, true);
  assert.equal(CONFIG.listed, false);
  assert.equal(CONFIG.railway_template, '');
  assert.deepEqual([CONFIG.downloads.mac, CONFIG.downloads.windows], ['', '']);
});

test('as committed: the whole page, the clubs by invitation, nothing links the hub, no install steps, and no search engine', () => {
  const r = build({});
  const html = sound(r);
  assert.match(r.out, /"worlds_open" is false: the clubs are "By invitation for now", and nothing links the hub/);
  assert.ok(!html.includes(CONFIG.worlds_hub), 'the hub\'s address is nowhere in the page');
  for (const s of ['Open your office', 'Start a club', 'Launch preview']) assert.ok(!html.includes(s), `the page has ${s}`);
  // until then the hub lets a new person in with an invite link only, and the page says so
  assert.match(section(html, 'worlds'), /By invitation for now<\/b> <span>Got a link from a friend\? Open it in your browser, sign in with Google and tap <strong>Join<\/strong>\./);
  assert.match(r.out, /"install_guide" is on: the steps for opening an app the first time show once its download has a link \(empty: downloads\.mac, downloads\.windows\)/);
  for (const s of ['first-open', 'install-apps.md', 'How to install', 'Open Anyway', 'Run anyway']) assert.ok(!html.includes(s), `the page has ${s}`);
  const apps = section(html, 'apps');
  for (const p of ['Mac', 'Windows', 'iPhone', 'Android']) assert.ok(apps.includes(`<span class="tag">${p}: coming soon</span>`), p);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(r.robots, /Disallow: \//);
  assert.equal(r.sitemap, null);
});

test('off: no clubs and no picture of them, no steps to host an office, and the test office in three lines', () => {
  const r = build(OFF);
  const html = sound(r, PARTS.filter((p) => p !== CLUBS));
  for (const s of ['"hosting" is false', '"install_guide" is false', '"worlds" is false']) assert.ok(r.out.includes(s), s);
  for (const s of ['id="worlds"', 'href="#worlds"', 'media/worlds', 'the clubs', 'By invitation', 'lubs</a>', 'href="padel/"', 'href="soccer/"', 'What does a club know']) assert.ok(!html.includes(s), `the page has ${s}`);
  assert.deepEqual(r.files.filter((f) => f.startsWith('media/worlds')), [], 'the clubs\' own pictures stay out of the build');
  for (const s of ['id="host"', 'class="steps"', 'render.com/deploy', 'deploy/README.md', 'setup?code=']) assert.ok(!html.includes(s), `the page has ${s}`);
  // the lines to copy: a small clone of the repository, its folder, and the office at /world; never a bare docker run
  const code = /<pre id="code-run">[\s\S]*?<\/pre>/.exec(html)?.[0] || '';
  assert.ok(code.includes(`git clone --depth 1 ${CONFIG.repo}\ncd ${CONFIG.repo.split('/').pop()}\ndocker compose -f server/compose.yaml up --build\n`), 'the lines');
  assert.ok(code.includes('http://localhost:8480/world'));
  assert.ok(!code.includes('docker run'));
  assert.equal(existsSync(join(REPO, 'server', 'compose.yaml')), true, 'the file they name');
});

test('the agents: the command that connects one, and the guide', () => {
  const agents = section(sound(build(OFF), PARTS.filter((p) => p !== CLUBS)), 'agents');
  assert.match(agents, /claude mcp add --transport http office-board \\\n  https:\/\/office\.example\.com\/mcp \\\n  --header "Authorization: Bearer aot_…"/);
  assert.ok(agents.includes(`href="${doc('docs/board.md')}"`));
});

test('the points on the page are the points of the rules', () => {
  const rules = readFileSync(join(REPO, 'server', 'rules', 'default.yaml'), 'utf8');
  const xp = (rule) => Number(new RegExp(`\\n  ${rule}:\\n(?:    .*\\n)*?    xp: (\\d+)`).exec(rules)?.[1]);
  const html = section(build(OFF).html, 'fuel');
  const shown = Object.fromEntries([...html.matchAll(/<li><b>\+(\d+)<\/b> ([^<]+)<\/li>/g)].map((m) => [m[2], Number(m[1])]));
  assert.deepEqual(shown, { 'merged work': xp('merge'), 'an approval': xp('review_approved'), 'a finished task': xp('task_done'), 'a written doc': xp('doc_posted'), 'an approved design': xp('design_approved'), 'a quick answer': xp('fast_answer') });
  assert.match(rules, /\n  grace_hours: 4\n/, '"more than four work hours"');
  assert.match(rules, /countdown_seconds: 12,/, '"twelve seconds of siren"');
});

test('the postcards are the places of the game, in its order and its words', () => {
  const places = readFileSync(join(REPO, 'web', 'public', 'office', 'places.js'), 'utf8');
  const cards = [...section(build(OFF).html, 'places').matchAll(/<span>Flight (\d)<\/span><h3>([^<]+)<\/h3><p>([^<]+)<\/p>/g)];
  assert.deepEqual(cards.map((m) => Number(m[1])), [1, 2, 3, 4, 5, 6, 7, 8]);
  let at = 0;
  for (const [, , name, line] of cards) {
    const here = places.indexOf(name.replace('The Edge', 'The Edge'), at);
    assert.ok(here >= at && places.includes(line), `${name}: ${line}`);
    at = here;
  }
});

test('hosting on: the three steps, the Render button and the guides', () => {
  const r = build({ ...OFF, hosting: true });
  const html = sound(r, PARTS.filter((p) => p !== CLUBS));
  assert.doesNotMatch(r.out, /"hosting" is false/);
  assert.match(r.out, /not set in site\.config\.json.*railway_template/);
  const run = section(html, 'run');
  const steps = /<ol class="steps" id="host">[\s\S]*?<\/ol>/.exec(run)?.[0] || '';
  assert.deepEqual([...steps.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]), ['Deploy', 'Open the setup link', 'Bring your team in']);
  assert.ok(steps.includes(`href="https://render.com/deploy?repo=${CONFIG.repo}"`));
  assert.ok(!steps.includes('Deploy on Railway'));
  for (const p of ['railway', 'fly', 'compose']) {
    assert.ok(steps.includes(`<a class="chip" href="${doc(`deploy/${p}/README.md`)}">`), p);
    assert.ok(existsSync(join(REPO, 'deploy', p, 'README.md')), p);
  }
  assert.ok(!steps.includes(doc('deploy/render/README.md')), 'Render has its button');
  assert.ok(run.includes(`href="${doc('docs/self-hosting.md')}"`) && html.includes(`href="${doc('deploy/README.md')}"`));
});

test('hosting on, with a Railway template: its button, and no Railway guide chip', () => {
  const { status, out, html } = build({ hosting: true, railway_template: 'https://railway.com/deploy/agent-office' });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /railway_template/);
  assert.ok(html.includes('<a class="btn btn-line btn-sm" href="https://railway.com/deploy/agent-office">'));
  assert.ok(!html.includes('deploy/railway/README.md'));
});

test('a railway_template that is not an https address stops the build', () => {
  const { status, out } = build({ hosting: true, railway_template: 'http://railway.com/deploy/x' });
  assert.notEqual(status, 0);
  assert.match(out, /railway_template must be an https:\/\/ URL or empty/);
});

test('install_guide on, with the downloads: how to open each app the first time, by the downloads, with the guide', () => {
  const { status, out, html } = build({ ...OFF, install_guide: true, downloads: DL });
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /"install_guide"/);
  const box = firstOpen(html);
  assert.ok(box, 'the words are on the page');
  for (const s of ['<h4>Mac</h4>', '<h4>Windows</h4>', 'Open Anyway', 'about an hour', 'Run anyway', 'Open in Agent Office',
    'On a Mac this matters', 'a zip for Windows']) assert.ok(box.includes(s), s);
  assert.equal((box.match(new RegExp(`href="${doc('docs/install-apps.md')}"`, 'g')) || []).length, 1, 'the guide, once');
  assert.equal((html.match(/href="#first-open"/g) || []).length, 1, 'by the Mac and Windows downloads');
  assert.ok(section(html, 'apps').includes(`href="${DL.mac}"`) && section(html, 'apps').includes(`href="${DL.windows}"`));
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
  const md = readFileSync(join(REPO, 'docs', 'install-apps.md'), 'utf8');
  const part = /^## Words for the web site's download area\n([\s\S]*?)\n## /m.exec(md)?.[1] || '';
  const fromDoc = [...part.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]).filter((t) => t !== 'Mac' && t !== 'Windows');
  const { html } = build({ ...OFF, install_guide: true, downloads: DL });
  const fromSite = [...installCols(html).matchAll(/<strong>([^<]+)<\/strong>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  assert.ok(fromDoc.length >= 10, 'the doc has its words for the site');
  assert.deepEqual(fromSite, fromDoc);
});

test('the worlds open: the first button, the clubs\' button and the last one lead to worlds_hub', () => {
  const html = sound(build({ ...OFF, worlds: true, worlds_open: true, worlds_hub: HUB }));
  assert.equal((html.match(new RegExp(`<a class="btn" href="${HUB}">Open your office</a>`, 'g')) || []).length, 2, 'at the top and at the end');
  assert.match(section(html, 'worlds'), new RegExp(`<a class="btn" href="${HUB}">Start a club</a>`));
  assert.doesNotMatch(html, /[Ii]nvitation/, 'open to everyone: no invite needed');
  assert.match(html, /<a class="btn btn-line" href="#run">Run your own server<\/a>/, 'a server of one\'s own stays a way in');
});

test('worlds off: the page and its files are the same with or without a worlds_hub and worlds_open', () => {
  const plain = build(OFF);
  const other = build({ ...OFF, worlds_hub: HUB, worlds_open: true });
  assert.equal(other.status, 0, other.out);
  assert.equal(other.html, plain.html);
  assert.deepEqual(other.files, plain.files);
  assert.match(other.out, /"worlds_open" is true, but "worlds" is false/);
});

test('"Walk in" is the first button and the last one, and under the red button is the real one; with the worlds open it is the second; the Tower has a button of its own', () => {
  const html = build(OFF).html;
  const btn = (words, kind = 'btn') => new RegExp(`<a class="${kind}" href="house/">${words}<svg`, 'g');
  assert.equal((html.match(btn('Walk in')) || []).length, 2);
  assert.match(section(html, 'launch'), btn('Press the real one'));
  const first = /<div class="go">\s*<a class="btn" href="([^"]+)">/;
  assert.equal(first.exec(html)[1], 'house/');
  // with ?look=, or somebody who chose the house in the settings before would get the house here
  assert.match(section(html, 'tower'), /<a class="btn" href="tower\/\?look=tower">Walk into the tower<svg/);
  assert.equal(html.match(/href="tower\//g).length, 1);
  const open = build({ ...OFF, worlds: true, worlds_open: true, worlds_hub: HUB }).html;
  assert.equal(first.exec(open)[1], HUB);
  assert.match(open, btn('Walk in', 'btn btn-line'));
  assert.ok(section(html, 'faq').includes('No sign-in, and nothing you do there leaves your browser.'));
});

test('"Walk in": the house and the Tower, each a page with an office that lives in it, from one folder named after what is in it', () => {
  const web = (p) => join(REPO, 'web', p);
  const list = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).split(sep).join('/'));
  const seen = build({ worlds: false }, [], { tower: true, look(dist) {
    const [id, ...more] = readdirSync(join(dist, 'tower')).filter((n) => n !== 'index.html');
    assert.match(id, /^[0-9a-f]{10}$/);
    assert.deepEqual(more, []);
    const from = [...list(web('public')).filter((f) => f !== 'index.html').map((f) => [f, web(`public/${f}`)]), ...list(web('demo')).filter((f) => !f.endsWith('.mjs')).map((f) => [`demo/${f}`, web(`demo/${f}`)])];
    assert.deepEqual(list(join(dist, 'tower', id)).sort(), from.map(([f]) => f).sort(), 'the page\'s files and the office\'s, and nothing else');
    let raw = 0, packed = 0;
    for (const [f, file] of from) {
      const was = readFileSync(file), is = readFileSync(join(dist, 'tower', id, f));
      if (f.endsWith('.bin')) { raw += was.length; packed += is.length; assert.ok(brotliDecompressSync(is).equals(was), f); } else assert.ok(is.equals(was), f);
    }
    assert.ok(packed < raw * 0.45, `the light is stored small: ${packed} of ${raw} bytes`);
    assert.deepEqual(readdirSync(join(dist, 'house')), ['index.html'], 'both pages share the files');
    const pages = Object.fromEntries(['house', 'tower'].map((look) => [look, readFileSync(join(dist, look, 'index.html'), 'utf8')]));
    for (const [look, title, picture] of [['house', 'Walk in: The office', 'og-house.jpg'], ['tower', 'Walk in: The Tower', 'og-tower.jpg']]) {
      const html = pages[look];
      assert.ok(html.includes(`<html lang="en" data-look="${look}">`), `${look}/ says which look it is`);
      assert.ok(html.includes(`<title>${title}</title>`), look);
      assert.ok(html.includes(`src="/tower/${id}/demo/start.js"`) && html.includes(`"three": "/tower/${id}/vendor/three/build/three.webgpu.js"`), look);
      assert.match(html, /<meta name="robots" content="noindex">/);
      assert.ok(html.includes(`<link rel="canonical" href="${CONFIG.site_url}/${look}/">`) && html.includes(`content="${CONFIG.site_url}/media/${picture}"`), look);
      assert.ok(existsSync(join(REPO, 'site', 'src', 'media', picture)), `${picture}: the picture that a link to ${look}/ shows`);
    }
    // what Vercel is told: keep what lies in the folder, the packed files are Brotli, and an old page gets today's files
    const { headers, rewrites } = JSON.parse(readFileSync(join(dist, 'vercel.json'), 'utf8'));
    assert.deepEqual(headers.map((h) => [h.source, h.headers.map((x) => `${x.key}: ${x.value}`).join()]), [['/tower/:build([0-9a-f]{10})/(.*)', 'Cache-Control: public, max-age=31536000, immutable'], ['/tower/(.*)\\.bin', 'Content-Encoding: br']]);
    assert.deepEqual(rewrites, [{ source: '/tower/:build([0-9a-f]{10})/:path*', destination: `/tower/${id}/:path*` }]);
    // so a page that was open before finds every file it names, whichever of the two it is
    const old = new RegExp(`^${rewrites[0].source.replace(/:build(\([^)]*\))/, '$1').replace('/:path*', '/(.*)')}$`);
    for (const [look, html] of Object.entries(pages)) {
      const named = [...html.replaceAll(id, '0123456789').matchAll(/"(\/(?:house|tower)\/[^"]+\.\w+)"/g)].map((m) => m[1]);
      assert.ok(named.length >= 14, `${look} names ${named.length} files`);
      for (const f of named) { const m = old.exec(f); assert.ok(m, `${look}: ${f} is a file of a build`); assert.ok(existsSync(join(dist, 'tower', id, m[2])), `${look}: ${f}`); }
    }
    assert.ok(!existsSync(join(dist, 'clubs')) && !existsSync(join(dist, 'padel')) && !existsSync(join(dist, 'soccer')), 'no clubs while "worlds" is off');
  } });
  assert.equal(seen.status, 0, seen.out);
});

test('"Try it": the two clubs, each with a made-up club that lives in its page, in one folder named after what is in it', () => {
  const list = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).split(sep).join('/'));
  const seen = build({ listed: true }, [], { tower: true, look(dist) {
    const [id, ...more] = readdirSync(join(dist, 'clubs'));
    assert.match(id, /^[0-9a-f]{10}$/);
    assert.deepEqual(more, []);
    const files = list(join(dist, 'clubs', id));
    for (const f of ['padel/main.js', 'soccer/main.js', 'play/padel.js', 'play/soccer.js', 'demo/start.js', 'demo/house-padel.js', 'demo/house-soccer.js', 'demo/padel-selfie.webp', 'demo/soccer-selfie.webp', 'vendor/three/build/three.webgpu.js']) assert.ok(files.includes(f), f);
    assert.deepEqual(files.filter((f) => /\.(?:mjs|html|md|yaml|sh)$/.test(f)), [], 'only what a page loads');
    for (const [club, name] of [['padel', 'The Court on the Whale'], ['soccer', 'The Ring']]) {
      const html = readFileSync(join(dist, club, 'index.html'), 'utf8');
      assert.ok(html.includes(`"/clubs/${id}/demo/start-${club}.js"`), `${club}: its script`);
      assert.ok(html.includes(`<title>Try it: ${name}</title>`), `${club}: its name`);
      assert.ok(html.includes(`<link rel="canonical" href="${CONFIG.site_url}/${club}/">`) && html.includes(`content="${CONFIG.site_url}/media/worlds/og-${club}.jpg"`));
      assert.ok(!html.includes('noindex') && !html.includes(CONFIG.worlds_hub), club);
      for (const [, f] of html.matchAll(/"\/clubs\/[0-9a-f]{10}\/([^"]+\.\w+)"/g)) assert.ok(files.includes(f), `${club} names ${f}`);
    }
    for (const f of files.filter((n) => n.endsWith('.bin'))) assert.ok(brotliDecompressSync(readFileSync(join(dist, 'clubs', id, f))).length, f);
    const { headers, rewrites } = JSON.parse(readFileSync(join(dist, 'vercel.json'), 'utf8'));
    assert.deepEqual(headers.map((h) => h.source), ['/tower/:build([0-9a-f]{10})/(.*)', '/tower/(.*)\\.bin', '/clubs/:build([0-9a-f]{10})/(.*)', '/clubs/(.*)\\.bin']);
    assert.deepEqual(rewrites[1], { source: '/clubs/:build([0-9a-f]{10})/:path*', destination: `/clubs/${id}/:path*` });
  } });
  assert.equal(seen.status, 0, seen.out);
  for (const p of ['house', 'tower', 'padel', 'soccer']) assert.ok(seen.sitemap.includes(`<loc>${CONFIG.site_url}/${p}/</loc>`), p);
  const html = section(seen.html, 'worlds');
  for (const [club, words] of [['padel', 'Step onto the court'], ['soccer', 'Walk into the ring']]) assert.ok(html.includes(`<a class="btn" href="${club}/">${words}<svg`), club);
});

test('the worlds open with no worlds_hub, or one that is not https, stops the build; not open yet, it needs none', () => {
  const none = build({ worlds: true, worlds_open: true, worlds_hub: '' });
  assert.notEqual(none.status, 0);
  assert.match(none.out, /"worlds" and "worlds_open" are true, but worlds_hub is empty/);
  const http = build({ worlds: true, worlds_hub: 'http://app.example.com' });
  assert.notEqual(http.status, 0);
  assert.match(http.out, /worlds_hub must be an https:\/\/ URL or empty/);
  sound(build({ worlds: true, worlds_open: false, worlds_hub: '' }));
});

test('the light: day and evening by the clock, at the hours of the house, and the first picture of the light that is on', () => {
  const { html, files } = build(OFF);
  const js = readFileSync(join(SITE, 'src', 'site.js'), 'utf8');
  assert.match(html, /<html lang="en" data-hour="day">/, 'day without a script');
  // the page's own words for it, and the house's
  assert.match(html, /evening = h < 7 \|\| h >= 18/);
  assert.match(readFileSync(join(REPO, 'web', 'public', 'house', 'main.js'), 'utf8'), /n >= 7 && n < 18 \? 'day' : 'evening'/);
  // what the head asks for is what the page shows first, in both cuts
  const [, evening, day] = /'media\/films\/' \+ \(evening \? '(\w+)' : '(\w+)'\)/.exec(html);
  assert.ok(html.includes(`<div class="lights"><div class="by-day"><div class="film"><picture class="still"><source media="(max-width: 720px), (max-aspect-ratio: 1/1)" type="image/webp" srcset="media/films/${day}-tall.webp"`));
  for (const f of [day, evening]) for (const ext of ['', '-tall']) assert.ok(files.includes(`media/films/${f}${ext}.webp`));
  assert.ok(html.includes("matchMedia('(max-width: 720px), (max-aspect-ratio: 1/1)').matches ? '-tall' : ''"));
  // the page ends in the other light
  const last = /<section class="final"[\s\S]*?<\/section>/.exec(html)[0];
  assert.ok(last.indexOf(`media/films/${evening}.webm`) < last.indexOf('class="by-evening"') && last.indexOf(`media/films/${day}.webm`) > last.indexOf('class="by-evening"'));
  // the lamp is there with its script, and "Walk in" keeps the light it gives
  assert.match(html, /<button class="lamp" id="lamp" type="button" aria-pressed="false" aria-label="Evening light" hidden>/);
  assert.ok(js.includes("querySelectorAll('a[href^=\"house/\"]')") && js.includes('a.href = `house/?hour=${to}`'));
});

test('the tall house: the same tiles in both lights, and the lift has something to say about each floor', () => {
  const { html, files } = build(OFF), js = readFileSync(join(SITE, 'src', 'site.js'), 'utf8');
  const [day, evening] = ['day', 'evening'].map((hour) => [...html.matchAll(new RegExp(`media/house/${hour}-(\\d+)\\.webp 1120w`, 'g'))].map((m) => m[1]));
  assert.ok(day.length > 3);
  assert.deepEqual(day, evening);
  for (const hour of ['day', 'evening']) for (const i of day) for (const ext of ['', '-640']) assert.ok(files.includes(`media/house/${hour}-${i}${ext}.webp`), `${hour}-${i}${ext}`);
  const floors = Number(/id="lift"><b>(\d+)<\/b>/.exec(html)[1]), says = Function(`return ${/const SAYS = (\[[\s\S]*?\]);/.exec(js)[1]}`)();
  assert.equal(says.length, floors + 1, 'a word for each floor, and one for the roof');
  assert.ok(section(html, 'size').includes(`In the picture: ${floors} floors, with`));
});

test('the films: each has its still under it, both formats, an upright cut where it says so, and nothing the page loads before it is near', () => {
  const { html, files } = build({});
  assert.ok(!/<video[^>]* poster=/.test(html), 'no film has a poster attribute');
  // the browser's own controls would lie over the still: each film has one button of its own, and waits behind it with less motion,
  // or when the browser will not play it by itself
  assert.ok(!/<video[^>]* controls/.test(html), 'no film has controls in the HTML');
  const js = readFileSync(join(SITE, 'src', 'site.js'), 'utf8');
  assert.match(js, /if \(calm\.matches\) held\.add\(v\);/);
  assert.match(js, /e\.name === 'NotAllowedError'\) hold\(v\)/);
  // a film that plays by itself has a pause button; less motion asked for later stops them all
  assert.match(js, /className = 'vid-toggle'/);
  assert.match(js, /'Play the film' : 'Pause the film'/);
  assert.match(js, /calm\.addEventListener\('change', still\)/);
  const films = [...html.matchAll(/<div class="film"><picture class="still">([\s\S]*?)<\/picture>(<video [^>]*>)([\s\S]*?)<\/video><\/div>/g)];
  assert.equal(films.length, 13, 'eleven films; the house in both lights is at the top and at the end');
  assert.equal(films.length, html.match(/<video /g)?.length, 'each film has its still');
  const css = readFileSync(join(SITE, 'src', 'style.css'), 'utf8');
  films.forEach(([, still, video, sources], i) => {
    assert.match(still, /<img [^>]*loading="lazy"/);
    assert.equal(/<img [^>]*fetchpriority="high"/.test(still), i < 2 || i > 10, 'the house, in both lights');
    assert.match(video, / muted(?: loop)? playsinline preload="none" [^>]* aria-label="[^"]{60,}"/);
    const [, at, name] = /media\/(films|worlds)\/([\w-]+)\.webm/.exec(sources);
    assert.equal(at, ['whale', 'court', 'ring'].includes(name) ? 'worlds' : 'films', `${name}: the clubs' own films stay out with the clubs`);
    assert.ok(sources.includes(`type='video/webm; codecs="av01.`) && sources.includes(`<source src="media/${at}/${name}.mp4" type="video/mp4">`), name);
    // the upright cut: the still's window is the film's, and one that style.css has a rule for
    const window = / data-tall="([^"]+)"/.exec(video)?.[1];
    assert.equal(/<source media="([^"]+)"/.exec(still)?.[1], window, `${name}: one window for both`);
    if (window) {
      assert.ok(css.includes(`@media ${window} {`), window);
      for (const ext of ['webm', 'mp4', 'webp']) assert.ok(files.includes(`media/${at}/${name}-tall.${ext}`), `${name}-tall.${ext}`);
    }
  });
  // the launch plays when the red button is pressed; all others play by themselves, again and again
  const once = films.filter(([, , video]) => !video.includes(' loop'));
  assert.equal(once.length, 1);
  assert.ok(once[0][3].includes('launch.webm') && !once[0][2].includes('data-autoplay'));
  for (const [, , video] of films) assert.equal(video.includes(' loop'), video.includes(' data-autoplay'));
  assert.match(html, /<button class="press" id="press" type="button" hidden>/, 'the button is there with its script');
});

test('the film with sound is not in the repository: with it the page has a link that says how long it is, without it none', () => {
  // the beginning of an MP4 of 74.4 seconds: a clock with 1000 ticks a second
  const mp4 = Buffer.alloc(64), webm = Buffer.from('....V_AV1....'); mp4.write('mvhd', 8); mp4.writeUInt32BE(1000, 24); mp4.writeUInt32BE(74400, 28);
  const film = { 'whole.webm': webm, 'whole.mp4': mp4, 'whole-tall.webm': webm, 'whole-tall.mp4': mp4 };
  const { html, files } = build({ worlds: true }, [], { film });
  const [, more, words] = /<p class="watch"><a id="watch" href="film\/whole\.mp4" ([^>]*)>([\s\S]*?)<\/a><\/p>/.exec(html);
  assert.match(words, /Watch the film <span>1:14, with sound<\/span>/);
  assert.match(more, /data-webm="film\/whole\.webm" data-type='video\/webm; codecs="av01\.[^']+'/);
  assert.ok(readFileSync(join(SITE, 'src', 'style.css'), 'utf8').includes(`@media ${/data-tall="([^"]+)"/.exec(more)[1]} {`), 'a window of the style sheet');
  for (const f of [...Object.keys(film).map((n) => `film/${n}`), 'media/films/launch.webp', 'media/films/launch-tall.webp']) assert.ok(files.includes(f), f);
  const none = build({ worlds: true });
  assert.ok(!none.html.includes('id="watch"') && !none.html.includes('class="watch"') && !none.files.includes('film'));
  assert.match(none.out, /site\/film is empty/);
  assert.ok(!build(OFF, [], { film }).html.includes('id="watch"'), 'it stays out with the clubs');
  const half = build({ worlds: true }, [], { film: { 'whole.webm': webm, 'whole.mp4': mp4 } });
  assert.notEqual(half.status, 0);
  assert.match(half.out, /site\/film\/whole-tall\.webm is missing/);
});

test('a film that is missing stops the build', () => {
  const { status, out } = build({}, [], { without: 'fuel-tall.mp4' });
  assert.notEqual(status, 0);
  assert.match(out, /site\/src\/media\/films\/fuel-tall\.mp4 is missing/);
});

test('nothing in the media folder that no page uses, and no file that is too big', () => {
  const { html, files } = build({ ...CONFIG, worlds: true });
  const css = readFileSync(join(SITE, 'src', 'style.css'), 'utf8');
  const used = (f) => html.includes(f) || css.includes(f) || (/-tall\.(webm|mp4)$/.test(f) && html.includes(f.replace('-tall', ''))) || /^media\/(?:og|og-house|og-tower|worlds\/og-padel|worlds\/og-soccer)\.jpg$/.test(f);
  const media = files.filter((f) => f.startsWith('media/') && !statSync(join(SITE, 'src', f)).isDirectory());
  assert.deepEqual(media.filter((f) => !used(f)), []);
  for (const f of media) assert.ok(statSync(join(SITE, 'src', f)).size < 6e6, `${f} is under 6 MB`);
});

test('the launch preview: everything on in site/dist-preview, with stand-in downloads and a bar that says so', () => {
  const r = build({}, ['--launch-preview']);
  const html = sound(r);
  assert.match(r.out, /the launch preview: listed, hosting, install_guide, worlds and worlds_open on; stand-in download links: Mac, Windows \(not for publishing\)/);
  assert.equal(r.dist, false, 'site/dist is left alone');
  assert.match(html, /<div role="note"[^>]*>Launch preview, not the page that is out:[^<]*the buttons to the hub are on, and the Mac and Windows download links are stand-ins\.<\/div>/);
  // the worlds open, and the buttons lead to the config's own hub address
  assert.equal((html.match(new RegExp(`href="${CONFIG.worlds_hub}"`, 'g')) || []).length, 3);
  assert.ok(html.includes('id="host"') && html.includes('install-apps.md'));
  assert.ok(html.includes('href="https://example.com/placeholder/agent-office-mac"'));
  assert.match(html, /<span class="tag">iPhone: coming soon<\/span>/);
  assert.ok(!html.includes('name="robots"'), 'listed');
  assert.match(r.robots, /Allow: \//);
  assert.ok(r.sitemap);
});

test('the launch preview of a config with no hub address: a stand-in one, and the bar says so', () => {
  const { status, out, html } = build({ worlds_hub: '' }, ['--launch-preview']);
  assert.equal(status, 0, out);
  assert.match(out, /stand-in download links: Mac, Windows; a stand-in worlds_hub/);
  assert.match(html, /, and the Mac and Windows download links and the hub's address are stand-ins\.<\/div>/);
  assert.ok(html.includes('<a class="btn" href="https://example.com/placeholder/worlds">Open your office</a>'));
});
