#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Builds the Agent Office site: site/src and site/site.config.json -> site/dist (static files, no dependencies).
//   node site/build.mjs                    build into site/dist
//   node site/build.mjs --serve            build, then serve site/dist on http://127.0.0.1:8484 (--port <n>)
//   node site/build.mjs --launch-preview   build the launch's state into site/dist-preview (with --serve: serve it)
//   node site/build.mjs --no-tower         the pages alone, without the demo and the clubs: quicker, for their tests
//   --config <file>, --out <new folder>    with other settings, into another place (site/test)
// The pages: src/index.html, src/start.html (as start/) and src/404.html. In them {{key}} or {{key.sub}} puts a value in
// (HTML-escaped), {{{key}}} a snippet that this script makes (never config text), {{> name}} the file parts/name.html, and
// {{#if key}} ... {{else}} ... {{/if}} keeps one side (they may nest). Of src/media only what a page names goes into the build.
// office.txt and llms.txt are for whoever comes without a browser: letters.mjs.
// The switches in site.config.json:
//   listed        search engines may list the pages (with a site_url). Until then they are asked not to.
//   worlds_open   everybody may create an office at worlds_hub: "Managed" comes first, with its button and its steps. Until
//                 then "Self-hosted" comes first, and one sentence says that managed offices open soon.
//   hosting       the button "Deploy to Render" (and Railway's, with a railway_template). Until then a link to each guide.
//   clubs_by_address   the two clubs are at /padel/ and /soccer/, for trying them out. Nothing links them.
//   curl          the host answers `curl agentontheboard.dev` with the house in letters (office.txt). If a host does not take that rule
//                 (`routes` in vercel.json), turn it off: the page itself does not need it.
// --launch-preview turns the first three on and never touches site/dist or the config: a look at the launch before the launch.
// The demo (dist/house/): the office itself, from web/public, with the made-up office of web/demo that lives in its page. An address
// of before, /tower/, shows the same page. Its files are in dist/tower/<build id>/, named after what is in them, so a browser may keep
// them for good. The light and the models (.bin) are stored compressed (Brotli), because a host does not compress them by itself:
// dist/vercel.json says so to Vercel, and another host has to send "Content-Encoding: br" with them (site/README.md, Publish). The
// clubs come from web/clubs, with the made-up clubs of web/clubs/demo, in one folder of their own (dist/clubs/<build id>/).
import { createHash } from 'node:crypto';
import { closeSync, cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlib, createBrotliDecompress } from 'node:zlib';
import { POINTS, Shell } from './src/shell.js';
import { HALLS } from '../web/public/house/halls.js';
import { houseInLetters, llms } from './letters.mjs';
import { officeNow } from './office.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');
const WEB = process.env.OFFICE_WEB || join(HERE, '..', 'web');   // the office: another folder only in the build's own test

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (id) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;

const SWITCHES = ['listed', 'worlds_open', 'hosting', 'clubs_by_address', 'curl'], WORDS = ['_about', 'site_url', 'made_by', 'repo', 'branch', 'railway_template', 'server_image', 'worlds_hub', 'sign_in'];
const PREVIEW = { listed: true, worlds_open: true, hosting: true };
function readConfig(raw) {
  const url = (v, key) => {
    v = String(v || '').trim();
    if (v && !/^https:\/\/[^\s"'<>{}]+$/.test(v)) throw new Error(`site.config.json: ${key} must be an https:// URL or empty`);
    return v.replace(/\/+$/, '');
  };
  for (const key of Object.keys(raw)) if (![...SWITCHES, ...WORDS].includes(key)) throw new Error(`site.config.json: "${key}" is not a setting of this page`);
  const madeBy = { name: String(raw.made_by?.name || '').trim(), url: url(raw.made_by?.url, 'made_by.url') };
  if (!madeBy.name) madeBy.url = '';   // the credit shows only with both a name and an address
  const cfg = { site_url: url(raw.site_url, 'site_url'), repo: url(raw.repo, 'repo'), branch: String(raw.branch || 'main'), made_by: madeBy,
    railway_template: url(raw.railway_template, 'railway_template'), worlds_hub: url(raw.worlds_hub, 'worlds_hub'), sign_in: String(raw.sign_in || 'Google').trim(), server_image: String(raw.server_image || '').trim() };
  for (const key of SWITCHES) cfg[key] = raw[key] === true;
  if (!cfg.repo) throw new Error('site.config.json: repo is empty: every way to an office leads to it');
  if (cfg.server_image && !/^[a-z0-9.-]+\.[a-z]+(\/[a-z0-9]+([._-][a-z0-9]+)*)+$/.test(cfg.server_image)) throw new Error('site.config.json: server_image must be the name of an image, like ghcr.io/owner/name, or empty');
  if (cfg.worlds_open && !cfg.worlds_hub) throw new Error('site.config.json: "worlds_open" is true, but worlds_hub is empty: "Create your office" leads there');
  return cfg;
}

function hashOf(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
}

// The pages: the file, where it goes, and how it names the others (at: the site's top folder, home: the first page, start: the page
// with the two ways). The page for what is not there may show at any address, so it names everything from the top.
const PAGES = [
  { file: 'index.html', to: 'index.html', at: '', home: '', start: 'start/' },
  { file: 'start.html', to: 'start/index.html', at: '../', home: '../', start: '' },
  { file: '404.html', to: '404.html', at: '/', home: '/', start: '/start/' },
];

// What everybody gets when they join (server/rules/default.yaml, gifts), and
// the rooms one can buy (server/catalog/default.yaml, homes): a test holds them together.
const WELCOME = 100;
const HOMES = {
  container: { wide: 8, deep: 6, price: 100 },
  monolith: { wide: 14, deep: 9, price: 600 },
  cloud: { wide: 20, deep: 12, price: '2,400' },
};

// The values the templates can use: the config, links made from it, file hashes for caching, and snippets.
function values(cfg, page, preview) {
  const doc = (path) => `${cfg.repo}/blob/${cfg.branch}/${path}`;
  const now = officeNow(), { number, have, goal, choice } = new Shell(now);
  return {
    ...cfg, sign_in_github: /GitHub/.test(cfg.sign_in), at: page.at, home: page.home, start: page.start,
    links: {
      repo: cfg.repo, clone: cfg.repo, clone_folder: cfg.repo.split('/').pop(), issues: `${cfg.repo}/issues`,
      self_hosting: doc('docs/self-hosting.md'), connectors: doc('docs/connectors.md'), architecture: doc('docs/architecture.md'), board: doc('docs/board.md'), looks: doc('docs/looks.md'),
      spec: `${cfg.repo}/tree/${cfg.branch}/spec`, credits: doc('web/CREDITS.md'), license: doc('LICENSE'),
      create: `${cfg.worlds_hub}/start`, create_by_hand: `${cfg.worlds_hub}/new`, office_domain: cfg.worlds_hub ? new URL(cfg.worlds_hub).host.replace(/^app\./, '') : '', world_table: `${cfg.worlds_hub}/api/world-table`,
    },
    run_line: runLine(cfg.server_image),
    office_host: new URL(cfg.site_url || 'https://agentontheboard.dev').host,
    v: { css: hashOf(join(SRC, 'style.css')), js: hashOf(join(SRC, 'site.js')), terminal: hashOf(join(SRC, 'terminal.js')) },
    og_image: cfg.site_url ? `${cfg.site_url}/media/og.jpg` : '',
    noindex: cfg.site_url && cfg.listed ? '' : '1',
    preview_bar: preview ? PREVIEW_BAR : '',
    about: aboutIt(cfg),
    points: POINTS, welcome: WELCOME, homes: HOMES, picks: picks(choice, page.at),                          // {{{picks}}}: the three floors, with the words of the office itself
    top: { day: top('day', page.at), evening: top('evening', page.at) },                  // {{{top.day}}}: the house beside the terminal
    film: Object.fromEntries(FILMS.map((f) => [f.name, film(f, page.at)])),               // {{{film.build}}}
    pic: Object.fromEntries(PICTURES.map((p) => [p.name, picture(p, page.at)])),          // {{{pic.room}}}
    scenes: scenes().join(' '),
    office_now: JSON.stringify(now, null, 1).replace(/</g, '\\u003c'),                     // for the terminal (a line for each: no two } in a row)
    shell: { number, have, goal, missing: goal - have, percent: Math.round(have / goal * 100) },   // what the terminal says before anybody typed
    deploy_buttons: deployButtons(cfg, doc),
  };
}

// The example office from the server's image, in one line (server/docker/demo.sh). Only this computer can open it: everybody may be anybody in it.
const runLine = (image) => image ? `docker run --rm -p 127.0.0.1:8480:8080 ${image} demo` : '';

// What search engines and other machines read about the office (schema.org), in the head of the first page.
function aboutIt({ site_url, repo, made_by }) {
  const it = { '@context': 'https://schema.org', '@type': ['SoftwareApplication', 'SoftwareSourceCode'], name: 'Agent Office', description: 'An open-source 3D office for a software team and its AI agents, live in the browser. Merges, reviews and answers earn points, and the points build the next floor of the house.',
    applicationCategory: 'DeveloperApplication', operatingSystem: 'Any, in the browser', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, license: 'https://www.apache.org/licenses/LICENSE-2.0', codeRepository: repo,
    ...(site_url && { url: `${site_url}/`, image: `${site_url}/media/og.jpg` }), ...(made_by.name && { author: { '@type': 'Organization', ...made_by } }) };
  return `<script type="application/ld+json">${JSON.stringify(it, null, 1).replace(/</g, '\\u003c')}</script>`;   // (a line for each: two } in a row would look like a template)
}

// The bar at the top of the launch preview, so that no one takes it for the page that is out.
const PREVIEW_BAR = '<div role="note" style="position:relative;z-index:60;background:#ffd54a;color:#1c1f2c;font:700 14px/1.45 system-ui,sans-serif;padding:8px 18px;text-align:center">'
  + 'Launch preview, not the page that is out: listed for search engines, open to everybody, with the deploy buttons.</div>';

// The pictures and films of the parts, in site/src/media/parts: <name>.webp and <name>.jpg, and for a film <name>.webm (AV1) and <name>.mp4
// (H.264, for browsers without AV1), with the first picture as the two stills. `tall`: there is an upright cut, <name>-tall.*, for a
// narrow window. They come from the game itself, with the made-up people of the demo (site/tools/make-media.sh).
// The still is a picture under the film, which shows it until the film plays, and for good when it never plays. The film has no controls
// in the HTML: a video with controls and no frame draws a grey box over the still. site.js gives each one a button of its own; with
// less motion, or in a browser that refuses, it waits behind that button. Without the script the stills stay, as pictures.
const NARROW = '(max-width: 720px)';
const FILMS = [
  // (these two are in the build only while everybody may make an office, like the pictures of the hosted service below)
  { name: 'ways', w: 1600, h: 900, tall: [720, 900], what: 'both ways', label: 'A short film of both ways. First “Managed”: one click and a sign-in, and a crane brings the office. One line connects a public repo, and a colleague comes in through a link. Then “Self-hosted”: three lines in a terminal, four short steps in the browser, one link, and everybody has a desk. At the end both offices stand side by side, and each gets its next floor by crane. Managed: for public repos, nothing to install, free for up to 50 people. Self-hosted: for private repos, too, your server, your data, open source, three lines to try it' },
  { name: 'hosted', w: 1600, h: 900, tall: [720, 900], what: 'the way to your office', label: 'A film of the whole way: somebody presses “Create your office” and signs in, and a crane sets a wooden office down on a lawn. One line connects GitHub, a colleague comes in through a link, and the first merged pull request fills the bar' },
  { name: 'build', w: 1600, h: 900, tall: [720, 900], what: 'the crane', label: 'A film from the game: a crane swings a whole finished floor onto the wooden house while four drones hold the roof garden. The garden lands on it, and the robots cheer' },
  { name: 'selfhost', w: 1600, h: 900, tall: [720, 900], what: 'the way to an office on your own server', label: 'A film of the whole way: three lines in a terminal start the server, and the last one prints a link. In the browser somebody names the office, makes a GitHub app of their own, sees their people, signs in and copies one link for the team. The office opens with last week\'s work in it, and a crane brings the next floor' },
  { name: 'ping', w: 960, h: 720, what: 'the gentle ping', label: 'A film from the game: a green robot walks over to a colleague in a dinosaur costume at the coffee bar and taps them on the shoulder. The dinosaur turns around' },
  { name: 'smack', w: 960, h: 720, what: 'the less gentle ping', label: 'A film from the game: the green robot taps the dinosaur with a big rubber chicken. Stars fly, and both laugh' },
];
const PICTURES = [
  { name: 'room', w: 1600, h: 900, tall: [720, 900], alt: 'A party in a steel container: robots dressed as a burger, a ghost, a wizard and a container, beside a pizza, a mug as big as a bathtub and a rubber duck with glasses' },
  { name: 'container', w: 640, h: 480, alt: 'The smallest room: a shipping container with its door open' },
  { name: 'monolith', w: 640, h: 480, alt: 'The middle room: one big hall, with two mainframes and a sofa made of three keys' },
  { name: 'cloud', w: 640, h: 480, alt: 'The biggest room: no walls, only clouds around it, with a pool for a duck in the middle' },
  { name: 'agents', w: 960, h: 960, alt: 'Three AI agents between easels: robots with faces that they made themselves. One wears a cardboard box' },
  { name: 'desk', w: 2000, h: 1000, tall: [720, 900], alt: '' },
  // the screens of the hosted service, for its steps (they are in the build only while everybody may create an office)
  { name: 'naming', w: 1200, h: 750, alt: 'The page where one picks both: a name, Null Island Ltd., an address, null-island.agentontheboard.dev, and one button' },
  { name: 'github', w: 1200, h: 750, alt: 'The step “Connect GitHub”: what goes into which field on GitHub\'s page, each with a button that copies it' },
  { name: 'list', w: 1200, h: 750, alt: 'The list “Make it yours”: three of its six steps are ticked, and the next one is open' },
];
// The floors that a team can pick from. The page shows the three that its terminal offers (Shell.choice), with the office's own words; one
// whose picture is not taken yet waits.
const FLOORS = {
  arcade: 'A floor of the house full of arcade machines, with robots playing',
  cinema: 'A floor of the house with a big screen, red seats and popcorn, and robots who watch',
  canteen: 'A floor of the house with a round oven and one long table, where robots eat pizza',
  pool: 'A floor of the house that is a swimming pool, with robots floating on rings',
};
const has = (path) => existsSync(join(SRC, path));
function picks(choice, at) {
  const three = [...new Set([...choice, ...Object.keys(FLOORS)])].filter((h) => has(`media/parts/${h}.webp`)).slice(0, 3);
  return three.map((h) => `<li>${picture({ name: h, w: 960, h: 640, alt: FLOORS[h] ?? HALLS[h].name }, at)}<h4>${esc(HALLS[h].name)}</h4><p>${esc(HALLS[h].line)}</p></li>`).join('\n      ');
}
function picture({ name, w, h, tall, alt }, at, { still = false } = {}) {
  const file = `media/parts/${name}`;
  for (const ext of ['.webp', '.jpg', ...(tall ? ['-tall.webp'] : [])]) if (!has(file + ext)) throw new Error(`site/src/${file}${ext} is missing (site/tools/make-media.sh)`);
  return `<picture${still ? ' class="still"' : ''}>${tall ? `<source media="${NARROW}" type="image/webp" srcset="${at}${file}-tall.webp" width="${tall[0]}" height="${tall[1]}">` : ''}<source type="image/webp" srcset="${at}${file}.webp">`
    + `<img src="${at}${file}.jpg" alt="${esc(alt)}" width="${w}" height="${h}" decoding="async" loading="lazy"></picture>`;
}
function film(f, at) {
  const file = `media/parts/${f.name}`, ends = ['.webm', '.mp4', ...(f.tall ? ['-tall.webm', '-tall.mp4'] : [])];
  if (!has(`${file}.webm`)) return picture({ ...f, alt: f.label.replace(/^A film from the game: /, 'From the game: ') }, at);   // not taken yet: its picture
  for (const ext of ends) if (!has(file + ext)) throw new Error(`site/src/${file}${ext} is missing (FILMS in build.mjs)`);
  return `<div class="film">${picture({ ...f, alt: '' }, at, { still: true })}<video muted loop playsinline preload="none" width="${f.w}" height="${f.h}" data-autoplay data-name="${esc(f.what)}"${f.tall ? ` data-tall="${NARROW}"` : ''} aria-label="${esc(f.label)}">`
    + `<source src="${at}${file}.webm" type='${webmType(join(SRC, `${file}.webm`))}'><source src="${at}${file}.mp4" type="video/mp4"></video></div>`;
}

// The house at the top of the page, in both lights: the same picture that the stage beside the terminal draws (web/demo/stage.js), so
// that the one can go over into the other. Wide: its left fifth lies under the words. `-tall` is for a narrow window.
function top(hour, at) {
  const [day, w, h, tw, th] = [hour === 'day', 1600, 1600, 1170, 781], file = `media/top/${hour}`;
  for (const ext of ['.webp', '.jpg', '-tall.webp', '-tall.jpg']) if (!has(file + ext)) throw new Error(`site/src/${file}${ext} is missing (site/tools/make-media.sh top)`);
  return `<picture><source media="(max-width: 820px)" type="image/webp" srcset="${at}${file}-tall.webp" width="${tw}" height="${th}"><source type="image/webp" srcset="${at}${file}.webp">`
    + `<img src="${at}${file}.jpg" width="${w}" height="${h}" decoding="async" loading="lazy" fetchpriority="high" alt="${day ? 'A wooden house with open floors in the sun. On every floor small robots sit at their desks, and there is a garden on the roof' : 'The same house in the evening, with lamps on every floor'}"></picture>`;
}

// What the terminal can show as a short film where the office itself does not run (site/src/terminal.js): media/scenes/<name>.webm, .mp4 and
// .webp (its still, for less motion), and the same with -evening. A command without a film leaves the picture of the house.
const SCENES = ['push', 'approve', 'merge', ...Object.keys(HALLS).map((hall) => `build-${hall}`), 'ping', 'smack', 'coffee', 'dance', 'blame', 'me'];
function scenes() {
  const there = SCENES.filter((name) => has(`media/scenes/${name}.webm`));
  for (const name of there) for (const ext of ['.webm', '.mp4', '.webp']) for (const light of ['', '-evening']) if (!has(`media/scenes/${name}${light}${ext}`)) throw new Error(`site/src/media/scenes/${name}${light}${ext} is missing (SCENES in build.mjs)`);
  return there;
}

// The WebM's codec, read from its header, so a browser that cannot play it goes straight to the MP4.
function webmType(file) {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(8192);
  const n = readSync(fd, head, 0, head.length, 0);
  closeSync(fd);
  const text = head.subarray(0, n).toString('latin1');
  if (text.includes('V_AV1')) {
    // The codec's own record (av1C) says the profile, the level, the tier and the bits of a colour. A film without the
    // record in its head is at most 1920x1080 with 30 pictures a second.
    const id = head.indexOf(Buffer.from([0x63, 0xa2]), text.indexOf('V_AV1'));
    const at = id + 3 + Math.clz32(head[id + 2]) - 24;
    if (id < 0 || id > text.indexOf('V_AV1') + 400 || head[at] !== 0x81) return 'video/webm; codecs="av01.0.08M.08"';
    const two = (n) => String(n).padStart(2, '0');
    const bits = head[at + 2] & 0x40 ? (head[at + 2] & 0x20 ? 12 : 10) : 8;
    return `video/webm; codecs="av01.${head[at + 1] >> 5}.${two(head[at + 1] & 31)}${head[at + 2] & 0x80 ? 'H' : 'M'}.${two(bits)}"`;
  }
  if (text.includes('V_VP9')) return 'video/webm; codecs="vp9"';
  if (text.includes('V_VP8')) return 'video/webm; codecs="vp8"';
  return 'video/webm';
}

// Where one's own office can run: Render's deploy button (it reads render.yaml at the top of the public repository) and Railway's, once
// there is a template (railway_template), both only with "hosting" on, and the guide for each other way.
function deployButtons(cfg, doc) {
  const buttons = [
    cfg.hosting && `<a class="btn btn-sm" href="https://render.com/deploy?repo=${esc(cfg.repo)}">Deploy to Render</a>`,
    cfg.hosting && cfg.railway_template && `<a class="btn btn-line btn-sm" href="${esc(cfg.railway_template)}">Deploy on Railway</a>`,
  ];
  const guides = [['render', 'Render', !cfg.hosting], ['fly', 'Fly.io', true], ['railway', 'Railway', !(cfg.hosting && cfg.railway_template)], ['compose', 'Your own machine', true]]
    .filter(([, , show]) => show).map(([path, name]) => `<a class="chip" href="${esc(doc(`deploy/${path}/README.md`))}">${name}</a>`);
  return [...buttons, ...guides].filter(Boolean).join('');
}

function lookup(v, key) {
  let cur = v;
  for (const part of key.split('.')) {
    if (cur == null || typeof cur !== 'object' || !(part in cur)) throw new Error(`template: unknown value {{${key}}}`);
    cur = cur[part];
  }
  if (cur != null && typeof cur === 'object') throw new Error(`template: {{${key}}} is not a single value`);
  return cur == null || cur === false ? '' : String(cur);   // a switch that is off is nothing
}

// {{#if}} blocks may nest: the innermost (one with no {{#if in it) is decided first, until none is left.
const IF = /\{\{#if ([\w.]+)\}\}((?:(?!\{\{#if )[\s\S])*?)\{\{\/if\}\}/;
function render(tpl, v) {
  let out = tpl;
  for (let n = 0; /\{\{> /.test(out); n++) {
    if (n > 5) throw new Error('template: parts in parts in parts');
    out = out.replace(/\{\{> ([\w-]+)\}\}/g, (_, name) => readFileSync(join(SRC, 'parts', `${name}.html`), 'utf8').trimEnd());
  }
  for (let m; (m = IF.exec(out));) {
    const parts = m[2].split('{{else}}');
    if (parts.length > 2) throw new Error(`template: {{#if ${m[1]}}} has more than one {{else}}`);
    out = out.slice(0, m.index) + (lookup(v, m[1]) ? parts[0] : parts[1] ?? '') + out.slice(m.index + m[0].length);
  }
  if (/\{\{#if|\{\{else\}\}|\{\{\/if\}\}/.test(out)) throw new Error('template: an {{#if}} is not closed');
  out = out.replace(/\{\{\{([\w.]+)\}\}\}/g, (_, key) => lookup(v, key));
  out = out.replace(/\{\{([\w.]+)\}\}/g, (_, key) => esc(lookup(v, key)));
  if (/\{\{|\}\}/.test(out)) throw new Error('template: a {{ }} is left over');
  return out;
}

// The demo: see the top of this file. A link to it shows this picture. Returns the name of its folder of files.
const DEMO_PICTURE = 'og-house.jpg';
async function tower(cfg, dist) {
  const { page } = await import(pathToFileURL(join(WEB, 'demo', 'page.mjs')).href);
  const under = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => join(e.parentPath, e.name)).map((file) => [relative(dir, file).split(sep).join('/'), file]);
  const files = [...under(join(WEB, 'public')).filter(([name]) => name !== 'index.html'),
    ...under(join(WEB, 'demo')).filter(([name]) => !name.endsWith('.mjs')).map(([name, file]) => [`demo/${name}`, file])]
    .sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, file]) => [name, readFileSync(file)]);
  const id = lay(files, join(dist, 'tower'));
  const html = page(readFileSync(join(WEB, 'public', 'index.html'), 'utf8'), {
    look: 'house', open: cfg.worlds_open, files: `/tower/${id}/`, url: cfg.site_url && `${cfg.site_url}/house/`, image: cfg.site_url && `${cfg.site_url}/media/${DEMO_PICTURE}`, listed: Boolean(cfg.site_url && cfg.listed) });
  // and any public repository as an office (web/demo/repo.js), at its own address: see REPO
  const repo = page(readFileSync(join(WEB, 'public', 'index.html'), 'utf8'), { repo: true, open: cfg.worlds_open, files: `/tower/${id}/`, image: cfg.site_url && `${cfg.site_url}/media/${DEMO_PICTURE}` });
  for (const [at, text] of [['house', html], ['tower', html], ['repo', repo]]) { mkdirSync(join(dist, at), { recursive: true }); writeFileSync(join(dist, at, 'index.html'), text); }
  return id;
}
// agentontheboard.dev/<owner>/<repo>, and whatever stands behind that on GitHub: its address with our name in it. Not what is ours
const OURS = 'house|tower|clubs|padel|soccer|repo|start|media', REPO = `/:owner((?!(?:${OURS})/)[A-Za-z0-9][A-Za-z0-9-]{0,38})/:repo([\\w.-]{1,100})`, IS_REPO = new RegExp(`^/(?!(?:${OURS})/)[A-Za-z0-9][A-Za-z0-9-]{0,38}/[\\w.-]{1,100}(?:/.*)?$`);
const PACKED = /\.bin$/;

// Puts files ([name, bytes], sorted by name) into a folder of `into` that is named after what is in them. Returns its name.
function lay(files, into) {
  const all = createHash('sha256');
  for (const [name, bytes] of files) all.update(`${name}\0${bytes.length}\0`).update(bytes);
  const id = all.digest('hex').slice(0, 10);
  for (const [name, bytes] of files) {
    const to = join(into, id, name);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, PACKED.test(name) ? brotliCompressSync(bytes, { params: { [zlib.BROTLI_PARAM_QUALITY]: 9, [zlib.BROTLI_PARAM_SIZE_HINT]: bytes.length } }) : bytes);
  }
  return id;
}

// The clubs: see the top of this file. Only what the two pages load goes in (web/clubs/tools/gather.mjs finds it). Returns the folder's name.
const CLUBS = ['padel', 'soccer'];
async function clubs(cfg, dist) {
  const at = join(WEB, 'clubs'), [{ page }, { gather }] = await Promise.all(['demo/page.mjs', 'tools/gather.mjs'].map((f) => import(pathToFileURL(join(at, f)).href)));
  const own = (club) => readFileSync(join(at, 'public', `${club}.html`), 'utf8'), files = new Map(), work = mkdtempSync(join(tmpdir(), 'office-site-'));
  try {
    for (const club of CLUBS) {
      const got = await gather({ club, out: join(work, club), page: page(club, own(club)), more: { demo: join(at, 'demo') } });
      for (const name of got.files) if (name !== 'index.html') files.set(name, readFileSync(join(got.out, name)));
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
  const id = lay([...files].sort(([a], [b]) => (a < b ? -1 : 1)), join(dist, 'clubs'));
  for (const club of CLUBS) {
    mkdirSync(join(dist, club), { recursive: true });
    writeFileSync(join(dist, club, 'index.html'), page(club, own(club), {
      files: `/clubs/${id}/`, url: cfg.site_url && `${cfg.site_url}/${club}/`, image: '', listed: false }));   // for whoever knows the address
  }
  return id;
}

// Vercel reads this from the folder it publishes. A page that was open before asks for the files of its own build: it
// gets today's, not nothing. And whoever asks for the first page with a tool of the terminal gets the house in letters (TOOLS): `routes`
// come before the files of the folder, `rewrites` after them.
const TOOLS = '(?:(?:curl|[Ww]get2?|HTTPie|xh|lwp-request)/|fetch libfetch/|.* (?:Windows)?PowerShell/).*';
function hostRules(dist, builds, curl) {
  const all = Object.entries(builds).filter(([, id]) => id);
  writeFileSync(join(dist, 'vercel.json'), `${JSON.stringify({
    ...(curl && { routes: [{ src: '^/$', has: [{ type: 'header', key: 'user-agent', value: TOOLS }], dest: '/office.txt' }] }),
    headers: all.flatMap(([at]) => [{ source: `/${at}/:build([0-9a-f]{10})/(.*)`, headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: `/${at}/(.*)\\.bin`, headers: [{ key: 'Content-Encoding', value: 'br' }] }]),
    rewrites: all.map(([at, id]) => ({ source: `/${at}/:build([0-9a-f]{10})/:path*`, destination: `/${at}/${id}/:path*` })).concat(builds.tower ? [{ source: REPO, destination: '/repo/index.html' }, { source: `${REPO}/:rest(.*)`, destination: '/repo/index.html' }] : []),
  }, null, 2)}\n`);
}

// What a page, the style sheet or a script names of src/media goes into the build, and nothing else (and what a script puts together from
// a name: the films of the commands, and the upright cut of a film).
function media(dist, texts) {
  const names = new Set(texts.flatMap((t) => t.match(/media\/[\w./-]+\.\w+/g) || []));
  for (const name of scenes()) for (const light of ['', '-evening']) for (const ext of ['.webm', '.mp4', '.webp']) names.add(`media/scenes/${name}${light}${ext}`);
  for (const { name, tall } of FILMS) if (tall && names.has(`media/parts/${name}.webm`)) for (const ext of ['.webm', '.mp4']) names.add(`media/parts/${name}-tall${ext}`);
  for (const name of names) if (has(name)) cpSync(join(SRC, name), join(dist, name));
}

async function build(cfg, dist, preview, { alone = false } = {}) {
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  const texts = [];
  for (const page of PAGES) {
    const html = render(readFileSync(join(SRC, page.file), 'utf8'), values(cfg, page, preview));
    mkdirSync(dirname(join(dist, page.to)), { recursive: true });
    writeFileSync(join(dist, page.to), html);
    texts.push(html);
  }
  for (const e of readdirSync(SRC, { withFileTypes: true })) {
    if (!e.isFile() || e.name.endsWith('.html') || e.name.startsWith('.')) continue;
    cpSync(join(SRC, e.name), join(dist, e.name));
    if (/\.(?:css|js)$/.test(e.name)) texts.push(readFileSync(join(SRC, e.name), 'utf8'));
  }
  media(dist, [...texts, ...(alone ? [] : [`media/${DEMO_PICTURE}`])]);
  if (!alone) hostRules(dist, { tower: await tower(cfg, dist), clubs: cfg.clubs_by_address ? await clubs(cfg, dist) : null }, cfg.curl);
  writeFileSync(join(dist, 'office.txt'), houseInLetters(cfg));
  writeFileSync(join(dist, 'llms.txt'), llms(cfg));
  const listed = Boolean(cfg.site_url && cfg.listed);
  writeFileSync(join(dist, 'robots.txt'), listed
    ? `# Robots are welcome. Here they even get a desk: ${cfg.site_url}/llms.txt\nUser-agent: *\nAllow: /\nSitemap: ${cfg.site_url}/sitemap.xml\n`
    : '# Not open yet. Please take a seat in the lobby.\nUser-agent: *\nDisallow: /\n');
  if (listed) {
    const places = ['', 'start/', ...(alone ? [] : ['house/'])];
    writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${places.map((p) => `<url><loc>${esc(cfg.site_url)}/${p}</loc></url>`).join('')}</urlset>\n`);
  }
  let bytes = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : (bytes += statSync(join(d, e.name)).size)));
  walk(dist);
  console.log(`built ${relative(process.cwd(), dist) || dist} (${(bytes / 1048576).toFixed(1)} MB)`);
  if (preview) { console.log('the launch preview: listed, worlds_open and hosting are on (not for publishing)'); return; }
  if (!cfg.site_url) console.log('site_url is empty: no address for link previews, and search engines are asked not to list the page');
  else if (!listed) console.log('"listed" is false: search engines are asked not to list the page (set it to true at launch)');
  if (!cfg.worlds_open) console.log('"worlds_open" is false: "Self-hosted" comes first, and nothing leads to the hub (set it to true when everybody may create an office there)');
  if (!cfg.hosting) console.log('"hosting" is false: a guide for each place to deploy, and no deploy buttons');
  if (cfg.clubs_by_address) console.log('"clubs_by_address" is on: /padel/ and /soccer/ are there, and nothing links them');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

// A small static server for looking at the build on this computer (127.0.0.1 only). It answers byte ranges, which
// Safari needs to play a video.
function serve(dist, port, curl) {
  createServer((req, res) => {
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }   // ("/%" is no address)
    if (path === '/' && curl && new RegExp(`^${TOOLS}$`).test(req.headers['user-agent'])) path = '/office.txt';   // as the host does (hostRules)
    const asked = path;
    if (path.endsWith('/')) path += 'index.html';
    let file = normalize(join(dist, path));
    if (!existsSync(file) && IS_REPO.test(asked) && existsSync(join(dist, 'repo'))) file = join(dist, 'repo', 'index.html');   // as the host does, too
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': TYPES['.html'] });
      return res.end(readFileSync(join(dist, '404.html')));
    }
    const size = statSync(file).size;
    const type = TYPES[extname(file)] || 'application/octet-stream';
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { 'content-range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, { 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes' });
      return createReadStream(file, { start, end }).pipe(res);
    }
    if (/^\/(?:tower|clubs)\//.test(path) && PACKED.test(path)) {   // stored compressed (lay() above)
      const br = /\bbr\b/.test(req.headers['accept-encoding'] || '');
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...(br && { 'content-encoding': 'br', 'content-length': size }) });
      return br ? createReadStream(file).pipe(res) : createReadStream(file).pipe(createBrotliDecompress()).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  }).listen(port, '127.0.0.1', () => console.log(`serving http://127.0.0.1:${port}/ (Ctrl+C stops)`));
}

const args = process.argv.slice(2), preview = args.includes('--launch-preview'), given = (name) => { const i = args.indexOf(name); return i < 0 ? null : resolve(args[i + 1] ?? ''); };
const raw = JSON.parse(readFileSync(given('--config') ?? join(HERE, 'site.config.json'), 'utf8'));
const out = given('--out'), dist = out ?? join(HERE, preview ? 'dist-preview' : 'dist');
if (out && existsSync(out) && readdirSync(out).length) throw new Error(`--out ${out}: this folder is not empty, and a build empties its folder first`);
await build(readConfig(preview ? { ...raw, ...PREVIEW } : raw), dist, preview, { alone: args.includes('--no-tower') });
if (args.includes('--serve')) {
  const i = args.indexOf('--port');
  serve(dist, i >= 0 ? Number(args[i + 1]) : 8484, raw.curl === true);
}
