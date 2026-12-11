// The web page's own script (client/web/shell.html) with a stand-in page, engine and clock: the loading screen, the
// watchdog that says when a start has stalled, and which notices go away again. Runs in Node, no browser and no
// build: node --test client/tests/web_shell.test.mjs (the web smoke test opens the real page in Chrome).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const html = readFileSync(fileURLToPath(new URL('../web/shell.html', import.meta.url)), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('GODOT_CONFIG'));
const STALL_S = 60;

class ClassList {
  constructor() { this.names = new Set(); }
  add(n) { this.names.add(n); }
  remove(n) { this.names.delete(n); }
  contains(n) { return this.names.has(n); }
}

class El {
  constructor(id, webgl) { this.id = id; this.webgl = webgl; this.classList = new ClassList(); this.style = {}; this.kids = []; this.text = ''; }
  get textContent() { return [this.text, ...this.kids.map((k) => k.textContent)].filter(Boolean).join(' '); }
  set textContent(t) { this.text = String(t); this.kids = []; }
  append(...kids) { this.kids.push(...kids); }
  remove() { this.removed = true; }
  getContext(kind) { return kind === 'webgl2' && this.webgl ? {} : null; }
}

// One page load: the shell's script on a stand-in page. The clock moves only with wait() (timers run in order), the
// engine's start ends with done() or broken(), and progress() is the engine's download progress.
function page({ webgl = true } = {}) {
  let now = 1_000_000;
  let nextTimer = 1;
  const timers = new Map();
  const later = (fn, ms, every) => { const id = nextTimer++; timers.set(id, { at: now + ms, fn, every }); return id; };
  const els = Object.fromEntries(['loading', 'status', 'bar', 'fill', 'hint', 'notice'].map((id) => [id, new El(id)]));
  els.bar.classList.add('busy');
  els.status.textContent = 'Loading…';
  const on = { visibilitychange: [], unhandledrejection: [] };
  const document = {
    documentElement: { dataset: { agentOffice: 'loading' } },
    hidden: false,
    getElementById: (id) => els[id] ?? null,
    createElement: (tag) => new El(tag, webgl),
    addEventListener: (type, fn) => on[type].push(fn),
  };
  const engine = { started: false };
  class Engine {
    static getMissingFeatures() { return []; }
    startGame({ onProgress }) {
      engine.started = true;
      engine.onProgress = onProgress;
      return new Promise((ok, fail) => { engine.ok = ok; engine.fail = fail; });
    }
  }
  const errors = [];
  const sandbox = {
    document, Engine, WebGL2RenderingContext: function WebGL2RenderingContext() {},
    setTimeout: (fn, ms) => later(fn, ms, 0), setInterval: (fn, ms) => later(fn, ms, ms),
    clearTimeout: (id) => timers.delete(id), clearInterval: (id) => timers.delete(id),
    Date: { now: () => now }, console: { error: (e) => errors.push(e), log() {}, warn() {} },
    addEventListener: (type, fn) => on[type].push(fn),
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(script.replace('$GODOT_CONFIG', '{}').replace('$GODOT_THREADS_ENABLED', 'false'), ctx);
  const PageError = vm.runInContext('Error', ctx);   // the page's own Error, so `instanceof Error` holds there
  const settle = () => new Promise((r) => setImmediate(r));
  return {
    els, engine, errors,
    get state() { return document.documentElement.dataset.agentOffice; },
    get notice() { return els.notice.textContent; },
    get failed() { return els.loading.classList.contains('failed'); },
    // moves the clock by `s` seconds, running the timers that come due on the way in order. With `run: false` none
    // runs (a browser that wakes a hidden page's timers only now and then): each due one runs once, at the next wait.
    wait(s, { run = true } = {}) {
      const end = now + s * 1000;
      while (run && timers.size) {
        const [id, t] = [...timers].reduce((a, b) => (b[1].at < a[1].at ? b : a));
        if (t.at > end) break;
        now = t.at;
        if (t.every) t.at += t.every; else timers.delete(id);
        t.fn();
      }
      now = end;
      if (!run) for (const t of timers.values()) t.at = Math.max(t.at, now);
    },
    hide() { document.hidden = true; for (const fn of on.visibilitychange) fn(); },
    show() { document.hidden = false; for (const fn of on.visibilitychange) fn(); },
    progress(current, total = 150e6) { engine.onProgress(current, total); },
    async done() { engine.ok(); await settle(); },
    async broken(why) { engine.fail(new PageError(why)); await settle(); },
    rejection(why) { for (const fn of on.unhandledrejection) fn({ reason: new PageError(why) }); },
    shown(what) { sandbox.agentOffice.shown(what); },
  };
}

test('the page starts the engine and keeps "Loading…" until the app shows something', async () => {
  const p = page();
  assert.equal(p.engine.started, true);
  assert.equal(p.state, 'loading');
  p.progress(30e6);
  assert.match(p.els.status.textContent, /Loading · 30 of 150 MB/);
  await p.done();
  assert.equal(p.state, 'starting');
  p.shown('office');
  assert.equal(p.state, 'office');
  assert.equal(p.els.loading.classList.contains('gone'), true);
});

test('no progress for a minute while the page is shown: the start has stalled', () => {
  const p = page();
  p.wait(STALL_S - 2);
  assert.equal(p.state, 'loading');
  p.wait(4);
  assert.equal(p.state, 'stalled');
  assert.equal(p.failed, true);
  assert.match(p.notice, /could not start.*stopped loading/s);
});

test('a page hidden while it loads never stalls, however long (the engine reports no progress while hidden)', async () => {
  const p = page();
  p.hide();
  p.wait(15 * 60);
  assert.equal(p.state, 'loading');
  assert.equal(p.notice, '');
  assert.equal(p.failed, false);
  p.show();
  p.wait(STALL_S - 2);   // shown again: the minute counts from here
  assert.equal(p.state, 'loading');
  p.progress(80e6);
  await p.done();
  p.shown('people');
  assert.equal(p.state, 'people');
  assert.equal(p.notice, '');
});

test('a hidden page whose timers did not run: the time hidden does not count when it shows again', () => {
  const p = page();
  p.wait(10);
  p.hide();
  p.wait(10 * 60, { run: false });   // a browser that wakes a hidden page's timers once a minute, or not at all
  p.show();
  p.wait(2);
  assert.equal(p.state, 'loading');
  p.wait(STALL_S);
  assert.equal(p.state, 'stalled');   // a minute shown without progress still says so
});

test('switching away halfway: the time away does not count, the time shown before and after does', () => {
  const p = page();
  p.wait(40);
  p.hide();
  p.wait(5 * 60);
  p.show();
  p.wait(40);
  assert.equal(p.state, 'loading');   // 40 s shown after the switch back, the 40 s before it started anew
  p.wait(STALL_S - 40 + 2);
  assert.equal(p.state, 'stalled');
});

test('a stalled start that goes on after all: progress, the start\'s end or the app\'s first screen take the notice away', async () => {
  const p = page();
  p.wait(STALL_S + 2);
  assert.equal(p.state, 'stalled');
  p.progress(90e6);
  assert.equal(p.state, 'loading');
  assert.equal(p.notice, '');
  assert.equal(p.failed, false);
  assert.match(p.els.status.textContent, /90 of 150 MB/);
  p.wait(STALL_S + 2);   // the watchdog still watches
  assert.equal(p.state, 'stalled');
  await p.done();
  assert.equal(p.state, 'starting');
  assert.equal(p.notice, '');
  assert.equal(p.failed, false);

  const q = page();
  q.wait(STALL_S + 2);
  assert.equal(q.state, 'stalled');
  q.shown('connect');   // the app started and shows its first screen
  assert.equal(q.state, 'connect');
  assert.equal(q.notice, '');
  assert.equal(q.els.loading.classList.contains('gone'), true);
});

test('the watchdog stops once the start has ended', async () => {
  const p = page();
  p.progress(150e6);
  await p.done();
  p.wait(10 * 60);
  assert.notEqual(p.state, 'stalled');
  assert.equal(p.notice, '');
});

test('real errors stay: a failed download, a rejection nobody handled, a stall that then fails', async () => {
  const p = page();
  await p.broken('index.wasm: 404');
  assert.equal(p.state, 'error');
  assert.match(p.notice, /could not start.*index\.wasm: 404/s);
  p.shown('office');
  p.progress(10e6);
  assert.equal(p.state, 'error');
  assert.match(p.notice, /index\.wasm: 404/);

  const q = page();
  q.rejection('the main pack did not load');
  assert.equal(q.state, 'error');
  q.shown('office');
  assert.equal(q.state, 'error');
  assert.match(q.notice, /main pack did not load/);

  const r = page();
  r.wait(STALL_S + 2);
  assert.equal(r.state, 'stalled');
  await r.broken('the download failed');
  assert.equal(r.state, 'error');
  r.shown('office');
  assert.equal(r.state, 'error');
  assert.match(r.notice, /the download failed/);
});

test('no WebGL 2: the notice, no engine, and it stays', () => {
  const p = page({ webgl: false });
  assert.equal(p.state, 'no-webgl');
  assert.equal(p.engine.started, false);
  assert.match(p.notice, /needs WebGL 2/);
  p.wait(10 * 60);
  p.shown('office');
  assert.equal(p.state, 'no-webgl');
  assert.match(p.notice, /needs WebGL 2/);
});
