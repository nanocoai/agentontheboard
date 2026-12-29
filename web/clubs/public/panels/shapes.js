// SPDX-License-Identifier: Apache-2.0
// Shapes that are worked out: the three lines of the track along any curve, the bar at the bottom that swells round the ring of
// the day, the club's tank (a whale that fills with light, a ring whose seats fill), a ring that fills.
import { draw } from '../screens/dom.js'
const { PI, sin, cos, min, max, hypot, sqrt } = Math, f = v => +v.toFixed(2)
// Three lines beside each other along a curve: at(t) → [x, y] for t from 0 to 1. gap: how far they are apart
export function ribbon(at, { n = 60, gap = 6 } = {}) {
  const l = [[], [], []]; for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = at(t), [x0, y0] = at(max(0, t - 0.002)), [x1, y1] = at(min(1, t + 0.002)), d = hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d; l.forEach((a, k) => a.push(`${f(x + nx * (k - 1) * gap)} ${f(y + ny * (k - 1) * gap)}`)) }
  return l.map(a => `M${a.join('L')}`)
}
export const lines = (at, { w, h, n, gap, cls = '' }) => draw('svg', { class: `lines ${cls}`, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, ...ribbon(at, { n, gap }).map((d, i) => draw('path', { d, class: 'abc'[i], pathLength: 100 })))
// Over the head of a panel: in from the left, once round the sign, and off to the right: as a swell by the sea, as an orbit in space
export function headLines(sport, w, { x = 52, y = 46, r = 37 } = {}) {
  const base = y + r, way = x, loop = 2 * PI * r, rest = w - x + 24, all = way + loop + rest
  return lines(t => { const s = t * all; if (s < way) return [s, base]; if (s < way + loop) { const a = (s - way) / r; return [x + sin(a) * r, y + cos(a) * r] } const q = s - way - loop, k = q / rest; return sport === 'soccer' ? [x + q, base - k * k * 26] : [x + q, base + sin(k * PI * 2.6) * 5 * min(1, k * 3)] }, { w, h: 96, n: 110, gap: 5, cls: 'head-lines' })
}

// ---- the bar at the bottom. w, h: how big it is; r: the ring it swells round; y: the middle of the ring under the upper edge
export function bar(w, h, { r = 78, y = 16, round = 30, flat = false } = {}) {
  const cx = w / 2, a = 0.66, px = cos(a) * r, py = y - sin(a) * r, out = sqrt(max(0, r * r - y * y)) + 30, low = flat ? 0 : round, tx = sin(a), ty = -cos(a), k = 24
  const arc = `A${round} ${round} 0 0 1 ${round} 0H${f(cx - out)}C${f(cx - out + k)} 0 ${f(cx - px - tx * k)} ${f(py - ty * k)} ${f(cx - px)} ${f(py)}A${r} ${r} 0 0 1 ${f(cx + px)} ${f(py)}C${f(cx + px + tx * k)} ${f(py - ty * k)} ${f(cx + out - k)} 0 ${f(cx + out)} 0H${w - round}A${round} ${round} 0 0 1 ${w} ${round}`, top = `M0 ${round}${arc}`
  return { top: `M0 ${h}V${round}${arc}V${h}`, whole: `${top}V${h - low}${low ? `A${low} ${low} 0 0 1 ${w - low} ${h}H${low}A${low} ${low} 0 0 1 0 ${h - low}` : `H0`}Z` }
}

// ---- a ring that fills. share: 0 to 1
class Gauge {
  constructor(share, r = 44) { this.at = draw('circle', { cx: 50, cy: 50, r, class: 'at', pathLength: 100, 'stroke-dasharray': '100 200' }); this.el = draw('svg', { viewBox: '0 0 100 100', class: 'gauge', 'aria-hidden': 'true' }, draw('circle', { cx: 50, cy: 50, r, class: 'way' }), this.at); this.el._own = this; this.set(share) }
  become(o) { this.set(o.share) }
  set(share) { this.share = max(0, min(1, share || 0)); this.at.setAttribute('stroke-dashoffset', f(100 - this.share * 100)); this.at.style.strokeDashoffset = f(100 - this.share * 100); this.at.style.opacity = this.share > 0.004 ? 1 : 0 }
}
export const gauge = (share, r) => new Gauge(share, r).el

// ---- the tank of the club. Two pictures of it: a small one that fills (here), and a big one where every light is somebody's (lights.js)
export const WHALE = 'M4 39C3 21 22 9 49 9c24 0 42 11 53 25 4-4 5-9 4-15-7-1-12-6-13-13 7-2 14 1 18 7 4-6 11-9 19-7-1 8-6 13-13 14 1 13-5 24-16 32-13 9-31 14-51 14C22 66 5 56 4 39Z'
// what lies over the light in the whale: its belly, its outline, the fin, the eye
export const over = () => [draw('path', { d: 'M4 40c10 5 22 6 33 1M7 50c12 6 26 7 38 4M15 58c10 4 20 5 30 3', class: 'belly' }), draw('path', { d: WHALE, class: 'line' }), draw('path', { d: 'M47 49c1 8 7 14 17 16 1-8-4-15-12-19Z', class: 'fin' }), draw('circle', { cx: 37, cy: 34, r: 2.300, class: 'eye' })]
export const water = id => draw('g', { class: 'level' }, draw('path', { d: WAVE, class: 'swell' }), draw('path', { d: WAVE, class: 'light', fill: `url(#${id}l)` })), waterIn = id => draw('defs', {}, draw('clipPath', { id }, draw('path', { d: WHALE })), draw('linearGradient', { id: `${id}l`, x1: 0, y1: 0, x2: 0, y2: 1 }, draw('stop', { offset: 0, class: 'l0' }), draw('stop', { offset: 1, class: 'l1' })))
const WAVE = 'M0 0q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0V80H0Z'
// the stands from above, row by row: the home team's people on the left, the others on the right. k: how far round
export function stands(rows = 3, rx = 38, ry = 16, dx = 10, dy = 7.500) { const l = []; for (let row = 0; row < rows; row++) { const n = 26 + row * 6; for (let i = 0; i < n; i++) { const a = PI / 2 + PI + (i + 0.5) / n * 2 * PI; l.push({ row, k: (i + 0.5) / n, x: f(67 + cos(a) * (rx + row * dx)), y: f(35 + sin(a) * (ry + row * dy)) }) } } return l }
export const green = (rx = 30, ry = 11) => [draw('ellipse', { cx: 67, cy: 35, rx, ry, class: 'pitch' }), draw('path', { d: `M67 ${35 - ry}v${2 * ry}`, class: 'half' }), draw('ellipse', { cx: 67, cy: 35, rx: 7, ry: 3, class: 'half' })]
class Tank {
  constructor({ sport, share = 0, ready = false }) { this.sport = sport; this.id = `tank${++Tank.n}`; this.el = sport === 'soccer' ? this.ring() : this.whale(); this.el._own = this; this.set(share, ready) }
  become(o) { this.set(o.share, o.ready) }
  whale() {
    // light rises in the whale like water; stars wake in its skin
    const stars = [[24, 30], [36, 22], [47, 30], [58, 20], [66, 31], [78, 26], [88, 36], [30, 41], [52, 42], [72, 43], [42, 50], [60, 53]]
    return draw('svg', { viewBox: '0 0 134 70', class: 'tank-art whale', 'aria-hidden': 'true' }, waterIn(this.id), draw('path', { d: WHALE, class: 'skin' }), draw('g', { 'clip-path': `url(#${this.id})` }, this.level = water(this.id), ...(this.stars = stars.map(([x, y], i) => draw('circle', { cx: x, cy: y, r: i % 3 ? 0.9 : 1.4, class: 'star' })))), ...over())
  }
  ring() {
    const seats = this.seats = stands().map(q => ({ k: q.k, el: draw('circle', { cx: q.x, cy: q.y, r: 2.500, class: `seat ${q.x < 67 ? 'h' : 'a'}` }) })); seats.sort((a, b) => Math.abs(a.k - 0.5) - Math.abs(b.k - 0.5))
    return draw('svg', { viewBox: '0 0 134 70', class: 'tank-art stands', 'aria-hidden': 'true' }, ...green(), ...seats.map(s => s.el))
  }
  set(share, ready) {
    share = max(0, min(1, share || 0)); this.share = share; this.ready = ready; this.el.classList.toggle('ready', !!ready); if (this.seats) this.seats.forEach((s, i) => s.el.classList.toggle('on', i < share * this.seats.length))
    else { this.level.style.transform = `translateY(${f(67 - share * 62)}px)`; this.stars.forEach((s, i) => s.classList.toggle('on', i < share * this.stars.length)) }
  }
}
Tank.n = 0
export const tank = how => new Tank(how).el

// ---- the ball of the club: a yellow one with its white seam, or a white one with its dark patches
let balls = 0
export function ball(sport, r = 24) {
  const id = `ball${++balls}`, soccer = sport === 'soccer', at = (a, k) => `${f(sin(a) * r * k)} ${f(-cos(a) * r * k)}`, five = (x, y, s, turn) => `M${[0, 1, 2, 3, 4].map(i => { const t = turn + i * 0.4 * PI; return `${f(x + sin(t) * s)} ${f(y - cos(t) * s)}` }).join('L')}Z`
  const marks = soccer ? [draw('path', { d: [five(0, 0, r * 0.36, 0), ...[0, 1, 2, 3, 4].map(i => { const a = i * 0.4 * PI + 0.2 * PI; return five(sin(a) * r * 0.96, -cos(a) * r * 0.96, r * 0.4, a + PI) })].join(''), class: 'patch' }), draw('path', { d: [0, 1, 2, 3, 4].map(i => { const a = i * 0.4 * PI; return `M${at(a, 0.36)}L${at(a, 0.7)}L${at(a + 0.2 * PI, 0.72)}M${at(a, 0.7)}L${at(a - 0.2 * PI, 0.72)}` }).join(''), class: 'seam' })]
    : [draw('path', { d: `M${at(-0.34 * PI, 1)}C${f(-r * 0.2)} ${f(-r * 0.5)} ${f(-r * 0.2)} ${f(r * 0.55)} ${at(-0.72 * PI, 1)}M${at(0.28 * PI, 1)}C${f(r * 0.18)} ${f(-r * 0.4)} ${f(r * 0.22)} ${f(r * 0.6)} ${at(0.66 * PI, 1)}`, class: 'seam' })]
  return draw('g', { class: `the-ball ${sport}` }, draw('defs', {}, draw('clipPath', { id }, draw('circle', { r }))), draw('circle', { r, class: 'skin' }), draw('g', { 'clip-path': `url(#${id})` }, ...marks))
}
