// SPDX-License-Identifier: Apache-2.0
// The word of a hit, as in a comic: a jagged star with big letters. It jumps out over the place where it happened, stays for a moment
// and is gone. It is a small drawing over the picture, not a thing in it: its letters are sharp at every distance, and the
// graphics card learns nothing new when the first one comes. It says nothing to a screen reader; the answer over the head does.
//   boom.say('BONNNG!', at, ['#ffffff', '#7fb4ff'])       at: { x, y, z }, where it points; the colours of the star, inside and outside
//   boom.update(dt, camera)                                once in every frame: it stays at its place in the house
const LONG = 1.05, INK = '#2a1420', NS = 'http://www.w3.org/2000/svg', { cos, sin, PI, min, max, round, abs } = Math
const still = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Where a place is on the screen (0 to 1, from the top left), and whether it is in front of the eye. */
export function seen({ x, y, z }, { matrixWorldInverse: { elements: v }, projectionMatrix: { elements: p } }) { const by = (m, a, b, c, d) => [0, 1, 2, 3].map(i => m[i] * a + m[i + 4] * b + m[i + 8] * c + m[i + 12] * d), [a, b, , w] = by(p, ...by(v, x, y, z, 1)); return { x: (a / w + 1) / 2, y: (1 - b / w) / 2, front: w > 0 } }
/** The outline of a star with uneven points, round the middle of a box of w x h: [[x, y], …]. The same seed gives the same star. */
export function star(w, h, points = 17, seed = 1, deep = 0.72) { let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, l = []; for (let i = 0; i < points * 2; i++) { const a = (i + (rnd() - 0.5) * 0.5) / points * PI, r = i % 2 ? deep + rnd() * 0.06 : 0.86 + rnd() * 0.14; l.push([round((w / 2 + cos(a) * r * w / 2) * 10) / 10, round((h / 2 + sin(a) * r * h / 2) * 10) / 10]) } return l }
const make = (tag, more, ...inside) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(more)) e.setAttribute(k, v); e.append(...inside); return e }
export class Boom {
  constructor() { this.all = []; this.n = 0 }
  draw(word, [light, strong]) {
    const w = 420, h = 250, seed = 3 + this.n++ * 7, line = l => l.map(p => p.join()).join(' '), size = min(92, 560 / max(4, word.length)), tilt = this.n % 2 ? -7 : 6, letters = (fill, stroke, wide) => { const t = make('text', { x: w / 2, y: h / 2 + size * 0.35, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 900, fill, stroke, 'stroke-width': wide, 'stroke-linejoin': 'round', transform: `rotate(${tilt} ${w / 2} ${h / 2})` }); t.style.letterSpacing = '-0.01em'; t.textContent = word; return t }
    return make('svg', { viewBox: `-8 -8 ${w + 16} ${h + 16}`, width: '100%' }, make('polygon', { points: line(star(w, h, 17, seed)), fill: strong, stroke: INK, 'stroke-width': 9, 'stroke-linejoin': 'round' }), make('polygon', { points: line(star(w * 0.84, h * 0.8, 17, seed, 0.76).map(([x, y]) => [x + w * 0.08, y + h * 0.1])), fill: light }), letters(INK, INK, size * 0.24), letters('#ffffff', 'none', 0))
  }
  say(word, at, tint) {
    const e = document.createElement('div'), quiet = still(); e.setAttribute('aria-hidden', 'true'); Object.assign(e.style, { position: 'fixed', left: 0, top: 0, width: '420px', marginLeft: '-210px', marginTop: '-125px', pointerEvents: 'none', zIndex: 1, visibility: 'hidden' }); const svg = this.draw(word, tint); e.append(svg); document.body.append(e)
    const on = quiet ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }] : [{ transform: 'scale(.12) rotate(-24deg)', opacity: 1 }, { transform: 'scale(1.22) rotate(5deg)', offset: 0.13 }, { transform: 'scale(.94) rotate(-2deg)', offset: 0.22 }, { transform: 'scale(1.03) rotate(0deg)', offset: 0.3 }, { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0.76 }, { transform: 'scale(.5) rotate(9deg)', opacity: 0 }]
    svg.style.display = 'block'; svg.animate(on, { duration: LONG * 1000, fill: 'both', easing: 'ease-out' }); this.all.push({ e, at: { x: at.x, y: at.y, z: at.z }, t: 0 })
  }
  update(dt, camera) {
    if (!this.all.length) return; camera.updateMatrixWorld(); this.all = this.all.filter(b => {
      b.t += dt; if (b.t > LONG) { b.e.remove(); return false } const p = seen(b.at, camera), up = seen({ ...b.at, y: b.at.y + 1 }, camera)
      // about as wide as somebody is tall, but one can always read it, and it never fills the picture
      const metre = abs(up.y - p.y) * innerHeight, wide = max(120, min(innerWidth * 0.62, 430, metre * 1.9)); b.e.style.visibility = p.front ? 'visible' : 'hidden'; b.e.style.transform = `translate(${round(p.x * innerWidth)}px, ${round(p.y * innerHeight - wide * 0.2)}px) scale(${(wide / 420).toFixed(3)})`; return true
    })
  }
}
