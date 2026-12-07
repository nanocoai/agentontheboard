#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Builds the Agent Office site: site/src and site/site.config.json -> site/dist (static files, no dependencies).
//   node site/build.mjs                 build into site/dist
//   node site/build.mjs --serve         build, then serve site/dist on http://127.0.0.1:8484 (--port <n>)
// Templates in src/*.html: {{key}} or {{key.sub}} puts a value in (HTML-escaped), {{{key}}} puts in a snippet this
// script makes (never config text), and {{#if key}} ... {{else}} ... {{/if}} keeps one side (they do not nest).
// An empty value counts as not set: a download that is not set shows "coming soon", an empty repo sends its links
// to the page's own open-source section, and an empty site_url keeps the page out of search engines. So does
// "listed": false (the default) with a site_url: the page then has its address for link previews, and search
// engines are asked not to list it until the launch sets "listed": true.
import { createHash } from 'node:crypto';
import { closeSync, cpSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');
const DIST = join(HERE, 'dist');

const PLATFORMS = [
  { id: 'mac', name: 'Mac', icon: 'laptop' },
  { id: 'windows', name: 'Windows', icon: 'laptop' },
  { id: 'ios', name: 'iPhone', icon: 'phone' },
  { id: 'android', name: 'Android', icon: 'phone' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (id) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;

function readConfig() {
  const raw = JSON.parse(readFileSync(join(HERE, 'site.config.json'), 'utf8'));
  const url = (v, key) => {
    v = String(v || '').trim();
    if (v && !/^https:\/\/[^\s"'<>{}]+$/.test(v)) throw new Error(`site.config.json: ${key} must be an https:// URL or empty`);
    return v.replace(/\/+$/, '');
  };
  const downloads = {};
  for (const p of PLATFORMS) downloads[p.id] = url(raw.downloads?.[p.id], `downloads.${p.id}`);
  const madeBy = { name: String(raw.made_by?.name || '').trim(), url: url(raw.made_by?.url, 'made_by.url') };
  if (!madeBy.name) madeBy.url = '';   // the credit shows only with both a name and an address
  return { site_url: url(raw.site_url, 'site_url'), listed: raw.listed === true, repo: url(raw.repo, 'repo'),
    branch: String(raw.branch || 'main'), downloads, made_by: madeBy };
}

function hashOf(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
}

// The values the templates can use: the config, links made from it, file hashes for caching, and snippets.
function values(cfg) {
  const has = (f) => existsSync(join(SRC, 'media', f));
  const doc = (path) => (cfg.repo ? `${cfg.repo}/blob/${cfg.branch}/${path}` : '#open-source');
  const links = {
    repo: cfg.repo || '#open-source',
    self_hosting: doc('docs/self-hosting.md'),
    connectors: doc('docs/connectors.md'),
    architecture: doc('docs/architecture.md'),
    spec: cfg.repo ? `${cfg.repo}/tree/${cfg.branch}/spec` : '#open-source',
    character_kit: doc('docs/character-kit.md'),
    item_kit: doc('docs/item-kit.md'),
    companion: doc('companion/mac/README.md'),
    pack_license: doc('packs/default/LICENSE.md'),
    license: doc('LICENSE'),
  };
  const v = {
    ...cfg,
    links,
    v: { css: hashOf(join(SRC, 'style.css')), js: hashOf(join(SRC, 'site.js')) },
    og_image: cfg.site_url ? `${cfg.site_url}/media/og.jpg` : '',
    noindex: cfg.site_url && cfg.listed ? '' : '1',
    clip: {},
  };
  v.hero_media = heroMedia(has);
  for (const c of CLIPS) v.clip[c.name.replace(/-/g, '_')] = clipMedia(has, c);   // {{clip.office_day}}
  v.download_main = downloadButton(cfg, 'btn btn-primary btn-lg');
  v.download_nav = downloadButton(cfg, 'btn btn-primary btn-sm', true);
  v.download_final = downloadButton(cfg, 'btn btn-primary btn-lg');
  v.platforms = PLATFORMS.map((p) => cfg.downloads[p.id]
    ? `<li><a class="chip" href="${esc(cfg.downloads[p.id])}">${icon(p.icon)}${p.name}</a></li>`
    : `<li><span class="chip is-soon">${icon(p.icon)}${p.name} <small>soon</small></span></li>`).join('')
    + `<li><a class="chip" href="#self-host">${icon('server')}Server <small>Docker</small></a></li>`;
  for (const p of PLATFORMS) {
    v[`status_${p.id}`] = cfg.downloads[p.id]
      ? `<a class="tag tag-go" href="${esc(cfg.downloads[p.id])}">${icon('download')}${p.name}</a>`
      : `<span class="tag">${p.name}: coming soon</span>`;
  }
  return v;
}

// The hero: the video when site/src/media has hero.mp4 or hero.webm (with hero-poster.jpg, or the evening office,
// before it plays; hero-960.mp4, if there, is the smaller copy for small screens), else the evening office picture.
function heroMedia(has) {
  const poster = has('hero-poster.jpg') ? 'media/hero-poster.jpg' : 'media/office-evening.jpg';
  const sources = [has('hero-960.mp4') && '<source src="media/hero-960.mp4" type="video/mp4" media="(max-width: 960px)">',
    has('hero.webm') && `<source src="media/hero.webm" type='${webmType(join(SRC, 'media', 'hero.webm'))}'>`,
    has('hero.mp4') && '<source src="media/hero.mp4" type="video/mp4">'].filter(Boolean);
  if (has('hero.mp4') || has('hero.webm')) {
    return `<video class="window-media" controls muted loop playsinline preload="none" poster="${poster}" width="1600" height="900" data-autoplay aria-label="A short video of the demo office in the Agent Office app: made-up people and their agents at work">${sources.join('')}</video>`;
  }
  return '<picture><source type="image/webp" srcset="media/office-evening-960.webp 960w, media/office-evening.webp 1600w" sizes="(max-width: 1180px) 100vw, 1120px">'
    + '<img class="window-media" src="media/office-evening.jpg" width="1600" height="900" fetchpriority="high" '
    + 'alt="The demo office in the Agent Office app in the evening: made-up people and their agents at their desks with name pills and speech bubbles, focus rooms and a roof terrace upstairs, and a padel court"></picture>';
}

// Short clips that take a section picture's place when site/src/media has <name>.mp4 (and <name>.webm, the same clip
// in AV1 or VP9). The poster is <name>-poster.jpg (the clip's first frame) or else the picture, and without the clip
// the page shows the picture.
const CLIPS = [
  { name: 'shop', poster: 'shop.jpg', label: 'A short video of the shop in the Agent Office app: a robot on the locker stage dances, waves and cheers' },
  { name: 'padel', poster: 'padel.jpg', label: 'A short video of a padel match on the office court in the Agent Office app' },
  { name: 'office-day', poster: 'office-day.jpg', label: 'A short video of the demo office in the afternoon, the camera drifting slowly over the building' },
  { name: 'office-evening', poster: 'office-evening.jpg', label: 'A short video of the same office in the evening, the camera drifting slowly over the building' },
];

function clipMedia(has, c) {
  if (!has(`${c.name}.mp4`)) return '';
  const poster = has(`${c.name}-poster.jpg`) ? `${c.name}-poster.jpg` : c.poster;   // the clip's first frame
  const webm = has(`${c.name}.webm`) ? `<source src="media/${c.name}.webm" type='${webmType(join(SRC, 'media', `${c.name}.webm`))}'>` : '';
  return `<video class="clip" controls muted loop playsinline preload="none" poster="media/${poster}" width="1600" height="900" data-autoplay aria-label="${esc(c.label)}">`
    + `${webm}<source src="media/${c.name}.mp4" type="video/mp4"></video>`;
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

function downloadButton(cfg, cls, short = false) {
  if (cfg.downloads.mac) return `<a class="${cls}" href="${esc(cfg.downloads.mac)}">${icon('download')}${short ? 'Download' : 'Download for Mac'}</a>`;
  return `<a class="${cls}" href="#apps">${icon('download')}${short ? 'Get the app' : 'Mac app'}${short ? '' : ' <span class="soon">coming soon</span>'}</a>`;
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

function render(tpl, v) {
  let out = tpl.replace(/\{\{#if ([\w.]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_, key, yes, no = '') => (lookup(v, key) ? yes : no));
  if (/\{\{#if|\{\{else\}\}|\{\{\/if\}\}/.test(out)) throw new Error('template: an {{#if}} is nested or not closed');
  out = out.replace(/\{\{\{([\w.]+)\}\}\}/g, (_, key) => lookup(v, key));
  out = out.replace(/\{\{([\w.]+)\}\}/g, (_, key) => esc(lookup(v, key)));
  if (/\{\{|\}\}/.test(out)) throw new Error('template: a {{ }} is left over');
  return out;
}

function build() {
  const cfg = readConfig();
  const v = values(cfg);
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  for (const e of readdirSync(SRC, { withFileTypes: true })) {
    const from = join(SRC, e.name);
    if (e.isFile() && e.name.endsWith('.html')) writeFileSync(join(DIST, e.name), render(readFileSync(from, 'utf8'), v));
    else cpSync(from, join(DIST, e.name), { recursive: true });
  }
  const listed = Boolean(cfg.site_url && cfg.listed);
  writeFileSync(join(DIST, 'robots.txt'), listed
    ? `User-agent: *\nAllow: /\nSitemap: ${cfg.site_url}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
  if (listed) {
    writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(cfg.site_url)}/</loc></url></urlset>\n`);
  }
  const notSet = [!cfg.site_url && 'site_url', !cfg.repo && 'repo',
    ...PLATFORMS.filter((p) => !cfg.downloads[p.id]).map((p) => `downloads.${p.id}`)].filter(Boolean);
  let bytes = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : (bytes += statSync(join(d, e.name)).size)));
  walk(DIST);
  console.log(`built ${relative(process.cwd(), DIST) || DIST} (${(bytes / 1048576).toFixed(1)} MB)`);
  if (notSet.length) console.log(`not set in site.config.json (fill at launch): ${notSet.join(', ')}`);
  if (cfg.site_url && !listed) console.log('"listed" is false: search engines are asked not to list the page (set it to true at launch)');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json',
  '.ico': 'image/x-icon',
};

// A small static server for looking at the build on this computer (127.0.0.1 only). It answers byte ranges, which
// Safari needs to play a video.
function serve(port) {
  createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(DIST, path));
    if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) {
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

build();
const args = process.argv.slice(2);
if (args.includes('--serve')) {
  const i = args.indexOf('--port');
  serve(i >= 0 ? Number(args[i + 1]) : 8484);
}
