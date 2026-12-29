// SPDX-License-Identifier: Apache-2.0
// What the club moved together, as a crowd: the whale | the stands, and every light in it is somebody's, in the colour of their
// robot. They stand mixed, as people in a crowd do: nobody is first, nobody is last. It answers one question: whose are these?
//   const l = new Lights({ sport, by: [[id, n]…], share, colour: id => '#…', me })     l.become(other)     l.show(id | null)
import { calm, draw, h, move } from '../screens/dom.js'
import { WHALE, green, over, stands, water, waterIn } from './shapes.js'
// Places in the whale, from its belly up, as light rises; nothing lies on the eye. A little disorder, always the same
function inWhale() { const l = []; for (let y = 62, row = 0; y > 11; y -= 5.500, row++) for (let x = 7 + (row % 2) * 3.100; x < 114; x += 6.200) { const nx = Math.sin(x * 12.9 + y * 4.1) * 0.9, ny = Math.sin(x * 3.7 + y * 9.3) * 0.8, X = x + nx, Y = y + ny; if ((((X - 50) / 44) ** 2 + ((Y - 38) / 26.500) ** 2 < 1 || ((X - 103) / 9) ** 2 + ((Y - 38) / 13) ** 2 < 1) && Math.hypot(X - 37, Y - 34) > 5.500) l.push({ x: +X.toFixed(1), y: +Y.toFixed(1), k: -Y + nx * 3 }) } return l.sort((a, b) => a.k - b.k) }
export class Lights {
  constructor(how) {
    const { sport } = how, soccer = sport === 'soccer', id = 'lights', at = soccer ? stands(4, 36, 14, 9, 6.500).sort((a, b) => a.row - b.row || Math.sin(a.k * 97) - Math.sin(b.k * 97)) : inWhale(); this.dots = at.map(q => draw('circle', { cx: q.x, cy: q.y, r: soccer ? 2.100 : 1.900, class: 'dot' }))
    this.art = draw('svg', { viewBox: '0 0 134 70', class: `crowd ${soccer ? 'stands' : 'whale'}`, 'aria-hidden': 'true' }, ...(soccer ? [...green(28, 9.500), ...this.dots] : [waterIn(id), draw('path', { d: WHALE, class: 'skin' }), draw('g', { 'clip-path': `url(#${id})` }, this.level = water(id)), ...this.dots, ...over()])); this.el = h('div.lights-box', { own: this, key: 'art' }, this.art); this.on = 0; this.become(how)
  }
  become({ by, share, ready, colour, me }) {
    if (!by) return; Object.assign(this, { by, share, ready, colour, me }); const all = by.reduce((n, [, v]) => n + v, 0) || 1, folk = [...by].sort((a, b) => a[0] < b[0] ? -1 : 1); let to = 0; const ends = folk.map(([id, v]) => [id, to += v / all])
    // the golden step mixes them evenly, and when the tank grows hardly anybody changes their place
    const n = Math.round(Math.min(1, share) * this.dots.length); this.who = this.dots.map((d, i) => i < n ? (ends.find(([, end]) => (i * 0.61803398875) % 1 < end) ?? ends.at(-1))?.[0] ?? null : null)
    this.dots.forEach((d, i) => { const id = this.who[i]; d.setAttribute('class', `dot ${id ? 'on' : ''} ${id === me ? 'mine' : ''}`); if (id) d.style.fill = colour(id) ?? ''; else d.style.fill = '' }); this.art.classList.toggle('ready', !!ready); if (this.level) this.level.style.transform = `translateY(${(67 - Math.min(1, share) * 62).toFixed(1)}px)`
    const from = this.on; this.on = n; this.shows(); if (n > from) this.come(from)
  }
  // one light after the other
  come(from) { if (calm()) return; const n = this.on - from; for (let i = from; i < this.on; i++) move(this.dots[i], [{ transform: 'scale(.1)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 560, wait: 160 + (i - from) / n * 1100 }) }
  show(id) { this.one = id; this.shows() }
  shows() { const { one } = this; this.art.classList.toggle('one', !!one); this.dots.forEach((d, i) => d.classList.toggle('hit', !!one && this.who[i] === one)) }
}
