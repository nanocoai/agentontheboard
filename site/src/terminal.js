// SPDX-License-Identifier: Apache-2.0
// The terminal at the top of the page, and the office beside it. shell.js knows the answers; here they get written, and what they
// say happens in the picture beside them, in one of three ways:
//   1. the picture: always there first. With less motion, each command shows the still of its scene, and nothing moves
//   2. a short film of the command (media/scenes): phones, slow lines, and until 3 is there
//   3. the office itself: "Try the demo" in a frame (house/?stage, web/demo/stage.js). On a strong computer with a good line it
//      comes by itself once the page is quiet, on any other computer with the first command
// Without this file the terminal is a picture of one, and the two buttons above it do their work.
import { Shell, toneOf } from './shell.js';

const root = document.documentElement, $ = (id) => document.getElementById(id);
const term = $('term'), out = $('out'), form = $('say'), line = $('line'), ghost = $('ghost'), chips = $('chips'), scene = $('scene'), live = $('live');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 1000px) and (pointer: fine)');
const shell = new Shell(JSON.parse($('office-now').textContent)), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (sel) => [...document.querySelectorAll(sel)];
const evening = () => root.dataset.hour === 'evening';

// ---- the office beside it
class Office {
  constructor() {
    this.films = new Map((scene.dataset.films || '').split(' ').filter(Boolean).map((f) => [f, null]));
    addEventListener('message', (e) => { if (this.frame && e.source === this.frame.contentWindow && e.origin === location.origin && e.data?.stage) this.hear(e.data); });
    new MutationObserver(() => { this.tell({ hour: evening() ? 'evening' : 'day' }); if (!this.ready) this.stop(); }).observe(root, { attributes: true, attributeFilter: ['data-hour'] });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { this.away = !e.isIntersecting; this.tell({ rest: this.away }); if (this.away) this.film?.pause(); }, { rootMargin: '80px' }).observe(scene);
  }

  // may this browser have the real thing at all? And is it strong enough to have it without being asked?
  get may() {
    const line = navigator.connection;
    if (this.broken || !wide.matches || calm.matches || line?.saveData || /2g|3g/.test(line?.effectiveType ?? '')) return false;
    this.gl ??= Boolean(navigator.gpu || document.createElement('canvas').getContext('webgl2'));
    return this.gl;
  }

  // (in Firefox the house draws with WebGL 2, web/public/engine/load.js: there it waits until somebody asks for it)
  async strong() {
    if (!this.may || (navigator.hardwareConcurrency || 4) < 8 || !navigator.gpu || /\bFirefox\//.test(navigator.userAgent)) return false;
    try { return Boolean(await navigator.gpu.requestAdapter()); } catch { return false; }
  }

  open() {
    if (this.frame || !this.may) return;
    const f = this.frame = document.createElement('iframe');
    f.className = 'scene-live'; f.title = 'The office'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.allow = 'autoplay \'none\'';
    f.src = `house/?stage&bare&look=house&hour=${evening() ? 'evening' : 'day'}`;
    scene.append(f);
    this.wait = setTimeout(() => this.shut(), 40_000); // a computer that is too slow for it keeps the films
  }

  shut() { this.broken = true; this.ready = false; this.frame?.remove(); this.frame = null; scene.classList.remove('is-live'); live.hidden = true; }

  hear(m) {
    if (m.stage === 'failed') return this.shut();
    if (m.stage === 'ready') {
      clearTimeout(this.wait); this.ready = true; this.tell({ hour: evening() ? 'evening' : 'day', room: 0.24, rest: Boolean(this.away) });
      if (this.last) this.tell(this.last); // what was asked for last happens there, too
      setTimeout(() => { scene.classList.add('is-live'); live.hidden = false; this.stop(); }, 250);
    }
    if (m.stage === 'build') this.building?.(m);
  }

  tell(m) { if (this.ready) this.frame.contentWindow.postMessage(m, location.origin); }

  play(s) {
    this.last = s;
    if (this.ready) return this.tell(s);
    this.show(s.do === 'build' ? `build-${s.hall}` : s.do);
    this.open();
  }

  // the film of a command, or its still. The first picture stays under it: nothing flashes
  async show(name) {
    if (!this.films.has(name)) return this.stop();
    const file = `media/scenes/${name}${evening() ? '-evening' : ''}`, turn = this.turn = (this.turn ?? 0) + 1;
    if (calm.matches) { const i = new Image(); i.src = `${file}.webp`; i.alt = ''; i.className = 'scene-film'; try { await i.decode(); } catch { return; } if (turn === this.turn) this.put(i); return; }
    const v = document.createElement('video');
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto', className: 'scene-film' }); v.setAttribute('aria-hidden', 'true');
    for (const [ext, type] of [['webm', 'video/webm; codecs="av01.0.08M.08"'], ['mp4', 'video/mp4']]) { const s = document.createElement('source'); s.src = `${file}.${ext}`; s.type = type; v.append(s); }
    v.addEventListener('playing', () => { if (turn === this.turn && !this.ready) this.put(v); }, { once: true });
    v.addEventListener('ended', () => { if (this.film === v && ['merge', 'dark'].includes(name)) this.stop(); }); // (after a build the house keeps its new floor)
    try { await v.play(); } catch { /* a phone that saves power: the picture stays */ }
  }

  put(el) { const old = this.film; this.film = el; scene.querySelector('.scene-films').append(el); requestAnimationFrame(() => el.classList.add('is-on')); if (old) setTimeout(() => old.remove(), 450); }
  stop() { this.turn = (this.turn ?? 0) + 1; const old = this.film; this.film = null; if (old) { old.classList.remove('is-on'); setTimeout(() => old.remove(), 450); } }
}

// ---- the terminal
const office = new Office();
let turn = 0, back = 0, draft = '', asked = false;
const put = (kind, text) => { const p = document.createElement('p'); if (kind) p.className = `t-${kind}`; p.textContent = text || ' '; out.append(p); while (out.children.length > 60) out.firstChild.remove(); out.scrollTop = out.scrollHeight; return p; };
const cmd = (text) => { const p = put('cmd', ''), i = document.createElement('i'), b = document.createElement('b'); i.textContent = '~/office $ '; b.textContent = text; p.replaceChildren(i, b); return b; };

function draw() {
  const { next } = shell, typed = line.value, all = typed ? shell.complete(typed) : next;
  ghost.replaceChildren(); const had = document.createElement('span'); had.textContent = typed; ghost.append(had, all && all.toLowerCase().startsWith(typed.toLowerCase()) ? all.slice(typed.length) : '');
  chips.replaceChildren(...shell.chips.map((c) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c; if (c === next) b.className = 'is-next'; b.addEventListener('click', () => run(c, true)); return b; }));
  count();
}

// The bar is the heart of it: when points come in, the number runs there and the bar jumps a little
let shown = Math.min(shell.have, shell.goal), of = shell.goal, runs = 0;
function count() {
  const { number, goal, full } = shell, to = Math.min(shell.have, goal), bar = $('bar'), from = of === goal ? shown : to, t0 = performance.now();
  bar.classList.toggle('is-full', full); $('bar-name').textContent = `build ${number}`; $('bar-now').style.width = `${to / goal * 100}%`;
  if (to > shown && of === goal && !calm.matches) { bar.classList.remove('is-up'); void bar.offsetWidth; bar.classList.add('is-up'); }
  of = goal; cancelAnimationFrame(runs);
  const step = (t) => { const k = calm.matches ? 1 : Math.min(1, Math.max(0, (t - t0) / 700)); shown = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); $('bar-sum').textContent = `${shown}/${goal}`; if (k < 1) runs = requestAnimationFrame(step); };
  step(t0);
}

let writes = null; // a build that still writes its log: { hurry(), over }. Whoever says the next thing first gets the rest of it at once
async function run(text, byButton = false) {
  const mine = ++turn, quick = calm.matches; line.value = ''; back = 0; draft = '';
  if (writes) { writes.hurry(); await writes.over; }
  const b = cmd(quick || !byButton ? text : ''); if (byButton && !quick) for (let i = 1; i <= text.length; i++) { b.textContent = text.slice(0, i); await sleep(22); if (mine !== turn) { b.textContent = text; break; } }
  const a = shell.run(text); draw();
  if (a.wipe) { out.replaceChildren(); return; }
  if (a.dark && !quick) { root.classList.add('is-dark'); setTimeout(() => root.classList.remove('is-dark'), 1100); await sleep(900); }
  if (a.hour) { const lamp = $('lamp'); if (lamp && (a.hour === 'turn' || (a.hour === 'evening') !== evening())) lamp.click(); }
  if (a.scene) office.play(a.scene);
  for (const [kind, t] of a.say) { put(kind, t); if (!quick) await sleep(70); }
  if (a.slow) { let hurry; const now = new Promise((r) => { hurry = r; }); writes = { hurry, over: log(a, quick, now) }; await writes.over; writes = null; }
  if (a.open) { const p = put('', ''), link = document.createElement('a'); link.href = a.open; link.textContent = location.host + a.open; p.replaceChildren(link); }
  if (a.go) { const p = put('', ''), link = document.createElement('a'), to = pick(`a[data-go="${a.go}"]`)[0]; link.href = to?.getAttribute('href') ?? 'house/'; link.textContent = to?.textContent.trim() ?? 'Try the demo'; p.replaceChildren(link); }
  out.scrollTop = out.scrollHeight;
}

// The build writes its log. With the office beside it, that one says what it does while it does it (the crane has its own opinion about the
// seventh floor); alone, or with a film, the same words come at a pace of their own.
async function log(a, quick, now) {
  let n = 0, wrote = 0, phase = '', alone = !office.ready;
  const say = (t) => { put(toneOf(t), t); n++; }; now.then(() => { quick = true; });
  if (!alone) await new Promise((r) => {
    setTimeout(r, 60_000); now.then(r);
    office.building = (m) => {
      if (m.phase === 'none') { alone = true; return r(); }
      if (m.phase !== phase) { if (phase === 'countdown') wrote = 0; phase = m.phase; }
      if (m.lines) { for (const t of m.lines.slice(wrote)) if (!t.startsWith('$')) say(t); wrote = m.lines.length; }
      if (phase === 'done') r();
    };
  });
  office.building = null;
  if (alone || quick) for (const t of a.slow.slice(n)) { say(t); if (!quick) await Promise.race([sleep(620), now]); }
  for (const [kind, t] of a.after) { put(kind, t); if (!quick) await Promise.race([sleep(160), now]); }
}

if (term && out && form) {
  form.hidden = false; chips.hidden = false; draw();
  form.addEventListener('submit', (e) => { e.preventDefault(); run(line.value.trim() || shell.next); });
  line.addEventListener('input', draw);
  line.addEventListener('blur', () => { asked = false; });
  line.addEventListener('keydown', (e) => {
    const { typed } = shell, all = line.value && shell.complete(line.value), end = line.selectionStart === line.value.length;
    // Tab finishes the word. On an empty line it shows what one can say, once: the next Tab leaves the line, as everywhere
    if (e.key === 'Tab' && !e.shiftKey && !line.value && !asked) { e.preventDefault(); asked = true; put('dim', shell.best.join('   ')); return; }
    asked = false;
    if ((e.key === 'Tab' && !e.shiftKey || e.key === 'ArrowRight' && end) && all && all !== line.value) { e.preventDefault(); line.value = all; draw(); }
    else if (e.key === 'ArrowUp' && typed.length) { e.preventDefault(); if (!back) draft = line.value; back = Math.min(typed.length, back + 1); line.value = typed[typed.length - back]; draw(); }
    else if (e.key === 'ArrowDown' && back) { e.preventDefault(); back--; line.value = back ? typed[typed.length - back] : draft; draw(); }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.replaceChildren(); }
    else if (e.key === 'c' && e.ctrlKey && line.selectionStart === line.selectionEnd) { cmd(`${line.value}^C`); line.value = ''; draw(); }
    else if (e.key === 'Escape') line.blur();
  });
  // a click anywhere in it is a click into the line (not while somebody marks text, and not on a button)
  term.addEventListener('click', (e) => { if (!e.target.closest('button, a, input') && !String(getSelection())) line.focus({ preventScroll: true }); });
  // every part of the page begins with a command: it runs up here, with the office beside it
  document.addEventListener('click', async (e) => {
    const a = e.target.closest?.('a[data-run]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const up = matchMedia('(max-width: 820px)').matches ? $('scene').getBoundingClientRect().top + scrollY - 84 : 0;
    scrollTo({ top: up, behavior: calm.matches ? 'auto' : 'smooth' });
    out.focus({ preventScroll: true });
    if (!calm.matches) await sleep(700);
    run(a.dataset.run, true);
  });
  // the real office by itself: after everything else, on a computer that will not notice it
  const quiet = () => ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(async () => { await sleep(1200); if (document.visibilityState === 'visible' && !office.away && await office.strong()) office.open(); }, { timeout: 4000 });
  if (document.readyState === 'complete') quiet(); else addEventListener('load', quiet);
}
export { office, shell, run };
