// SPDX-License-Identifier: Apache-2.0
// Coins and numbers as things: a coin, a number whose figures roll like in an old counter, coins that fly from one place to
// another, the ring of a level, the hourglass of somebody who waits.
import { calm, draw, fill, glide, h, move, soft } from './dom.js'
import { num } from './words.js'
export const coin = (cls = '') => h('i.coin', { class: cls, 'aria-hidden': 'true' })
// a price: the coin and its number
export const price = (n, cls = '') => h('span.price', { class: cls }, coin(), h('span', num(n)), h('span.vh', n === 1 ? ' coin' : ' coins'))

// ---- a number that rolls to its next value
class Roll {
  constructor(value) { this.el = h('span.roll', { own: this }, this.said = h('span.vh'), this.box = h('span.figures', { 'aria-hidden': 'true' })); this.value = NaN; this.set(value, true) }
  become(other) { this.set(other.value) }
  set(value, now = false) {
    if (value === this.value) return; this.value = value; const text = num(value), had = [...this.box.children]; this.said.textContent = text; while (had.length > text.length) had.shift().remove()
    // from the right: the ones stay the ones when a new figure comes in front
    const cells = []; for (let i = 0; i < text.length; i++) { const c = text[text.length - 1 - i], old = had[had.length - 1 - i], figure = /\d/.test(c); let el = old && old._figure === figure ? old : null; if (!el) { el = figure ? h('span.fig', h('span.strip', Array.from('0123456789', d => h('span', d)))) : h('span.sep', c); el._figure = figure; old ? old.replaceWith(el) : this.box.prepend(el) } if (figure) cells.push([el.firstChild, +c]); else el.textContent = c }
    for (const [strip, d] of cells) { strip.classList.toggle('still', now || calm()); strip.style.transform = `translateY(${-d * 10}%)` }
  }
}
export const roll = value => new Roll(value).el
export const rollTo = (el, value) => el._own.set(value)

// ---- a ring that fills: two halves that turn behind a mask, so nothing is painted anew while it moves
class Ring {
  constructor(share, inside) { this.share = 0; this.el = h('span.ring', { own: this }, h('span.half.r', this.r = h('i')), h('span.half.l', this.l = h('i')), h('span.in', inside)); this.inside = inside; this.set(share, true) }
  become(other) { this.set(other.share); if (other.inside) fill(this.el.lastChild, other.inside) }
  put(k) { this.r.style.transform = `rotate(${Math.min(0.5, k) * 360}deg)`; this.l.style.transform = `rotate(${Math.max(0, k - 0.5) * 360}deg)` }
  set(share, now = false) { share = Math.max(0, Math.min(1, share || 0)); const from = this.share; if (share === from && !now) return; this.share = share; this.stop?.(); if (now) return this.put(share); this.stop = glide(900, k => this.put(from + (share - from) * soft(k))) }
}
export const ring = (share, ...inside) => new Ring(share, inside).el

// ---- coins (or drops of fuel) that fly. from, to: elements, boxes or points; each one that lands calls land(i)
const middle = q => { if (!q) return null; if (q.getBoundingClientRect) q = q.getBoundingClientRect(); return q.width !== undefined ? { x: q.x + q.width / 2, y: q.y + q.height / 2 } : q }
export function fly(layer, from, to, many, { kind = 'coin', land, start, size = 26 } = {}) {
  const a = middle(from), b = middle(to); if (!a || !b || !layer) { for (let i = 0; i < many; i++) land?.(i, many); return Promise.resolve() }
  if (calm()) { land?.(many - 1, many); return Promise.resolve() }
  const n = Math.max(1, Math.min(many, 14)), far = Math.hypot(b.x - a.x, b.y - a.y), all = []
  for (let i = 0; i < n; i++) {
    // up and apart like a little fountain, then all of them home on a curve
    const turn = (i / n + Math.random() * 0.12) * Math.PI * 2, out = 26 + Math.random() * 34, x1 = a.x + Math.cos(turn) * out, y1 = a.y + Math.sin(turn) * out * 0.7 - 26, bend = (Math.random() - 0.5) * far * 0.3 + (b.x > a.x ? -1 : 1) * far * 0.12, nx = -(b.y - y1) / (far || 1), ny = (b.x - x1) / (far || 1), cx = (x1 + b.x) / 2 + nx * bend, cy = (y1 + b.y) / 2 + ny * bend - far * 0.08, frames = []
    for (let k = 0; k <= 5; k++) { const t = k / 5, e = 1 - (1 - t) ** 2.2; frames.push({ offset: t * 0.3, transform: `translate(${a.x + (x1 - a.x) * e}px, ${a.y + (y1 - a.y) * e}px) scale(${0.4 + 0.7 * e})`, opacity: Math.min(1, t * 3) }) }
    for (let k = 1; k <= 12; k++) { const t = k / 12, e = t * t * (3 - 2 * t) * 0.4 + t * t * 0.6, u = 1 - e; frames.push({ offset: 0.3 + t * 0.7, transform: `translate(${u * u * x1 + 2 * u * e * cx + e * e * b.x}px, ${u * u * y1 + 2 * u * e * cy + e * e * b.y}px) scale(${1.1 - 0.35 * e})`, opacity: 1 }) }
    const el = h('span.fly', { class: kind, style: { '--size': `${size}px` } }, h('i', { class: kind, style: { 'animation-delay': `${-Math.random()}s` } })); layer.append(el); const wait = i * 46; if (!i) start?.()
    all.push(move(el, frames, { ms: 760 + Math.random() * 130 + Math.min(260, far * 0.16), wait, ease: 'linear' }).then(() => { el.remove(); land?.(i, n) }))
  }
  return Promise.all(all)
}
export const bump = (el, how = 1) => move(el, [{ transform: 'scale(1)' }, { transform: `scale(${1 + 0.16 * how})`, offset: 0.25 }, { transform: 'scale(1)' }], { ms: 420, ease: 'ease-out' })
// little stars that jump out of something
export function burst(layer, from, n = 14, reach = 90) {
  const a = middle(from); if (!a || !layer || calm()) return; for (let i = 0; i < n; i++) { const t = (i + Math.random() * 0.6) / n * Math.PI * 2, r = reach * (0.6 + Math.random() * 0.7), x = a.x + Math.cos(t) * r, y = a.y + Math.sin(t) * r, el = h('i.spark', { style: { '--c': ['#ffd35c', '#fff6ec', '#ff9d6b', '#8df3c6'][i % 4] } }); layer.append(el); move(el, [{ transform: `translate(${a.x}px, ${a.y}px) scale(.2)`, opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(1) rotate(80deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${x}px, ${y + 26}px) scale(0) rotate(160deg)`, opacity: 0 }], { ms: 620 + Math.random() * 320, ease: 'cubic-bezier(.15,.8,.4,1)' }).then(() => el.remove()) }
}
// a line that rises and fades: +5. From something at the upper edge it sinks, so that one can read it
export function rise(layer, from, what, cls = '', aside = 0) {
  const a = middle(from); if (!a || !layer) return; a.x += aside; const down = a.y < 96, y = k => `${a.y + (down ? 34 + k * 0.6 : -k)}px`, el = h('span.rise', { class: cls }, what), at = (k, size) => `translate(${a.x}px, ${y(k)}) translate(-50%, -50%) scale(${size})`; layer.append(el)
  return move(el, [{ transform: at(0, 0.6), opacity: 0 }, { transform: at(26, 1.15), opacity: 1, offset: 0.22 }, { transform: at(40, 1), opacity: 1, offset: 0.7 }, { transform: at(62, 0.95), opacity: 0 }], { ms: 1500, ease: 'ease-out' }).then(() => el.remove())
}

// ---- the hourglass: share 0 to 1 of the free time is gone; hot 0 to 1: what it costs already
export function hourglass({ share = 0, hot = 0 } = {}, cls = '') {
  const gone = Math.max(0, Math.min(1, share)), half = y => 0.9 + 6.300 * Math.max(0, 1 - y) ** 0.75, side = (from, to, sign, base) => { const l = [], r = []; for (let i = 0; i <= 8; i++) { const v = from + (to - from) * i / 8, y = base + sign * v * 10.500; l.push(`${(12 - half(v) + 0.9).toFixed(2)} ${y.toFixed(2)}`); r.unshift(`${(12 + half(v) - 0.9).toFixed(2)} ${y.toFixed(2)}`) } return `M${l.join('L')}L${r.join('L')}Z` }
  // above, the sand sinks from the brim to the neck; below, it grows from the floor
  const above = gone < 0.985 ? side(0.12 + gone * 0.86, 1, 1, 4) : '', below = gone > 0.015 ? side(0.06, 0.06 + 0.86 * Math.min(1, gone) * 0.92, -1, 26) : ''
  return draw('svg', { viewBox: '0 0 24 30', class: `glass-hour ${cls} ${hot > 0 ? 'hot' : gone > 0.7 ? 'soon' : ''}`, 'aria-hidden': 'true' }, draw('path', { class: 'pane', d: 'M4.200 3.500h15.600c0 6.500-5.800 8.200-5.800 11.500s5.800 5 5.800 11.500H4.200c0-6.500 5.800-8.200 5.800-11.500S4.200 10 4.200 3.500Z' }), above && draw('path', { class: 'sand', d: above }), below && draw('path', { class: 'sand', d: below }), gone > 0.015 && gone < 0.985 && draw('path', { class: 'fall', d: 'M12 14v10.500' }), draw('path', { class: 'rim', d: 'M3.500 2.500h17M3.500 27.500h17' }))
}
