// The web page's own script (client/web/shell.html) with a stand-in page, engine and clock: the loading screen (also
// while the app makes a world: its name and what the person waits for), the watchdog that says when a start has stalled,
// which notices go away again, and a phone's keyboard (the engine's field on phones only, and how high the keyboard is). Runs in Node, no browser and no build: node --test client/tests/web_shell.test.mjs
// (the web smoke test opens the real page in Chrome).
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
  toggle(n, on) { if (on) this.add(n); else this.remove(n); }
}

class El {
  constructor(id, webgl) { this.id = id; this.webgl = webgl; this.classList = new ClassList(); this.style = {}; this.kids = []; this.text = ''; this.hidden = false; }
  get textContent() { return [this.text, ...this.kids.map((k) => k.textContent)].filter(Boolean).join(' '); }
  set textContent(t) { this.text = String(t); this.kids = []; }
  append(...kids) { this.kids.push(...kids); }
  remove() { this.removed = true; }
  getContext(kind) { return kind === 'webgl2' && this.webgl ? {} : null; }
}

// One page load: the shell's script on a stand-in page. The clock moves only with wait() (timers run in order), the
// engine's start ends with done() or broken(), and progress() is the engine's download progress.
function page({ webgl = true, phone = false } = {}) {
  let now = 1_000_000;
  let nextTimer = 1;
  const timers = new Map();
  const later = (fn, ms, every) => { const id = nextTimer++; timers.set(id, { at: now + ms, fn, every }); return id; };
  const els = Object.fromEntries(['loading', 'name', 'status', 'bar', 'fill', 'hint', 'notice', 'canvas'].map((id) => [id, new El(id)]));
  Object.assign(els.canvas, { height: 2340, clientHeight: 780 });   // a phone's 780 points at three pixels a point
  els.bar.classList.add('busy');
  els.name.textContent = 'Agent Office';
  els.status.textContent = 'Loading…';
  const on = { visibilitychange: [], unhandledrejection: [], focusin: [] };
  const document = {
    documentElement: { dataset: { agentOffice: 'loading' } },
    hidden: false,
    getElementById: (id) => els[id] ?? null,
    createElement: (tag) => new El(tag, webgl),
    addEventListener: (type, fn) => on[type].push(fn),
  };
  document.body = { tagName: 'BODY' };
  els.canvas.focus = function () { document.activeElement = this; };   // the element's own
  // the visible part of the page (a phone's keyboard makes it shorter; the page keeps its height)
  const view = { offsetTop: 0, height: 780 };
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
    matchMedia: (q) => ({ matches: phone && q === '(hover: none) and (pointer: coarse)' }),
    innerHeight: 780, visualViewport: view,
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
    // the loading screen is over the app: not fading, not gone
    get covered() { return !els.loading.classList.contains('gone') && !els.loading.hidden; },
    get says() { return [els.name, els.status, els.hint].map((e) => e.textContent).filter(Boolean).join(' | '); },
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
    opening(world, line) { sandbox.agentOffice.opening(world, line); },
    view,
    get config() { return vm.runInContext('GODOT_CONFIG', ctx); },
    keyboard() { return sandbox.agentOffice.keyboard(); },
    // a field takes the focus: one of the engine's (beside the canvas, in the body) or another
    focus(field) { for (const fn of on.focusin) fn({ target: field }); return field; },
    body: document.body,
    canvas: els.canvas,
    document,
  };
}
const READY = 'Getting the club ready. The first time can take a minute.';
const SLOW = 'This takes longer than usual. The connection may be slow.';

test('the page starts the engine and keeps "Loading…" until the app shows something', async () => {
  const p = page();
  assert.equal(p.engine.started, true);
  assert.equal(p.state, 'loading');
  p.progress(30e6);
  assert.match(p.els.status.textContent, /Loading · 30 of 150 MB/);
  assert.deepEqual([p.els.fill.style.width, p.els.bar.classList.contains('busy')], ['20.0%', false]);
  p.progress(150e6);   // the engine starts, and holds the page still: its words are there before
  assert.equal(p.says, 'Agent Office | Opening…');
  assert.deepEqual([p.els.fill.style.width, p.els.bar.classList.contains('busy')], ['', true]);
  await p.done();
  assert.equal(p.state, 'starting');
  assert.equal(p.says, 'Agent Office | Opening…', 'the page does not know what opens: an office, a club or a class');
  assert.equal(p.els.fill.style.width, '', 'the bar is no longer the download\'s');
  assert.equal(p.covered, true);
  p.shown('office');
  assert.equal(p.state, 'office');
  assert.equal(p.covered, false);
  assert.equal(p.els.loading.hidden, false, 'it fades first');
  p.wait(1);
  assert.equal(p.els.loading.hidden, true);
});

test('the app makes a world: its name and what the person waits for, until the world is drawn', async () => {
  const p = page();
  p.progress(150e6);
  await p.done();
  p.wait(2);
  p.opening('Sunday FC', READY);
  assert.equal(p.state, 'opening');
  assert.equal(p.says, `Sunday FC | ${READY}`);
  assert.equal(p.els.bar.classList.contains('busy'), true, 'the bar moves');
  p.wait(60);
  assert.equal(p.says, `Sunday FC | ${READY}`);
  assert.equal(p.covered, true, 'still there');
  p.shown('people');   // they can be in before the first frame is drawn
  assert.equal(p.covered, true, 'still there, for that frame');
  p.shown('office');
  assert.equal(p.state, 'people');
  assert.equal(p.covered, false);
});

test('the office does not answer soon: the page says so after a while, and never under a world\'s own words', async () => {
  const p = page();
  p.progress(150e6);
  await p.done();
  p.wait(14);
  assert.equal(p.says, 'Agent Office | Opening…');
  p.wait(2);
  assert.equal(p.says, `Agent Office | Opening… | ${SLOW}`);
  p.opening('Sunday FC', READY);
  assert.equal(p.says, `Sunday FC | ${READY}`, 'one line about the wait, not two');

  const q = page();   // the answer comes before that line
  await q.done();
  q.wait(10);
  q.opening('Sunday FC', READY);
  q.wait(60);
  assert.equal(q.says, `Sunday FC | ${READY}`, 'it does not come later either');
});

test('the app says which world comes before its start has ended (the demo): the page keeps those words', async () => {
  const p = page();
  p.progress(150e6);
  p.opening('Riverside FC', READY);
  await p.done();
  assert.equal(p.state, 'opening');
  p.wait(30);
  assert.equal(p.says, `Riverside FC | ${READY}`);
  assert.equal(p.covered, true);
});

test('a world that comes after the app\'s own screen: the loading screen is back, also in the middle of its fading', async () => {
  for (const fading of [false, true]) {
    const p = page();
    await p.done();
    p.shown('connect');
    assert.equal(p.covered, false);
    p.wait(fading ? 0.3 : 30);
    assert.equal(p.els.loading.hidden, !fading);
    p.opening('Sunday FC', READY);
    assert.equal(p.covered, true);
    p.wait(5);
    assert.equal(p.covered, true, 'and stays');
    p.shown('office');
    p.wait(1);
    assert.equal(p.els.loading.hidden, true);
  }
});

test('an app that never says what it shows: the loading screen goes after two minutes, counted from its last words', async () => {
  const p = page();
  await p.done();
  p.wait(100);
  p.opening('Sunday FC', READY);
  p.wait(119);
  assert.equal(p.covered, true);
  p.wait(2);
  assert.equal(p.covered, false);
});

test('a page hidden while the app starts or makes a world: its time away counts for nothing', async () => {
  for (const run of [true, false]) {   // also in a browser that does not run a hidden page's timers
    for (const makes of [true, false]) {   // the app makes a world, or it still asks its office
      const p = page();
      await p.done();
      if (makes) p.opening('Sunday FC', READY);
      p.wait(makes ? 100 : 10);
      p.hide();   // no frame is drawn from here, so the app stands still
      p.wait(10 * 60, { run });
      p.show();
      p.wait(5);
      assert.equal(p.covered, true, 'the person comes back to the loading screen');
      assert.equal(p.says, makes ? `Sunday FC | ${READY}` : 'Agent Office | Opening…', 'and to its words');
      p.wait(114);
      assert.equal(p.covered, true, 'two minutes from here');
      p.wait(2);
      assert.equal(p.covered, false);
    }
  }
  const q = page();   // the world comes while the page is hidden
  q.hide();
  await q.done();
  q.opening('Sunday FC', READY);
  q.wait(10 * 60);
  q.show();
  q.wait(60);
  assert.equal(q.covered, true);
  q.shown('office');
  q.hide();   // away and back again: the loading screen does not come back
  q.show();
  q.wait(1);
  assert.equal(q.els.loading.hidden, true);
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
  for (let mb = 10; mb <= 80; mb += 10) {   // a slow connection: the download takes as long as it takes
    p.progress(mb * 1e6);
    p.wait(30);
  }
  assert.equal(p.covered, true);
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
  p.hide();
  p.show();
  p.wait(10 * 60);
  assert.equal(p.covered, true, 'it waits for the person, also when they come back to it later');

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
  r.opening('Sunday FC', READY);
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

test("a phone: the engine's own text field for its keyboard, and how far up the keyboard covers the page", () => {
  const p = page({ phone: true });
  assert.equal(p.config.experimentalVK, true, "on a phone the engine's field is on (the keyboard types into it)");
  assert.equal(p.keyboard(), 0, 'no keyboard: the visible part is the whole page');
  p.view.height = 420;   // the keyboard is up: 360 points of the page lie under it
  assert.equal(p.keyboard(), 1080, "in the canvas's pixels, which are the app's window's");
  p.view.offsetTop = 40;   // a browser that moved the visible part down the page
  p.view.height = 380;
  assert.equal(p.keyboard(), 1080, 'what lies under the visible part, wherever it is');
  p.view.height = 739.6;
  assert.equal(p.keyboard(), 0, 'less than a point is none');
  // the engine asks for a number pad with a property that browsers do not read: the page passes it on
  const number = p.focus({ parentElement: p.body, inputmode: 'numeric' });
  const words = p.focus({ parentElement: p.body, inputmode: '', inputMode: 'numeric' });
  const other = p.focus({ parentElement: {}, inputmode: 'numeric' });
  assert.deepEqual([number.inputMode, words.inputMode, other.inputMode], ['numeric', '', undefined]);
});

test("a phone: a touch's start leaves the focus in the engine's shown text field, so the keyboard stays", () => {
  const p = page({ phone: true });
  const field = { tagName: 'INPUT', type: 'text', parentElement: p.body, style: { display: 'block' } };
  p.document.activeElement = field;
  p.canvas.focus();   // what the engine does at each touch's start
  assert.equal(p.document.activeElement, field, 'the field keeps it: the keyboard stays');
  field.style.display = 'none';   // the engine hid it: the app's text field lost the focus
  p.canvas.focus();
  assert.equal(p.document.activeElement, p.canvas, 'a hidden field: the canvas takes it');
  const chooser = { tagName: 'INPUT', type: 'file', parentElement: p.body, style: { display: 'block' } };
  p.document.activeElement = chooser;
  p.canvas.focus();
  assert.equal(p.document.activeElement, p.canvas, "the photo chooser's field is not a keyboard's");
  const long = { tagName: 'TEXTAREA', parentElement: p.body, style: { display: 'block' } };
  p.document.activeElement = long;
  p.canvas.focus();
  assert.equal(p.document.activeElement, long, 'a long field keeps it too');
});

test("a computer, also with a touch screen: no engine's text field, and no keyboard to tell", () => {
  const p = page();
  assert.equal(p.config.experimentalVK, undefined, 'its own keyboard: Esc and Ctrl+Enter reach the app');
  p.view.height = 420;   // a page that is zoomed, or anything else that makes the visible part smaller
  assert.equal(p.keyboard(), 0);
  p.document.activeElement = { tagName: 'INPUT', type: 'text', parentElement: p.body, style: { display: 'block' } };
  p.canvas.focus();
  assert.equal(p.document.activeElement, p.canvas, 'a touch gives the canvas the focus, as the engine has it');
});
