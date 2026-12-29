#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Builds the Agent Office site: site/src and site/site.config.json -> site/dist (static files, no dependencies).
//   node site/build.mjs                    build into site/dist
//   node site/build.mjs --serve            build, then serve site/dist on http://127.0.0.1:8484 (--port <n>)
//   node site/build.mjs --launch-preview   build the launch's state into site/dist-preview (with --serve: serve it)
//   node site/build.mjs --no-tower         the page alone, without "Walk in" and "Try it": quicker, for its tests
// Templates in src/*.html: {{key}} or {{key.sub}} puts a value in (HTML-escaped), {{{key}}} puts in a snippet this
// script makes (never config text), and {{#if key}} ... {{else}} ... {{/if}} keeps one side (they may nest).
// An empty value counts as not set: a download that is not set shows "coming soon", an empty repo sends its links
// to the page's own "Run it" section, and an empty site_url keeps the page out of search engines. So does
// "listed": false (the default) with a site_url: the page then has its address for link previews, and search
// engines are asked not to list it until the launch sets "listed": true. The switches for what is not out yet are
// false by default: "hosting" (the three steps to an office of one's own, with the deploy buttons), "worlds" (the
// clubs for groups of friends) and "worlds_open" (whether everyone may sign in to the hosted worlds and offices: then
// the page's first button and the clubs' button lead to "worlds_hub", the hub's address; until then the clubs are "by
// invitation" and nothing links the hub). "install_guide" (how to open the unsigned apps the first time, the words of
// docs/install-apps.md) shows each platform's steps only once its download has a link: none while "coming soon".
// --launch-preview turns them all on, with "listed" and stand-in links for the downloads and the hub that the config
// does not have, and never touches site/dist or the config: a look at the launch's page before the launch.
// "Walk in" (dist/house/ and dist/tower/): the office itself in its two looks, from web/public, with the made-up office of
// web/demo that lives in its page. Both pages share one folder of files, dist/tower/<build id>/, named after what is in them, so
// a browser may keep them for good. The light and the models (.bin) are stored compressed (Brotli), because a host does not
// compress them by itself: dist/vercel.json says so to Vercel, and another host has to send "Content-Encoding: br" with them
// (site/README.md, Publish).
// "Try it" (dist/padel/, dist/soccer/): the two clubs, from web/clubs, with the made-up clubs of web/clubs/demo. Both pages share
// one folder of files (dist/clubs/<build id>/), kept and compressed as the Tower's. They are there while "worlds" is on.
import { createHash } from 'node:crypto';
import { closeSync, cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlib, createBrotliDecompress } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');
const WEB = process.env.OFFICE_WEB || join(HERE, '..', 'web');   // the office: another folder only in the build's own test

const PLATFORMS = [
  { id: 'mac', name: 'Mac' },
  { id: 'windows', name: 'Windows' },
  { id: 'ios', name: 'iPhone' },
  { id: 'android', name: 'Android' },
];

// The launch preview: the switches on, and stand-in links for the downloads and the hub that the config does not have
// yet (the phones' stay "coming soon").
const PREVIEW = {
  listed: true, hosting: true, install_guide: true, worlds: true, worlds_open: true,
  downloads: { mac: 'https://example.com/placeholder/agent-office-mac', windows: 'https://example.com/placeholder/agent-office-windows' },
  worlds_hub: 'https://example.com/placeholder/worlds',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (id) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;

function readConfig(raw) {
  const url = (v, key) => {
    v = String(v || '').trim();
    if (v && !/^https:\/\/[^\s"'<>{}]+$/.test(v)) throw new Error(`site.config.json: ${key} must be an https:// URL or empty`);
    return v.replace(/\/+$/, '');
  };
  const downloads = {};
  for (const p of PLATFORMS) downloads[p.id] = url(raw.downloads?.[p.id], `downloads.${p.id}`);
  const madeBy = { name: String(raw.made_by?.name || '').trim(), url: url(raw.made_by?.url, 'made_by.url') };
  if (!madeBy.name) madeBy.url = '';   // the credit shows only with both a name and an address
  const worlds = raw.worlds === true;
  const worldsOpen = raw.worlds_open === true;
  const worldsHub = url(raw.worlds_hub, 'worlds_hub');
  if (worlds && worldsOpen && !worldsHub) throw new Error('site.config.json: "worlds" and "worlds_open" are true, but worlds_hub is empty: the page\'s first button leads to the hub\'s https:// address');
  return { site_url: url(raw.site_url, 'site_url'), listed: raw.listed === true, repo: url(raw.repo, 'repo'),
    branch: String(raw.branch || 'main'), downloads, made_by: madeBy, hosting: raw.hosting === true,
    railway_template: url(raw.railway_template, 'railway_template'),
    install_guide: raw.install_guide === true, worlds, worlds_open: worldsOpen, worlds_hub: worldsHub };
}

function hashOf(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
}

// The values the templates can use: the config, links made from it, file hashes for caching, and snippets.
function values(cfg, preview) {
  const doc = (path) => (cfg.repo ? `${cfg.repo}/blob/${cfg.branch}/${path}` : '#run');
  const links = {
    repo: cfg.repo || '#run',
    clone: cfg.repo || 'https://github.com/your/repository',
    clone_folder: (cfg.repo || 'repository').split('/').pop(),
    self_hosting: doc('docs/self-hosting.md'),
    connectors: doc('docs/connectors.md'),
    architecture: doc('docs/architecture.md'),
    spec: cfg.repo ? `${cfg.repo}/tree/${cfg.branch}/spec` : '#run',
    companion: doc('companion/mac/README.md'),
    board: doc('docs/board.md'),
    install_apps: doc('docs/install-apps.md'),
    pack_license: doc('packs/default/LICENSE.md'),
    credits: doc('web/CREDITS.md'),
    license: doc('LICENSE'),
    deploy: doc('deploy/README.md'),
  };
  const v = {
    ...cfg,
    links,
    v: { css: hashOf(join(SRC, 'style.css')), js: hashOf(join(SRC, 'site.js')) },
    og_image: cfg.site_url ? `${cfg.site_url}/media/og.jpg` : '',
    noindex: cfg.site_url && cfg.listed ? '' : '1',
    hosting: cfg.hosting ? '1' : '',             // {{#if hosting}}: the three steps, with the deploy buttons
    worlds: cfg.worlds ? '1' : '',               // {{#if worlds}}: the clubs
    // {{#if worlds_open}}: the buttons to worlds_hub; else "By invitation for now" and no link to the hub
    worlds_open: cfg.worlds && cfg.worlds_open ? '1' : '',
    // {{#if install_guide}}: opening the apps the first time (docs/install-apps.md), with a Mac or Windows download to
    // open; {{#if install_mac}} and {{#if install_windows}}: each platform's steps, only once its download has a link
    install_guide: cfg.install_guide && (cfg.downloads.mac || cfg.downloads.windows) ? '1' : '',
    install_mac: cfg.install_guide && cfg.downloads.mac ? '1' : '',
    install_windows: cfg.install_guide && cfg.downloads.windows ? '1' : '',
    preview_bar: preview ? previewBar(preview) : '',
    film: {},
  };
  for (const f of FILMS) if (!f.worlds || cfg.worlds) v.film[f.name] = film(f);   // {{{film.hero}}}
  v.strip = { ...STRIP, day: strip('day'), evening: strip('evening') };   // {{{strip.day}}}
  v.whole = cfg.worlds ? whole() : '';           // {{{whole}}}: the link to the film with sound, {{#if whole}}: when there is one
  v.deploy_buttons = deployButtons(cfg, doc);
  for (const p of PLATFORMS) {
    v[`status_${p.id}`] = cfg.downloads[p.id]
      ? `<a class="tag tag-go" href="${esc(cfg.downloads[p.id])}">${icon('download')}${p.name}</a>`
      : `<span class="tag">${p.name}: coming soon</span>`;
  }
  return v;
}

// The bar at the top of the launch preview, so that no one takes it for the page that is out.
function previewBar(preview) {
  const on = ['listed for search engines', 'the steps to host an office', 'the install guide', 'the buttons to the hub'];
  const standins = [preview.standins.length && `the ${preview.standins.join(' and ')} download links`, preview.hubStandin && 'the hub\'s address'].filter(Boolean);
  const many = standins.length > 1 || preview.standins.length > 0;
  const links = standins.length ? `, and ${standins.join(' and ')} ${many ? 'are stand-ins' : 'is a stand-in'}` : '';
  return '<div role="note" style="position:relative;z-index:60;background:#ffd54a;color:#1c1f2c;font:700 14px/1.45 system-ui,sans-serif;padding:8px 18px;text-align:center">'
    + `Launch preview, not the page that is out: ${on.join(', ')} are on${links}.</div>`;
}

// The films, each in site/src/media/films: <name>.webm (AV1) and <name>.mp4 (H.264, for browsers without AV1), with the
// first picture as <name>.webp and <name>.jpg. `tall`: there is an upright cut, <name>-tall.*, for narrow windows, and
// for a film that fills the window (`fills`) also for one that is taller than wide: the still by its media query here,
// the film by site.js, and style.css has the same two. They are recorded from the game itself, in a test office with
// made-up people.
// The still is a picture under the film, which shows it until the film plays, and for good when it never plays. Unlike
// a video's poster, the picture can wait until it is near the screen (loading="lazy") and can be WebP.
// The film has no controls in the HTML: a video with controls and no frame draws a grey box over the still.
// site.js gives each one that plays by itself a button of its own; with less motion, or in a browser that refuses,
// it waits behind that button, on its still. Without the script a browser shows every video's controls, so the
// style sheet hides the videos until site.js marks the page (html.js): the stills stay, as pictures.
// `worlds`: only the clubs' section shows it, so its files are in site/src/media/worlds, which stays out while "worlds" is off.
const NARROW = '(max-width: 720px)', UPRIGHT = `${NARROW}, (max-aspect-ratio: 1/1)`;
const FILMS = [
  { name: 'hero', w: 1920, h: 1080, tall: [1080, 1920], fills: true, first: true, label: 'A film from the game: a white house with five open floors in the morning sun. Small robots sit at their desks, a lift goes up beside it, and a white rocket stands between the trees on its roof' },
  { name: 'evening', w: 1920, h: 1080, tall: [1080, 1920], fills: true, first: true, label: 'A film from the game: the same house in the evening. Lamps shine on every floor, and the robots still work' },
  { name: 'walk', w: 1600, h: 900, tall: [720, 900], label: 'A film from the game: the upper floors of the house lift, and one looks into the lowest one. A green robot walks past the desks and the stove to a blue one, and the two wave and laugh' },
  { name: 'desk', w: 720, h: 900, label: 'A film from the game: a red robot in a top hat comes to the desk of a green one and asks: Shall we ship the new checkout today? It gets a yes, and both are happy' },
  { name: 'fuel', w: 1600, h: 900, tall: [720, 900], label: 'A film from the game: the roof garden in the evening, with a string of lights. The glass in the white rocket fills with golden fuel' },
  { name: 'launch', w: 1600, h: 900, tall: [720, 1280], once: true, label: 'A film from the game: a robot presses the red button on the roof, everybody climbs into the rocket, it takes off, and the crew floats in front of Saturn' },
  { name: 'tower', w: 1600, h: 900, tall: [720, 1280], fills: true, label: 'A film from the game: a round glass tower stands above the clouds at dusk. Its engines light up, and it lifts off' },
  { name: 'slide', w: 1600, h: 900, tall: [720, 900], label: 'A film from the game: a robot jumps into the glass slide on the roof of the tower and rides it down through every floor, into the ball pit' },
  { name: 'whale', worlds: true, w: 1600, h: 900, tall: [720, 900], label: 'A film from the game: a whale as big as a ship, with a lit padel court on its back, comes up out of the evening sea and rises to the moon' },
  { name: 'court', worlds: true, w: 1200, h: 750, label: 'A film from the game: four small robots play padel on a glowing glass court, under wooden arches with lamps, in front of the whale\'s tail' },
  { name: 'ring', worlds: true, w: 1200, h: 750, label: 'A film from the game: robots play soccer inside a ring in space. The pitch goes up behind the goal, and the stands are full of small fans' },
];

// The house with 24 floors, as high as the way past it: one picture for each light, in tiles that lie on top of each other to the
// pixel (web/tools/trailer). Which of them the page needs in which light: style.css.
const STRIP = { floors: 24, people: 384, tiles: 5, w: 1120, h: 1100 };
function strip(hour) {
  let out = '';
  for (let i = 1; i <= STRIP.tiles; i++) {
    const [small, file] = ['-640.webp', '.webp'].map((ext) => {
      if (!existsSync(join(SRC, 'media', 'house', `${hour}-${i}${ext}`))) throw new Error(`site/src/media/house/${hour}-${i}${ext} is missing (STRIP in build.mjs)`);
      return `media/house/${hour}-${i}${ext}`;
    });
    const alt = i > 1 ? '' : hour === 'day' ? `The house with ${STRIP.floors} open floors, one above the other: robots at their desks on every one, and a rocket and trees on the roof` : 'The same house in the evening, with lamps on every floor';
    out += `<span class="tile"><img srcset="${small} 640w, ${file} ${STRIP.w}w" sizes="(max-width: 720px) 100vw, min(54vw, 660px)" src="${file}" width="${STRIP.w}" height="${STRIP.h}" loading="lazy" decoding="async" alt="${alt}"></span>`;
  }
  return out;
}

function film(f) {
  const folder = f.worlds ? 'worlds' : 'films';
  const file = (ext) => {
    if (!existsSync(join(SRC, 'media', folder, `${f.name}${ext}`))) throw new Error(`site/src/media/${folder}/${f.name}${ext} is missing (FILMS in build.mjs)`);
    return `media/${folder}/${f.name}${ext}`;
  };
  const windows = f.fills ? UPRIGHT : NARROW;
  const tall = f.tall ? `<source media="${windows}" type="image/webp" srcset="${file('-tall.webp')}" width="${f.tall[0]}" height="${f.tall[1]}">` : '';
  if (f.tall) for (const ext of ['-tall.webm', '-tall.mp4']) file(ext);
  const still = `<picture class="still">${tall}<source type="image/webp" srcset="${file('.webp')}">`
    + `<img src="${file('.jpg')}" alt="" width="${f.w}" height="${f.h}" decoding="async" loading="lazy"${f.first ? ' fetchpriority="high"' : ''}></picture>`;
  const sources = `<source src="${file('.webm')}" type='${webmType(join(SRC, 'media', folder, `${f.name}.webm`))}'><source src="${file('.mp4')}" type="video/mp4">`;
  return `<div class="film">${still}<video muted${f.once ? '' : ' loop'} playsinline preload="none" width="${f.w}" height="${f.h}"${f.once ? '' : ' data-autoplay'}${f.tall ? ` data-tall="${windows}"` : ''} aria-label="${esc(f.label)}">${sources}</video></div>`;
}

// The film with sound: all the worlds one after another. It is too big for the repository: web/clubs/tools/films/whole.sh
// makes it and puts it into site/film, which git leaves alone, and without it the page has no link to it. The link is one
// to the file: site.js shows it over the page (the upright cut in a window that is taller than wide), and nothing of it
// loads before somebody asks for it. Its first picture is the launch's.
const FILM = join(HERE, 'film'), WHOLE = ['whole.webm', 'whole.mp4', 'whole-tall.webm', 'whole-tall.mp4'];
function whole() {
  const missing = WHOLE.filter((f) => !existsSync(join(FILM, f)));
  if (missing.length === WHOLE.length) return '';
  if (missing.length) throw new Error(`site/film/${missing[0]} is missing (web/clubs/tools/films/whole.sh cut, and cut tall)`);
  const secs = Math.round(mp4Seconds(join(FILM, 'whole.mp4'))), long = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return `<a id="watch" href="film/whole.mp4" data-webm="film/whole.webm" data-type='${webmType(join(FILM, 'whole.webm'))}' data-tall="${UPRIGHT}" data-poster="media/films/tower.webp">`
    + `${icon('play')}Watch the film <span>${long}, with sound</span></a>`;
}

// How long an MP4 is, from its header (mvhd: its clock's ticks in a second, and how many of them it lasts).
function mp4Seconds(file) {
  const fd = openSync(file, 'r'), head = Buffer.alloc(65536), n = readSync(fd, head, 0, head.length, 0), i = head.subarray(0, n).indexOf('mvhd');
  closeSync(fd);
  if (i < 0) throw new Error(`${file}: its header is not at the beginning (ffmpeg -movflags +faststart)`);
  const at = i + (head[i + 4] === 1 ? 24 : 16);
  return (head[i + 4] === 1 ? Number(head.readBigUInt64BE(at + 4)) : head.readUInt32BE(at + 4)) / head.readUInt32BE(at);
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

// The first of the three steps to an office of one's own: Render's deploy button (it reads render.yaml at the top of the
// public repository), Railway's once there is a template (railway_template), and the guide for each other way.
function deployButtons(cfg, doc) {
  const buttons = [
    cfg.repo && `<a class="btn btn-sm" href="https://render.com/deploy?repo=${esc(cfg.repo)}">${icon('server')}Deploy to Render</a>`,
    cfg.railway_template && `<a class="btn btn-line btn-sm" href="${esc(cfg.railway_template)}">${icon('server')}Deploy on Railway</a>`,
  ];
  const guides = [['render', 'Render', !cfg.repo], ['railway', 'Railway', !cfg.railway_template], ['fly', 'Fly.io', true],
    ['compose', 'Docker Compose', true]].filter(([, , show]) => show)
    .map(([path, name]) => `<a class="chip" href="${esc(doc(`deploy/${path}/README.md`))}">${name}</a>`);
  return [...buttons, ...guides].filter(Boolean).join('');
}

function lookup(v, key) {
  let cur = v;
  for (const part of key.split('.')) {
    if (cur == null || typeof cur !== 'object' || !(part in cur)) throw new Error(`template: unknown value {{${key}}}`);
    cur = cur[part];
  }
  if (cur != null && typeof cur === 'object') throw new Error(`template: {{${key}}} is not a single value`);
  return cur == null ? '' : String(cur);
}

// {{#if}} blocks may nest: the innermost (one with no {{#if in it) is decided first, until none is left.
const IF = /\{\{#if ([\w.]+)\}\}((?:(?!\{\{#if )[\s\S])*?)\{\{\/if\}\}/;
function render(tpl, v) {
  let out = tpl;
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

// "Walk in": see the top of this file. Its two pages, each with the picture that a link to it shows. Returns the folder's name.
const LOOKS = { house: 'og-house.jpg', tower: 'og-tower.jpg' };
async function tower(cfg, dist) {
  const { page } = await import(pathToFileURL(join(WEB, 'demo', 'page.mjs')).href);
  const under = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => join(e.parentPath, e.name)).map((file) => [relative(dir, file).split(sep).join('/'), file]);
  const files = [...under(join(WEB, 'public')).filter(([name]) => name !== 'index.html'),
    ...under(join(WEB, 'demo')).filter(([name]) => !name.endsWith('.mjs')).map(([name, file]) => [`demo/${name}`, file])]
    .sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, file]) => [name, readFileSync(file)]);
  const id = lay(files, join(dist, 'tower'));
  const html = readFileSync(join(WEB, 'public', 'index.html'), 'utf8');
  for (const [look, picture] of Object.entries(LOOKS)) {
    mkdirSync(join(dist, look), { recursive: true });
    writeFileSync(join(dist, look, 'index.html'), page(html, {
      look, files: `/tower/${id}/`, url: cfg.site_url && `${cfg.site_url}/${look}/`, image: cfg.site_url && `${cfg.site_url}/media/${picture}`, listed: Boolean(cfg.site_url && cfg.listed) }));
  }
  return id;
}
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

// "Try it": see the top of this file. Only what the two pages load goes in (web/clubs/tools/gather.mjs finds it). Returns the folder's name.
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
      files: `/clubs/${id}/`, url: cfg.site_url && `${cfg.site_url}/${club}/`, image: cfg.site_url && `${cfg.site_url}/media/worlds/og-${club}.jpg`, listed: Boolean(cfg.site_url && cfg.listed) }));
  }
  return id;
}

// Vercel reads this from the folder it publishes. A page that was open before asks for the files of its own build: it
// gets today's, not nothing.
function hostRules(dist, builds) {
  const all = Object.entries(builds).filter(([, id]) => id);
  writeFileSync(join(dist, 'vercel.json'), `${JSON.stringify({
    headers: all.flatMap(([at]) => [{ source: `/${at}/:build([0-9a-f]{10})/(.*)`, headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: `/${at}/(.*)\\.bin`, headers: [{ key: 'Content-Encoding', value: 'br' }] }]),
    rewrites: all.map(([at, id]) => ({ source: `/${at}/:build([0-9a-f]{10})/:path*`, destination: `/${at}/${id}/:path*` })),
  }, null, 2)}\n`);
}

async function build(cfg, dist, preview, { alone = false } = {}) {
  const v = values(cfg, preview);
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  // media/worlds/ holds the films only the clubs show: the build leaves them out while "worlds" is off
  const worldsOnly = join(SRC, 'media', 'worlds');
  const keep = (f) => cfg.worlds || (f !== worldsOnly && !f.startsWith(worldsOnly + sep));
  for (const e of readdirSync(SRC, { withFileTypes: true })) {
    const from = join(SRC, e.name);
    if (e.isFile() && e.name.endsWith('.html')) writeFileSync(join(dist, e.name), render(readFileSync(from, 'utf8'), v));
    else cpSync(from, join(dist, e.name), { recursive: true, filter: keep });
  }
  if (v.whole) for (const f of WHOLE) cpSync(join(FILM, f), join(dist, 'film', f));
  if (!alone) hostRules(dist, { tower: await tower(cfg, dist), clubs: cfg.worlds ? await clubs(cfg, dist) : null });
  const listed = Boolean(cfg.site_url && cfg.listed);
  writeFileSync(join(dist, 'robots.txt'), listed
    ? `User-agent: *\nAllow: /\nSitemap: ${cfg.site_url}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
  if (listed) {
    writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(cfg.site_url)}/</loc></url>${alone ? '' : [...Object.keys(LOOKS), ...(cfg.worlds ? CLUBS : [])].map((p) => `<url><loc>${esc(cfg.site_url)}/${p}/</loc></url>`).join('')}</urlset>\n`);
  }
  let bytes = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : (bytes += statSync(join(d, e.name)).size)));
  walk(dist);
  console.log(`built ${relative(process.cwd(), dist) || dist} (${(bytes / 1048576).toFixed(1)} MB)`);
  if (preview) {
    console.log(`the launch preview: listed, hosting, install_guide, worlds and worlds_open on${preview.standins.length ? `; stand-in download links: ${preview.standins.join(', ')}` : ''}${preview.hubStandin ? '; a stand-in worlds_hub' : ''} (not for publishing)`);
    return;
  }
  const notSet = [!cfg.site_url && 'site_url', !cfg.repo && 'repo',
    ...PLATFORMS.filter((p) => !cfg.downloads[p.id]).map((p) => `downloads.${p.id}`),
    cfg.hosting && !cfg.railway_template && 'railway_template'].filter(Boolean);
  if (notSet.length) console.log(`not set in site.config.json (fill at launch): ${notSet.join(', ')}`);
  if (cfg.site_url && !listed) console.log('"listed" is false: search engines are asked not to list the page (set it to true at launch)');
  if (!cfg.hosting) console.log('"hosting" is false: the page has no steps to host an office, and no deploy buttons (set it to true at launch)');
  if (!cfg.worlds) console.log('"worlds" is false: the page has no clubs (set it to true to show them)');
  else if (!cfg.worlds_open) console.log('"worlds_open" is false: the clubs are "By invitation for now", and nothing links the hub (set it to true, with worlds_hub, the hub\'s address, when everyone may sign in there)');
  if (cfg.worlds && !v.whole) console.log('site/film is empty: the page has no "Watch the film" (web/clubs/tools/films/whole.sh makes it)');
  if (!cfg.worlds && cfg.worlds_open) console.log('"worlds_open" is true, but "worlds" is false: the page links no hub');
  if (!cfg.install_guide) console.log('"install_guide" is false: nothing on opening the apps the first time (docs/install-apps.md has the words)');
  else if (!cfg.downloads.mac || !cfg.downloads.windows) {
    const waiting = ['mac', 'windows'].filter((p) => !cfg.downloads[p]).map((p) => `downloads.${p}`);
    console.log(`"install_guide" is on: the steps for opening an app the first time show once its download has a link (empty: ${waiting.join(', ')})`);
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

// A small static server for looking at the build on this computer (127.0.0.1 only). It answers byte ranges, which
// Safari needs to play a video.
function serve(dist, port) {
  createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(dist, path));
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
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

const args = process.argv.slice(2);
const raw = JSON.parse(readFileSync(join(HERE, 'site.config.json'), 'utf8'));
let preview = null;
if (args.includes('--launch-preview')) {
  // a download or a hub address the config has stays; the others the preview fills get a stand-in
  const standins = PLATFORMS.filter((p) => !String(raw.downloads?.[p.id] || '').trim() && PREVIEW.downloads[p.id]);
  const downloads = { ...raw.downloads };
  for (const p of standins) downloads[p.id] = PREVIEW.downloads[p.id];
  const hub = String(raw.worlds_hub || '').trim();
  preview = { raw: { ...raw, ...PREVIEW, downloads, worlds_hub: hub || PREVIEW.worlds_hub }, standins: standins.map((p) => p.name), hubStandin: !hub };
}
const cfg = readConfig(preview ? preview.raw : raw);
const dist = join(HERE, preview ? 'dist-preview' : 'dist');
await build(cfg, dist, preview, { alone: args.includes('--no-tower') });
if (args.includes('--serve')) {
  const i = args.indexOf('--port');
  serve(dist, i >= 0 ? Number(args[i + 1]) : 8484);
}
