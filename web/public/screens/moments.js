// SPDX-License-Identifier: Apache-2.0
// Great moments, one after the other: a new level, a full tank, "You flew to Mars". Big words in the middle, rays behind them,
// paper rain; Escape or a tap, and they are gone. screens.moment({ title, text, sign, tone, art, ms, many, act: { name, sign, go }, also: one more button })
// In a hidden tab nobody sees them, and the film of a flight has great moments of its own: they wait. still(): is it true by then?
// What is no longer true while it stands there leaves too (check): somebody pressed the button, so nobody has to go there.
import { calm, h, icon, leave, move } from './dom.js'
const PAPER = ['#ff7a4a', '#ffc53d', '#5fe3a8', '#6cccff', '#bb86ff', '#ff7ab8', '#fff6ec']
export class Moments {
  constructor(s) { this.s = s; this.el = h('div.moments', { 'aria-live': 'assertive' }); this.line = []; this.now = null }
  get holds() { return !!this.now?.holds }
  add(m) { if (this.now?.id && this.now.id === m.id || this.line.some(q => q.id && q.id === m.id)) return; this.line.push(m); this.go() }
  go() { if (!this.now && !document.hidden && !this.s.filming) this.next() }
  next() {
    let m; do m = this.line.shift() ?? null; while (m?.still && !m.still()); this.now = m; if (!m) return; const { s } = this
    const el = this.box = h('div.moment', { class: m.tone ?? '', role: 'status', onclick: () => this.skip() }, h('span.rays', h('i')), m.art ?? (m.sign && h('span.medal', icon(m.sign))), h('h2', m.title), m.text && h('p', m.text), m.more, (m.act || m.also) && h('div.acts', m.act && h('button.btn.big', { 'data-first': true, onclick: e => { e.stopPropagation(); this.skip(); m.act.go() } }, m.act.sign && icon(m.act.sign), m.act.name), m.also)); this.el.append(el); s.covers(); s.sound(m.sound ?? 'level')
    move(el, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { ms: 760 }); if (m.many !== 0) this.rain(m.many ?? 46); clearTimeout(this.timer); this.timer = setTimeout(() => this.skip(), m.ms ?? 4600)
  }
  check() { if (this.now?.still && !this.now.still()) this.skip() }
  // Its button never takes the keys: whoever walks and jumps would press it without knowing. The first Tab goes there.
  take() { const b = this.now && this.box.querySelector('button'); if (!b || b === document.activeElement) return false; b.focus({ preventScroll: true }); return true }
  skip() { if (!this.now) return false; clearTimeout(this.timer); const el = this.box, m = this.now; this.now = null; if (el.contains(document.activeElement)) this.s.home(); leave(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.06)' }], 220); m.done?.(); this.s.covers(); setTimeout(() => this.go(), 240); return true }
  // paper that comes down, each piece on its own way
  rain(n) {
    if (calm()) return; const w = innerWidth, H = innerHeight; for (let i = 0; i < n; i++) { const x = w / 2 + (Math.random() - 0.5) * Math.min(w, 900) * 0.35, side = (Math.random() - 0.5) * w * 0.9, up = -H * (0.18 + Math.random() * 0.3), turn = (Math.random() - 0.5) * 1400, e = h('i.snip', { style: { background: PAPER[i % PAPER.length], left: `${x}px`, top: `${H * 0.46}px`, width: `${6 + Math.random() * 8}px`, height: `${8 + Math.random() * 9}px` } }); this.s.fx.append(e)
      move(e, [{ transform: 'translate(0, 0) rotate(0) scale(.4)', opacity: 0 }, { transform: `translate(${side * 0.5}px, ${up}px) rotate(${turn * 0.4}deg) scaleX(-1)`, opacity: 1, offset: 0.24, easing: 'ease-in' }, { transform: `translate(${side * 0.85}px, ${H * 0.18}px) rotate(${turn * 0.75}deg) scaleX(1)`, opacity: 1, offset: 0.7 }, { transform: `translate(${side}px, ${H * 0.6}px) rotate(${turn}deg) scaleX(-1)`, opacity: 0 }], { ms: 2300 + Math.random() * 1500, wait: Math.random() * 160, ease: 'cubic-bezier(.12,.7,.4,1)' }).then(() => e.remove()) }
  }
}
