// SPDX-License-Identifier: Apache-2.0
// The two teams of this club. The club's settings give each of them a name and one colour; everything that shows a team is made
// from that one colour here: light, cushions, what the fans wear, scarves, paper, letters on the dark glass. What the shaders need
// are numbers that can change while the page runs. Team 0 attacks the goal at the top of the ring in the first round, team 1 the
// one at the bottom; the stands of team 0 are at w > 0, those of team 1 at w < 0.
import * as T from 'three/webgpu'
import { uniform } from '../engine/uniform.js'
const { abs, max, min } = Math, PLAIN = [{ id: 'home', name: 'Home', colour: '#ff8a3d' }, { id: 'away', name: 'Away', colour: '#3d6bff' }], clamp = (x, a = 0, b = 1) => min(b, max(a, x)), V = c => new T.Vector3(...c), P = new T.Color(), hsl = {}
// hue, saturation, brightness of a colour as people see it
const parts = hex => { P.set(hex).getHSL(hsl, T.SRGBColorSpace); return [hsl.h * 360, hsl.s, hsl.l] }
const paint = (h, s, l) => '#' + P.setHSL(((h % 360) + 360) % 360 / 360, clamp(s), clamp(l), T.SRGBColorSpace).getHexString(T.SRGBColorSpace)
export const linear = hex => { P.set(hex); return [P.r, P.g, P.b] }
const bright = hex => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }, apart = (a, b) => abs(((a - b + 540) % 360) - 180)
// as light: the strongest part of it is 1, and it is never thin
const glowing = (hex, k = 1) => { const c = linear(hex), m = max(...c, 1e-3); return c.map(x => (x / m * 0.96 + 0.04 * 0.5) * k) }
export const INK = 0.28 // so bright a word must be on the dark glass
function side(t, other) {
  let [h, s, l] = parts(/^#[0-9a-f]{6}$/i.test(t.colour ?? '') ? t.colour : other ? PLAIN[1].colour : PLAIN[0].colour); const grey = s < 0.16
  // two teams that look alike would play against themselves: the second one takes another tone
  if (other && !grey && !other.grey && apart(h, other.h) < 34) h = other.h + 150; if (other?.grey && grey) { h = 215; s = 0.75; l = 0.55 }
  const S = grey ? s : clamp(s, 0.62, 1), L = clamp(l, 0.46, 0.66), tone = (dh, ds, light) => paint(h + dh, grey ? s : clamp(S * ds, 0, 1), light), main = tone(0, 1, L); let ink = main, k = L; while (bright(ink) < INK && k < 0.95) ink = tone(0, 1, k += 0.02)
  return {
    id: t.id, name: String(t.name ?? '').trim() || PLAIN[other ? 1 : 0].name, h, grey, hex: main, ink, deep: tone(-6, 1, L * 0.55), pale: tone(4, 0.8, 0.9), dark: tone(-8, 0.9, 0.13), keeper: tone(h > 40 && h < 170 ? -48 : 32, 1, L),
    // the cushions from the first row to the last, and five things to wear
    rows: Array.from({ length: 8 }, (_, i) => tone(-24 + i * 6.8, 1, clamp(L + (i - 3) * 0.012, 0.4, 0.72))), wear: [tone(-15, 1, L * 0.97), tone(0, 1, L), tone(17, 1, min(0.62, L * 1.02)), tone(-9, 0.95, min(0.74, L * 1.2)), tone(12, 0.9, 0.82)],
    light: glowing(main), dye: glowing(main, 1.55), scarf: [linear(tone(-2, 1, L * 0.9)), linear(tone(6, 0.55, 0.93))], paper: [main, tone(12, 1, min(0.76, L + 0.16)), tone(8, 0.6, 0.94)].map(linear), mural: [tone(-22, 1, L * 0.92), tone(0, 1, L), tone(16, 1, min(0.72, L + 0.1)), tone(20, 0.9, 0.84)].map(linear)
  }
}
// for the shaders: the light of a team, two tones of its scarf, four of its wall
export const light = [V([1, 0.46, 0.08]), V([0.22, 0.34, 1])].map(v => uniform(v)), scarf = [0, 1].map(() => [0, 1].map(() => uniform(V([1, 1, 1])))), mural = [0, 1].map(() => [0, 1, 2, 3].map(() => uniform(V([1, 1, 1]))))
export class Teams {
  // called: while a match is on, the names of its two sides. In a practice "Bots" play in the colours of the other team
  constructor(club) { this.club = club; this.called = null; this.read() }
  // answers whether something is new
  read() {
    const l = this.club?.teams ?? [], key = JSON.stringify(l.slice(0, 2).map(t => [t.id, t.name, t.colour])); if (key === this.key) return false; this.key = key; const a = side(l[0] ?? PLAIN[0]), b = side(l[1] ?? PLAIN[1], a); this.all = [a, b]
    this.all.forEach((t, i) => { light[i].value.set(...t.light); t.scarf.forEach((c, k) => scarf[i][k].value.set(...c)); t.mural.forEach((c, k) => mural[i][k].value.set(...c)) }); const root = globalThis.document?.documentElement.style; root?.setProperty('--home', a.ink); root?.setProperty('--away', b.ink); return true
  }
  // 0 or 1: the team of a person of this club; null: none yet
  of(person) { const id = typeof person === 'string' ? this.club?.teamOf(person) : person?.team, i = this.all.findIndex(t => t.id === id); return id && i >= 0 ? i : null }
  get mine() { return this.of(this.club?.me) ?? 0 }
  name(i) { return this.called?.[i] || this.all[i].name }
}
