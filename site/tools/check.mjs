#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Checks the built site in headless Chrome, with no window and no packages (DevTools over Node's own WebSocket):
// - the page weight and the largest paint, on a computer and on a phone with a slow 4G line (the line and the CPU
//   slowed down as Lighthouse does for phones);
// - accessibility basics: alt text, names of links and buttons, headings, ids and links inside the page, contrast
//   (WCAG AA, also of what is folded), the keyboard (every stop has a visible focus ring), less motion;
// - the demo office on the first screen: its films follow each other, play when one asks for them by keyboard, and stop;
// - the link previews (Open Graph and Twitter cards), the icons, robots.txt;
// - the phone layout: nothing wider than the screen, tap targets, small text;
// - errors: the console, scripts, and requests that failed;
// - with motion, a pause button on each video that plays by itself, and that it stops the video;
// - with --repo-tree, each link into the public repository (a file, a folder, a heading, and the Render button's
//   render.yaml) against a tree of that repository: a clone of it, or the tree a sync will publish. The page goes
//   up only when the repository has them all.
// Serve the build first (it checks what is served), then, for each page (/, /start/ and /start/#self):
//   node site/build.mjs --serve --port 8610
//   node site/tools/check.mjs http://127.0.0.1:8610/ [--out <folder>] [--repo-tree <folder>]
// --out keeps report.json and pictures of the page there (a computer and a phone: the first screen and the whole
// page). The exit status is 1 when a check fails. Needs Node 22 or newer and Chrome (CHROME_PATH names it).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { delimiter, join } from 'node:path';

const args = process.argv.slice(2);
const BASE = new URL(args.find((a) => /^https?:\/\//.test(a)) || 'http://127.0.0.1:8484/');
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
const TREE = args.includes('--repo-tree') ? args[args.indexOf('--repo-tree') + 1] : '';
if (TREE && !existsSync(join(TREE, 'README.md'))) { console.error(`--repo-tree: ${TREE} is not a tree of the repository (no README.md)`); process.exit(2); }
const CONFIG = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Lighthouse's phone line: 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up, and a CPU four times slower
const SLOW_4G = { latency: 150, downloadThroughput: (1638.4 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const DESKTOP = { name: 'computer', width: 1440, height: 900, dpr: 2 };
const PHONE_DEVICE = { name: 'phone', width: 390, height: 844, dpr: 3, mobile: true, line: SLOW_4G, cpu: 4 };

function findChrome() {
  const named = process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (named) return existsSync(named) ? named : null;
  const places = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...(process.env.PATH || '').split(delimiter).filter(Boolean)
      .flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((n) => join(d, n)))];
  return places.find((p) => existsSync(p)) || null;
}

// GitHub's ids for a Markdown file's headings: lower case, punctuation dropped, spaces as dashes, and -1, -2 for the
// same text again; plus any id="" or name="" in its HTML.
function headingIds(md) {
  const ids = new Set(), seen = new Map();
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    for (const a of line.matchAll(/\b(?:id|name)="([^"]+)"/g)) ids.add(a[1]);
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const text = m[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '');
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    ids.add(n ? `${base}-${n}` : base);
  }
  return ids;
}

// The page's links into the public repository (config "repo" and "branch"): its files (blob/), folders (tree/) and
// headings (#...), and the Render button, which needs render.yaml at the top. With a tree, each one is looked up.
function repoLinks(hrefs, tree) {
  const repo = String(CONFIG.repo || '').replace(/\/+$/, ''), branch = CONFIG.branch || 'main';
  const out = { links: 0, missing: [] };
  if (!repo) return out;
  for (const href of new Set(hrefs)) {
    let path = null, dir = false, anchor = '';
    if (href === `https://render.com/deploy?repo=${repo}`) path = 'render.yaml';
    for (const [kind, isDir] of [['blob', false], ['tree', true]]) {
      const pre = `${repo}/${kind}/${branch}/`;
      if (!href.startsWith(pre)) continue;
      const u = new URL(href);
      path = decodeURIComponent(u.pathname.slice(new URL(pre).pathname.length)).replace(/\/+$/, '');
      anchor = decodeURIComponent(u.hash.slice(1));
      dir = isDir;
    }
    if (path === null) continue;
    out.links++;
    if (!tree) continue;
    const file = join(tree, path), name = path + (anchor ? `#${anchor}` : '');
    if (!existsSync(file) || statSync(file).isDirectory() !== dir) out.missing.push(name);
    else if (anchor && /\.md$/i.test(path) && !headingIds(readFileSync(file, 'utf8')).has(anchor)) out.missing.push(name);
  }
  return out;
}

async function launch(program) {
  const profile = mkdtempSync(join(tmpdir(), 'site-check-'));
  const proc = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic', '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-default-apps', '--disable-extensions', '--disable-features=Translate,OptimizationHints,MediaRouter',
    '--mute-audio', '--hide-scrollbars',
    // only this computer: the page must load nothing from elsewhere
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, no) => {
    let err = '';
    const t = setTimeout(() => no(new Error(`Chrome did not start: ${err.slice(0, 300)}`)), 30_000);
    proc.stderr.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(err); if (m) { clearTimeout(t); ok(m[1]); } });
    proc.once('exit', (c) => { clearTimeout(t); no(new Error(`Chrome stopped (${c})`)); });
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no DevTools socket')); });
  let n = 0;
  const waiting = new Map();
  const listeners = new Set();
  ws.onmessage = (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id === undefined) { for (const l of listeners) l(d); return; }
    const w = waiting.get(d.id);
    waiting.delete(d.id);
    if (d.error) w?.no(new Error(`${d.error.message} ${d.error.data || ''}`.trim())); else w?.ok(d.result);
  };
  // every DevTools call answers within 2 minutes, or the check stops and names it (it never hangs)
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const id = ++n;
    const t = setTimeout(() => { waiting.delete(id); no(new Error(`DevTools ${method} did not answer in 120 s`)); }, 120_000);
    waiting.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, no: (e) => { clearTimeout(t); no(e); } });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const close = async () => {
    void send('Browser.close').catch(() => {});
    await new Promise((ok) => {
      if (proc.exitCode !== null) return ok();
      const t = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* gone */ } ok(); }, 5000);
      proc.once('exit', () => { clearTimeout(t); ok(); });
    });
    try { ws.close(); } catch { /* closed */ }
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { send, listeners, close, version: (await send('Browser.getVersion')).product };
}

/** A new tab in its own browser context (no cache, no cookies), sized and slowed down as asked. */
async function tab(chrome, o) {
  const { browserContextId } = await chrome.send('Target.createBrowserContext');
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params = {}) => chrome.send(method, params, sessionId);
  const t = { cdp, problems: [], warnings: [], later: [], requests: new Map(), loaded: false, last: Date.now() };
  chrome.listeners.add((e) => {
    if (e.sessionId !== sessionId) return;
    const p = e.params;
    if (e.method.startsWith('Network.')) t.last = Date.now();
    if (e.method === 'Page.loadEventFired') t.loaded = true;
    if (e.method === 'Network.requestWillBeSent') t.requests.set(p.requestId, { url: p.request.url, type: p.type, bytes: 0, total: 0, atLoad: null, range: p.request.headers.Range || p.request.headers.range || '' });
    const r = t.requests.get(p?.requestId);
    if (e.method === 'Network.responseReceived' && r) { r.status = p.response.status; r.mime = p.response.mimeType; if (r.status >= 400) t.later.push(`${r.status} ${new URL(r.url).pathname}`); }
    if (e.method === 'Network.dataReceived' && r) r.bytes += p.encodedDataLength;
    if (e.method === 'Network.loadingFinished' && r) { r.total = p.encodedDataLength; r.done = true; }
    if (e.method === 'Network.loadingFailed' && r) { r.failed = p.errorText; r.canceled = p.canceled; }
    if (e.method === 'Runtime.exceptionThrown') t.problems.push(`script: ${p.exceptionDetails?.exception?.description || p.exceptionDetails?.text}`);
    if (e.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(p.type)) t.problems.push(`console: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (e.method === 'Runtime.consoleAPICalled' && p.type === 'warning') t.warnings.push(`console: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (e.method === 'Log.entryAdded' && p.entry.level === 'error') t.problems.push(`${p.entry.source}: ${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ''}`);
    if (e.method === 'Log.entryAdded' && p.entry.level === 'warning') t.warnings.push(`${p.entry.source}: ${p.entry.text}`);
  });
  for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cdp(`${d}.enable`);
  await cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: o.height, deviceScaleFactor: o.dpr, mobile: !!o.mobile });
  if (o.mobile) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (o.line) await cdp('Network.emulateNetworkConditions', { offline: false, ...o.line });
  if (o.cpu) await cdp('Emulation.setCPUThrottlingRate', { rate: o.cpu });
  if (o.media) await cdp('Emulation.setEmulatedMedia', { features: o.media });
  // the largest paint and the layout shifts, seen from the page's first moment
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.__m = { lcp: null, cls: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { const el = e.element;
      window.__m.lcp = { t: e.startTime, size: e.size, url: e.url || '', el: el ? el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '') : '' }; } })
      .observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });` });
  t.eval = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  t.key = async (key, code, keyCode, modifiers = 0) => {
    const text = key === 'Enter' ? '\r' : undefined;   // a key that types a character activates a button
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers, ...(text ? { text } : {}) });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers });
  };
  // closes the tab (its own browser context): a tab behind another draws nothing, so its lazy pictures never load
  t.close = () => chrome.send('Target.disposeBrowserContext', { browserContextId });
  t.bytes = (filter = () => true) => [...t.requests.values()].filter(filter).reduce((a, r) => a + Math.max(r.bytes, r.total), 0);
  t.open = async (url) => {
    t.loaded = false;
    const r = await cdp('Page.navigate', { url });
    if (r.errorText) throw new Error(`${url}: ${r.errorText}`);
    const end = Date.now() + 120_000;
    while (!t.loaded) { if (Date.now() > end) throw new Error(`${url} did not load`); await sleep(25); }
    for (const q of t.requests.values()) q.atLoad = Math.max(q.bytes, q.total);
  };
  // waits until the network has been quiet for `quiet` ms (at most `max` ms)
  t.idle = async (quiet = 2000, max = 20_000) => {
    const end = Date.now() + max;
    while (Date.now() < end && Date.now() - t.last < quiet) await sleep(100);
  };
  t.shot = async (file, full) => {
    if (!OUT) return;
    if (!full) {
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      return writeFileSync(join(OUT, file), Buffer.from(data, 'base64'));
    }
    // the whole page at 1x, in parts of at most PART px (desktop-page.jpg, or desktop-page-1.jpg, -2 and so on)
    const h = await t.eval(`document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.documentElement.scrollHeight`);
    const parts = Math.ceil(h / PART);
    await t.eval(STICKY_OFF);
    for (let i = 0; i < parts; i++) {
      // the last part gets a shorter window, so that it starts where the one before it ended
      await cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: Math.min(PART, h - i * PART), deviceScaleFactor: 1, mobile: !!o.mobile });
      await sleep(i ? 500 : 1200);
      await t.eval(`scrollTo(0, ${i * PART}), true`);
      await sleep(400);
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
      writeFileSync(join(OUT, parts === 1 ? file : file.replace(/(\.\w+)$/, `-${i + 1}$1`)), Buffer.from(data, 'base64'));
    }
    await t.eval(STICKY_ON);
    await cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: o.height, deviceScaleFactor: o.dpr, mobile: !!o.mobile });
    await t.eval('scrollTo(0, 0), true');
    await sleep(300);
  };
  return t;
}

// Chrome draws no picture taller than about 16,000 px: a tall page is taken in parts of this height.
const PART = 8000;
// While a tall page is taken in parts, sticky things stay where they are in the page (else each part shows them
// again at its top, over what is there). The page keeps its layout: a sticky box takes its place in the flow anyway.
const STICKY_OFF = `(() => { for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position === 'sticky') { e.dataset.ckSticky = e.style.position; e.dataset.ckInset = e.style.inset; e.style.position = 'relative'; e.style.inset = 'auto'; } return true; })()`;
const STICKY_ON = `(() => { for (const e of document.querySelectorAll('[data-ck-sticky]')) { e.style.position = e.dataset.ckSticky; e.style.inset = e.dataset.ckInset; delete e.dataset.ckSticky; delete e.dataset.ckInset; } return true; })()`;

// Scrolls the whole page in steps, so lazy pictures load, then waits for them and goes back to the top.
const SCROLL = `(async () => { const step = innerHeight * 0.8;
  for (let y = 0; y < document.documentElement.scrollHeight; y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
  scrollTo(0, 0);
  await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); })));
  await new Promise((r) => setTimeout(r, 300)); return true; })()`;

// Opens what is folded, but not the field on the first screen: on a computer that one lies over what stands under it.
const UNFOLD = `(async () => { for (const d of document.querySelectorAll('details')) d.open = d.id !== 'own' || innerWidth < 900; document.activeElement?.blur(); await new Promise((r) => setTimeout(r, 300)); return true; })()`;

// The accessibility basics that can be read from the page.
const AUDIT = `(() => {
  const out = {};
  const vis = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && b.width > 0 && b.height > 0; };
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || [...(el.labels || [])].map((l) => l.textContent).join(' ') || [...el.querySelectorAll('img[alt]')].map((i) => i.alt).join(' ') || el.getAttribute('title') || '').replace(/\\s+/g, ' ').trim();
  const desc = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).join('.') : '') + (name(el) ? ' "' + name(el).slice(0, 40) + '"' : '');
  out.lang = document.documentElement.lang;
  out.title = document.title;
  out.viewport = document.querySelector('meta[name=viewport]')?.content || '';
  const imgs = [...document.images];
  out.images = { total: imgs.length, decorative: imgs.filter((i) => i.getAttribute('alt') === '').length,
    described: imgs.filter((i) => (i.getAttribute('alt') || '').trim()).length,
    noAlt: imgs.filter((i) => i.getAttribute('alt') === null).map((i) => i.getAttribute('src')) };
  out.videos = [...document.querySelectorAll('video')].map((v) => ({ src: v.querySelector('source[type="video/mp4"]')?.getAttribute('src') || v.currentSrc, label: v.getAttribute('aria-label') || v.getAttribute('title') || '' }));
  out.videosNoLabel = out.videos.filter((v) => !v.label).map((v) => v.src);
  out.svgNoName = [...document.querySelectorAll('svg')].filter((s) => !s.closest('[aria-hidden="true"]') && s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label') && !s.querySelector('title') && !s.classList.contains('sprite')).length;
  const controls = [...document.querySelectorAll('a[href], button, summary, input, select, textarea')].filter((e) => !e.closest('[aria-hidden="true"]'));
  out.controls = controls.length;
  out.unnamed = controls.filter((e) => !name(e)).map(desc);
  out.badAnchors = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h === '#' || !document.getElementById(decodeURIComponent(h.slice(1))));
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  out.duplicateIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const hs = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => ({ l: +h.tagName[1], t: h.textContent.replace(/\\s+/g, ' ').trim().slice(0, 50) }));
  out.h1 = hs.filter((h) => h.l === 1).length;
  out.headingJumps = hs.filter((h, i) => i > 0 && h.l > hs[i - 1].l + 1).map((h, i) => h.t);
  out.landmarks = ['header', 'nav', 'main', 'footer'].filter((s) => document.querySelector(s));
  return out;
})()`;

// Contrast (WCAG AA), measured on the page as drawn: each text's colour against the pixels behind its glyphs, read
// from a picture of the whole page with every text made transparent (so gradients and pictures count as they are).
const TEXTS = `(() => {
  const out = [];
  const desc = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '');
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || el.closest('.sprite, .skip, .sr, [hidden]')) continue;
    const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!nodes.length) continue;
    const rects = [];
    for (const n of nodes) { const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) if (b.width > 1 && b.height > 1) rects.push([b.left + scrollX, b.top + scrollY, b.width, b.height]); }
    if (!rects.length) continue;
    let alpha = 1;
    for (let a = el; a; a = a.parentElement) alpha *= +getComputedStyle(a).opacity;
    if (alpha === 0) continue;
    out.push({ el: desc(el), text: nodes.map((n) => n.textContent).join('').replace(/\\s+/g, ' ').trim().slice(0, 40), colour: s.color, alpha, px: parseFloat(s.fontSize), weight: +s.fontWeight, rects });
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  for (const t of out) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = t.colour; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; t.fg = [d[0], d[1], d[2], (d[3] / 255) * t.alpha]; }
  return out;
})()`;

/** Decodes a PNG of 8 bits a channel (RGB or RGBA, not interlaced): { w, h, at(x, y) -> [r, g, b] }. */
function readPng(buf) {
  let i = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i), kind = buf.toString('latin1', i + 4, i + 8), data = buf.subarray(i + 8, i + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; if (data[8] !== 8 || data[12] !== 0) throw new Error('PNG: only 8 bits, not interlaced'); }
    if (kind === 'IDAT') idat.push(data);
    i += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[o + x - bpp] : 0, b = y ? px[o - stride + x] : 0, c = x >= bpp && y ? px[o - stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const add = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[o + x] = (line[x] + add) & 255;
    }
  }
  return { w, h, at: (x, y) => { const o = y * stride + x * bpp; return [px[o], px[o + 1], px[o + 2]]; } };
}

const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));

/** What fails counts only when it fails a second time: the picture is taken a moment after the places of the texts are read, and
 *  when the office at the top of the page comes in between, a text stands somewhere else in it. */
async function contrast(t, o) {
  const one = await contrastOnce(t, o);
  if (!one.fails.length) return one;
  const two = await contrastOnce(t, o);
  return { judged: two.judged, fails: two.fails.filter((f) => one.fails.some((g) => g.el === f.el && g.text === f.text)) };
}
async function contrastOnce(t, o) {
  // the whole page at 1x in a window of at most PART px, taken in parts: in each, the texts' places and a picture
  // of the page without its text share one layout
  const h = await t.eval(`document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.documentElement.scrollHeight`);
  const win = Math.min(h, PART);
  await t.cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: win, deviceScaleFactor: 1, mobile: !!o.mobile });
  await t.eval(STICKY_OFF);
  await sleep(800);
  const texts = await t.eval(TEXTS);   // places in the page (not the window)
  const ratios = texts.map(() => []);
  for (let top = 0, last = false; !last; top += win) {
    if (top + win >= h) { top = h - win; last = true; }
    await t.eval(`scrollTo(0, ${top}), true`);
    await sleep(400);
    await t.eval(`(() => { const s = document.createElement('style'); s.id = '__notext';
      s.textContent = '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; caret-color: transparent !important; }';
      document.head.appendChild(s); return true; })()`);
    await sleep(300);
    const { data } = await t.cdp('Page.captureScreenshot', { format: 'png' });
    await t.eval(`document.getElementById('__notext').remove(), true`);
    const png = readPng(Buffer.from(data, 'base64'));
    // every second pixel behind the glyphs, in this part of the page
    texts.forEach((x, i) => {
      for (const [rx, ry, rw, rh] of x.rects) {
        const y0 = Math.max(top, Math.round(ry)), y1 = Math.min(top + png.h, ry + rh);
        for (let y = y0; y < y1; y += 2) {
          for (let xx = Math.max(0, Math.round(rx)); xx < Math.min(png.w, rx + rw); xx += 2) {
            const bg = png.at(xx, y - top), a = lum(over(x.fg, bg)), b = lum(bg);
            ratios[i].push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
          }
        }
      }
    });
  }
  await t.eval(STICKY_ON);
  await t.cdp('Emulation.setDeviceMetricsOverride', { width: o.width, height: o.height, deviceScaleFactor: o.dpr, mobile: !!o.mobile });
  await t.eval('scrollTo(0, 0), true');
  await sleep(300);
  const fails = [];
  let judged = 0;
  texts.forEach((x, i) => {
    const r = ratios[i];
    if (!r.length) return;
    // the tenth worst per cent decides (a stray border pixel does not)
    r.sort((p, q) => p - q);
    const ratio = r[Math.floor(r.length * 0.1)];
    const need = x.px >= 24 || (x.weight >= 700 && x.px >= 18.66) ? 3 : 4.5;
    judged++;
    if (ratio < need) fails.push({ el: x.el, text: x.text, ratio: +ratio.toFixed(2), need, px: x.px });
  });
  return { judged, fails };
}

// The phone layout: what is wider than the screen, tap targets under 24 px, text under 12 px.
const PHONE = `(() => {
  const W = innerWidth, out = { width: W, page: document.documentElement.scrollWidth, wide: [], small: [], tiny: [] };
  const clipped = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o !== 'visible') return true; } return false; };
  const label = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '') + ' "' + (el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 30) + '"';
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || b.width === 0) continue;
    if ((b.right > W + 1 || b.left < -1) && !clipped(el) && !el.ownerSVGElement /* a drawing ends at its own edge */ && s.position !== 'fixed' && !el.closest('.sprite, .skip')) out.wide.push(label(el) + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
    if (el.matches('a[href], button, summary, input, select') && !el.closest('[aria-hidden="true"], .skip')) {
      // a link inside a sentence is exempt (WCAG 2.5.8)
      const inline = el.tagName === 'A' && s.display === 'inline' && el.parentElement && el.parentElement.textContent.trim().length > el.textContent.trim().length + 10;
      if (!inline && (b.width < 24 || b.height < 24)) out.small.push(label(el) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    }
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text && parseFloat(s.fontSize) < 12 && !el.closest('[aria-hidden="true"]')) out.tiny.push(label(el) + ' ' + s.fontSize);
  }
  out.wide = out.wide.slice(0, 12); out.tiny = [...new Set(out.tiny)].slice(0, 20); out.small = [...new Set(out.small)];
  return out;
})()`;

// The link previews and icons, read from the page as a crawler gets it (no script).
async function previews() {
  const html = await (await fetch(BASE)).text();
  const meta = {};
  for (const m of html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g)) meta[m[1]] = m[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const links = [...html.matchAll(/<link\s+rel="([^"]+)"\s+href="([^"]+)"([^>]*)>/g)].map((m) => ({ rel: m[1], href: m[2], rest: m[3] }));
  const out = { title: /<title>([^<]*)<\/title>/.exec(html)?.[1] || '', meta, canonical: links.find((l) => l.rel === 'canonical')?.href || '' };
  const local = (u) => new URL(new URL(u, BASE).pathname, BASE);
  const get = async (u) => { const r = await fetch(local(u)); const b = Buffer.from(await r.arrayBuffer()); return { status: r.status, type: r.headers.get('content-type') || '', bytes: b.length, b }; };
  if (meta['og:image']) {
    const r = await get(meta['og:image']);
    out.ogImage = { url: meta['og:image'], status: r.status, type: r.type, bytes: r.bytes, size: jpegSize(r.b) };
  }
  out.icons = [];
  for (const l of links.filter((x) => /icon/.test(x.rel))) {
    const r = await get(l.href);
    out.icons.push({ rel: l.rel, href: l.href, status: r.status, type: r.type, bytes: r.bytes, sizes: /sizes="([^"]+)"/.exec(l.rest)?.[1] || '' });
  }
  out.faviconIco = (await get('/favicon.ico')).status;
  const robots = await get('/robots.txt');
  out.robots = robots.status === 200 ? robots.b.toString('utf8').trim().replace(/\n/g, ' | ') : `HTTP ${robots.status}`;
  out.sitemap = (await get('/sitemap.xml')).status;
  out.manifest = links.find((l) => l.rel === 'manifest')?.href || '';
  return out;
}

function jpegSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + len;
  }
  return null;
}

// The page as one device sees it: the weight at the load event and once the network is quiet, the timings.
async function load(chrome, o) {
  const t = await tab(chrome, o);
  const started = Date.now();
  await t.open(BASE.href);
  const loadMs = Date.now() - started;
  await t.idle(2500, o.line ? 30_000 : 12_000);
  await sleep(500);
  const m = await t.eval(`({ ...window.__m, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
    dcl: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd ?? null, load: performance.getEntriesByType('navigation')[0]?.loadEventStart ?? null })`);
  const all = [...t.requests.values()];
  const byType = {};
  for (const r of all) { const k = (r.mime || r.type || '?').split('/')[0] === 'image' ? 'image' : /video/.test(r.mime || '') ? 'video' : (r.mime || r.type || 'other').replace(/^text\//, '').replace(/^application\//, ''); byType[k] = (byType[k] || 0) + Math.max(r.bytes, r.total); }
  return {
    t, loadMs,
    report: {
      device: o.name, viewport: `${o.width}x${o.height} @${o.dpr}x`, line: o.line ? 'slow 4G, CPU 4x slower' : 'this computer, no limit',
      requests: all.length, kbAtLoad: Math.round(all.reduce((a, r) => a + (r.atLoad || 0), 0) / 1024),
      kbAfterQuiet: Math.round(t.bytes() / 1024), kbByType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])),
      fcpMs: Math.round(m.fcp), lcpMs: m.lcp ? Math.round(m.lcp.t) : null, lcpElement: m.lcp ? `${m.lcp.el}${m.lcp.url ? ' ' + new URL(m.lcp.url).pathname : ''}` : '',
      domContentLoadedMs: Math.round(m.dcl), loadMs: Math.round(m.load), cls: +m.cls.toFixed(3),
      failed: all.filter((r) => (r.status >= 400) || (r.failed && !r.canceled)).map((r) => `${r.status || r.failed} ${new URL(r.url).pathname}`),
      atLoad: all.filter((r) => r.atLoad).sort((x, y) => y.atLoad - x.atLoad).map((r) => `${Math.round(r.atLoad / 1024)} KB ${/^data:/.test(r.url) ? 'data:' : new URL(r.url).pathname}`),
      elsewhere: all.filter((r) => !/^(data|blob):/.test(r.url) && new URL(r.url).host !== BASE.host).map((r) => r.url),
    },
  };
}

async function keyboard(t) {
  // from the top of the page, also when its address or a press has led further down
  await t.eval(`scrollTo(0, 0); document.body.tabIndex = -1; document.body.focus(); document.body.blur(); document.body.removeAttribute('tabindex'); true`);
  const stops = [];
  for (let i = 0; i < 200; i++) {
    await t.key('Tab', 'Tab', 9);
    const s = await t.eval(`(() => { const e = document.activeElement; if (!e || e === document.body) return null;
      e.dataset.kbSeen = '1';
      const st = getComputedStyle(e), b = e.getBoundingClientRect();
      // (the field for a repository has its ring round the whole row)
      const row = e.closest('.repo-row:focus-within'), has = (s) => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, ring = has(st) || e.tagName === 'INPUT' && !!row && has(getComputedStyle(row));
      return { el: e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : ''),
        name: (e.getAttribute('aria-label') || e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32), ring,
        inView: b.bottom > 0 && b.top < innerHeight && b.width > 0, key: e.outerHTML.slice(0, 120) + Math.round(b.top + scrollY) }; })()`);
    if (!s || (stops.length && s.key === stops[0].key)) break;
    stops.push(s);
  }
  const all = await t.eval(`[...document.querySelectorAll('a[href], button, summary, input, select, textarea, video[controls], [tabindex]')]
    .filter((e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return e.tabIndex >= 0 && !e.disabled && s.visibility !== 'hidden' && b.width > 0 && !e.closest('[hidden], [inert]'); })
    // a closed <details> shows its summary only: what is inside is reached once it is open
    .filter((e) => { const d = e.closest('details:not([open])'); return !d || e.closest('summary')?.parentElement === d; })
    .map((e) => ({ seen: e.dataset.kbSeen === '1', el: e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : ''),
      name: (e.getAttribute('aria-label') || e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32) }))`);
  const focusable = all.length;
  return { stops: stops.length, focusable, missed: all.filter((e) => !e.seen).map((e) => `${e.el} "${e.name}"`), first: stops[0] ? `${stops[0].el} "${stops[0].name}"` : '', noRing: stops.filter((s) => !s.ring).map((s) => `${s.el} "${s.name}"`),
    outOfView: stops.filter((s) => !s.inView).map((s) => `${s.el} "${s.name}"`), positiveTabindex: await t.eval(`document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])').length`) };
}

/** The demo office on the first screen (site.js): what it shows, and what its bar says. */
const MOMENT = `(() => { const o = document.getElementById('office'), pressed = o.querySelector('[aria-pressed="true"]'); return [o.dataset.now, pressed.dataset.moment, [...o.querySelectorAll('.moment')].filter((m) => !m.hidden).map((m) => m.dataset.moment).join('+'), document.getElementById('goal-sum').textContent === pressed.dataset.sum].join(' '); })()`;
async function moments(t) {
  if (!await t.eval(`!!document.getElementById('office')`)) return { none: true };
  const is = (name) => `${name} ${name} ${name} true`, until = async (what, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await t.eval(MOMENT) === what) return true; return false; };
  await t.eval(`document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); true`);
  const out = { byItself: false, chosen: [] }, left = new Set(['nudge', 'merge', 'build'].map(is));   // (one round is 18 seconds)
  for (const end = Date.now() + 32_000; left.size && Date.now() < end; await sleep(100)) left.delete(await t.eval(MOMENT));
  out.byItself = !left.size;
  for (const name of ['merge', 'build', 'nudge']) { await t.eval(`document.querySelector('#office button[data-moment="${name}"]').focus(), true`); await t.key('Enter', 'Enter', 13); out.chosen.push(await until(is(name), 8000)); }
  out.said = await t.eval(`document.getElementById('moment-say').textContent`); out.goesOn = await until(is('merge'), 9000);
  // its one button stops it where it is, and plays it on
  const press = async () => { await t.eval(`document.querySelector('#office .vid-toggle').focus(), true`); await t.key('Enter', 'Enter', 13); await sleep(400); }, film = `[...document.querySelectorAll('#office video')].map((v) => v.paused ? 'x' : 'o').join('') + ' ' + document.querySelector('#office .vid-toggle').getAttribute('aria-label').split(' ')[0]`, clock = `Math.max(...[...document.querySelectorAll('#office video')].map((v) => v.currentTime))`;
  await press(); const at = await t.eval(clock); await sleep(1500); out.stops = await t.eval(film) === 'xxx Play' && await t.eval(clock) === at;
  await press(); out.again = await t.eval(film) === 'xox Pause';
  await t.eval('document.activeElement?.blur(); true'); return out;
}
/** A film in a moment that is not shown is nowhere: press its button first. */
const SHOW_FILM = `document.querySelector('#office button[data-moment="build"]')?.click(); true`;

async function main() {
  const program = findChrome();
  if (!program) { console.error('Chrome is not installed here (set CHROME_PATH)'); process.exit(2); }
  if (OUT) mkdirSync(OUT, { recursive: true });
  const chrome = await launch(program);
  const report = { url: BASE.href, chrome: chrome.version };
  try {
    // a computer: the weight, the timings, the accessibility basics, the keyboard, pictures
    const d = await load(chrome, DESKTOP);
    report.computer = d.report;
    report.moments = await moments(d.t);
    await d.t.shot('desktop-top.jpg');
    await d.t.eval(SCROLL);
    await d.t.idle(2000, 15_000);
    report.computer.kbAfterScroll = Math.round(d.t.bytes() / 1024);
    report.hrefs = await d.t.eval('[...new Set([...document.querySelectorAll("a[href]")].map((a) => a.href))]');
    // with motion: each video that plays by itself has a pause button, which stops it and plays it again (driven
    // from here: a page's own timers can be slowed down)
    report.pause = await (async () => {
      // in the film's corner
      const own = (v) => `${v}.closest('.film').querySelector('button.vid-toggle')`;
      await d.t.eval(SHOW_FILM); await sleep(600);
      const vids = await d.t.eval(`[...document.querySelectorAll('video[data-autoplay]')].map((v) => ({ button: !!${own('v')}, controls: v.controls }))`);
      const out = { videos: vids.length, withButton: vids.filter((v) => v.button).length, played: false, stopped: false, again: false };
      const i = await d.t.eval(`[...document.querySelectorAll('video[data-autoplay]')].findIndex((v) => ${own('v')}?.getClientRects().length && !v.controls)`);
      if (i < 0) return out;
      const V = `document.querySelectorAll('video[data-autoplay]')[${i}]`, B = own(V);
      const wait = async (expr, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await d.t.eval(expr)) return true; return false; };
      await d.t.eval(`${V}.scrollIntoView({ block: 'center' }), true`);
      out.played = await wait(`!${V}.paused`, 6000);
      await d.t.eval(`${B}.click(), true`);
      await sleep(900);
      out.stopped = await d.t.eval(`${V}.paused && ${B}.getAttribute('aria-label').startsWith('Play the film')`);
      await d.t.eval(`${B}.click(), true`);
      out.again = await wait(`!${V}.paused`, 4000);
      await d.t.eval('scrollTo(0, 0), true');
      return out;
    })();
    report.audit = await d.t.eval(AUDIT);
    report.keyboard = await keyboard(d.t);
    await d.t.eval(UNFOLD);
    report.audit.contrast = await contrast(d.t, DESKTOP);
    await d.t.eval('document.activeElement?.blur(); true');
    await d.t.shot('desktop-page.jpg', true);
    report.problems = [...d.t.problems];
    report.laterFailed = [...d.t.later];
    report.warnings = [...d.t.warnings];
    await d.t.close();

    // a phone on a slow 4G line
    const p = await load(chrome, PHONE_DEVICE);
    report.phone = p.report;
    await p.t.cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await p.t.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p.t.shot('phone-top.jpg');
    await p.t.eval(SCROLL);
    await p.t.eval(UNFOLD);
    report.phoneLayout = await p.t.eval(PHONE);
    report.phoneContrast = await contrast(p.t, PHONE_DEVICE);
    await p.t.shot('phone-page.jpg', true);
    report.problems.push(...p.t.problems);
    report.warnings.push(...p.t.warnings);
    report.laterFailed.push(...p.t.later);
    await p.t.close();

    // less motion: no video plays by itself, and each waits on its still, behind a button of its own that plays it. The demo office
    // stands still, too
    const r = await tab(chrome, { width: 1440, height: 900, dpr: 1, media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await r.open(BASE.href);
    await sleep(8000);
    const still = report.moments.none || await r.eval(MOMENT) === 'nudge nudge nudge true';
    await r.eval(SHOW_FILM);
    await sleep(300);
    // each video near the screen in turn (driven from here: a page's own timers can be slowed down)
    const count = await r.eval(`document.documentElement.style.scrollBehavior = 'auto'; document.querySelectorAll('video').length`);
    for (let i = 0; i < count; i++) {
      await r.eval(`document.querySelectorAll('video')[${i}].scrollIntoView({ block: 'center' }), true`);
      await sleep(400);
    }
    await r.eval('scrollTo(0, 0), true');
    await sleep(500);
    const OWN = `const own = (v) => (v.closest('.shot') ?? v.closest('.film')).querySelector('button.vid-toggle');`;   // (the films of the first screen have one together)
    const motion = await r.eval(`(() => { ${OWN} return [...document.querySelectorAll('video')].map((v) => { const b = own(v), img = v.closest('.film').querySelector('.still img');
      return { video: v.getAttribute('aria-label').slice(0, 40), playing: !v.paused, waits: !!b && b.getAttribute('aria-label').startsWith('Play the film'), still: !!img && (img.naturalWidth > 0 || !img.getClientRects().length) }; }) })()`);
    report.lessMotion = { office: still, videos: motion.length, playing: motion.filter((v) => v.playing).length, withButton: motion.filter((v) => v.waits).length,
      withStill: motion.filter((v) => v.still).length, without: motion.filter((v) => !v.still || !v.waits || v.playing).map((v) => v.video) };
    // … and its button plays it, and stops it (a page without films has nothing to ask for)
    let ran = !motion.length;
    if (motion.length) {
      await r.eval(`(() => { ${OWN} const v = [...document.querySelectorAll('video')].find((v) => own(v) && v.getClientRects().length && own(v).getClientRects().length); globalThis.one = [v, own(v)]; one[1].click(); return true })()`);
      for (const end = Date.now() + 6000; !ran && Date.now() < end; await sleep(100)) ran = await r.eval('!one[0].paused && one[0].currentTime > 0');
      await r.eval('one[1].click(), true');
      await sleep(300);
    }
    report.lessMotion.onAsking = ran && (!motion.length || await r.eval('one[0].paused'));
    report.problems.push(...r.problems);

    report.previews = await previews();
  } finally {
    await chrome.close();
  }

  const a = report.audit, k = report.keyboard, ph = report.phoneLayout, pv = report.previews, pz = report.pause, mo = report.moments;
  report.repoLinks = { tree: TREE || null, ...repoLinks(report.hrefs, TREE) };
  const checks = [
    ['nothing loaded from elsewhere', !report.computer.elsewhere.length && !report.phone.elsewhere.length, [...report.computer.elsewhere, ...report.phone.elsewhere].join(', ')],
    ['no failed requests', !report.computer.failed.length && !report.phone.failed.length && !report.laterFailed.length, [...new Set([...report.computer.failed, ...report.phone.failed, ...report.laterFailed])].join(', ')],
    ['no console errors or script errors', !report.problems.length, report.problems.join(' / ')],
    ['every picture has alt text (empty when decorative)', !a.images.noAlt.length, a.images.noAlt.join(', ')],
    ['every video has a label', !a.videosNoLabel.length, a.videosNoLabel.join(', ')],
    ['every link and button has a name', !a.unnamed.length, a.unnamed.join(', ')],
    ['links inside the page reach their target', !a.badAnchors.length, a.badAnchors.join(', ')],
    ['every id once', !a.duplicateIds.length, a.duplicateIds.join(', ')],
    ['one h1, no skipped heading levels', a.h1 === 1 && !a.headingJumps.length, `h1: ${a.h1}; jumps: ${a.headingJumps.join(', ')}`],
    ['lang, title and viewport', !!(a.lang && a.title && a.viewport), ''],
    ['contrast (WCAG AA), computer', !a.contrast.fails.length, a.contrast.fails.map((f) => `${f.el} "${f.text}" ${f.ratio} < ${f.need}`).join('; ')],
    ['contrast (WCAG AA), phone', !report.phoneContrast.fails.length, report.phoneContrast.fails.map((f) => `${f.el} "${f.text}" ${f.ratio} < ${f.need}`).join('; ')],
    ['the keyboard reaches every control, each with a focus ring', !k.missed.length && !k.noRing.length && !k.positiveTabindex, `${k.stops} stops of ${k.focusable}; not reached: ${k.missed.join(', ') || 'none'}; no ring: ${k.noRing.join(', ') || 'none'}`],
    ['the first Tab is the skip link', /skip/.test(k.first), k.first],
    // (the setup page has none; the front page without one is the wrong page, or a broken one)
    ...(mo.none && /\/start\/$/.test(BASE.pathname) ? [] : [['the demo office: its films follow each other, play when one asks for them by keyboard, and stop', !mo.none && mo.byItself && mo.chosen.every(Boolean) && mo.goesOn && mo.stops && mo.again && !!mo.said, JSON.stringify(mo)]]),
    ['with motion: each video that plays by itself has a pause button that stops it', pz.videos === 0 || (pz.withButton === pz.videos && pz.played && pz.stopped && pz.again), JSON.stringify(pz)],
    ...(TREE ? [['the links into the repository are in its tree', !report.repoLinks.missing.length, report.repoLinks.missing.join(', ')]] : []),
    [`less motion: ${mo.none ? '' : 'the demo office stands still, '}no video plays by itself; each has its play button and its still`, report.lessMotion.office && report.lessMotion.playing === 0 && report.lessMotion.withButton === report.lessMotion.videos && report.lessMotion.withStill === report.lessMotion.videos && report.lessMotion.onAsking, JSON.stringify(report.lessMotion)],
    ['phone: nothing wider than the screen', ph.page <= ph.width && !ph.wide.length, `page ${ph.page} px on ${ph.width}; ${ph.wide.join(', ')}`],
    ['phone: tap targets of 24 px or more', !ph.small.length, ph.small.join(', ')],
    ['phone: no text under 12 px', !ph.tiny.length, ph.tiny.join(', ')],
    ['link preview: title, description, picture, card', !!(pv.meta['og:title'] && pv.meta['og:description'] && pv.meta['twitter:card'] && (!pv.meta['og:image'] || (pv.ogImage.status === 200 && pv.ogImage.size === '1200x630'))),
      `og:image ${pv.ogImage ? `${pv.ogImage.status} ${pv.ogImage.size} ${Math.round(pv.ogImage.bytes / 1024)} KB` : 'none (no site_url)'}; twitter:card ${pv.meta['twitter:card'] || 'none'}`],
    ['the icons load', pv.icons.length > 0 && pv.icons.every((i) => i.status === 200), pv.icons.map((i) => `${i.rel} ${i.href} ${i.status} ${i.type}`).join(', ')],
  ];
  report.checks = checks.map(([what, ok, detail]) => ({ what, ok, detail }));
  if (OUT) writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');

  console.log(`${BASE.href}: "${pv.title}"`);   // (another program may answer at this address: then this is not the page you mean)
  const kb = (n) => (n >= 1024 ? `${(n / 1024).toFixed(2)} MB` : `${n} KB`);
  for (const dev of [report.computer, report.phone]) {
    console.log(`${dev.device} (${dev.viewport}, ${dev.line}): ${dev.requests} requests, ${kb(dev.kbAtLoad)} at the load event, `
      + `${kb(dev.kbAfterQuiet)} once quiet${dev.kbAfterScroll ? `, ${kb(dev.kbAfterScroll)} after a scroll to the end` : ''}; `
      + `first paint ${dev.fcpMs} ms, largest paint ${dev.lcpMs} ms (${dev.lcpElement}), load ${dev.loadMs} ms, layout shift ${dev.cls}`);
  }
  console.log(`contrast: ${a.contrast.judged} texts judged on a computer, ${report.phoneContrast.judged} on a phone; keyboard: ${k.stops} stops; `
    + `pictures: ${a.images.total} (${a.images.described} described, ${a.images.decorative} decorative); videos: ${a.videos.length}`);
  console.log(`link preview: ${pv.meta['og:title'] || '(no og:title)'} | ${pv.ogImage ? `${pv.ogImage.size}, ${kb(Math.round(pv.ogImage.bytes / 1024))}` : 'no picture'} | robots.txt: ${pv.robots} | sitemap: HTTP ${pv.sitemap} | /favicon.ico: HTTP ${pv.faviconIco}`);
  console.log(`links into the repository: ${report.repoLinks.links}, ${TREE ? `checked against ${TREE}` : 'not checked (--repo-tree <a clone of the public repository> checks them: upload the page only when it has them all)'}`);
  for (const c of report.checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.what}${!c.ok && c.detail ? `: ${c.detail}` : ''}`);
  if (report.warnings.length) console.log(`warnings: ${[...new Set(report.warnings)].join(' / ')}`);
  process.exit(report.checks.every((c) => c.ok) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(2); });
