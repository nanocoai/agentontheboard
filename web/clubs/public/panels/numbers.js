// SPDX-License-Identifier: Apache-2.0
// Big numbers, drawn like a running track: the lane of the home team, a cream one, the lane of the away team. They roll when they
// change. And the ring of the day: twenty lamps by the sea, twenty seats of the ring, one for each minute that makes an active day.
//   track(47)  rollTrack(el, 48)     lamps({ sport, n, all })  .set(minutes)
import { calm, draw, h, move } from '../screens/dom.js'
const { PI, sin, cos, min, max, round } = Math
// the middle of each lane, on 40 x 60 points
const LINES = {
  0: 'M8 20a12 12 0 0 1 24 0v20a12 12 0 0 1-24 0Z', 1: 'M9 17.500 21.500 8v44', 2: 'M8 20a12 12 0 1 1 21.700 7L9 52h23', 3: 'M9 8h22L19.500 25.500A13 13.300 0 1 1 8 45', 4: 'M24 8 8 39h25M25 26v26', 5: 'M30.500 8H12.500L10.300 27.300A13 13 0 1 1 8 44.500',
  6: 'M26 8C15 15.500 8 27 8 39.500a12 12.500 0 1 0 24 0 12 12.500 0 0 0-23.400-3.700', 7: 'M8 8h24L17 52', 8: 'M20 28.500a10.300 10.300 0 1 0 0-20.500 10.300 10.300 0 0 0 0 20.500 12 11.750 0 1 0 0 23.500 12 11.750 0 0 0 0-23.500Z', 9: 'M14 52c11-7.500 18-19 18-31.500a12 12.500 0 1 0-24 0 12 12.500 0 0 0 23.400 3.700', '+': 'M20 18v24M8 30h24', ':': 'M20 20v.1M20 40v.1', '-': 'M9 30h22'
}
const LANES = [['l0', 17.500], ['l1', 15], ['l2', 10.800], ['l3', 9.700], ['l4', 5.300], ['l5', 4.100]]
const figure = c => draw('svg', { viewBox: '-1 -1 42 62', class: 'tr' }, ...LANES.map(([cls, w]) => draw('path', { d: LINES[c], class: cls, 'stroke-width': w })))
class Track {
  constructor(value) { this.el = h('span.track', { own: this }, this.said = h('span.vh'), this.box = h('span.tr-row', { 'aria-hidden': 'true' })); this.set(value, true) }
  become(o) { this.set(o.value) }
  // now: at once, without rolling (while somebody turns the dial it would never come to rest)
  set(value, now = false) {
    value = String(value); if (value === this.value) return; const up = +value >= +(this.value ?? 0); this.value = value; this.said.textContent = value; const had = [...this.box.children]; while (had.length > value.length) had.shift().remove()
    for (let i = 0; i < value.length; i++) { const c = value[value.length - 1 - i]; let cell = had[had.length - 1 - i]; if (!cell) this.box.prepend(cell = h('span.tr-cell')); if (cell._c === c) continue; cell._c = c; const old = cell.lastElementChild, el = figure(c); for (const o of [...cell.children]) if (o !== old) o.remove(); cell.append(el); if (now || !old || calm()) { old?.remove(); continue } const way = up ? 1 : -1; old.classList.add('old'); move(old, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-way * 90}%)`, opacity: 0 }], { ms: 260, ease: 'ease-in', keep: true }).then(() => old.remove()); move(el, [{ transform: `translateY(${way * 90}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 560, wait: 60 + i * 50 }) }
  }
}
export const track = value => new Track(value).el
export const rollTrack = (el, value, now) => el._own.set(value, now)

// ---- the ring of today. n: minutes that count today; goal: 20; cap: 90. Around the lamps a second lane shows the way from 20 to 90
const at = (r, a) => `${f(50 + sin(a) * r)} ${f(50 - cos(a) * r)}`, f = v => +v.toFixed(2)
class Lamps {
  constructor({ sport, n = 0, goal = 20, cap = 90 }) {
    Object.assign(this, { n: 0, goal, cap, sport }); const gap = 2 * PI / goal
    // by the sea a round lamp, in the ring a seat
    const seat = (a, w) => `M${at(35.500, a - w * 0.93)}L${at(44.500, a - w)}A44.500 44.500 0 0 1 ${at(44.500, a + w)}L${at(35.500, a + w * 0.93)}A35.500 35.500 0 0 0 ${at(35.500, a - w * 0.93)}Z`
    const one = (i, cls) => { const a = (i + 0.5) * gap; return sport === 'soccer' ? draw('path', { d: seat(a, gap * 0.37), class: cls }) : draw('circle', { cx: f(50 + sin(a) * 40), cy: f(50 - cos(a) * 40), r: 4.300, class: cls }) }
    this.all = Array.from({ length: goal }, (_, i) => draw('g', { class: 'lamp' }, one(i, 'halo'), one(i, 'glass'))); this.more = draw('circle', { cx: 50, cy: 50, r: 48.500, class: 'more', pathLength: 100, transform: 'rotate(-90 50 50)' })
    this.el = draw('svg', { viewBox: '0 0 100 100', class: `lamps ${sport}`, 'aria-hidden': 'true' }, draw('circle', { cx: 50, cy: 50, r: 48.500, class: 'way' }), this.more, ...this.all); this.el._own = this; this.set(n, true)
  }
  become(o) { this.set(o.n) }
  set(n, now = false) {
    n = max(0, round(n)); if (n === this.n && !now) return; const was = this.n; this.n = n; this.el.classList.toggle('full', n >= this.goal); this.el.classList.toggle('none', !n)
    // one lamp after the other, so that one sees each minute arrive
    this.all.forEach((g, i) => { const on = i < n; if (on !== g.classList.contains('on')) { g.classList.toggle('on', on); if (on && !now) move(g, [{ transform: 'scale(.4)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { ms: 520, wait: max(0, i - was) * 45 }) } })
    const k = max(0, min(1, (n - this.goal) / max(1, this.cap - this.goal))); this.more.setAttribute('stroke-dasharray', `${f(k * 100)} 200`); this.more.classList.toggle('on', k > 0)
  }
}
export const lamps = how => new Lamps(how).el
