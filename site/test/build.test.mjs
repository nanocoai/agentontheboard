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
import { runInNewContext } from 'node:vm';
import { brotliDecompressSync } from 'node:zlib';
import { BUILT } from '../../web/demo/builds.js';
import { TEAMS } from '../../web/demo/folk.js';
import { HALLS } from '../../web/public/house/halls.js';
import { plain } from '../letters.mjs';
import { officeNow } from '../office.mjs';
import { POINTS, Shell } from '../src/shell.js';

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
/** The links of a page: [class, address, what it says]. */
const links = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, how, say]) => [/ class="([^"]+)"/.exec(how)?.[1] ?? '', / href="([^"]+)"/.exec(how)?.[1] ?? '', words(say).trim()]);
/** What a button copies: the text of the element with this id, as a browser gives it (site.js: textContent, without the space around it). */
const copied = (html, id) => new RegExp(`<(\\w+)\\b[^>]* id="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html)?.[2].replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[c]).trim();
const doc = (path) => `${CONFIG.repo}/blob/${CONFIG.branch}/${path}`;
// the public repository has two more files at its top, as copies of these (the tool that makes it puts them there)
const TOP = { LICENSE: 'docs/LICENSE', 'render.yaml': 'deploy/render/render.yaml' }, there = (path) => existsSync(join(REPO, path)) || path in TOP && existsSync(join(REPO, TOP[path]));
const FILES = ['index.html', 'start/index.html', '404.html'], IMAGE = 'ghcr.io/acme/office-server';
/** The cards of the two ways, in their order: [which, not yet, its name, for which repositories]. */
const cards = (html) => [...html.matchAll(/<article class="way is-(managed|self)( is-soon)?">([\s\S]*?)<\/article>/g)].map(([, way, soon = '', card]) => [way, soon, /<h3>([^<]+)<\/h3>/.exec(card)[1], words(/<p class="tag">([\s\S]*?)<\/p>/.exec(card)[1]).trim()]);
const PARTS = { 'index.html': ['Your agents run the game. You say yes.', 'Set up your office', 'No points for being online.', 'Fair questions.', 'There is a free desk by the window.'],
  'start/index.html': ['Managed.', 'Self-hosted.', 'Your AI agents work here, too.', 'What it reads, and what it never sees.', 'What your team will ask.', 'Stuck?'] };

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
    if (/^(house|tower)\//.test(to) || CONFIG.examples.some((name) => address === `/${name}`)) continue; // the demo is not in this build, nor are the offices of other people's repositories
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

test('each page is sound, whether hosted offices are open or not, and both have their parts in this order', () => {
  for (const r of [closed(), open()]) {
    for (const f of FILES) sound(r, f);
    for (const [f, parts] of Object.entries(PARTS)) assert.deepEqual([...r.text(f).matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => words(m[1]).trim()), parts.filter((part) => part !== 'Managed.' || r === open()), f);
    assert.match(words(r.text('index.html')), / Your AI agents have desks now\. /);
  }
});

test('nothing in the HTML that a strict page would refuse: no style and no handler, and nothing comes from another address', () => {
  for (const r of [closed(), open(), state('image', { server_image: IMAGE })]) for (const f of FILES) {
    const html = r.text(f), loads = [...html.replace(/<link rel="canonical"[^>]*>/g, '').matchAll(/<(?:script|img|source|video|iframe|link)\b[^>]*? (?:src|srcset|href|poster|data)="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(html.match(/<style\b|<[a-z][^>]*\s(?:style|on[a-z]+)\s*=/gi) ?? [], [], f);
    assert.ok(loads.length >= 5 && !loads.some((address) => /^(?:[a-z]+:)?\/\/|^data:/i.test(address)), f);
  }
  for (const f of ['style.css', 'site.js']) assert.doesNotMatch(closed().text(f), /@import|url\(|fetch\(|import\(['"`]http|<style|\.style\b/, f);
});

// The office is a house that grows. What belongs to its other look, to the clubs or to a class is not on the page, in no state and no file
test('the page is about one thing', () => {
  const not = /[^.]{0,30}\b(?:rockets?|litres?|fuel|planets?|moons?|orbit|astronauts?|flights?|lift-?off|towers?|walk in|clubs?|padel|soccer|class(?:es|room)?|schools?|teachers?)\b[^.]{0,30}/gi;
  for (const r of [closed(), open()]) {
    for (const f of FILES) assert.deepEqual(words(r.text(f)).match(not) ?? [], [], f);
    for (const f of ['office.txt', 'llms.txt']) assert.deepEqual(r.text(f).match(not) ?? [], [], f);
    assert.deepEqual(r.files.filter((f) => /worlds|padel|soccer|class/.test(f)), []);
    for (const f of FILES) assert.doesNotMatch(words(r.text(f)), /\u2014|!!|! [A-Z][^.!?]{0,40}!/, `${f}: plain words`);
  }
});

test('what one can do has one name everywhere: the strong button is one\'s own repository, "Try the demo" stands beside it at the top and at the end, and "Setup" leads to the two ways', () => {
  for (const r of [closed(), open()]) {
    const html = r.text('index.html'), go = [...html.matchAll(/<div class="go">([\s\S]*?)<\/div>/g)];
    assert.deepEqual(go.map((m) => links(m[1])), [[['btn is-plain is-small', 'house/', 'Try the demo']], [['btn', '#repo', 'See your repo live'], ['btn is-plain', 'house/', 'Try the demo']]]);
    assert.match(words(section(html, 'setup')), /Only want to look\? That needs no setup: paste a public repo \./);
    assert.deepEqual(links(/<header[\s\S]*?<\/header>/.exec(html)[0]).slice(1), [['', '#setup', 'Setup'], ['source', CONFIG.repo, 'Open source on GitHub']]);
    assert.deepEqual([...html.matchAll(/<(?:a|button)\b[^>]*? class="btn"[^>]*>([\s\S]*?)<\/(?:a|button)>/g)].map((m) => words(m[1]).trim()), ['See it live', 'See your repo live'], 'and no other one is as strong');
    for (const f of FILES) for (const [, to, say] of links(r.text(f))) if (/(?:^|\/)house\/$/.test(to)) assert.equal(say, 'Try the demo', `${f}: ${to}`);
  }
});

test('managed offices are not open yet: "Self-hosted" comes first, one sentence says that the other way opens soon, and nothing leads to the hub', () => {
  const r = closed(), start = r.text('start/index.html');
  assert.deepEqual(cards(r.text('index.html')), [['self', '', 'Self-hosted', 'Private and public repositories'], ['managed', ' is-soon', 'Managed', 'Public repositories only']]);
  for (const f of ['index.html', 'start/index.html']) {
    assert.match(r.text(f), /<strong>Managed offices open soon\.<\/strong>/);
    assert.ok(!r.text(f).includes('Create your office'), `${f}: a button that leads nowhere`);
    assert.ok(!/href="[^"]*#(?:hosted|film)"/.test(r.text(f)), `${f}: an address of the way that is not there`);
  }
  for (const f of r.files.filter((f) => /\.(?:html|txt|js|json)$/.test(f))) assert.ok(!r.text(f).includes(HUB), `${f} names the hub`);
  assert.ok(!start.includes('id="hosted"') && !start.includes('class="switch"') && !start.includes('dataset.way'), 'there is one way, so there is nothing to choose');
  assert.ok(!r.files.some((f) => /parts\/(?:ways|hosted|naming|github|list)/.test(f)), 'nor the films and the pictures of the other one');
  assert.match(r.out, /"worlds_open" is false/);
});

test('managed offices are open: "Managed" comes first, its button is on both pages, and "Self-hosted" stays', () => {
  const r = open(), front = r.text('index.html'), start = r.text('start/index.html');
  assert.deepEqual(cards(front), [['managed', '', 'Managed', 'Public repositories only'], ['self', '', 'Self-hosted', 'Private and public repositories']]);
  for (const html of [front, start]) {
    assert.ok(!html.includes('open soon') && !/have an invite link\?/.test(html));
    assert.equal(links(html).filter(([, to, say]) => to === `${HUB}/start` && say === 'Create your office').length, 1);
    for (const [at, name] of [['world', 'World table'], ['privacy', 'Privacy'], ['terms', 'Terms']]) assert.ok(links(/<footer[\s\S]*<\/footer>/.exec(html)[0]).some(([, to, say]) => to === `${HUB}/${at}` && say === name), name);
  }
  assert.ok(links(section(front, 'points')).some(([, to, say]) => to === `${HUB}/world` && say === 'Compare offices'));
  // the short film of both ways stands before them, on the page with the steps. The first page only leads to it
  const film = start.indexOf('media/parts/ways.webm'); assert.ok(film > start.indexOf('id="film"') && film < start.indexOf('id="hosted"') && r.has('media/parts/ways-tall.mp4'));
  assert.ok(!front.includes('media/parts/ways') && links(front).some(([, to]) => to === 'start/#film'));
  for (const f of FILES) assert.ok(!/\b(?:we|you) host\b/i.test(words(r.text(f))), `${f}: both ways have one name each`);
  // the same in letters (curl) and for AI agents
  for (const f of ['office.txt', 'llms.txt']) { const text = plain(r.text(f)); assert.ok(!/\b(?:we|you) host\b/i.test(text), `${f}: both ways have one name each`); assert.match(text, /managed/i); assert.match(text, /self-hosted/i); }
  // every step, in words: first the hosted way, then the other one
  assert.ok(start.indexOf('id="hosted"') > 0 && start.indexOf('id="hosted"') < start.indexOf('id="self"'));
  const hosted = section(start, 'hosted'), steps = [...hosted.matchAll(/<li[^>]*><h4>([^<]+)<\/h4>/g)].map((m) => m[1]);
  assert.deepEqual(steps, ['Sign in', 'Look up', 'Connect a public repo', 'Invite your team', 'Say who is who on GitHub', 'Bring your AI agents', 'Join the World table'], 'the first minute, then the list that waits in a new office');
  assert.ok(hosted.includes('agentontheboard.dev</code>') && hosted.includes(`a ${CONFIG.sign_in} account`) && hosted.includes(`href="${HUB}/new"`), 'where it will be, what one needs, and how to pick the address oneself');
});

test('what the pages promise of a managed office is what its guide says', () => {
  const r = open(), guide = read('docs', 'hosted.md').replace(/\s+/g, ' '), card = words(/<article class="way is-managed[\s\S]*?<\/article>/.exec(r.text('index.html'))[0]);
  const said = { ' Public repositories only ': '| Made for | public repositories |', ' We run the office and keep it up to date. ': 'we run it, and we keep it up to date', ' Nothing to install. ': '| To install | nothing.',
    ' A repo admin connects it with one line in the terminal. ': '**Or one line in the terminal**', ' No app, no access to your code. ': 'no app to install, no token, and no access to your code', ' Invite your team with one link. ': 'Press **Copy the invite link**, and send it to your people', ' Free for ': '| Price | Free |' };
  for (const [here, there] of Object.entries(said)) { assert.ok(card.includes(here), here); assert.ok(guide.includes(there), there); }
  assert.ok(card.includes(` Sign in with ${CONFIG.sign_in}. `), 'the one way in'); assert.match(guide, /\| Who may do it \| an admin of the repository \|/);
  const most = /\| People \| up to (\d+) in an office\. AI agents do not count as people \|/.exec(guide)[1], all = FILES.flatMap((f) => [...words(r.text(f)).matchAll(/up to (\d+) people/g)].map((m) => m[1]));
  assert.ok(all.length >= 3 && all.every((n) => n === most), `${all}: ${most} people`);
});

test('/start/ shows one of the two ways: the one in the address, and every address that others have still leads to its place', () => {
  const r = open(), html = r.text('start/index.html'), script = /<script>\s*([\s\S]*?dataset\.way[\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(html.indexOf(script) < html.indexOf('<body>'), 'before anything is drawn');
  const shows = (hash) => { const document = { documentElement: { dataset: {} } }; runInNewContext(script, { document, location: { hash } }); return document.documentElement.dataset.way; };
  assert.deepEqual(['', '#hosted', '#self', '#team', '#reads', '#stuck', '#film'].map(shows), ['hosted', 'hosted', 'self', 'self', 'hosted', 'hosted', 'hosted']);
  assert.deepEqual(links(/<nav class="switch"[\s\S]*?<\/nav>/.exec(html)[0]).map(([, to, say]) => [to, say]), [['#hosted', 'Managed setup Public repos only'], ['#self', 'Self-hosted setup Private repos, too']]);
  for (const [way, other] of [['self', 'hosted'], ['hosted', 'self']]) assert.ok(r.text('style.css').includes(`[data-way="${way}"] #${other}`), `${way}: not ${other}`);
  for (const id of ['hosted', 'self', 'team', 'agents', 'reads', 'team-asks', 'stuck', 'film']) assert.ok(html.includes(` id="${id}"`), id);
  // whoever links the two pages in this repository: the guides, the server, the README
  for (const f of ['README.md', 'docs/self-hosting.md', 'docs/install-apps.md', 'server/README.md', 'server/Dockerfile']) for (const [, page = '', id] of read(f).matchAll(/agentontheboard\.dev\/(start\/)?#([\w-]+)/g)) for (const state of [open(), closed()]) assert.ok(state.text(`${page}index.html`).includes(` id="${id}"`), `${f}: ${page}#${id}`);
  // the two sets of three lines have a name each, and the card on the first page leads to the second one
  assert.deepEqual([...section(html, 'self').matchAll(/<h3 class="set">([^<]+)<span>([^<]+)<\/span>/g)].map((m) => [m[1].trim(), m[2]]), [['Try a sample team locally', 'about 5 minutes'], ['Set up a team server', 'about 15 minutes']]);
  for (const state of [open(), closed()]) assert.ok(links(state.text('index.html')).some(([, to, say]) => to === 'start/#team' && say === 'Set up a team server'));
});

test('a server of one\'s own: the three lines work in this repository, and each guide that the steps name is there', () => {
  for (const r of [closed(), open()]) {
    const self = section(r.text('start/index.html'), 'self');
    const three = `git clone --depth 1 ${CONFIG.repo}\ncd ${CONFIG.repo.split('/').pop()}\n./start.sh`;
    for (const f of ['index.html', 'start/index.html']) assert.equal(copied(r.text(f), 'code-run'), three, `${f}: the three lines, and nothing else`);
    assert.match(read('server', 'compose.yaml'), /8480/, 'the port that the page names'); assert.match(read('start.sh'), /OFFICE_PORT:-8480\}\/world/, 'and the page that the script opens');
    assert.ok(statSync(join(REPO, 'start.sh')).mode & 0o100, 'the script can be started');
    assert.ok(self.includes('http://localhost:8480/world'));
    for (const f of [...FILES, 'llms.txt']) for (const [, path] of r.text(f).matchAll(new RegExp(`${CONFIG.repo}/(?:blob|tree)/${CONFIG.branch}/([\\w./-]+)`, 'g'))) assert.ok(there(path), `${f}: ${path}`);
    for (const p of ['render', 'fly', 'railway', 'compose']) assert.ok(self.includes(doc(`deploy/${p}/README.md`)), p);
  }
  // the line in the log that the steps show is the server's own
  assert.match(read('docs', 'self-hosting.md'), /Open https:\/\/office\.example\.com\/setup\?code=BCDF-2345 to set up your office/);
});

test('once the server\'s image is public, one line with Docker takes the place of the three with git, everywhere', () => {
  const r = state('image', { server_image: IMAGE }), line = `docker run --rm -p 127.0.0.1:8480:8080 ${IMAGE} demo`, demo = read('server', 'docker', 'demo.sh');
  assert.ok(demo.includes(line.replace(IMAGE, '<image>')), 'the line of the image\'s own script'); assert.match(read('server', 'Dockerfile'), /docker\/demo\.sh \/usr\/local\/bin\/demo[\s\S]*EXPOSE 8080/);
  // (what stands under "Set up a team server" is another thing: its own three lines)
  const all = section(sound(r, 'start/index.html'), 'self'), self = all.slice(0, all.indexOf('id="team"')), front = sound(r, 'index.html'), llms = r.text('llms.txt'), letters = plain(r.text('office.txt')).replace(/\\\n\s*/g, ''); assert.ok(self.length > 1000 && self.length < all.length);
  for (const [name, text] of Object.entries({ front, self, llms, letters })) { assert.ok(text.includes(line), name); assert.ok(!/git clone|compose\.yaml|start\.sh|git and Docker|[Tt]hree lines|opens in the browser by itself/.test(text), `${name} says one way only`); assert.ok(text.includes('http://localhost:8480/world'), name); }
  for (const f of ['index.html', 'start/index.html']) assert.equal(copied(r.text(f), 'code-run'), line, `${f}: the line, and nothing else`);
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
    [{ repo: '' }, /repo is empty/], [{ examples: ['https://github.com/acme/rocket'] }, /examples: .* is not the name of a repository/], [{ worlds: true }, /"worlds" is not a setting of this page/]]) {
    const r = build(changes, '--no-tower');
    assert.notEqual(r.status, 0, JSON.stringify(changes));
    assert.match(r.out, says);
  }
  const full = spawnSync(process.execPath, [join(SITE, 'build.mjs'), '--no-tower', '--out', WORK], { encoding: 'utf8' });
  assert.notEqual(full.status, 0);
  assert.match(full.stderr, /this folder is not empty/);
});

test('the numbers are the numbers of the office', () => {
  const rules = read('server', 'rules', 'default.yaml'), xp = (rule) => `+${new RegExp(`\\n  ${rule}:\\n(?:    .*\\n)*?    xp: (\\d+)`).exec(rules)?.[1]}`;
  const rows = (html) => Object.fromEntries([...html.matchAll(/<li><span>([^<]+)<\/span> <b>([^<]+)<\/b><\/li>/g)].map((m) => [m[1], m[2]]));
  for (const r of [closed(), open()]) {
    assert.deepEqual(rows(section(r.text('index.html'), 'points')), { 'Your pull request is merged': xp('merge'), 'You approve somebody\'s pull request': xp('review_approved'), 'You answer a question within 15 minutes': xp('fast_answer') });
    assert.deepEqual(rows(section(r.text('start/index.html'), 'team-asks')), {
      'You ask for changes': xp('changes_requested'), 'You finish a task': xp('task_done'), 'You write the doc that nobody wants to write': xp('doc_posted'), 'You ship the fix that a customer waits for': xp('fix_shipped'),
      'Somebody waits for you: each work hour after the fourth, 6 at most': '-1', 'Lines of code, meetings, a green dot next to your name': '0' });
    for (const [f, id] of [['index.html', 'points'], ['start/index.html', 'team-asks']]) assert.ok(links(section(r.text(f), id)).some(([, to, say]) => to === doc('server/rules/default.yaml') && say === 'All scoring rules'), `${f}: where all of them are`);
  }
  assert.match(rules, /\nwaits:\n  clock: work_hours\n  grace_hours: 4\n  per_hour: 1\n  cap: 6\n/, 'each work hour after the fourth, and six at most');
  assert.match(read('docs', 'board.md'), /within 15 minutes, [^|]*\| \+2 XP/, 'how fast a fast answer is');
  // what stands in the other answers
  assert.match(read('server', 'src', 'pings.ts'), /EVERY = 2 \* HOUR/, 'a ping once in two hours');
  const shop = read('server', 'catalog', 'default.yaml'), asks = words(section(open().text('start/index.html'), 'team-asks'));
  assert.match(shop, /name: Rubber chicken, tab: smack, slot: smack, price: 20,/); assert.match(shop, /name: "Works on my machine", group: walls, price: 80,/);
  assert.ok(asks.includes('once in two hours, and never at night. After four work hours they may use their keyboard') && asks.includes('The rubber chicken costs them 20 coins') && asks.includes('for 80 coins'));
});

/** How long an .mp4 is: its `mvhd` says so (version 0: the units of a second, then how many of them). */
const seconds = (file) => { const b = readFileSync(file), at = b.indexOf('mvhd') + 4; assert.equal(b[at], 0, file); return b.readUInt32BE(at + 16) / b.readUInt32BE(at + 12); };
test('the demo office on the first screen: its bar, its points and its floors are the ones of the demo', () => {
  const s = new Shell(officeNow()), goal = s.goal, floors = TEAMS.length + BUILT.length + 1;   // (one floor for each team, those that they built, and the one that the crane brings)
  // the demo opens with three rewards missing (an approval, a fast answer, a merge): so the bar of the page is where it stands before the last one
  assert.equal(s.have + POINTS.review_approved + POINTS.fast_answer, goal - POINTS.merge);
  assert.equal(Number(/ fuel = (\d+) - lack\b/.exec(read('web', 'demo', 'office.js'))[1]), goal, 'what the next floor takes');
  for (const r of [closed(), open()]) {
    const office = /<figure class="office"[\s\S]*?<\/figure>/.exec(r.text('index.html'))[0], said = words(office), at = (name) => new RegExp(`<div class="moment" data-moment="${name}"( hidden)?>([\\s\\S]*?)</p></div>`).exec(office);
    assert.match(said, /^ Demo office /, 'it says what it is');
    assert.match(said, new RegExp(` Next floor ${goal - POINTS.merge}/${goal} `)); assert.ok(office.includes(`max="${goal}" value="${goal - POINTS.merge}"`));
    const buttons = [...office.matchAll(/<button type="button" data-moment="(\w+)" aria-pressed="(\w+)" data-say="([^"]+)" data-sum="([^"]+)" data-bar="(\d+)">([\s\S]*?)<\/button>/g)].map((m) => [...m.slice(1, 6), words(m[6]).trim()]);
    assert.deepEqual(buttons, [['nudge', 'true', 'Next floor', `${goal - POINTS.merge}/${goal}`, `${goal - POINTS.merge}`, 'Nudge'], ['merge', 'false', 'Ready to build', `${goal}/${goal}`, `${goal}`, `Merge +${POINTS.merge}`], ['build', 'false', 'Floor built', `${floors} floors`, `${goal}`, 'Build']]);
    const media = (name) => [...new Set([...at(name)[2].matchAll(/media\/front\/(\w+?)(?:-tall)?\.\w+"/g)].map((m) => m[1]))];
    assert.deepEqual(['nudge', 'merge', 'build'].map((name) => [Boolean(at(name)[1]), ...media(name)]), [[false, 'nudge', 'waits'], [true, 'merged', 'yes'], [true, 'crane', 'build']], 'a picture for less movement and a film each; without a script the first one stands there');
    // what the frame says comes with the film's own seconds, and before the film ends
    for (const name of ['nudge', 'merge', 'build']) {
      const [, ...s] = / data-at="([\d.]+)" data-from="([\d.]+)" data-to="([\d.]+)">/.exec(at(name)[2]).map(Number), file = `media/${/media\/(front\/\w+)\.mp4/.exec(at(name)[2])[1]}`;
      for (const cut of ['', '-tall']) { const long = seconds(join(r.at, `${file}${cut}.mp4`)); assert.ok(long > 4 && long < 9, `${file}${cut}: ${long} s, a short one`); assert.ok(s[0] <= s[1] && s[1] < s[2] && s[1] + 1 < long, `${name}: ${s} of ${long} s`); }
    }
    assert.ok(said.includes(`#42 merged! +${POINTS.merge} points`) && said.includes(`Lunch is on floor ${floors}.`));
  }
  // the crane brings the first floor that is made and does not stand there yet (tools/pictures.mjs): one where one eats
  assert.equal(Object.keys(HALLS).find((hall) => hall !== 'plain' && HALLS[hall].made && !officeNow().built.includes(hall)), 'canteen');
});

test('what the page says about reading and writing is what the app of the setup may do', () => {
  const may = /default_permissions: \{(.*)\},?\n/.exec(read('server', 'src', 'github-app.ts'))[1];
  assert.deepEqual([...may.matchAll(/(\w+): '(\w+)'/g)].map((m) => `${m[1]} ${m[2]}`).sort(), ['issues read', 'members read', 'metadata read', 'pull_requests read']);
  for (const state of [closed(), open()]) assert.ok(words(state.text('index.html')).includes('read-only, and it has no permission to read the contents of your repositories'));
  // and what GitHub tells a managed office (docs/hosted.md, "What comes in, and what stays")
  assert.match(words(open().text('index.html')), / Not your code\. To a managed office, GitHub sends a short message for each of these\. There is no app and no token, and the text of a pull request, a comment or a diff is never kept\. /);
  const guide = read('docs', 'hosted.md').replace(/\s+/g, ' '); for (const fact of ['There is no code and no diff in it.', "| the pull request's description |", '| what a review or a comment says |']) assert.ok(guide.includes(fact), fact);
});

test('it is said openly, wherever the page speaks of what the office knows: it also knows who has it open (spec/docs/privacy.md, 12 and 13)', () => {
  const r = closed(), said = /who has the office open/, last = /about when (you were|somebody was) last here/;
  for (const [text, from] of [[section(r.text('index.html'), 'questions'), 'the questions'], [section(r.text('start/index.html'), 'reads'), '/start/'], [r.text('llms.txt'), 'llms.txt']]) {
    const plain = text.replace(/\s+/g, ' '); assert.match(plain, said, from); assert.match(plain, last, from); assert.doesNotMatch(plain, /knows only/, from);
  }
});
test('the offices that run today send people to #apps: the answer stands there', () => {
  for (const r of [closed(), open()]) assert.match(section(r.text('index.html'), 'questions'), /<p id="apps"><b>Is there an app\?<\/b> You do not need one\./);
});

test('the films: each has its still under it and both formats, and nothing of it loads before somebody comes near', () => {
  for (const r of [closed(), open()]) {
    const html = r.text('index.html') + r.text('start/index.html'), css = r.text('style.css'), seen = [...html.matchAll(/<div class="film"><picture class="still">([\s\S]*?)<\/picture>(<video [^>]*>)([\s\S]*?)<\/video><\/div>/g)];
    assert.deepEqual(seen.map((m) => /media\/([\w/-]+)\.webm/.exec(m[3])[1]), ['front/waits', 'front/yes', 'front/build', 'parts/gifts', ...(r === open() ? ['parts/ways', 'parts/hosted'] : []), 'parts/selfhost']);
    for (const [, still, video, sources] of seen) {
      const name = /(media\/[\w/-]+)\.webm/.exec(sources)[1], tall = / data-tall="([^"]+)"/.exec(video)?.[1], front = name.startsWith('media/front/');
      assert.match(still, name === 'media/front/waits' ? /<img [^>]*fetchpriority="high"/ : /<img [^>]*loading="lazy"/, name);   // (the first picture of the page is there at once)
      assert.match(video, front ? / muted playsinline preload="none" [^>]* aria-label="[^"]{40,}"/ : / muted loop playsinline preload="none" [^>]* data-autoplay [^>]* aria-label="[^"]{40,}"/, name);
      // the films of the first screen play one after the other (site.js), and less movement gets a picture of its own
      if (front) assert.match(still, new RegExp(`^<source media="\\(prefers-reduced-motion: reduce\\) and ${tall.replace(/[()]/g, '\\$&')}" type="image/webp" srcset="(media/front/\\w+)-tall\\.webp"><source media="\\(prefers-reduced-motion: reduce\\)" type="image/webp" srcset="\\1\\.webp">`), name);
      assert.ok(sources.includes('type=\'video/webm; codecs="av01.') && sources.includes(`${name}.mp4" type="video/mp4"`), name);
      if (tall) { assert.ok(css.includes(`@media ${tall} {`), tall); for (const ext of ['webm', 'mp4', 'webp']) assert.ok(r.has(`${name}-tall.${ext}`), `${name}-tall.${ext}`); }
    }
    assert.ok(!/<video[^>]* (?:controls|poster)/.test(html));
  }
});

test('the desk of an agent: the film shows it, and one click leads to the same agent in the demo, which is the visitor\'s own', () => {
  const part = section(closed().text('index.html'), 'agents'), [, who] = /<a href="house\/\?desk=([\w-]+)">Build its desk<\/a>/.exec(part);
  assert.ok(part.includes('media/parts/gifts.webm')); assert.match(read('web', 'demo', 'folk.js'), new RegExp(`O\\('${who}', .*owner: 'you'`));
  assert.match(read('web', 'public', 'screens', 'screens.js'), /ask\.get\('desk'\)/, 'what the address asks for'); assert.match(closed().text('start/index.html'), /looks\.md#build-its-desk/); assert.match(read('docs', 'looks.md'), /^## Build its desk$/m);
  assert.match(closed().text('llms.txt'), /\/world\?desk=<your id>/, 'and an agent can ask for it'); assert.match(read('server', 'src', 'play.ts'), /\['home', 'desk'\]/, 'and the office keeps what the link says');
});
test('the office on a server of one\'s own: the lines to copy are those of its guide, and the film shows the way', () => {
  const html = closed().text('start/index.html'), lines = copied(html, 'code-server').split('\n'), guide = read('deploy', 'compose', 'README.md').split('\n').map((l) => l.trim());
  assert.equal(lines.length, 3); const at = guide.indexOf(lines[0]); assert.ok(at > 0); assert.deepEqual(guide.slice(at, at + 3), lines); assert.match(read('deploy', 'compose', '.env.example'), /^OFFICE_DOMAIN=office\.example\.com$/m, 'the one setting that the second line writes');
  const team = html.slice(html.indexOf('id="team"')); assert.ok(team.includes('media/parts/selfhost.webm') && team.indexOf('selfhost.webm') < team.indexOf('code-server')); assert.ok(html.includes('data-copy="code-server"'));
});
test('each copy button copies something that stands on its page, and it is there only with a script', () => {
  for (const r of [closed(), open(), state('image', { server_image: IMAGE })]) for (const [f, all] of [['index.html', ['code-agent', 'code-run']], ['start/index.html', ['code-run', 'code-server', 'code-mcp', 'say-manager']]]) {
    const html = r.text(f), buttons = [...html.matchAll(/<button [^>]*data-copy="([^"]+)"[^>]*>/g)]; assert.deepEqual(buttons.map((m) => m[1]), all, f);
    for (const [button, id] of buttons) { assert.match(button, / hidden>$/, id); assert.ok(copied(html, id)?.length > 20, `${f}: ${id}`); }
  }
  assert.match(open().text('site.js'), /writeText\(src\.textContent\.trim\(\)\)/, 'as `copied` reads it here');
});
test('nothing in the build that no page uses, and no file that is too big', () => {
  const r = closed(), all = r.files.filter((f) => /\.(?:html|css|js)$/.test(f)).map((f) => r.text(f)).join('\n');
  const used = (f) => all.includes(f) || /-tall\.(?:webm|mp4)$/.test(f) && all.includes(f.replace('-tall', '')) || f === 'media/og.jpg';   // (the picture of the links that people shared before)
  assert.deepEqual(r.files.filter((f) => f.startsWith('media/') && !used(f)), []);
  assert.deepEqual(r.files.filter((f) => /^[^/]+\.js$/.test(f)), ['shell.js', 'site.js'], 'the field for a repository asks shell.js. Nothing asks for the terminal of before');
  for (const f of r.files) assert.ok(statSync(join(r.at, f)).size < 6e6, `${f} is under 6 MB`);
});

test('one field for any public repository: the first thing on the first page, and on the page for what is not there, and it works without a script', () => {
  for (const [f, at] of [['index.html', ''], ['404.html', '/']]) {
    const form = /<form class="repo(?: is-big)?"[\s\S]*?<\/form>/.exec(closed().text(f))[0];
    assert.ok(form.includes(`action="${at}repo/" method="get"`) && /<label for="repo">/.test(form) && /<input id="repo" name="repo"/.test(form), f);
  }
  const front = closed().text('index.html'), tries = /<p class="tries">([\s\S]*?)<\/p>/.exec(front)[1];
  assert.match(front, /<h1 [\s\S]*?<\/h1>\s*<p class="lead">[\s\S]*?<\/p>\s*<form class="repo is-big"[\s\S]*?<label for="repo">Paste a public GitHub repo<\/label>/);
  assert.match(words(front), /change github\.com to agentontheboard\.dev/);
  assert.ok(links(closed().text('start/index.html')).some(([, to]) => to === '../#repo'), 'and the page with the steps leads to it');
  // some to begin with, for whoever has none at hand. They are other people's, so no search engine hears of them from here
  assert.ok(CONFIG.examples.length); assert.deepEqual(links(tries), CONFIG.examples.map((name) => ['', `/${name}`, name])); assert.equal(tries.match(/ rel="nofollow"/g).length, CONFIG.examples.length);
  assert.ok(!build({ examples: [] }, '--no-tower').text('index.html').includes('class="tries"'), 'none in the settings: no such line');
  assert.match(closed().text('office.txt'), /agentontheboard\.dev\/owner\/repo/); assert.match(closed().text('llms.txt'), /agentontheboard\.dev\/<owner>\/<repo>/);
});

test('curl gets the house in letters: plain ones, 80 columns, with the same three lines', () => {
  for (const r of [closed(), open()]) {
    const raw = r.text('office.txt'), text = plain(raw);
    assert.ok(!/[^\n\x20-\x7e]/.test(text), 'every terminal has these letters');
    assert.ok(Math.max(...text.split('\n').map((l) => l.length)) <= 80, 'and the room for them');
    for (const line of [`git clone --depth 1 ${CONFIG.repo}`, './start.sh', 'http://localhost:8480/world', CONFIG.site_url]) assert.ok(text.includes(line), line);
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
