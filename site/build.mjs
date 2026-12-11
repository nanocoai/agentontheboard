#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Builds the Agent Office site: site/src and site/site.config.json -> site/dist (static files, no dependencies).
//   node site/build.mjs                    build into site/dist
//   node site/build.mjs --serve            build, then serve site/dist on http://127.0.0.1:8484 (--port <n>)
//   node site/build.mjs --launch-preview   build the launch's state into site/dist-preview (with --serve: serve it)
// Templates in src/*.html: {{key}} or {{key.sub}} puts a value in (HTML-escaped), {{{key}}} puts in a snippet this
// script makes (never config text), and {{#if key}} ... {{else}} ... {{/if}} keeps one side (they may nest). {{#}} is
// the next section's number (01, 02, ...), counted once the {{#if}}s are decided: a section that is off moves the
// ones after it up.
// An empty value counts as not set: a download that is not set shows "coming soon", an empty repo sends its links
// to the page's own open-source section, and an empty site_url keeps the page out of search engines. So does
// "listed": false (the default) with a site_url: the page then has its address for link previews, and search
// engines are asked not to list it until the launch sets "listed": true. The switches for what is not out yet are
// false by default: "hosting" (the "Host your office" section and its deploy buttons), "browser" (the office in a
// browser, from the invite link), "worlds" (the "Start a world" section for groups of friends) and "worlds_open"
// (whether the hosted worlds are open to everyone: then the section's button leads to "worlds_hub", the hub's
// address; until then the section says "Opening soon" and links no hub). "install_guide" (how to open the unsigned
// apps the first time, the words of docs/install-apps.md) shows each platform's steps only once its download has a
// link: none while "coming soon".
// --launch-preview turns them all on, with "listed" and stand-in links for the downloads and the hub that the config
// does not have, and never touches site/dist or the config: a look at the launch's page before the launch.
import { createHash } from 'node:crypto';
import { closeSync, cpSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');

const PLATFORMS = [
  { id: 'mac', name: 'Mac', icon: 'laptop' },
  { id: 'windows', name: 'Windows', icon: 'laptop' },
  { id: 'ios', name: 'iPhone', icon: 'phone' },
  { id: 'android', name: 'Android', icon: 'phone' },
];

// The launch preview: the switches on, and stand-in links for the downloads and the hub that the config does not have
// yet (the phones' stay "coming soon").
const PREVIEW = {
  listed: true, hosting: true, browser: true, install_guide: true, worlds: true, worlds_open: true,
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
  if (worlds && worldsOpen && !worldsHub) throw new Error('site.config.json: "worlds" and "worlds_open" are true, but worlds_hub is empty: the "Start a world" button leads to the hub\'s https:// address');
  return { site_url: url(raw.site_url, 'site_url'), listed: raw.listed === true, repo: url(raw.repo, 'repo'),
    branch: String(raw.branch || 'main'), downloads, made_by: madeBy, hosting: raw.hosting === true,
    railway_template: url(raw.railway_template, 'railway_template'), browser: raw.browser === true,
    install_guide: raw.install_guide === true, worlds, worlds_open: worldsOpen, worlds_hub: worldsHub };
}

function hashOf(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
}

// The values the templates can use: the config, links made from it, file hashes for caching, and snippets.
function values(cfg, preview) {
  const has = (f) => existsSync(join(SRC, 'media', f));
  const doc = (path) => (cfg.repo ? `${cfg.repo}/blob/${cfg.branch}/${path}` : '#open-source');
  const links = {
    repo: cfg.repo || '#open-source',
    self_hosting: doc('docs/self-hosting.md'),
    by_hand: doc('docs/self-hosting-by-hand.md'),
    connectors: doc('docs/connectors.md'),
    architecture: doc('docs/architecture.md'),
    spec: cfg.repo ? `${cfg.repo}/tree/${cfg.branch}/spec` : '#open-source',
    character_kit: doc('docs/character-kit.md'),
    item_kit: doc('docs/item-kit.md'),
    companion: doc('companion/mac/README.md'),
    board: doc('docs/board.md'),
    web_build: doc('client/README.md#the-web-build'),
    install_apps: doc('docs/install-apps.md'),
    pack_license: doc('packs/default/LICENSE.md'),
    license: doc('LICENSE'),
    deploy: doc('deploy/README.md'),
    host: cfg.hosting ? '#host' : '#self-host',
  };
  const v = {
    ...cfg,
    links,
    v: { css: hashOf(join(SRC, 'style.css')), js: hashOf(join(SRC, 'site.js')) },
    og_image: cfg.site_url ? `${cfg.site_url}/media/og.jpg` : '',
    noindex: cfg.site_url && cfg.listed ? '' : '1',
    hosting: cfg.hosting ? '1' : '',             // {{#if hosting}}: the "Host your office" section
    browser: cfg.browser ? '1' : '',             // {{#if browser}}: the office in a browser, from the invite link
    worlds: cfg.worlds ? '1' : '',               // {{#if worlds}}: the "Start a world" section
    // {{#if worlds_open}}: the section's "Start a world" button, to worlds_hub; else "Opening soon" and no hub link
    worlds_open: cfg.worlds && cfg.worlds_open ? '1' : '',
    // {{#if install_guide}}: opening the apps the first time (docs/install-apps.md), with a Mac or Windows download to
    // open; {{#if install_mac}} and {{#if install_windows}}: each platform's steps, only once its download has a link
    install_guide: cfg.install_guide && (cfg.downloads.mac || cfg.downloads.windows) ? '1' : '',
    install_mac: cfg.install_guide && cfg.downloads.mac ? '1' : '',
    install_windows: cfg.install_guide && cfg.downloads.windows ? '1' : '',
    preview_bar: preview ? previewBar(preview) : '',
    clip: {},
    world_picture: {},
  };
  v.hero_media = heroMedia(has);
  if (cfg.worlds) for (const [kind, p] of Object.entries(WORLD_PICTURES)) v.world_picture[kind] = worldPicture(has, p);
  for (const c of CLIPS) v.clip[c.name.replace(/-/g, '_')] = clipMedia(has, c);   // {{clip.office_day}}
  v.download_main = downloadButton(cfg, 'btn btn-primary btn-lg');
  // the nav's short button names no platform, so it leads to the Apps section (every download), never to one file
  v.download_nav = `<a class="btn btn-primary btn-sm" href="#apps">${icon('download')}${cfg.downloads.mac || cfg.downloads.windows ? 'Download' : 'Get the app'}</a>`;
  v.download_final = downloadButton(cfg, 'btn btn-primary btn-lg');
  v.platforms = PLATFORMS.map((p) => cfg.downloads[p.id]
    ? `<li><a class="chip" href="${esc(cfg.downloads[p.id])}">${icon(p.icon)}${p.name}</a></li>`
    : `<li><span class="chip is-soon">${icon(p.icon)}${p.name} <small>soon</small></span></li>`).join('')
    + (cfg.browser ? `<li><a class="chip" href="#apps">${icon('globe')}Browser <small>no install</small></a></li>`
      : `<li><span class="chip is-soon">${icon('globe')}Browser <small>soon</small></span></li>`)
    + `<li><a class="chip" href="${links.host}">${icon('server')}Server <small>Docker</small></a></li>`;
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
  const on = ['listed for search engines', 'the "Host your office" section', 'the office in a browser', 'the install guide link', 'the "Start a world" section and its button'];
  const standins = [preview.standins.length && `the ${preview.standins.join(' and ')} download links`, preview.hubStandin && 'the hub\'s address'].filter(Boolean);
  const many = standins.length > 1 || preview.standins.length > 0;
  const links = standins.length ? `, and ${standins.join(' and ')} ${many ? 'are stand-ins' : 'is a stand-in'}` : '';
  return '<div role="note" style="position:relative;z-index:60;background:#ffd54a;color:#1c1f2c;font:700 14px/1.45 system-ui,sans-serif;padding:8px 18px;text-align:center">'
    + `Launch preview, not the page that is out: ${on.join(', ')} are on${links}.</div>`;
}

// A video's still: its first frame (<name>-poster.jpg) as a picture under the video, which shows it until the
// video plays, and for good when it never plays. Unlike a video's poster, the picture can wait until it is near the
// screen (loading="lazy") and can be WebP: <name>-poster.webp, with <name>-poster-960.webp as the smaller copy.
// The video has no controls in the HTML: a video with controls and no frame draws a grey box over the still.
// site.js gives it its controls, with the loaded still as its poster, when it will not play by itself (less
// motion, or a browser that refuses). Without the script a browser shows every video's controls, so the style
// sheet hides the videos until site.js marks the page (html.js): the stills stay, as pictures.
function still(has, c, lazy) {
  const jpg = has(`${c.name}-poster.jpg`) ? `${c.name}-poster.jpg` : c.picture;
  if (!jpg) return '';
  const set = [c.w > 960 && has(`${c.name}-poster-960.webp`) && `media/${c.name}-poster-960.webp 960w`,
    has(`${c.name}-poster.webp`) && `media/${c.name}-poster.webp ${c.w}w`].filter(Boolean);
  const webp = set.length ? `<source type="image/webp" srcset="${set.join(', ')}" sizes="${c.sizes}">` : '';
  return `<picture class="still">${webp}<img src="media/${jpg}" alt="" width="${c.w}" height="${c.h}" decoding="async"${lazy ? ' loading="lazy"' : ''}></picture>`;
}

function video(has, c, cls, extra = '') {
  const sources = [extra, has(`${c.name}.webm`) && `<source src="media/${c.name}.webm" type='${webmType(join(SRC, 'media', `${c.name}.webm`))}'>`,
    has(`${c.name}.mp4`) && `<source src="media/${c.name}.mp4" type="video/mp4">`].filter(Boolean).join('');
  return `<video class="${cls}" muted loop playsinline preload="none" width="${c.w}" height="${c.h}" data-autoplay aria-label="${esc(c.label)}">${sources}</video>`;
}

// The hero: the video when site/src/media has hero.mp4 or hero.webm (hero-960.mp4, if there, is the smaller copy
// for small screens), over its still (hero-poster.jpg, or the evening office), else the evening office picture.
const HERO = { name: 'hero', w: 1600, h: 900, picture: 'office-evening.jpg', sizes: '(max-width: 1180px) 100vw, 1120px',
  label: 'A short video of the demo office in the Agent Office app: made-up people and their agents at work' };
function heroMedia(has) {
  if (has('hero.mp4') || has('hero.webm')) {
    const small = has('hero-960.mp4') ? '<source src="media/hero-960.mp4" type="video/mp4" media="(max-width: 960px)">' : '';
    return `<div class="media">${still(has, HERO, false)}${video(has, HERO, 'window-media', small)}</div>`;
  }
  return '<picture><source type="image/webp" srcset="media/office-evening-960.webp 960w, media/office-evening.webp 1600w" sizes="(max-width: 1180px) 100vw, 1120px">'
    + '<img class="window-media" src="media/office-evening.jpg" width="1600" height="900" fetchpriority="high" '
    + 'alt="The demo office in the Agent Office app in the evening: made-up people and their agents at their desks with name pills and speech bubbles, focus rooms and a roof terrace upstairs, and a padel court"></picture>';
}

// Short clips that take a section picture's place when site/src/media has <name>.mp4 (and <name>.webm, the same clip
// in AV1 or VP9). The still is <name>-poster.jpg (the clip's first frame) or else the section's picture, and without
// the clip the page shows the picture. The "Host your office" steps have clips only (host-*): without them, no clip.
const SPLIT = '(max-width: 860px) 100vw, 640px';
const DUO = '(max-width: 900px) 100vw, 546px';
const STEP = '(max-width: 640px) 100vw, 380px';
const CLIPS = [
  { name: 'shop', w: 1280, h: 720, picture: 'shop.jpg', sizes: SPLIT, label: 'A short video of the shop in the Agent Office app: a robot on the locker stage dances, waves and cheers' },
  { name: 'padel', w: 1280, h: 720, picture: 'padel.jpg', sizes: SPLIT, label: 'A short video of a padel match on the office court in the Agent Office app' },
  { name: 'office-day', w: 1280, h: 720, picture: 'office-day.jpg', sizes: DUO, label: 'A short video of the demo office in the afternoon, the camera drifting slowly over the building' },
  { name: 'office-evening', w: 1280, h: 720, picture: 'office-evening.jpg', sizes: DUO, label: 'A short video of the same office in the evening, the camera drifting slowly over the building' },
  { name: 'host-deploy', w: 960, h: 600, sizes: STEP, label: 'A short video of a terminal: Docker Compose builds and starts an office, and its log prints the one-time setup link' },
  { name: 'host-setup', w: 960, h: 600, sizes: STEP, label: 'A short video of the setup page in a browser: the one-time code, the office\'s name, GitHub, the people and the sign-in, up to "Your office is ready". The steps on GitHub itself are shown as a label' },
  { name: 'host-invite', w: 960, h: 600, sizes: STEP, label: 'A short video of the invite link: the done page copies it, and the invite page offers to open the office in the app or to download the app' },
];

function clipMedia(has, c) {
  if (!has(`${c.name}.mp4`)) return '';
  return `<div class="media">${still(has, c, true)}${video(has, c, 'clip')}</div>`;
}

// The "Start a world" section's pictures, one line for each kind of world: its name in site/src/media (<name>.jpg,
// with <name>.webp and a smaller <name>-960.webp or -800.webp when there), its size, and what it shows. The three
// are one set, the worlds by day rendered from the game (tools/make-media.sh --worlds makes them). A picture
// that only this section shows goes in media/worlds/, which the build leaves out while "worlds" is off. Each kind's
// card shows its picture at 16:9 (the hero picture's rule): a third of the page on a computer, under half beside its
// words on a tablet, and the whole width on a phone.
const WORLD = '(max-width: 640px) 100vw, (max-width: 900px) 45vw, 380px';
const WORLD_PICTURES = {
  soccer: ['worlds/soccer', 1600, 900, 'A made-up soccer club, FC Friends, by day: its pitch, a covered stand with the scoreboard and the clubhouse with its terrace. By the pitch, its players, drawn as small robots, with their name labels; a robot sign marks the club\'s two bots'],
  padel: ['worlds/padel', 1600, 900, 'A made-up padel club by day: two blue courts with glass walls and a match on one of them, the terrace with its sofas and string lights, the bar and the kiosk. Its players are drawn as small robots, with their name labels; a robot sign marks the club\'s two bots'],
  office: ['worlds/office', 1600, 900, 'A made-up office, Studio Five, by day, from above: its agents at their desks with their name labels, the week\'s numbers on the wall, the coffee corner, the lounge and the office\'s padel court with its league board'],
};

function worldPicture(has, [name, w, h, alt]) {
  if (!has(`${name}.jpg`)) throw new Error(`"worlds": site/src/media/${name}.jpg is missing (WORLD_PICTURES in build.mjs)`);
  const small = [960, 800].find((s) => s < w && has(`${name}-${s}.webp`));
  const set = [small && `media/${name}-${small}.webp ${small}w`, has(`${name}.webp`) && `media/${name}.webp ${w}w`].filter(Boolean);
  const webp = set.length ? `<source type="image/webp" srcset="${set.join(', ')}" sizes="${WORLD}">` : '';
  return `<picture>${webp}<img class="window-media" src="media/${name}.jpg" width="${w}" height="${h}" loading="lazy" decoding="async" alt="${esc(alt)}"></picture>`;
}

// The WebM's codec, read from its header, so a browser that cannot play it goes straight to the MP4.
function webmType(file) {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(8192);
  const n = readSync(fd, head, 0, head.length, 0);
  closeSync(fd);
  const text = head.subarray(0, n).toString('latin1');
  if (text.includes('V_AV1')) return 'video/webm; codecs="av01.0.08M.08"';
  if (text.includes('V_VP9')) return 'video/webm; codecs="vp9"';
  if (text.includes('V_VP8')) return 'video/webm; codecs="vp8"';
  return 'video/webm';
}

// The "Host your office" section's first step: Render's deploy button (it reads render.yaml at the top of the
// public repository), Railway's once there is a template (railway_template), and the guide for each other way.
function deployButtons(cfg, doc) {
  const buttons = [
    cfg.repo && `<a class="btn btn-primary btn-sm" href="https://render.com/deploy?repo=${esc(cfg.repo)}">${icon('server')}Deploy to Render</a>`,
    cfg.railway_template && `<a class="btn btn-ghost btn-sm" href="${esc(cfg.railway_template)}">${icon('server')}Deploy on Railway</a>`,
  ];
  const guides = [['render', 'Render', !cfg.repo], ['railway', 'Railway', !cfg.railway_template], ['fly', 'Fly.io', true],
    ['compose', 'Docker Compose', true]].filter(([, , show]) => show)
    .map(([path, name]) => `<a class="chip" href="${esc(doc(`deploy/${path}/README.md`))}">${name}</a>`);
  return [...buttons, ...guides].filter(Boolean).join('');
}

function downloadButton(cfg, cls) {
  if (cfg.downloads.mac) return `<a class="${cls}" href="${esc(cfg.downloads.mac)}">${icon('download')}Download for Mac</a>`;
  return `<a class="${cls}" href="#apps">${icon('download')}Mac app <span class="soon">coming soon</span></a>`;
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
  let n = 0;
  out = out.replace(/\{\{#\}\}/g, () => String(++n).padStart(2, '0'));
  out = out.replace(/\{\{\{([\w.]+)\}\}\}/g, (_, key) => lookup(v, key));
  out = out.replace(/\{\{([\w.]+)\}\}/g, (_, key) => esc(lookup(v, key)));
  if (/\{\{|\}\}/.test(out)) throw new Error('template: a {{ }} is left over');
  return out;
}

function build(cfg, dist, preview) {
  const v = values(cfg, preview);
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  // media/worlds/ holds the pictures only the "Start a world" section shows: without it, the build is as before it
  const worldsOnly = join(SRC, 'media', 'worlds');
  const keep = (f) => cfg.worlds || (f !== worldsOnly && !f.startsWith(worldsOnly + sep));
  for (const e of readdirSync(SRC, { withFileTypes: true })) {
    const from = join(SRC, e.name);
    if (e.isFile() && e.name.endsWith('.html')) writeFileSync(join(dist, e.name), render(readFileSync(from, 'utf8'), v));
    else cpSync(from, join(dist, e.name), { recursive: true, filter: keep });
  }
  const listed = Boolean(cfg.site_url && cfg.listed);
  writeFileSync(join(dist, 'robots.txt'), listed
    ? `User-agent: *\nAllow: /\nSitemap: ${cfg.site_url}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
  if (listed) {
    writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(cfg.site_url)}/</loc></url></urlset>\n`);
  }
  let bytes = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : (bytes += statSync(join(d, e.name)).size)));
  walk(dist);
  console.log(`built ${relative(process.cwd(), dist) || dist} (${(bytes / 1048576).toFixed(1)} MB)`);
  if (preview) {
    console.log(`the launch preview: listed, hosting, browser, install_guide, worlds and worlds_open on${preview.standins.length ? `; stand-in download links: ${preview.standins.join(', ')}` : ''}${preview.hubStandin ? '; a stand-in worlds_hub' : ''} (not for publishing)`);
    return;
  }
  const notSet = [!cfg.site_url && 'site_url', !cfg.repo && 'repo',
    ...PLATFORMS.filter((p) => !cfg.downloads[p.id]).map((p) => `downloads.${p.id}`),
    cfg.hosting && !cfg.railway_template && 'railway_template'].filter(Boolean);
  if (notSet.length) console.log(`not set in site.config.json (fill at launch): ${notSet.join(', ')}`);
  if (cfg.site_url && !listed) console.log('"listed" is false: search engines are asked not to list the page (set it to true at launch)');
  if (!cfg.hosting) console.log('"hosting" is false: the page has no "Host your office" section (set it to true at launch)');
  if (!cfg.worlds) console.log('"worlds" is false: the page has no "Start a world" section (set it to true to show it)');
  else if (!cfg.worlds_open) console.log('"worlds_open" is false: the "Start a world" section says "Opening soon" and links no hub (set it to true, with worlds_hub, the hub\'s address, when the hosted worlds open to everyone)');
  if (!cfg.worlds && cfg.worlds_open) console.log('"worlds_open" is true, but "worlds" is false: the page has no "Start a world" section to open');
  if (!cfg.browser) console.log('"browser" is false: the office in a browser is "coming soon" (set it to true when decision 93 is merged and the deploy templates run the published image, which serves /play)');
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
  '.ico': 'image/x-icon',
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
build(cfg, dist, preview);
if (args.includes('--serve')) {
  const i = args.indexOf('--port');
  serve(dist, i >= 0 ? Number(args[i + 1]) : 8484);
}
