// SPDX-License-Identifier: Apache-2.0
// Balls that lie about. Whoever walks into one kicks it: it rolls, off the tables, the walls and the other balls, and comes to rest somewhere else. Everybody
// kicks them, not only you: who is on their way to the coffee has other things to think of. No three.js in here, and no page.
//   const balls = new Loose([[x, z], …], r, { wall: (x, z, r) => [x, z], floor: (x, z) => y })     wall: where a ball would be that may not be where it is
//   balls.step(dt, feet)    feet: [{ x, z, v }], who stands or walks there and how fast → true: some ball has moved (balls.all: { x, y, z, a, b, c, w }, the last four how it is turned)
//   balls.hit: how hard the hardest kick of this step was (for its sound), and where: balls.at
const { abs, cos, exp, hypot, max, min, sin, sqrt } = Math, FOOT = 0.22, WEIGHT = 12
export class Loose {
  constructor(places, r, { wall, floor = () => 0, drag = 0.85, bounce = 0.62 }) { Object.assign(this, { r, wall, floor, drag, bounce, hit: 0, at: null, all: places.map(([x, z]) => ({ x, z, y: floor(x, z) + r, u: 0, w: 0, up: 0, q: [0, 0, 0, 1], still: true })) }) }
  step(dt, feet) {
    const { all, r, wall, floor, drag, bounce } = this; let moved = false; this.hit = 0
    for (const b of all) {
      const low = floor(b.x, b.z) + r; for (const p of feet) { const dx = b.x - p.x, dz = b.z - p.z, d = hypot(dx, dz), room = FOOT + r; if (d >= room || b.y - low > 0.7) continue; const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0, now = b.u * nx + b.w * nz, want = 0.5 + p.v * 1.25; b.x = p.x + nx * room; b.z = p.z + nz * room; b.still = false; if (now < want) { b.u += nx * (want - now); b.w += nz * (want - now); if (p.v > 3 && b.y - low < 0.02) b.up = 1.1 + p.v * 0.32; if (want > this.hit) { this.hit = want; this.at = b } } }
      if (b.still) continue; moved = true; const x = b.x + b.u * dt, z = b.z + b.w * dt, [X, Z] = wall(x, z, r), ox = X - x, oz = Z - z, o = hypot(ox, oz); if (o > 1e-5) { const nx = ox / o, nz = oz / o, v = b.u * nx + b.w * nz; if (v < 0) { b.u -= nx * v * (1 + bounce); b.w -= nz * v * (1 + bounce); if (-v > this.hit && -v > 0.6) { this.hit = -v; this.at = b } } }
      roll(b.q, (X - b.x) / r, (Z - b.z) / r); b.x = X; b.z = Z; const y = floor(X, Z) + r; b.up -= WEIGHT * dt; b.y += b.up * dt; if (b.y <= y) { b.y = y; b.up = b.up < -0.8 ? -b.up * 0.55 : 0 } const k = exp(-dt * (b.y > y + 0.01 ? 0.1 : drag)); b.u *= k; b.w *= k; if (b.y <= y && hypot(b.u, b.w) < 0.05) { b.u = b.w = b.up = 0; b.still = true }
    }
    // off each other
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.still && b.still) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); if (d >= r * 2 || d < 1e-4 || abs(a.y - b.y) > r) continue; const nx = dx / d, nz = dz / d, more = r - d / 2, v = (a.u - b.u) * nx + (a.w - b.w) * nz; a.x -= nx * more; a.z -= nz * more; b.x += nx * more; b.z += nz * more; if (v > 0) { const k = v * 0.92; a.u -= nx * k; a.w -= nz * k; b.u += nx * k; b.w += nz * k } a.still = b.still = false }
    return moved
  }
}
// turned by so far it has rolled: angle dx over z, dz over x
function roll(q, dx, dz) { const l = hypot(dx, dz); if (l < 1e-6) return; const s = sin(l / 2) / l, a = dz * s, c = -dx * s, w = cos(l / 2), [x, y, z, e] = q; q[0] = a * e + w * x - c * y; q[1] = w * y + c * x - a * z; q[2] = w * z + c * e + a * y; q[3] = w * e - a * x - c * z; const n = 1 / sqrt(max(1e-9, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 + q[3] ** 2)); for (let i = 0; i < 4; i++) q[i] *= n }
/** Who stands or walks on floor f, for the balls there. */
export function feetOn(stage, f) { const { me } = stage.game, l = stage.people.all.filter(p => !p.you && !p.sits && p.lift === undefined && Math.round(p.floor) === f && !p.spot?.lie).map(p => ({ x: p.at.x, z: p.at.z, v: p.pet ? 1.2 : p.trip?.v ?? 0 })); if (me.floor === f && ['walk', 'trip', 'path'].includes(me.mode) && me.jump + me.up < 0.25) l.push({ x: me.pos.x, z: me.pos.z, v: min(6, me.real ?? 0) }); return l }
