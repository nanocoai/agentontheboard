// SPDX-License-Identifier: Apache-2.0
// Two things that one turns. The dial of "I moved": a ball rolls round a running track, the track fills behind it, one turn is an
// hour. And the reel: a row of signs that one pushes along, and the one in the middle is chosen. Both are made once and look after
// themselves (card.js, live()): a new drawing of the panel never stops a finger that is still turning.
//   new Dial({ sport, value: 45, turned(n) })      .set(60)   .lamp(29): a lamp stands at these minutes, there today's ring closes
//   new Reel({ label, items: [{ id, name, art }], value, turned(id) })      the likeliest first: it stands in the middle, the others beside it
import { calm, draw, glide, h, listen, soft } from '../screens/dom.js'
import { ball } from './shapes.js'
import { rollTrack, track } from './numbers.js'
const { PI, sin, cos, atan2, abs, min, max, round, floor, hypot } = Math, f = v => +v.toFixed(2), TOP = 300, R = 113, C = 150
export class Dial {
  constructor({ sport, value = 45, turned }) {
    this.turned = turned; this.value = 0; this.raw = 0; const ring = (r, cls, w) => draw('circle', { cx: C, cy: C, r, class: cls, 'stroke-width': w, pathLength: 60, transform: `rotate(-90 ${C} ${C})` })
    this.lanes = [[124, 'a'], [R, 'b'], [102, 'c']].map(([r, c]) => ring(r, `lane ${c}`, 9.500)); this.again = ring(136.500, 'again', 3.600)
    this.bulb = draw('g', { class: 'bulb' }, draw('circle', { r: 9, class: 'halo' }), draw('circle', { r: 4.600, class: 'glass' })); this.ball = draw('g', { class: 'ball' }, draw('ellipse', { cx: 2, cy: 7, rx: 25, ry: 24, class: 'under' }), this.spin = ball(sport, 25), draw('circle', { r: 25, fill: 'url(#ball-light)' }))
    const ticks = Array.from({ length: 12 }, (_, i) => { const a = i / 6 * PI, r = i % 3 ? 87 : 84; return `M${f(C + sin(a) * 91)} ${f(C - cos(a) * 91)}L${f(C + sin(a) * r)} ${f(C - cos(a) * r)}` }).join('')
    this.el = h('div.dial.lit', { own: this, key: 'dial', role: 'slider', tabindex: '0', 'data-first': true, 'aria-label': 'Minutes', 'aria-valuemin': 1, 'aria-valuemax': TOP },
      draw('svg', { viewBox: '0 0 300 300', 'aria-hidden': 'true' }, draw('defs', {}, draw('radialGradient', { id: 'ball-light', cx: 0.34, cy: 0.26, r: 0.8 }, draw('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.75 }), draw('stop', { offset: 0.32, 'stop-color': '#fff', 'stop-opacity': 0 }), draw('stop', { offset: 0.6, 'stop-color': '#04202a', 'stop-opacity': 0 }), draw('stop', { offset: 1, 'stop-color': '#04202a', 'stop-opacity': 0.55 }))), draw('circle', { cx: C, cy: C, r: 132, class: 'bed' }), ...[[124, 'a'], [R, 'b'], [102, 'c']].map(([r, c]) => ring(r, `way ${c}`, 9.500)), draw('path', { d: ticks, class: 'ticks' }), ...this.lanes, this.again, this.bulb, this.ball),
      h('div.dial-say', this.big = track(0), h('span.dial-unit', 'minutes'), this.laps = h('span.laps', { 'aria-hidden': 'true' })))
    listen(this.el, 'pointerdown', e => this.grab(e)); listen(this.el, 'pointermove', e => this.pull(e)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(this.el, t, () => this.let())
    listen(this.el, 'keydown', e => { const by = { PageUp: 15, PageDown: -15, '+': 1, '-': -1 }[e.key], to = e.key === 'Home' ? 5 : e.key === 'End' ? 90 : null; if (by || to) { e.preventDefault(); this.set(to ?? this.value + by) } }); this.put(1); this.set(value, calm() ? 0 : 1100)
  }
  // left and right on the keys and on the controller: five minutes
  turn([dx]) { if (!dx) return false; this.set(floor((this.value + (dx > 0 ? 5 : 4.990)) / 5) * 5 + (dx > 0 ? 0 : -5)); return true }
  lamp(at) { this.at = at; const a = (at ?? 0) / 30 * PI; this.bulb.style.transform = `translate(${f(C + sin(a) * 136.500)}px, ${f(C - cos(a) * 136.500)}px)`; this.el.classList.toggle('lamp', !!at && at < 61); this.put(this.raw) }
  // to a number, and the ball rolls there
  set(n, ms = 420) { n = max(1, min(TOP, round(n))); this.stop?.(); this.to = null; const from = this.raw; if (!ms || abs(n - from) < 0.01) return this.put(n); this.to = n; this.stop = glide(ms, k => { if (k === 1) this.to = null; this.put(from + (n - from) * soft(k), k === 1) }) }
  // somebody is quicker than the ball: it is where it was going to
  rest() { if (this.to === null) return; this.stop?.(); const n = this.to; this.to = null; this.put(n) }
  put(v, still = true) {
    this.raw = v; const a = v / 30 * PI, lap = floor(v / 60 - 1e-6), rest = v - lap * 60, shown = v < 1 ? 1 : this.held && abs(v - round(v / 5) * 5) < 0.9 ? max(5, round(v / 5) * 5) : round(v)
    this.lanes.forEach(l => l.setAttribute('stroke-dasharray', `${f(lap > 0 ? 60 : rest)} 200`)); this.again.setAttribute('stroke-dasharray', lap > 0 ? `${f(rest)} 200` : '0 200'); this.el.classList.toggle('over', lap > 0)
    this.ball.style.transform = `translate(${f(C + sin(a) * R)}px, ${f(C - cos(a) * R)}px)`; this.spin.style.transform = `rotate(${f(a * R / 25)}rad)`; this.el.classList.toggle('past', !!this.at && v >= this.at - 0.01); if (shown === this.value) return
    const was = this.value; this.value = shown; rollTrack(this.big, shown, !still || abs(shown - was) < 30); this.big.classList.toggle('long', shown > 99); this.el.setAttribute('aria-valuenow', shown); this.el.setAttribute('aria-valuetext', `${shown} minutes`); const n = lap > 1 ? lap : 0; if (this.laps.childElementCount !== n) this.laps.replaceChildren(...Array.from({ length: n }, () => h('i'))); this.turned?.(shown, was)
  }
  // ---- a finger. It takes the ball where it is, or calls it to where it touched
  angle(e) { const r = this.el.getBoundingClientRect(), x = e.clientX - r.x - r.width / 2, y = e.clientY - r.y - r.height / 2; return { m: ((atan2(x, -y) / PI * 30) + 60) % 60, far: hypot(x, y) / r.width * 300 } }
  grab(e) {
    if (e.button) return; const { m, far } = this.angle(e); if (far < 70 || far > 168) return; e.preventDefault(); this.el.focus({ preventScroll: true }); this.el.setPointerCapture?.(e.pointerId); this.stop?.(); this.to = null; this.held = true; this.free = true; this.last = m; this.el.classList.add('held')
    let d = m - this.raw % 60; d -= round(d / 60) * 60; if (abs(d) < 5) return; const lap = this.raw > 60.500 ? floor(this.raw / 60 - 1e-6) : 0, to = max(1, lap * 60 + (m < 0.7 ? 60 : m)), from = this.raw; this.free = false; this.stop = glide(260, k => { this.put(from + (to - from) * soft(k), false); if (k === 1) { this.free = true; if (!this.held) this.set(this.raw, 120) } })
  }
  pull(e) { if (!this.held) return; const { m } = this.angle(e); let d = m - this.last; d -= round(d / 60) * 60; this.last = m; if (this.free) this.put(max(1, min(TOP, this.raw + d)), false) }
  let() { if (!this.held) return; this.held = false; this.el.classList.remove('held'); if (this.free) this.set(this.value, 160) }
}

export class Reel {
  constructor({ label, items, value, turned }) {
    items = items.reduce((l, o, i) => { if (i % 2) l.push(o); else l.unshift(o); return l }, []); Object.assign(this, { items, turned, value: null, first: value, to: null }); this.buttons = items.map(i => h('button.reel-one', { role: 'radio', 'data-id': i.id, 'aria-label': i.name, title: i.name, tabindex: '-1', 'aria-checked': 'false', onclick: () => this.set(i.id) }, i.art))
    this.el = h('div.reel', { own: this, key: `reel ${label}` }, this.row = h('div.reel-row.scroll', { role: 'radiogroup', 'aria-label': label }, this.buttons), this.say = h('b.reel-say', { 'aria-hidden': 'true' }))
    listen(this.row, 'scroll', () => { if (!this.id) this.id = requestAnimationFrame(() => { this.id = 0; this.seen() }) }); for (const t of ['pointerdown', 'wheel']) listen(this.row, t, () => { this.to = null })
  }
  // the row stands where the chosen one is in the middle. Before it is in the page it has no width: the first look sets it right
  ready() { if (this.value !== null || !this.row.clientWidth) return; this.set(this.first ?? this.items[0].id, true) }
  turn([dx]) { if (!dx) return false; const i = this.items.findIndex(o => o.id === this.value) + dx; if (!this.items[i]) return false; this.set(this.items[i].id); if (this.el.contains(document.activeElement)) this.buttons[i].focus({ preventScroll: true }); return true }
  set(id, now = false) { const i = max(0, this.items.findIndex(o => o.id === id)), b = this.buttons[i]; this.to = i; this.row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - this.row.clientWidth / 2, behavior: now || calm() ? 'instant' : 'smooth' }); this.choose(i); this.seen() }
  seen() {
    const mid = this.row.scrollLeft + this.row.clientWidth / 2; let best = 0, least = 1e9; this.buttons.forEach((b, i) => { const d = b.offsetLeft + b.offsetWidth / 2 - mid, k = min(1, abs(d) / (b.offsetWidth * 2.600)); b.style.transform = `translateY(${f(k * k * 7)}px) scale(${f(1 - 0.36 * k)})`; b.style.opacity = f(1 - 0.72 * k * k); if (abs(d) < least) { least = abs(d); best = i } })
    if (this.to !== null) { if (best === this.to && least < 2) this.to = null; return } this.choose(best)
  }
  choose(i) { const o = this.items[i]; if (o.id === this.value) return; const was = this.value; this.value = o.id; this.buttons.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1 }); this.say.textContent = o.name; if (was !== null) this.turned?.(o.id) }
}
