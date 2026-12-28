// SPDX-License-Identifier: Apache-2.0
// The tank of the flight as a rocket of glass: the fuel stands in it, moves when some comes in, and glows when it is full.
//   const g = new Gauge(); g.set({ fuel: 320, goal: 480, ready: false, bands: [{ share, hue }] }); g.el
import { draw, h, move } from './dom.js'
export class Gauge {
  constructor(cls = '') {
    this.share = null
    this.el = h('span.rocket', { class: cls, own: this, 'aria-hidden': 'true' },
      draw('svg', { viewBox: '0 0 60 130', class: 'behind' }, draw('path', { class: 'fin', d: 'M14 72C6 78 2.500 87 2.500 99v6.500c0 2.200 2.400 3.300 4 1.900L14 101Z' }), draw('path', { class: 'fin', d: 'M46 72c8 6 11.500 15 11.500 27v6.500c0 2.200-2.400 3.300-4 1.900L46 101Z' }), draw('path', { class: 'bell', d: 'M20.500 104h19l4.200 10.300c.3.800-.2 1.700-1.100 1.700H17.400c-.9 0-1.400-.9-1.100-1.700L20.500 104Z' })),
      h('span.flame', h('i'), h('i')),
      h('span.tube', this.slosh = h('span.slosh', this.liquid = h('span.liquid', h('span.wave'), this.body = h('span.bands'))), h('i.bub'), h('i.bub'), h('i.bub'), h('i.bub')),
      draw('svg', { viewBox: '0 0 60 130', class: 'before' }, draw('path', { class: 'glassline', d: 'M14 36h32v60a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10Z' }), draw('path', { class: 'marks', d: 'M38.500 53h5M41 70.500h2.500M38.500 88h5' }), draw('path', { class: 'shine', d: 'M19.500 42v48' }), draw('path', { class: 'nose', d: 'M30 2c10.500 8 16.300 19 16.800 32.500H13.200C13.700 21 19.500 10 30 2Z' }), draw('path', { class: 'nose-light', d: 'M27 9.500C21.500 15 18.500 21.500 17.800 29' }), draw('path', { class: 'band', d: 'M12 34h36a2.200 2.200 0 0 1 0 4.400H12A2.200 2.200 0 0 1 12 34Z' }), draw('path', { class: 'fin', d: 'M27.800 88c0-1.300 1-2.200 2.200-2.200s2.200.9 2.200 2.200v21a2.200 2.200 0 0 1-4.400 0Z' })))
  }
  become(other) { this.set(other.now, true) }
  set({ fuel = 0, goal = 1, ready = false, bands = null } = {}) {
    this.now = { fuel, goal, ready, bands }; const share = ready ? 1 : Math.max(0, Math.min(1, fuel / (goal || 1))), more = this.share !== null && share > this.share; this.el.classList.toggle('ready', !!ready); this.liquid.style.transform = `translateY(${((1 - (share ? 0.03 + share * 0.95 : 0)) * 100).toFixed(2)}%)`
    // each layer is what one person put in; the layers fill what one sees, and the last one goes on below it
    if (bands) { const key = JSON.stringify([bands, share]); if (key !== this.layers) { this.layers = key; this.body.replaceChildren(...bands.map((b, i) => h('span', { style: { height: i === bands.length - 1 ? '100%' : `${(b.share * share / 1.2 * 100).toFixed(3)}%`, '--hue': b.hue } }))) } } if (more) this.shake(); this.share = share
  }
  shake() { move(this.slosh, [{ transform: 'none' }, { transform: 'rotate(-7deg) translateY(-3%)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'none' }], { ms: 1100, ease: 'ease-out' }) }
}
export const gauge = (now, cls) => { const g = new Gauge(cls); g.set(now); return g.el }
