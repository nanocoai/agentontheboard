#!/usr/bin/env node
// The web build in headless Chrome: serves an exported build (client/tools/web.mjs exports one) on 127.0.0.1, opens
// it with ?demo=1 and waits for the demo office: the app's own console lines (Bench) "office ready" (the floors in
// and drawn) and "N people in" (every character landed). Fails on a GDScript or shader error, on the page's own
// error notice, or when the office is not in within the time limit; so does a resource or a floor the build lacks
// (an export filter that left out something the office loads). Then it checks that the picture holds still (the
// web build holds the camera still between moves, decision 88): of pictures 1.2 s apart, the stillest pair may
// differ only where something moves (the people, their bubbles), at most --still-limit of the picture (0 skips the
// check). A view that turns by a fraction of a pixel each frame makes the floor's highlights and the shadows' edges
// sparkle without TAA. Chrome runs headless (no window) and is driven over its DevTools pipe (no packages). Prints
// what it measured: the time to each step, the bytes the page downloaded and how much of the picture changed.
//   node client/tests/web_smoke.mjs [--dir client/build/web] [--timeout 300] [--size 1280x720] [--dpr 1]
//        [--software] [--chrome <path>] [--query demo=1] [--shot out.png] [--shot-wait 4] [--shot-loading out.png]
//        [--expect-notice] [--until connect] [--fps 5] [--still-limit 0.2] [--still-frames 120] [--hidden 70]
//        [--profile <dir>] [--no-bptc] [--people 13] [--quiet]
// --dpr is the screen's device pixels per CSS pixel (2: a Mac's Retina screen; --size stays in CSS pixels); the still
// check then compares the pictures at CSS pixels (each 2x2 averaged), as the eye sees them. At any --dpr the canvas
// must have the screen's own pixels, and the app must start at the level the address asks for (?quality=), else at
// medium (Auto's start in a computer's browser on a fresh profile; with --profile it may start where it settled),
// with the 3D view at the screen's own pixels at medium and high and the MSAA quality.gd sets (decision 92: a
// smaller view, scaled up, blurs and sparkles). --still-frames: the frames the still check waits for first (70 or
// more on a slow page, for the camera's fly-in).
// --timeout covers the whole run, the checks after the office included. --software draws with Chrome's software
// renderer (SwiftShader: what a runner without a GPU has); frame times are meaningless then, and the picture check
// waits a long time (120 frames: on CI a frame took 2.5 to 5.5 s). --expect-notice starts Chrome without WebGL and
// passes when the page shows its "needs WebGL 2" notice instead. --until waits for that page state instead of the
// office (connect: the connect screen, with --query ""). --fps measures the page's frame rate for that many seconds
// once the office is in (and the picture taken); meaningless with --software. --profile keeps the browser's profile
// in that folder (a second run with the same folder is a person's next visit: the browser has kept the compiled
// shaders). --hidden opens the page in a background tab for that many seconds, its download slowed down so that it
// still loads then: the browser runs no animation frames in a hidden tab, so the engine reports no progress, and
// the page must not take that for a stall (no notice); then the tab comes to the front and the run goes on (CI:
// 70 s, more than the page's minute). --no-bptc hides WebGL's BPTC (EXT_texture_compression_bptc) from the page, as
// a phone's browser has none: the engine then unpacks a world's Basis Universal HDR lightmaps to RGB9_E5 (4 bytes a
// texel), not to BC6H. The run records the formats of the texture arrays the page makes (lightmaps are texture
// arrays) and fails unless one is RGB9_E5 and none is BC6H once the world is in. --people fails unless the app's
// "N people in" says that many (the world the address asks for, not another: the classroom's demo has 13 people, the
// office's 4). CHROME (or --chrome) names the browser; the default is Google Chrome where it usually is.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { serveDir } from '../tools/web_serve.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); if (i < 0) return d; const v = argv[i + 1]; return v !== undefined && !v.startsWith('--') ? v : true; };
const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const dir = resolve(String(opt('dir', join(root, 'client/build/web'))));
const timeoutS = Number(opt('timeout', 300));
const [width, height] = String(opt('size', '1280x720')).split('x').map(Number);
const dpr = Number(opt('dpr', 1));
const software = Boolean(opt('software', false));
const expectNotice = Boolean(opt('expect-notice', false));
const quiet = Boolean(opt('quiet', false));
const query = String(opt('query', 'demo=1') === true ? '' : opt('query', 'demo=1'));
const shot = opt('shot', null);
const shotWait = Number(opt('shot-wait', 4));
const shotLoading = opt('shot-loading', null);
const fpsS = Number(opt('fps', 0));
const stillLimit = Number(opt('still-limit', 0.2));
const hiddenS = Number(opt('hidden', 0));
const until = opt('until', null);
const keepProfile = opt('profile', null);
const stillFrames = Number(opt('still-frames', 120));
const noBptc = Boolean(opt('no-bptc', false));
const wantPeople = opt('people', null);
// MSAA in a computer's browser at each level (decision 92: quality.gd's msaa_for on Compatibility)
const MSAA_AT = { high: 4, medium: 2, low: 2 };
const CHROMES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
const chrome = String(opt('chrome', process.env.CHROME || CHROMES.find((c) => existsSync(c)) || 'google-chrome'));

// --no-bptc: before the page's own scripts, WebGL's BPTC is hidden (from the list of extensions, and getExtension gives
// null for it), and the internal format of each texture array the page makes is counted, at its first mip level
// (texImage3D, texStorage3D and compressedTexImage3D all have it third).
const NO_BPTC = `(() => {
  const bptc = 'EXT_texture_compression_bptc';
  const made = (window.__webSmokeArrays = {});
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const list = C.prototype.getSupportedExtensions;
    const get = C.prototype.getExtension;
    C.prototype.getSupportedExtensions = function () { const l = list.call(this); return l && l.filter((e) => e !== bptc); };
    C.prototype.getExtension = function (e) { return e === bptc ? null : get.call(this, e); };
  }
  const G = window.WebGL2RenderingContext;
  if (G) for (const f of ['texImage3D', 'texStorage3D', 'compressedTexImage3D']) {
    const call = G.prototype[f];
    G.prototype[f] = function (...a) {
      if (a[0] === 0x8C1A && (f === 'texStorage3D' || a[1] === 0)) made[a[2]] = (made[a[2]] || 0) + 1;
      return call.apply(this, a);
    };
  }
})();`;
const GL_FORMATS = { 0x8C3D: 'RGB9_E5', 0x8E8F: 'BC6H (BPTC, unsigned float)', 0x8E8E: 'BC6H (BPTC, signed float)',
  0x881A: 'RGBA16F', 0x881B: 'RGB16F', 0x8058: 'RGBA8', 0x8051: 'RGB8', 0x8C43: 'SRGB8_ALPHA8', 0x8229: 'R8', 0x822B: 'RG8' };

if (!existsSync(join(dir, 'index.html'))) {
  console.error(`web_smoke: no web build in ${dir} (export one: node client/tools/web.mjs --no-serve)`);
  process.exit(2);
}

const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(1);
const { server, url } = await serveDir(dir, { port: 0 });
const profile = keepProfile ? resolve(String(keepProfile)) : mkdtempSync(join(tmpdir(), 'ao-web-smoke-'));
const flags = ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic', `--window-size=${width},${height}`, '--hide-scrollbars', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--disable-extensions', '--disable-component-update', '--disable-sync', '--no-pings'];
if (software) flags.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
if (process.env.CI) flags.push('--no-sandbox');   // a CI runner's Chrome may have no usable sandbox (a throwaway machine)
if (expectNotice) flags.push('--disable-webgl', '--disable-3d-apis');
const proc = spawn(chrome, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
let chromeErr = '';
proc.stderr.on('data', (d) => { chromeErr = (chromeErr + d).slice(-4000); });

// DevTools over the pipe: JSON messages ended by a NUL byte, fd 3 in, fd 4 out
let nextId = 1;
const waiting = new Map();
const listeners = [];
let buf = '';
proc.stdio[4].on('data', (d) => {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, fail } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) fail(new Error(`${msg.error.message} (${msg.error.code})`)); else ok(msg.result);
    } else if (msg.method) {
      for (const l of listeners) l(msg);
    }
  }
});
const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
  const id = nextId++;
  waiting.set(id, { ok, fail });
  proc.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
});

let finished = false;
async function finish(code, why) {
  if (finished) return;
  finished = true;
  console.log(`web_smoke: ${code === 0 ? 'ok' : 'FAIL'} after ${secs()} s: ${why}`);
  try { await Promise.race([send('Browser.close'), new Promise((r) => setTimeout(r, 3000))]); } catch { /* gone */ }
  proc.kill('SIGKILL');
  server.close();
  if (!keepProfile) try { rmSync(profile, { recursive: true, force: true }); } catch { /* still held */ }
  process.exit(code);
}
proc.on('exit', (code) => { if (!finished) { console.log(chromeErr); finish(1, `Chrome quit (${code})`); } });
const seen = { engine: null, office: null, people: null, quality: null };
setTimeout(() => finish(1, seen.office == null ? `no demo office within ${timeoutS} s`
  : `not done within ${timeoutS} s (the office was in at ${seen.office} s; the checks after it did not finish)`),
  timeoutS * 1000).unref();

const { targetId } = await send('Target.createTarget', { url: 'about:blank', background: hiddenS > 0 });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (method, params) => send(method, params, sessionId);

const errors = [];
const notes = [];   // the engine's other errors and warnings: printed, not failed on
const bytes = new Map();   // url -> bytes over the wire
const lines = [];
listeners.push((msg) => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    lines.push(text);
    if (!quiet || /SCRIPT ERROR|ERROR|\[bench\]|\[web\]/.test(text)) console.log(`  [${secs()} s] ${msg.params.type}: ${text.slice(0, 400)}`);
    if (seen.engine == null && /Godot Engine v/.test(text)) seen.engine = secs();
    if (/\[bench\] office ready/.test(text)) seen.office = secs();
    if (/\[bench\] \d+ people in/.test(text)) { seen.people = secs(); seen.peopleN = Number(text.match(/\[bench\] (\d+) people in/)[1]); }
    if (seen.quality == null && /\[quality\] \w+ \(start\)/.test(text)) seen.quality = text.trim();
    if (/SCRIPT ERROR|SHADER ERROR|Failed loading resource|Cannot open file|Resource file not found|No loader found|not in this build/.test(text)) errors.push(text);
    else if (/^(ERROR|WARNING):/m.test(text)) notes.push(text);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    const text = `${d.text} ${d.exception?.description ?? ''}`;
    console.log(`  [${secs()} s] exception: ${text.slice(0, 400)}`);
    errors.push(text);
  } else if (msg.method === 'Network.loadingFinished') {
    bytes.set(msg.params.requestId, msg.params.encodedDataLength);
  }
});
await s('Runtime.enable');
await s('Network.enable');
await s('Page.enable');
await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
const gl = await s('Runtime.evaluate', { returnByValue: true, expression: `(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  if (!c) return null;
  const x = c.getExtension('WEBGL_debug_renderer_info');
  return x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER);
})()` });
console.log(`web_smoke: ${url}?${query} in ${chrome.split('/').pop()}, ${width}x${height}${dpr !== 1 ? ` at ${dpr}x` : ''}, ` +
  `WebGL 2: ${gl.result.value ?? 'none'}`);
if (hiddenS > 0) {
  // slow enough that the page still loads after hiddenS seconds (about 40 % of the download by then)
  const size = ['index.wasm', 'index.pck'].reduce((n, f) => n + (existsSync(join(dir, f)) ? statSync(join(dir, f)).size : 0), 0);
  await s('Network.emulateNetworkConditions', { offline: false, latency: 0, uploadThroughput: -1,
    downloadThroughput: Math.max(1, Math.round(size / (2.5 * hiddenS))) });
}
if (noBptc) await s('Page.addScriptToEvaluateOnNewDocument', { source: NO_BPTC });
await s('Page.navigate', { url: query ? `${url}?${query}` : url });

const capture = async (path) => {
  const { data } = await s('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path, Buffer.from(data, 'base64'));
  console.log(`web_smoke: picture ${path}`);
};
if (shotLoading && !hiddenS) setTimeout(() => capture(resolve(String(shotLoading))).catch(() => {}), 1500);

const pageState = async () => (await s('Runtime.evaluate', { returnByValue: true,
  expression: `({ state: document.documentElement.dataset.agentOffice || '', notice: (document.getElementById('notice') || document.getElementById('status-notice'))?.innerText || '' })` })).result.value || {};

// waits for the office (or, with --expect-notice, for the page's notice); the result goes to finish()
async function watch() {
  while (true) {
    await new Promise((r) => setTimeout(r, 500));
    if (errors.length) return finish(1, `${errors.length} script error(s): ${errors[0].slice(0, 300)}`);
    const page = await pageState();
    if (expectNotice) {
      if (/WebGL 2/.test(page.notice)) {
        if (shot) await capture(resolve(String(shot)));
        return finish(0, `the page says: ${page.notice.replace(/\s+/g, ' ').slice(0, 200)}`);
      }
      continue;
    }
    if (page.notice) return finish(1, `the page shows an error: ${page.notice.replace(/\s+/g, ' ').slice(0, 300)}`);
    if (until) {
      if (page.state === until) {
        if (shot) {
          await new Promise((r) => setTimeout(r, shotWait * 1000));
          await capture(resolve(String(shot)));
        }
        return finish(0, `the page shows ${until} after ${secs()} s`);
      }
      continue;
    }
    if (seen.office && seen.people) break;
  }
  const total = [...bytes.values()].reduce((a, b) => a + b, 0);
  console.log(`web_smoke: engine started at ${seen.engine} s, office ready at ${seen.office} s, people in at ${seen.people} s; ` +
    `${(total / 1e6).toFixed(1)} MB downloaded; page state "${(await pageState()).state}"; ` +
    `${notes.length} other engine error or warning line(s)`);
  const noted = new Map();   // each line once, with how many times it came (with --no-bptc, one for each picture)
  for (const n of notes) {
    const line = n.split('\n')[0].slice(0, 300);
    noted.set(line, (noted.get(line) ?? 0) + 1);
  }
  for (const [n, k] of noted) console.log(`  note${k > 1 ? ` (${k} times)` : ''}: ${n}`);
  if (wantPeople !== null && seen.peopleN !== Number(wantPeople)) {
    return finish(1, `${seen.peopleN} people in, not ${wantPeople}: the page opened another world`);
  }
  if (noBptc) {
    const arrays = await checkArrays();
    if (arrays) return finish(1, arrays);
  }
  const drawing = await checkDrawing();
  if (drawing) return finish(1, drawing);
  if (shot) {
    await new Promise((r) => setTimeout(r, shotWait * 1000));
    await capture(resolve(String(shot)));
  }
  if (fpsS > 0) {
    // the page's frames (Godot draws in the browser's animation frames): the rate and the slowest 5 %
    const t = (await s('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `new Promise((ok) => {
      const at = []; const t0 = performance.now();
      const f = (now) => { at.push(now); if (now - t0 < ${fpsS * 1000}) requestAnimationFrame(f); else ok(at); };
      requestAnimationFrame(f); })` })).result.value || [];
    const gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
    if (gaps.length) {
      const p95 = gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * 0.95))];
      console.log(`web_smoke: ${(1000 * gaps.length / (t[t.length - 1] - t[0])).toFixed(1)} frames a second over ${fpsS} s; ` +
        `median frame ${gaps[gaps.length >> 1].toFixed(1)} ms, slowest 5 % over ${p95.toFixed(1)} ms${software ? ' (software: meaningless)' : ''}`);
    }
  }
  if (stillLimit > 0) {
    const shares = await stillness();
    const still = Math.min(...shares);
    const pct = (v) => `${(v * 100).toFixed(1)} %`;
    console.log(`web_smoke: the picture changed by ${shares.map(pct).join(', ')} between pictures 1.2 s apart ` +
      `(the stillest pair counts: ${pct(still)}, at most ${pct(stillLimit)})`);
    if (!(still <= stillLimit)) {
      return finish(1, `the picture does not hold still: ${pct(still)} of it changed in 1.2 s at the least ` +
        '(a camera that turns by a fraction of a pixel each frame, or lights that flicker)');
    }
  }
  if (errors.length) return finish(1, `${errors.length} script error(s): ${errors[0].slice(0, 300)}`);
  return finish(0, 'the demo office is in');
}

// --no-bptc: the texture arrays the page made, at their first mip level (or their storage); a reason to fail, or null
async function checkArrays() {
  const made = (await s('Runtime.evaluate', { returnByValue: true, expression: 'window.__webSmokeArrays || null' })).result.value;
  if (!made) return 'the page made no texture array (--no-bptc did not reach its WebGL)';
  const named = Object.entries(made).map(([f, n]) => `${n} ${GL_FORMATS[f] ?? `0x${Number(f).toString(16)}`}`);
  console.log(`web_smoke: BPTC hidden; texture arrays made: ${named.join(', ')}`);
  if (made[0x8E8F] || made[0x8E8E]) return 'a texture array is BC6H though the page has no BPTC';
  if (!made[0x8C3D]) return 'no texture array is RGB9_E5: the Basis HDR lightmaps did not take their path for a GPU without BPTC';
  return null;
}

// How the app draws as it starts, from its own line and from the canvas; a reason to fail, or null. The level is the
// address's ?quality= when it asks for one, else Auto's start in a computer's browser: medium on a fresh profile (a
// start at low is the old blur, decision 92); with --profile Auto may start where it settled before. Medium and high
// draw the 3D view at the screen's own pixels (up to 2 per point), low at 1 pixel per point; and the canvas has the
// screen's own pixels (a canvas at CSS pixels would blur everything on a 2x screen, whatever the app says of its 3D
// view).
async function checkDrawing() {
  const drawn = /\[quality\] (\w+) \(start\): the 3D view at ([\d.]+) of the window's pixels, MSAA (\d+)x/.exec(seen.quality || '');
  const c = (await s('Runtime.evaluate', { returnByValue: true, expression: `(() => { const c = document.getElementById('canvas');
    return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, dpr: window.devicePixelRatio }; })()` })).result.value;
  console.log(`web_smoke: graphics ${drawn ? `${drawn[1]} at the start, the 3D view at ${drawn[2]} of the screen's pixels, ` +
    `MSAA ${drawn[3]}x` : 'not said'}; the canvas ${c.w}x${c.h} for ${c.cw}x${c.ch} points at ${c.dpr}x`);
  if (c.dpr !== dpr) return `the page's devicePixelRatio is ${c.dpr}, not the --dpr ${dpr} this run set`;
  // clientWidth and clientHeight are whole points: at a ratio such as 2.625 the canvas's own pixels can be up to a
  // point's worth off them, and a pixel for rounding (412 x 915 points: 1081 pixels across for a clientWidth of 411)
  const slack = dpr + 1;
  if (Math.abs(c.w - c.cw * dpr) > slack || Math.abs(c.h - c.ch * dpr) > slack) {
    return `the canvas has ${c.w}x${c.h} pixels for ${c.cw}x${c.ch} points at ${dpr}x: not the screen's own pixels`;
  }
  if (!drawn) return 'the app did not say how it draws ("[quality] <level> (start): ...")';
  const [, level, scale, msaa] = drawn;
  const asked = new URLSearchParams(query).get('quality');
  const want = asked && asked !== 'auto' ? asked : keepProfile ? null : 'medium';
  if (want && level !== want) {
    return `graphics start at ${level}, ${want} expected` + (want === 'medium' && level === 'low' ?
      ' (Auto starts at medium in a computer\'s browser; low on a 2x screen is the old blur)' : '');
  }
  // quality.gd's scale_for in a computer's browser: up to 2 pixels per point at medium and high, 1 at low
  const wantScale = Math.max(0.4, Math.min(1, (level === 'low' ? 1 : 2) / Math.max(1, dpr)));
  if (Math.abs(Number(scale) - wantScale) > 0.01 || Number(msaa) < (MSAA_AT[level] ?? 2)) {
    return `at ${level} the 3D view draws ${scale} of the screen's pixels with MSAA ${msaa}x; ` +
      `${wantScale.toFixed(2)} and MSAA ${MSAA_AT[level] ?? 2}x or more expected (decision 92)`;
  }
  return null;
}

// Six pictures 1.2 s apart, once the camera's fly-in is over (from the office's start it takes 3.4 s of the camera's
// clock, which counts at most 0.05 s a frame, so on a slow page up to 68 frames): for each two in a row, the share of
// 16 px squares in which more than 2 pixels changed by more than 8 (of 255) in brightness. People walk, bubbles
// come and go, and a camera shot to someone (an event) or a shake moves a pair or two: the stillest pair counts.
// Held still: 7 to 10 %. The idle sway the computers have: 53 % on a GPU (1280x720), 44 % with the software
// renderer (960x540, as CI).
async function stillness() {
  const sinceOffice = (Date.now() - t0) / 1000 - Number(seen.office);
  if (sinceOffice < 6) await new Promise((r) => setTimeout(r, (6 - sinceOffice) * 1000));
  await s('Runtime.evaluate', { awaitPromise: true, expression: `new Promise((ok) => {
    let n = 0; const f = () => (++n >= ${stillFrames} ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); })` });
  const pics = [];
  for (let i = 0; i < 6; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1200));
    pics.push(decodePng(Buffer.from((await s('Page.captureScreenshot', { format: 'png' })).data, 'base64')));
  }
  return pics.slice(1).map((p, i) => changedShare(pics[i], p));
}

function changedShare(a0, b0) {
  const a = cssPixels(a0);
  const b = cssPixels(b0);
  if (a.w !== b.w || a.h !== b.h) return 1;
  const T = 16;
  const tw = Math.ceil(a.w / T);
  const counts = new Uint32Array(tw * Math.ceil(a.h / T));
  for (let y = 0; y < a.h; y++) {
    for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * a.bpp;
      const j = (y * b.w + x) * b.bpp;
      const la = a.px[i] * 77 + a.px[i + 1] * 150 + a.px[i + 2] * 29;
      const lb = b.px[j] * 77 + b.px[j + 1] * 150 + b.px[j + 2] * 29;
      if (Math.abs(la - lb) > 8 * 256) counts[((y / T) | 0) * tw + ((x / T) | 0)]++;
    }
  }
  return counts.filter((n) => n > 2).length / counts.length;
}

// a screenshot at CSS pixels: on a 2x screen each 2x2 square of device pixels averaged into one
function cssPixels(p) {
  const k = Math.max(1, Math.round(dpr));
  if (k === 1) return p;
  const w = Math.floor(p.w / k);
  const h = Math.floor(p.h / k);
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) sum += p.px[((y * k + dy) * p.w + x * k + dx) * p.bpp + c];
        px[(y * w + x) * 3 + c] = Math.round(sum / (k * k));
      }
    }
  }
  return { w, h, bpp: 3, px };
}

// a PNG as Chrome writes a screenshot: 8 bits a channel, RGB or RGBA, not interlaced
function decodePng(buf) {
  let p = 8;
  let w = 0;
  let h = 0;
  let bpp = 0;
  const data = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString('latin1', p + 4, p + 8);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      bpp = { 2: 3, 6: 4 }[body[9]] ?? 0;
      if (body[8] !== 8 || body[12] !== 0 || !bpp) throw new Error('web_smoke: a screenshot PNG of a kind it cannot read');
    } else if (kind === 'IDAT') data.push(body);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = w * bpp;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? px[row + x - bpp] : 0;
      const up = y > 0 ? px[row - stride + x] : 0;
      const corner = x >= bpp && y > 0 ? px[row - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (filter === 1) v += left;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (left + up) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(up - corner);
        const pb = Math.abs(left - corner);
        const pc = Math.abs(left + up - 2 * corner);
        v += pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      }
      px[row + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}

// --hidden: hiddenS seconds in a background tab with no notice and the page still loading, then to the front
async function backgroundTab() {
  const until = Date.now() + hiddenS * 1000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1000));
    if (errors.length) return finish(1, `${errors.length} script error(s): ${errors[0].slice(0, 300)}`);
    const page = await pageState();
    if (page.notice) {
      return finish(1, `the page shows a notice while it loads in a background tab: ${page.notice.replace(/\s+/g, ' ').slice(0, 300)}`);
    }
  }
  const tab = (await s('Runtime.evaluate', { returnByValue: true,
    expression: `({ hidden: document.hidden, status: document.getElementById('status')?.textContent || '' })` })).result.value;
  const page = await pageState();
  if (!tab.hidden) return finish(1, 'the background tab was not hidden, so this checked nothing');
  if (page.state !== 'loading') {
    return finish(1, `the page was "${page.state}" after ${hiddenS} s in a background tab: it loaded too soon to check the watchdog`);
  }
  console.log(`web_smoke: ${hiddenS} s in a background tab: no notice, still loading ("${tab.status}"); to the front`);
  await s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send('Target.activateTarget', { targetId });
}

if (hiddenS > 0) await backgroundTab();
await watch();
