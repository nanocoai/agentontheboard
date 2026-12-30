// SPDX-License-Identifier: Apache-2.0
// Nobody walks through anybody. Whoever is on their way goes round those who stand or walk there, as people do: a little to the side, to the right when two
// come towards each other, and slower when there is no room. (The way itself, around the tables, is ways.js.) No three.js in here, and no page.
//   a.step(dt, at, turn, rest, others, may)    at: { x, z } where the way says one is; turn: where one walks to; rest: metres to the end of the way (a chair, a place in a
//   line: there one stands exactly); others: [{ x, z }]; may(x, z): can one stand there → a.x, a.z: so far beside the way one is; a.slow: 1 as fast as ever, 0 one waits
const { abs, cos, exp, max, min, sin } = Math, clamp = (x, a, b) => max(a, min(b, x))
export const APART = 0.68 // so far apart are the middles of two robots that pass each other
const MOST = 0.8, PATIENCE = 1.5 // so far one goes to the side; so many seconds one waits when there is no room, and then one squeezes through
export class Aside {
  constructor() { Object.assign(this, { x: 0, z: 0, s: 0, slow: 1, waits: 0, thin: 0, who: null, way: 0 }) }
  step(dt, at, turn, rest, others, may) {
    const dx = sin(turn), dz = cos(turn), rx = -dz, rz = dx, see = o => { const X = o.x - at.x, Z = o.z - at.z; return [X * dx + Z * dz, X * rx + Z * rz] } // how far before me, how far to my right
    let next = null, far = 9; this.thin = max(0, this.thin - dt); if (!this.thin) for (const o of others) { const [a, r] = see(o); if (a > -0.5 && a < 1.9 && abs(r) < APART + 0.12 && a < far) { far = a; next = o } }
    let want = 0, block = 9
    if (next) {
      const [a, r] = see(next), sides = [r + APART, r - APART], ok = v => abs(v) <= MOST && may(at.x + rx * v, at.z + rz * v) && !others.some(o => { if (o === next) return false; const [b, q] = see(o); return b > -0.3 && b < 1 && abs(q - v) < 0.45 })
      if (this.who !== next || !ok(sides[this.way])) { this.who = next; const first = r < 0.12 ? 0 : 1; this.way = ok(sides[first]) ? first : ok(sides[1 - first]) ? 1 - first : -1 } if (this.way >= 0) want = sides[this.way] * clamp((1.9 - a) / 0.75, 0, 1) * clamp(1 + a / 0.5, 0, 1)
    } else this.who = null
    want *= clamp(rest / 0.8, 0, 1); this.s += clamp((want - this.s) * (1 - exp(-dt * 6)), -dt * 1.5, dt * 1.5)
    if (!this.thin) for (const o of others) { const [a, r] = see(o); if (a > 0.05 && a < 1 && abs(r - this.s) < 0.5) block = min(block, a) } const slow = block > 1 ? 1 : clamp((block - 0.55) / 0.35, 0, 1)
    if (slow < 0.35) { this.waits += dt; if (this.waits > PATIENCE) { this.waits = 0; this.thin = 1.4 } } else this.waits = max(0, this.waits - dt * 0.5); this.slow += (slow - this.slow) * (1 - exp(-dt * 12)); this.x = rx * this.s; this.z = rz * this.s; return this
  }
  /** Nothing to go round any more (one sits down, one is in the lift): back to the way itself. */
  rest(dt) { const k = exp(-dt * 9); this.x *= k; this.z *= k; this.s *= k; this.slow = 1; this.waits = 0; this.who = null; return this }
}
