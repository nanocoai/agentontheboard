// SPDX-License-Identifier: Apache-2.0
// Where the eye stands when nobody plays. Each of them fills a pose for look.js: { at, q, lens }. (Home has its own, in home.js.)
import * as T from 'three/webgpu'
import { facing } from './look.js'
import { spot } from './walk.js'
const { PI, abs, cos, max, min, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V(), C = V(), D = V(), U = V()
// In the middle of the ring: the whole round of the own seats at once, as if one looked into a great flower, and it turns
export function heart(stage) {
  const { look, home } = stage; let a = 0.4; return (dt, out) => { if (!look.calm.matches) a += dt * 0.075; const s = home.S; A.set(0, 0, -s * 1.5); B.set(sin(a) * 1.4, -cos(a) * 1.4, s * 14); U.set(-sin(a), cos(a), 0); return facing(out, A, B, U, look.fit(0.62, 0.9)) }
}
// High in the own stand, over the middle line: from here one watches the club's match
export function stands(stage) { const { look, home } = stage; return (dt, out) => { const s = home.S, t = stage.time, move = look.calm.matches ? 0 : 1; spot(PI / 2 + 0.012 * sin(t * 0.21) * move, 5.4, s * 16.4, A); spot(PI / 2, 1.2, -s * 1.5, B); U.set(-1, 0, 0); return facing(out, A, B, U, look.fit(0.72, 0.6)) } }
// In front of somebody: near enough to see the eyes, from the side where nobody stands in the way
export function person(stage, id) {
  const { look, home } = stage, eye = V(), to = V(); let set = false, side = 0; return (dt, out) => {
    const f = home.person(id); if (!f) return home.pose(out); const { body: b } = f, up = b.u, far = (b.player ? 2.5 : 2.7) * (look.shape < 0.9 ? 1.18 : 1) * (1 + 0.5 * look.low), S = home.S, seat = !f.here, T = B.set(cos(b.a), sin(b.a), 0).clone()
    // from the pitch: who sits looks to it, who stands turns to us
    const from = (q, o) => { o.copy(b.c).addScaledVector(T, sin(q) * far); o.z -= S * cos(q) * far; return o.addScaledVector(up, seat ? 0.75 : 0.42) }
    if (seat) side = -0.35; else { let least = 1e9, best = side; for (let i = -6; i <= 6; i++) { const q = i * 0.2; let c = abs(q + 0.5) * 0.35 + (set ? abs(q - side) * 0.5 : 0); from(q, A); C.copy(b.c).sub(A); for (const o of home.bodies()) { if (o === b) continue; D.copy(o.c).sub(A); const t = clamp(D.dot(C) / C.lengthSq()); if (t < 0.85) c += max(0, 1.25 - D.addScaledVector(C, -t).length()) * 3 } if (c < least) { least = c; best = q } } side = set ? side + clamp(best - side, -dt, dt) : best }
    from(side, A); B.copy(b.c).addScaledVector(up, seat ? 0.34 : 0.12); const e = set && dt ? 1 - Math.exp(-dt * 3) : 1; eye.lerp(A, e); to.lerp(B, e); set = true; return facing(out, eye, to, up, look.fit(0.24, 0.345))
  }
}
