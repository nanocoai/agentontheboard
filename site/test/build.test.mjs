// SPDX-License-Identifier: Apache-2.0
// The site as it is committed, and with its switches the other way: hosted offices not open yet or open ("worlds_open"), the deploy
// buttons ("hosting"), listed or not. What each page has to be, that it says nothing that is not true (the numbers are the ones of the
// office), and what comes with the pages: the house in letters for curl, llms.txt for AI agents, the rules for the host.
// Each build goes into a folder of its own. The demo and the clubs are in one build only, the last: that one takes a while.
//   node --test site/test/build.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { HALLS } from '../../web/public/house/halls.js';
import { plain } from '../letters.mjs';
import { officeNow } from '../office.mjs';
import { Shell } from '../src/shell.js';

const SITE = dirname(dirname(fileURLToPath(import.meta.url))), REPO = dirname(SITE);
const CONFIG = JSON.parse(readFileSync(join(SITE, 'site.config.json'), 'utf8')), HUB = CONFIG.worlds_hub;
const read = (...path) => readFileSync(join(REPO, ...path), 'utf8');
const WORK = mkdtempSync(join(tmpdir(), 'office-site-'));
after(() => rmSync(WORK, { recursive: true, force: true }));

/** Builds the site with these settings: { status, out (what the build printed), at (its folder), files, has(file), text(file) }. */
let n = 0;
function build(changes = {}, ...args) {
  const at = join(WORK, `b${++n}`), config = join(WORK, `c${n}.json`);
  writeFileSync(config, JSON.stringify({ ...CONFIG, ...changes }));
  const r = spawnSync(process.execPath, [join(SITE, 'build.mjs'), '--config', config, '--out', at, ...args], { cwd: REPO, encoding: 'utf8' });
  const files = existsSync(at) ? readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(at.length + 1).split(sep).join('/')).sort() : [];
  return { status: r.status, out: r.stdout + r.stderr, at, files, has: (f) => files.includes(f), text: (f) => readFileSync(join(at, f), 'utf8') };
}
const states = {}, state = (name, changes) => states[name] ??= build({ listed: false, hosting: false, worlds_open: false, ...changes }, '--no-tower');
const closed = () => state('closed', {}), open = () => state('open', { worlds_open: true });

const section = (html, id) => new RegExp(`<section [^>]*id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] ?? '';
const words = (html) => html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const doc = (path) => `${CONFIG.repo}/blob/${CONFIG.branch}/${path}`;
// the public repository has two more files at its top, as copies of these (the tool that makes it puts them there)
const TOP = { LICENSE: 'docs/LICENSE', 'render.yaml': 'deploy/render/render.yaml' }, there = (path) => existsSync(join(REPO, path)) || path in TOP && existsSync(join(REPO, TOP[path]));
const FILES = ['index.html', 'start/index.html', '404.html'];
const PARTS = ['No points for being online.', 'Everybody gets a container.', 'Your team ships. The house gets a floor.', 'Somebody keeps you waiting?',
  'Your AI agents work here, too.', 'How fast does your office ship?', 'Get your office.', 'Fair questions.', 'There is a free desk by the window.'];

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

// What every page has to be in every state: no template left, each id once, a place for every link and a file for every name, and a
// picture that says something says what it shows.
function sound(r, file) {
  assert.equal(r.status, 0, r.out);
  const html = r.text(file), base = `http://x/${file}`;
  const place = (address) => { const path = new URL(address, base).pathname.slice(1); return path === '' || path.endsWith('/') ? `${path}index.html` : path; };
  assert.ok(!/\{\{|\}\}/.test(html), 'no template left');
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `${file}: every id once`);
  const levels = [...html.matchAll(/<h([1-6])\b[^>]*>([^<]*)/g)].map((m) => [Number(m[1]), m[2]]);
  assert.deepEqual(levels.filter(([n], i) => i ? n > levels[i - 1][0] + 1 : n !== 1), [], `${file}: no heading skips a level`);
  for (const [, icon] of html.matchAll(/<use href="#(i-[\w-]+)"/g)) assert.ok(html.includes(`<symbol id="${icon}"`), `${file}: the icon ${icon}`);
  for (const [, address] of html.matchAll(/<(?:a|link|script|img|source)\b[^>]*? (?:href|src|srcset)="([^"]+)"/g)) {
    if (/^https:\/\//.test(address)) continue;
    const to = place(address), [, id] = address.split('#');
    if (/^(house|tower)\//.test(to)) continue; // the demo is not in this build
    assert.ok(r.has(to), `${file}: ${address}`);
    if (id) assert.ok(r.text(to).includes(` id="${id}"`), `${file}: a place for ${address}`);
  }
  for (const [img, src, w, h] of html.matchAll(/<img src="([^"]*media\/[^"]+\.jpg)"[^>]*? width="(\d+)" height="(\d+)"[^>]*>/g)) {
    assert.match(img, / alt="(?:[^"]{25,})?"/, `${src} says what it shows`);
    assert.deepEqual(jpegSize(readFileSync(join(r.at, place(src)))), [Number(w), Number(h)], `${src}: its size`);
  }
  return html;
}

test('the settings as committed: hosted offices are open, search engines may list it, and the deploy buttons are not there yet', () => {
  for (const [key, is] of Object.entries({ listed: true, worlds_open: true, hosting: false, clubs_by_address: true, curl: true, railway_template: '', server_image: '' })) assert.equal(CONFIG[key], is, key);
  assert.equal(HUB, 'https://app.agentontheboard.dev');
});

test('each page is sound, whether hosted offices are open or not, and the first one has its parts in this order', () => {
  for (const r of [closed(), open()]) {
    for (const f of FILES) sound(r, f);
    assert.deepEqual([...r.text('index.html').matchAll(/<h2 id="[^"]+">([^<]+)<\/h2>/g)].map((m) => m[1]), PARTS);
  }
});

// The office is a house that grows. What belongs to its other look, to the clubs or to a class is not on the page, in no state and no file
test('the page is about one thing', () => {
  const not = /[^.]{0,30}\b(?:rockets?|litres?|fuel|planets?|moons?|orbit|astronauts?|flights?|lift-?off|towers?|walk in|clubs?|padel|soccer|class(?:es|room)?|schools?|teachers?)\b[^.]{0,30}/gi;
  for (const r of [closed(), open()]) {
    for (const f of FILES) assert.deepEqual(words(r.text(f)).match(not) ?? [], [], f);
    for (const f of ['office.txt', 'llms.txt']) assert.deepEqual(r.text(f).match(not) ?? [], [], f);
    assert.deepEqual(r.files.filter((f) => /worlds|padel|soccer|class/.test(f)), []);
  }
});

test('what one can do has one name everywhere: "Get your office" and "Try the demo" are at the top and at the end of the page', () => {
  for (const r of [closed(), open()]) {
    const html = r.text('index.html'), go = [...html.matchAll(/<div class="go">([\s\S]*?)<\/div>/g)].map((m) => [...m[1].matchAll(/<a class="([^"]+)" href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(([, kind, to, say]) => [kind, to, say]));
    for (const [at, kind] of [[0, 'btn btn-line'], [-1, 'btn']]) assert.deepEqual(go.at(at), [[kind, 'start/', 'Get your office'], ['btn btn-line', 'house/', 'Try the demo']]);
    assert.match(html, /<a class="nav-go" href="start\/">Get your office<\/a>/);
    for (const f of FILES) for (const [, to, say] of r.text(f).matchAll(/<a [^>]*href="([^"]*house\/)"[^>]*>([^<]+)<\/a>/g)) assert.equal(say.trim(), 'Try the demo', `${f}: ${to}`);
  }
});

test('managed offices are not open yet: "Self-hosted" comes first, one sentence says that the other way opens soon, and nothing leads to the hub', () => {
  const r = closed();
  for (const f of ['index.html', 'start/index.html']) {
    const html = r.text(f), ways = [...html.matchAll(/<article class="way( is-first)?">\s*<h3>([^<]+)<\/h3>/g)].map((m) => [m[2], !!m[1]]);
    assert.deepEqual(ways, [['Self-hosted', true], ['Managed', false]], f);
    assert.match(html, /<strong>Managed offices open soon\.<\/strong>/);
    assert.ok(!html.includes('Create your office'), `${f}: a button that leads nowhere`);
  }
  for (const f of r.files.filter((f) => /\.(?:html|txt|js|json)$/.test(f))) assert.ok(!r.text(f).includes(HUB), `${f} names the hub`);
  assert.ok(!r.text('start/index.html').includes('id="hosted"') && !r.files.some((f) => f.includes('parts/ways')), 'nor the film that shows both ways');
  assert.match(r.out, /"worlds_open" is false/);
});

test('managed offices are open: "Managed" comes first, its button is there three times, and "Self-hosted" stays', () => {
  const r = open(), create = `href="${HUB}/start">Create your office</a>`;
  for (const f of ['index.html', 'start/index.html']) {
    const html = r.text(f), ways = [...html.matchAll(/<article class="way( is-first)?">\s*<h3>([^<]+)<\/h3>/g)].map((m) => [m[2], !!m[1]]);
    assert.deepEqual(ways, [['Managed', true], ['Self-hosted', false]], f);
    assert.ok(!html.includes('open soon') && !/have an invite link\?/.test(html), f);
    const film = html.indexOf('media/parts/ways.webm'); assert.ok(film > 0 && film < html.indexOf('<h3>Managed</h3>') && r.has('media/parts/ways-tall.mp4'), `${f}: the short film of both ways stands before them`);
  }
  assert.equal(['index.html', 'start/index.html'].reduce((sum, f) => sum + r.text(f).split(create).length - 1, 0), 3);
  assert.ok(words(r.text('index.html')).includes('Managed for public repos, or self-hosted.'), 'the first sentence says so, too');
  for (const f of FILES) assert.ok(!/\b(?:we|you) host\b/i.test(words(r.text(f))), `${f}: both ways have one name each`);
  // the same in letters (curl) and for AI agents
  for (const f of ['office.txt', 'llms.txt']) { const text = plain(r.text(f)); assert.ok(!/\b(?:we|you) host\b/i.test(text), `${f}: both ways have one name each`); assert.match(text, /managed/i); assert.match(text, /self-hosted/i); }
  // every step, in words: first the hosted way, then the other one
  const start = r.text('start/index.html');
  assert.ok(start.indexOf('id="hosted"') > 0 && start.indexOf('id="hosted"') < start.indexOf('id="self"'));
  const hosted = section(start, 'hosted'), steps = [...hosted.matchAll(/<li><h4>([^<]+)<\/h4>/g)].map((m) => m[1]);
  assert.deepEqual(steps, ['Sign in', 'Look up', 'Connect a public repo', 'Invite your team', 'Say who is who on GitHub', 'Bring your AI agents', 'Join the world table'], 'the first minute, then the list that waits in a new office');
  assert.ok(hosted.includes('agentontheboard.dev</code>') && hosted.includes(`a ${CONFIG.sign_in} account`) && hosted.includes(`href="${HUB}/new"`), 'where it will be, what one needs, and how to pick the address oneself');
});

test('a server of one\'s own: the three lines work in this repository, and each guide that the steps name is there', () => {
  for (const r of [closed(), open()]) {
    const self = section(r.text('start/index.html'), 'self');
    const three = `git clone --depth 1 ${CONFIG.repo}\ncd ${CONFIG.repo.split('/').pop()}\ndocker compose -f server/compose.yaml up --build`;
    for (const html of [self, r.text('index.html')]) assert.ok(html.includes(three), 'the three lines');
    assert.match(read('server', 'compose.yaml'), /8480/, 'the port that the page names');
    assert.ok(self.includes('http://localhost:8480/world'));
    for (const f of [...FILES, 'llms.txt']) for (const [, path] of r.text(f).matchAll(new RegExp(`${CONFIG.repo}/(?:blob|tree)/${CONFIG.branch}/([\\w./-]+)`, 'g'))) assert.ok(there(path), `${f}: ${path}`);
    for (const p of ['render', 'fly', 'railway', 'compose']) assert.ok(self.includes(doc(`deploy/${p}/README.md`)), p);
  }
  // the line in the log that the steps show is the server's own
  assert.match(read('docs', 'self-hosting.md'), /Open https:\/\/office\.example\.com\/setup\?code=BCDF-2345 to set up your office/);
});

test('once the server\'s image is public, one line with Docker takes the place of the three with git, everywhere', () => {
  const IMAGE = 'ghcr.io/acme/office-server', r = state('image', { server_image: IMAGE }), line = `docker run --rm -p 127.0.0.1:8480:8080 ${IMAGE} demo`, demo = read('server', 'docker', 'demo.sh');
  assert.ok(demo.includes(line.replace(IMAGE, '<image>')), 'the line of the image\'s own script'); assert.match(read('server', 'Dockerfile'), /docker\/demo\.sh \/usr\/local\/bin\/demo[\s\S]*EXPOSE 8080/);
  // (what stands under "For your team, on a server" is another thing: its own three lines)
  const all = section(sound(r, 'start/index.html'), 'self'), self = all.slice(0, all.indexOf('id="team"')), front = sound(r, 'index.html'), llms = r.text('llms.txt'), letters = plain(r.text('office.txt')).replace(/\\\n\s*/g, ''); assert.ok(self.length > 1000 && self.length < all.length);
  for (const [name, text] of Object.entries({ front, self, llms, letters })) { assert.ok(text.includes(line), name); assert.ok(!/git clone|compose\.yaml|git and Docker|[Tt]hree lines/.test(text), `${name} says one way only`); assert.ok(text.includes('http://localhost:8480/world'), name); }
  assert.ok(self.includes(`docker rmi ${IMAGE}`) && llms.includes(`docker rmi ${IMAGE}`), 'and how to take it away again');
  assert.ok(Math.max(...plain(r.text('office.txt')).split('\n').map((l) => l.length)) <= 80);
  for (const f of [...FILES, 'llms.txt', 'office.txt']) assert.ok(!/docker run|One line, with|Copy the line/.test(closed().text(f)), `${f}: not before`);
  for (const bad of ['office-server', 'https://ghcr.io/acme/office', 'ghcr.io/acme/office:latest', 'ghcr.io/acme/office; rm -rf /', 'ghcr.io/acme/']) assert.match(build({ server_image: bad }, '--no-tower').out, /server_image must be the name of an image/, bad);
});

test('the deploy buttons: Render\'s with "hosting", Railway\'s with a template, and a guide for every other place', () => {
  const r = build({ hosting: true }, '--no-tower'), self = section(sound(r, 'start/index.html'), 'self');
  assert.ok(self.includes(`href="https://render.com/deploy?repo=${CONFIG.repo}">Deploy to Render</a>`) && there('render.yaml'));
  assert.ok(!self.includes(doc('deploy/render/README.md')) && self.includes(doc('deploy/railway/README.md')));
  const both = build({ hosting: true, railway_template: 'https://railway.com/deploy/agent-office' }, '--no-tower').text('start/index.html');
  assert.ok(both.includes('href="https://railway.com/deploy/agent-office">Deploy on Railway</a>') && !both.includes(doc('deploy/railway/README.md')));
});

test('settings that cannot be stop the build, and a build never empties a folder that has something in it', () => {
  for (const [changes, says] of [[{ hosting: true, railway_template: 'http://railway.com/x' }, /railway_template must be an https:\/\/ URL or empty/], [{ worlds_open: true, worlds_hub: '' }, /worlds_hub is empty/],
    [{ repo: '' }, /repo is empty/], [{ worlds: true }, /"worlds" is not a setting of this page/]]) {
    const r = build(changes, '--no-tower');
    assert.notEqual(r.status, 0, JSON.stringify(changes));
    assert.match(r.out, says);
  }
  const full = spawnSync(process.execPath, [join(SITE, 'build.mjs'), '--no-tower', '--out', WORK], { encoding: 'utf8' });
  assert.notEqual(full.status, 0);
  assert.match(full.stderr, /this folder is not empty/);
});

test('the numbers are the numbers of the office', () => {
  const rules = read('server', 'rules', 'default.yaml'), xp = (rule) => Number(new RegExp(`\\n  ${rule}:\\n(?:    .*\\n)*?    xp: (\\d+)`).exec(rules)?.[1]);
  const html = closed().text('index.html'), shown = Object.fromEntries([...section(html, 'points').matchAll(/<b>\+(\d+)<\/b> <span>([^<]+)<\/span>/g)].map((m) => [m[2], Number(m[1])]));
  assert.deepEqual(shown, {
    'your pull request is merged': xp('merge'), 'you approve somebody else\'s': xp('review_approved'), 'you ask for changes': xp('changes_requested'), 'you answer within 15 minutes': xp('fast_answer'),
    'you finish a task': xp('task_done'), 'you write the doc that nobody wants to write': xp('doc_posted'), 'you ship the fix that a customer waits for': xp('fix_shipped'),
  });
  assert.match(rules, /\n  grace_hours: 4\n/, 'each hour after the fourth');
  assert.match(rules, /gift: 15\b/, 'what everybody gets who is there when a floor comes');
  assert.match(read('server', 'src', 'pings.ts'), /EVERY = 2 \* HOUR/, 'once in two hours');
  // the three rooms, with their sizes, prices and words, as the shop has them
  const homes = [...read('server', 'catalog', 'default.yaml').matchAll(/\{ id: (container|monolith|cloud), name: "([^"]+)", price: (\d+), level_min: \d+, wide: (\d+), deep: (\d+),.*about: "([^"]+)"/g)];
  assert.equal(homes.length, 3);
  const text = words(section(html, 'room'));
  for (const [, , name, price, wide, deep, about] of homes) assert.ok(text.includes(`${name} ${wide} x ${deep} m, ${Number(price).toLocaleString('en')} coins ${about.replace('’', "'")}`), name);
  // a new colleague can pay for the first one, and a fork costs what one does not own yet (web/public/home/plan.js, fork)
  const gift = Number(/\n  welcome: \{ coins: (\d+)/.exec(rules)[1]); assert.ok(text.includes(`You start with ${gift} coins`)); assert.ok(homes.some(([, id, , price]) => id === 'container' && Number(price) <= gift));
  // the floors that one can build
  for (const [, name, line] of section(html, 'floors').matchAll(/<h4>([^<]+)<\/h4><p>([^<]+)<\/p>/g)) assert.ok(Object.values(HALLS).some((h) => h.name === name && h.line === line), `${name}: ${line}`);
});

test('what the page says about reading and writing is what the app of the setup may do', () => {
  const may = /default_permissions: \{(.*)\},?\n/.exec(read('server', 'src', 'github-app.ts'))[1];
  assert.deepEqual([...may.matchAll(/(\w+): '(\w+)'/g)].map((m) => `${m[1]} ${m[2]}`).sort(), ['issues read', 'members read', 'metadata read', 'pull_requests read']);
  for (const state of [closed(), open()]) assert.ok(words(state.text('index.html')).includes('read-only, and it has no permission to read the contents of your repositories'));
});

test('it is said openly, wherever the page speaks of what the office knows: it also knows who has it open (spec/docs/privacy.md, 12 and 13)', () => {
  const r = closed(), said = /who has the office open/, last = /about when (you were|somebody was) last here/;
  for (const [text, from] of [[section(r.text('index.html'), 'questions'), 'the questions'], [section(r.text('start/index.html'), 'reads'), '/start/'], [r.text('llms.txt'), 'llms.txt']]) {
    const plain = text.replace(/\s+/g, ' '); assert.match(plain, said, from); assert.match(plain, last, from); assert.doesNotMatch(plain, /knows only/, from);
  }
});
test('the offices that run today send people to #apps: the question is there, and it opens by its address', () => {
  assert.match(closed().text('index.html'), /<details id="apps">\s*<summary>Is there an app\?<\/summary>/);
  assert.match(closed().text('site.js'), /location\.hash/);
});

test('the terminal gets the office of the demo, and the page says the same before a script runs', () => {
  const html = closed().text('index.html'), now = JSON.parse(/<script type="application\/json" id="office-now">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(now, officeNow());
  const [, name, sum] = /id="bar-name">([^<]+)<[\s\S]*?id="bar-sum">([^<]+)</.exec(html), [have, goal] = sum.split('/').map(Number);
  assert.equal(name, 'next floor'); assert.ok(have < goal);
  assert.ok(html.includes(`Your office is behind 'bigger' by ${goal - have} points.`));
});

test('the light: day and evening by the clock, at the hours of the house, and the first picture is the one that the page asks for in its head', () => {
  const r = closed(), html = r.text('index.html');
  assert.match(html, /<html lang="en" data-hour="day">/, 'day without a script');
  assert.match(html, /evening = h < 7 \|\| h >= 18/);
  assert.match(read('web', 'public', 'house', 'main.js'), />= 7 && \w+ < 18 \? 'day' : 'evening'/);
  const narrow = /matchMedia\('([^']+)'\)\.matches \? '-tall'/.exec(html)[1];
  for (const hour of ['day', 'evening']) assert.ok(html.includes(`<source media="${narrow}" type="image/webp" srcset="media/top/${hour}-tall.webp"`), hour);
});

test('the films: each has its still under it and both formats, and nothing of it loads before somebody comes near', () => {
  const r = closed(), html = r.text('index.html') + r.text('start/index.html'), css = r.text('style.css'), seen = [...html.matchAll(/<div class="film"><picture class="still">([\s\S]*?)<\/picture>(<video [^>]*>)([\s\S]*?)<\/video><\/div>/g)]; assert.ok(seen.length >= 4);
  for (const [, still, video, sources] of seen) {
    const name = /media\/parts\/([\w-]+)\.webm/.exec(sources)[1], tall = / data-tall="([^"]+)"/.exec(video)?.[1];
    assert.match(still, /<img [^>]*loading="lazy"/, name);
    assert.match(video, / muted loop playsinline preload="none" [^>]* aria-label="[^"]{40,}"/, name);
    assert.ok(sources.includes('type=\'video/webm; codecs="av01.') && sources.includes(`${name}.mp4" type="video/mp4"`), name);
    if (tall) { assert.ok(css.includes(`@media ${tall} {`), tall); for (const ext of ['webm', 'mp4', 'webp']) assert.ok(r.has(`media/parts/${name}-tall.${ext}`), `${name}-tall.${ext}`); }
  }
  assert.ok(!/<video[^>]* (?:controls|poster)/.test(html));
});

test('the office on a server of one\'s own: the lines to copy are those of its guide, and the film shows the way', () => {
  const html = closed().text('start/index.html'), lines = /<pre id="code-server"[^>]*><code>([\s\S]*?)<\/code>/.exec(html)[1].replaceAll('&amp;', '&').replaceAll('&gt;', '>').split('\n'), guide = read('deploy', 'compose', 'README.md').split('\n').map((l) => l.trim());
  assert.equal(lines.length, 3); const at = guide.indexOf(lines[0]); assert.ok(at > 0); assert.deepEqual(guide.slice(at, at + 3), lines); assert.match(read('deploy', 'compose', '.env.example'), /^OFFICE_DOMAIN=office\.example\.com$/m, 'the one setting that the second line writes');
  const team = html.slice(html.indexOf('id="team"')); assert.ok(team.includes('media/parts/selfhost.webm') && team.indexOf('selfhost.webm') < team.indexOf('code-server')); assert.ok(html.includes('data-copy="code-server"'));
});
test('the three floors to pick from are those that the terminal offers, each with its picture and its film', () => {
  const r = closed(), { choice } = new Shell(officeNow());
  assert.deepEqual([...section(r.text('index.html'), 'floors').matchAll(/media\/parts\/(\w+)\.jpg" alt="[^"]{40,}"[^>]*><\/picture><h4>/g)].map((m) => m[1]), choice);
  for (const hall of choice) for (const light of ['', '-evening']) assert.ok(r.has(`media/scenes/build-${hall}${light}.mp4`), `the film of "build ${hall}"${light}`);
});

test('nothing in the build that no page uses, and no file that is too big', () => {
  const r = closed(), all = r.files.filter((f) => /\.(?:html|css|js)$/.test(f)).map((f) => r.text(f)).join('\n');
  const used = (f) => all.includes(f) || /-tall\.(?:webm|mp4)$/.test(f) && all.includes(f.replace('-tall', '')) || f.startsWith('media/scenes/') || f === 'media/og.jpg';
  assert.deepEqual(r.files.filter((f) => f.startsWith('media/') && !used(f)), []);
  for (const f of r.files) assert.ok(statSync(join(r.at, f)).size < 6e6, `${f} is under 6 MB`);
});

test('one field for any public repository: on the first page and on the start page, and it works without a script', () => {
  for (const [f, at] of [['index.html', ''], ['start/index.html', '../']]) {
    const form = /<form class="repo"[\s\S]*?<\/form>/.exec(closed().text(f))[0];
    assert.ok(form.includes(`action="${at}repo/" method="get"`) && /<label for="repo">/.test(form) && /<input id="repo" name="repo"/.test(form), f);
  }
  assert.match(closed().text('office.txt'), /agentontheboard\.dev\/owner\/repo/); assert.match(closed().text('llms.txt'), /agentontheboard\.dev\/<owner>\/<repo>/);
});

test('curl gets the house in letters: plain ones, 80 columns, with the same three lines', () => {
  for (const r of [closed(), open()]) {
    const raw = r.text('office.txt'), text = plain(raw);
    assert.ok(!/[^\n\x20-\x7e]/.test(text), 'every terminal has these letters');
    assert.ok(Math.max(...text.split('\n').map((l) => l.length)) <= 80, 'and the room for them');
    for (const line of [`git clone --depth 1 ${CONFIG.repo}`, 'docker compose -f server/compose.yaml up --build', 'http://localhost:8480/world', CONFIG.site_url]) assert.ok(text.includes(line), line);
    assert.equal(raw.match(/\x1b\[(?!0m)[\d;]+m/g).length, raw.match(/\x1b\[0m/g).length, 'each colour ends');
  }
  assert.ok(open().text('office.txt').includes(`${HUB}/start`));
});

test('llms.txt: the tools it names are the office\'s, and it says when a person has to do something', () => {
  const tools = [...(read('server', 'src', 'board', 'mcp.ts') + read('server', 'src', 'looks', 'tools.ts')).matchAll(/name: '(\w+)', title:/g)].map((m) => m[1]).sort();
  for (const r of [closed(), open()]) {
    const text = r.text('llms.txt'), list = [...text.matchAll(/`(reply|[a-z]+_[a-z_]+)`/g)].map((m) => m[1]).filter((t) => t !== 'aot_');
    assert.deepEqual([...new Set(list)].sort(), tools);
    assert.match(text, /^# Agent Office\n\n> /);
    assert.equal(text.includes(`${HUB}/start`), r === open());
    assert.ok(text.includes('Do not open it yourself') && text.includes('Do not ask for anybody\'s password'));
  }
});

test('search engines and machines: nothing is listed until the switch is on, and then the pages say what they are', () => {
  const r = closed();
  assert.match(r.text('index.html'), /<meta name="robots" content="noindex">/);
  assert.match(r.text('robots.txt'), /Disallow: \//);
  assert.ok(!r.has('sitemap.xml'));
  const about = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(r.text('index.html'))[1]);
  assert.deepEqual([about.name, about.url, about.codeRepository, about.offers.price], ['Agent Office', `${CONFIG.site_url}/`, CONFIG.repo, '0']);
  const on = build({ listed: true }, '--no-tower');
  for (const f of ['index.html', 'start/index.html']) assert.ok(!on.text(f).includes('noindex'), f);
  assert.match(on.text('404.html'), /noindex/, 'what is not there is never listed');
  assert.match(on.text('404.html'), /<div id="lost-owner" hidden>\s*<form class="repo" data-repo action="\/repo\/"/, 'only the name of an owner in the address: the page asks for the repository, and it asks nothing at any other address');
  assert.match(on.text('robots.txt'), /llms\.txt[\s\S]*Allow: \/[\s\S]*sitemap\.xml/);
  assert.ok(on.text('sitemap.xml').includes(`<loc>${CONFIG.site_url}/start/</loc>`));
});

test('the launch preview: listed, open and with the deploy buttons, and a bar that says that it is not the page that is out', () => {
  const r = build({}, '--launch-preview', '--no-tower'), html = sound(r, 'index.html');
  assert.match(html, /<div role="note"[^>]*>Launch preview, not the page that is out/);
  assert.ok(!html.includes('noindex') && html.includes(`${HUB}/start`) && r.text('start/index.html').includes('Deploy to Render'));
  assert.match(r.out, /not for publishing/);
});

// ---- with the demo and the clubs: one build for all of it
const under = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).split(sep).join('/'));
let whole; const all = () => whole ??= build({ listed: true });

test('the demo: the house with an office that lives in it, from one folder named after what is in it', () => {
  const r = all(), web = (...p) => join(REPO, 'web', ...p);
  assert.equal(r.status, 0, r.out);
  const [id, ...more] = readdirSync(join(r.at, 'tower')).filter((name) => name !== 'index.html');
  assert.match(id, /^[0-9a-f]{10}$/);
  assert.deepEqual(more, []);
  const from = [...under(web('public')).filter((f) => f !== 'index.html').map((f) => [f, web('public', f)]), ...under(web('demo')).filter((f) => !f.endsWith('.mjs')).map((f) => [`demo/${f}`, web('demo', f)])];
  assert.deepEqual(under(join(r.at, 'tower', id)).sort(), from.map(([f]) => f).sort(), 'the page\'s files and the office\'s, and nothing else');
  let raw = 0, packed = 0;
  for (const [f, file] of from) {
    const was = readFileSync(file), is = readFileSync(join(r.at, 'tower', id, f));
    if (f.endsWith('.bin')) { raw += was.length; packed += is.length; assert.ok(brotliDecompressSync(is).equals(was), f); } else assert.ok(is.equals(was), f);
  }
  assert.ok(packed < raw * 0.45, `the light is stored small: ${packed} of ${raw} bytes`);
  const html = r.text('house/index.html'), picture = 'og-house.jpg';
  assert.ok(html.includes('<html lang="en" data-look="house">') && html.includes('<title>Demo: The office</title>'));
  assert.ok(html.includes(`<link rel="canonical" href="${CONFIG.site_url}/house/">`));
  assert.ok(html.includes(`src="/tower/${id}/demo/start.js"`) && html.includes('href="/start/"'), 'its script, and the way to a real office');
  assert.ok(html.includes(`content="${CONFIG.site_url}/media/${picture}"`) && r.has(`media/${picture}`), picture);
  const named = [...html.matchAll(/"\/tower\/[0-9a-f]{10}\/([^"]+\.\w+)"/g)].map((m) => m[1]);
  assert.ok(named.length >= 14, `it names ${named.length} files`);
  for (const f of named) assert.ok(r.has(`tower/${id}/${f}`), f);
  assert.equal(r.text('tower/index.html'), html, 'who still has the address of the Tower gets the house');
});

test('the clubs by their address: both are there for trying them out, nothing links them, and no search engine lists them', () => {
  const r = all();
  for (const club of ['padel', 'soccer']) {
    const html = r.text(`${club}/index.html`);
    assert.match(html, /<meta name="robots" content="noindex">/, club);
    for (const [, f] of html.matchAll(/"\/(clubs\/[0-9a-f]{10}\/[^"]+\.\w+)"/g)) assert.ok(r.has(f), `${club} names ${f}`);
  }
  assert.ok(!/padel|soccer/.test(r.text('index.html') + r.text('start/index.html') + r.text('sitemap.xml')));
});

test('the host: files that never change stay, an old page finds today\'s files, and only the tools of a terminal get the letters', () => {
  const r = all(), { routes, headers, rewrites } = JSON.parse(r.text('vercel.json'));
  const id = (at) => readdirSync(join(r.at, at)).find((name) => /^[0-9a-f]{10}$/.test(name));
  assert.deepEqual(rewrites.slice(0, 2), ['tower', 'clubs'].map((at) => ({ source: `/${at}/:build([0-9a-f]{10})/:path*`, destination: `/${at}/${id(at)}/:path*` })));
  // everything else with two names in it is a repository, but nothing that the site has itself
  const [one, more] = rewrites.slice(2), ours = /\(\?!\(\?:([^)]+)\)\/\)/.exec(one.source)[1].split('|'), name = /:owner\((.*)\)\/:repo\((.*)\)$/.exec(one.source), repo = new RegExp(`^/(${name[1]})/(${name[2]})$`);
  assert.equal(more.source, `${one.source}/:rest(.*)`, 'also an address with a slash at its end'); for (const r of [one, more]) assert.equal(r.destination, '/repo/index.html'); assert.equal(rewrites.length, 4);
  assert.deepEqual([...new Set(r.files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]))].filter((at) => !ours.includes(at)), [], 'each folder of the site is named there');
  for (const yes of ['/acme/rocket', '/a/b', '/Acme-1/rocket.js', '/house-of-code/house', '/acme/house']) assert.match(yes, repo); for (const not of ['/house/x', '/media/icon.png', '/start/x', '/tower/abc', '/repo/x', '/acme', '/-acme/x', '/ac.me/x']) assert.doesNotMatch(not, repo);
  assert.deepEqual(headers.map((h) => `${h.source} ${h.headers.map((x) => `${x.key}: ${x.value}`).join()}`), ['tower', 'clubs'].flatMap((at) => [`/${at}/:build([0-9a-f]{10})/(.*) Cache-Control: public, max-age=31536000, immutable`, `/${at}/(.*)\\.bin Content-Encoding: br`]));
  const [{ src, has: [{ type, key, value }], dest }, ...others] = routes;
  assert.deepEqual([src, type, key, dest, others], ['^/$', 'header', 'user-agent', '/office.txt', []]);
  assert.ok(r.has(dest.slice(1)));
  const is = (agent) => new RegExp(`^${value}$`).test(agent);
  for (const tool of ['curl/8.7.1', 'Wget/1.21.4', 'HTTPie/3.2.2', 'xh/0.22.2', 'Mozilla/5.0 (Windows NT 10.0; Microsoft Windows 10.0.19045; en-US) PowerShell/7.4.0']) assert.ok(is(tool), tool);
  for (const other of ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'Twitterbot/1.0', 'facebookexternalhit/1.1', '']) assert.ok(!is(other), other);
});
