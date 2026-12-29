// SPDX-License-Identifier: Apache-2.0
// The gardeners of the ring: three small mowers. Early in the day they go along the boards in a goose march, the one with the straw hat in
// front, the smallest one behind. Once on each round they stop where one sees them well; the smallest one has dreamed and runs into the
// second. Then all of them look up at whoever is watching. They steer round everybody who stands in their way.
// Places are told as one sees them from home: x metres to the right of its middle, y metres from the middle of the pitch to the boards.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { RING } from './build.js'
import { A0 } from './home.js'
import { moved, solid } from './wild.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, round, sign, sin, sqrt, tan } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), A = V(), B = V(), M = new T.Matrix4()
// LANE: along the boards; BACK: behind whoever stands on the grass; SIZE: the three of them; GAP: how far one goes behind the other, from middle to middle; TOUCH: then they touch
const CELL = 0.3, NX = 88, NY = 17, X0 = -NX * CELL / 2, Y0 = 5.86, SWEEPS = [[0, 0], [1, 0], [0, 1], [1, 1]], NEXT = [[1, 0, CELL], [-1, 0, CELL], [0, 1, CELL], [0, -1, CELL], [1, 1, CELL * 1.414], [-1, 1, CELL * 1.414], [1, -1, CELL * 1.414], [-1, -1, CELL * 1.414]] // the grass they think of, in squares
const LANE = 10.62, BACK = 8.4, SPEED = 1.3, G = 13, SIZE = [1, 0.9, 0.7], GAP = [0, 0.74, 0.68], TOUCH = [0, 0.555, 0.475], TRAIL = 0.03, DARK = '#20263a', STRAW = '#f2cf7e'
// ---- what they are made of. The front is +z; the paint is that of the robots (wild.js). N: a phone shows them small, half as many
// corners round a circle are enough there
const N = n => phone ? max(6, round(n * 0.52)) : n
const lathe = (l, n = 40) => new T.LatheGeometry(l.map(q => new T.Vector2(...q)), N(n)), ball = (x, y, z, w, h, d, n = 28) => { const g = new T.SphereGeometry(1, N(n), floor(N(n) * 0.6)); g.scale(w, h, d); return g.translate(x, y, z) }
// a small flat disc that lies on the dome, u to the side and v to the back, as angles
const FACE = [0, 0.205, 0.215, -0.42], spotted = (u, v, r) => { const n = V(sin(u), cos(u) * cos(v), -cos(u) * sin(v)), p = V(n.x * 0.246, 0.125 + n.y * 0.2, n.z * 0.274), up = V(n.x / 0.246, n.y / 0.2, n.z / 0.274).normalize(), g = new T.SphereGeometry(r, N(18), N(8)); g.scale(1, 0.2, 1); return g.applyMatrix4(new T.Matrix4().compose(p, new T.Quaternion().setFromUnitVectors(V(0, 1), up), V(1, 1, 1))) }
function hull({ hex, deep }) {
  const [x, y, z, up] = FACE, on = g => moved(g, x, y, z, up); return solid([
    [lathe([[0.16, 0.028], [0.258, 0.034], [0.282, 0.058], [0.284, 0.1], [0.268, 0.126], [0.2, 0.138]]).scale(1, 1, 1.12), '#fff1d6', { rough: 0.3, coat: 1 }], [moved(new T.TorusGeometry(0.284, 0.017, N(10), N(48)), 0, 0.07, 0, PI / 2).scale(1, 1, 1.12), '#343b4c', { rough: 0.7, coat: 0 }],
    [new T.SphereGeometry(1, N(40), N(20), 0, PI * 2, 0, PI / 2).scale(0.246, 0.2, 0.274).translate(0, 0.125, 0), hex, { rough: 0.24, coat: 1 }], ...[-1, 1].flatMap(s => [[0.5, 0.25, 0.034], [0.92, 0.62, 0.03], [0.42, 0.95, 0.03]].map(([u, v, r]) => [spotted(s * u, v, r), deep, { rough: 0.3, coat: 1 }])),
    [moved(new T.TorusGeometry(1, 0.028, N(8), N(30), PI * 0.62), 0, 0, 0, 0, PI / 2, 0).applyMatrix4(new T.Matrix4().makeRotationX(-PI * 0.12)).scale(0.246, 0.203, 0.277).translate(0, 0.125, 0), deep, { rough: 0.4 }],
    // the face looks up a little, with a cream rim and two warm cheeks
    [on(ball(0, 0, 0, 0.142, 0.108, 0.062, 34)), '#fff1d6', { rough: 0.3, coat: 1 }], [on(ball(0, 0, 0.014, 0.126, 0.093, 0.06, 34)), '#eef3fb', { rough: 0.2, coat: 1, glow: 0.1 }], ...[-1, 1].map(s => [on(ball(s * 0.083, -0.026, 0.053, 0.02, 0.012, 0.006, 14)), '#ff9a8c', { rough: 0.6, glow: 0.12 }]),
    // the reel in front that cuts the grass
    [moved(new T.CylinderGeometry(0.036, 0.036, 0.35, N(18)), 0, 0.044, 0.312, 0, 0, PI / 2), '#cdd5e0', { metal: 0.9, rough: 0.25 }], ...[-1, 1].map(s => [moved(new T.CylinderGeometry(0.052, 0.052, 0.026, N(22)), s * 0.18, 0.052, 0.31, 0, 0, PI / 2), deep, { rough: 0.35, coat: 1 }])
  ])
}
const wheels = () => solid([-1, 1].flatMap(s => [[moved(new T.CylinderGeometry(0.088, 0.088, 0.05, N(28)), s * 0.268, 0, 0, 0, 0, PI / 2), '#2b303d', { rough: 0.8, coat: 0 }], [moved(new T.CylinderGeometry(0.056, 0.056, 0.058, N(22)), s * 0.268, 0, 0, 0, 0, PI / 2), '#fff1d6', { rough: 0.3, coat: 1 }], ...[0, 1, 2, 3, 4].map(i => [ball(s * 0.297, 0.034 * cos(i * PI * 0.4), 0.034 * sin(i * PI * 0.4), 0.005, 0.01, 0.01, 10), '#e0a94a', { metal: 0.5, rough: 0.3 }])]))
// eyes with a light in them and a small smile; glad: two arcs and an open mouth
const smile = (r, arc = PI * 0.72) => moved(new T.TorusGeometry(r, 0.0042, N(8), N(18), arc), 0, -0.018, 0, 0, 0, -PI / 2 - arc / 2)
const open = () => solid([...[-1, 1].flatMap(s => [[ball(s * 0.045, 0.012, 0, 0.0175, 0.0265, 0.006, 20), DARK, { rough: 0.12, coat: 1 }], [ball(s * 0.045 + 0.0055, 0.022, 0.0052, 0.0058, 0.0075, 0.002, 12), '#ffffff', { glow: 0.9 }]]), [smile(0.017), DARK, { rough: 0.4 }]])
const glad = () => solid([...[-1, 1].map(s => [moved(new T.TorusGeometry(0.0195, 0.0062, N(8), N(20), PI), s * 0.045, 0.004, 0), DARK, { rough: 0.3 }]), [moved(new T.CylinderGeometry(0.0195, 0.0195, 0.005, N(22), 1, false, -PI / 2, PI), 0, -0.012, 0, PI / 2, 0, 0), '#c8413c', { rough: 0.5 }]])
// a straw hat with a ribbon, a daisy, a sprout: each of them stands on a place of the dome
const HATS = [
  ({ deep }) => solid([[lathe([[0.002, 0.004], [0.13, -0.004], [0.182, 0.012], [0.186, 0.02], [0.13, 0.012], [0.104, 0.016], [0.098, 0.07], [0.074, 0.092], [0.002, 0.098]], 44), STRAW, { rough: 0.85, coat: 0 }], [lathe([[0.1035, 0.014], [0.106, 0.02], [0.103, 0.046], [0.0985, 0.048]], 44), deep, { rough: 0.6, coat: 0.2 }], ...[0, 1, 2].map(i => [moved(new T.TorusGeometry(0.135 + i * 0.019, 0.0028, N(5), N(44)), 0, 0.0135 + i * 0.0035, 0, PI / 2), '#d9ae58', { rough: 0.9, coat: 0 }])]),
  () => solid([[moved(new T.CylinderGeometry(0.0055, 0.008, 0.13, N(10)), 0, 0.06, 0), '#5fae45', { rough: 0.5 }], [ball(0.03, 0.045, 0, 0.032, 0.007, 0.016, 14), '#6cc24d', { rough: 0.5 }], ...Array.from({ length: 9 }, (_, i) => [moved(ball(0, 0.044, 0, 0.0175, 0.032, 0.0055, 12), 0, 0.142, 0.004, 0, 0, i / 9 * PI * 2), '#fffaf0', { rough: 0.5, glow: 0.12 }]), [ball(0, 0.142, 0.008, 0.021, 0.021, 0.012, 16), '#ffc233', { rough: 0.5, glow: 0.2 }]]),
  () => solid([[moved(new T.CylinderGeometry(0.006, 0.009, 0.09, N(10)), 0, 0.04, 0), '#6cc24d', { rough: 0.5 }], ...[-1, 1].map(s => [moved(ball(0, 0.052, 0, 0.026, 0.055, 0.0075, 16), 0, 0.074, 0, 0.12, 0, s * -0.95), s > 0 ? '#86d85c' : '#74cb50', { rough: 0.4, coat: 0.4 }])])
], SEAT = [[0, 0.312, -0.03, -0.12], [0.03, 0.315, -0.02, -0.1], [0, 0.318, -0.01, -0.05]]
class Mower {
  constructor(stage, i, share) {
    const made = (g, shadow = false) => { const m = new T.Mesh(g, stage.kit.plain); m.castShadow = shadow; m.name = 'gardener'; m.layers.enable(MOVES); return m }, tilt = this.tilt = new T.Group(), face = this.face = new T.Group(), [x, y, z, r] = SEAT[i]
    Object.assign(this, { stage, i, size: SIZE[i], x: 99, y: LANE, yaw: 0, off: 0, turn: 0, s: 0, v: 0, h: 0, vh: 0, flat: 0, flatV: 0, lean: 0, leanV: 0, cap: 0, capV: 0, spin: 0, wink: 1 + random() * 3, glad: 0, wide: 0, gaze: [0, 0], c: V(), u: V(0, 1), f: V(0, 0, 1), frame: new T.Group() })
    this.body = made(share.hull, true); this.wheels = made(share.wheels); this.wheels.position.set(0, 0.088, -0.1); this.open = made(share.open); this.glee = made(share.glad); this.hat = made(share.hats[i], true); this.hat.position.set(x, y, z); this.hat.rotation.x = r; face.position.set(...FACE.slice(0, 3)); face.rotation.x = FACE[3]; face.add(this.open, this.glee); tilt.add(this.body, face, this.hat); this.frame.add(tilt, this.wheels); this.frame.scale.setScalar(this.size)
    this.mark = { kind: 'gardener', id: i, says: 'Gardener', size: 0.34, tall: 1, at: () => stage.garden.much > 0.3 && this.frame.visible ? this.c : null, act: () => this.poke() }
  }
  get loud() { return this.stage.trace.near(this.c) } get pan() { return this.stage.trace.pan(this.c) }
  hop(v = 2.3) { if (this.h > 0) return; this.vh = v; this.h = 1e-4; this.flatV += 2.4; this.capV += 1.1 }
  peep(k = 1) { this.stage.sound.peep(1.5 - this.size * 0.5, this.loud * k, this.pan) }
  // somebody tapped on it: a jump with a whole turn in it
  poke() { const { bits } = this.stage; this.hop(2.9); this.spin = PI * 2; this.glad = 1.7; this.peep(1.3); bits.grass(this.c, this.u, this.u, phone ? 6 : 14, 2.6) }
  // springs, eyes, and its place on the ring. S: my side of it
  put(S, dt, was) {
    const { frame, tilt, face, size, stage, i } = this, h = min(dt, 0.033), a = A0 - S * this.x / RING, acc = dt > 0 ? (this.v - was) / dt : 0; this.time = (this.time ?? i * 2.1) + dt
    if (this.h > 0) { this.vh -= G * dt; this.h += this.vh * dt; if (this.h <= 0) { this.h = 0; this.flatV -= 3.6; this.capV += 0.9; stage.sound.foot(this.loud * 1.6, this.pan); if (this.vh < -2) stage.bits.grass(this.c, this.u, this.u, phone ? 3 : 8, 1.7) } }
    this.flatV += (-this.flat * 260 - this.flatV * 15) * h; this.flat = clamp(this.flat + this.flatV * h, -0.3, 0.3); this.leanV += (clamp(acc * 0.028, -0.3, 0.3) * 150 - this.lean * 150 - this.leanV * 13) * h; this.lean += this.leanV * h; this.capV += (-this.cap * 210 - this.capV * 9) * h; this.cap = max(-0.012, this.cap + this.capV * h); if (this.spin > 0) this.spin = max(0, this.spin - dt * PI * 2 / 0.46)
    // they waddle a little, like ducks, and hum with their motor
    const go = clamp(abs(this.v) / 0.8), step = this.s * 7.5 + i * 1.9, y = this.yaw + this.off + 0.05 * sin(step) * go + this.spin; this.u.set(-sin(a), cos(a), 0); this.f.set(cos(a), sin(a), 0).multiplyScalar(-S * cos(y)); this.f.z = S * sin(y); this.c.set(sin(a) * (RING - this.h), -cos(a) * (RING - this.h), S * this.y); A.crossVectors(this.u, this.f); frame.position.copy(this.c); frame.quaternion.setFromRotationMatrix(M.makeBasis(A, this.u, this.f))
    tilt.rotation.set(-this.lean, 0, 0.05 * sin(step) * go); tilt.position.y = 0.0022 * sin(this.time * 57) * go; tilt.scale.set(1 - this.flat * 0.5, 1 + this.flat, 1 - this.flat * 0.5); this.wheels.rotation.x = this.s / (0.088 * size); const [x0, y0, z0, r0] = SEAT[i]; this.hat.position.set(x0, y0 + this.cap, z0); this.hat.rotation.set(r0 - this.lean * 0.8 - this.cap * 1.6, 0, (i ? 0.09 : 0.02) * sin(this.time * 2.1 + i) + 0.05 * sin(step) * go)
    // the eyes: ahead, or to whoever is watching. Now and then they blink
    this.glad = max(0, this.glad - dt); this.wide = max(0, this.wide - dt); this.wink -= dt; if (this.wink < -0.13) this.wink = 1.4 + random() * 3.6; A.copy(stage.camera.position).sub(this.c); const far = A.length(), front = A.dot(this.f) / far, side = A.dot(B.crossVectors(this.u, this.f)) / far, high = A.dot(this.u) / far, sees = front > 0.12 && far < 14 ? 1 : 0, k = 1 - exp(-dt * 9); this.gaze[0] += (sees * clamp(side * 0.03, -0.017, 0.017) - this.gaze[0]) * k; this.gaze[1] += (sees * clamp(high * 0.02, -0.004, 0.011) - this.gaze[1]) * k
    const joy = this.glad > 0; this.glee.visible = joy; this.open.visible = !joy; face.position.set(FACE[0], FACE[1], FACE[2]); const gx = this.gaze[0], gy = this.gaze[1]; for (const m of [this.open, this.glee]) m.position.set(gx, gy, 0.0765 - gx * gx * 3.4 - gy * gy * 4); const lid = this.wink < 0 ? 0.12 : 1, big = 1 + 0.32 * clamp(this.wide * 4); this.open.scale.set(big, big * lid, 1)
  }
}
export class Mowers {
  constructor(stage) { Object.assign(this, { stage, group: new T.Group(), trail: [], way: [], at: 0, state: 'rest', rest: 0, t: 0, dreams: false, bump: 0, S: 0, first: true, quick: 1, fresh: 0 }); this.group.name = 'gardeners' }
  get team() { const { teams } = this.stage; return teams.all[teams.mine] }
  build() { const { stage, team, group } = this, share = { hull: hull(team), wheels: wheels(), open: open(), glad: glad(), hats: HATS.map(f => f(team)) }; this.hue = team.hex; this.men = SIZE.map((_, i) => new Mower(stage, i, share)); for (const m of this.men) { group.add(m.frame); stage.place.taps.more.push(m.mark) } return group }
  // the club has given its teams other colours, or I play for the other team now
  paint() { const { team } = this; if (this.hue === team.hex) return; this.hue = team.hex; const g = hull(team), old = this.men[0].body.geometry, hat = HATS[0](team); for (const m of this.men) m.body.geometry = g; old.dispose(); this.men[0].hat.geometry.dispose(); this.men[0].hat.geometry = hat }
  // ---- one round
  // how far to the side one sees from home, at so many metres from the middle of the pitch
  side(y) { const { home: { how }, look } = this.stage; return tan(look.fit(...how.frame) * PI / 360) * look.aspect * hypot(y - how.eye[2], how.eye[1]) }
  // everybody and everything that stands on the grass: [x, y, how much room it takes]
  stones() { const { stage: { home, garden }, S } = this, l = []; for (const f of home.friends.values()) if (f.here && f.body.frame.visible) l.push([-S * wrap(f.walk.a - A0) * RING, S * f.walk.w, f.me ? 0.52 : 0.4]); for (const h of garden.water.heads) if (h.s === S) l.push([-S * wrap(h.a - A0) * RING, abs(h.w), 0.1]); return l }
  // Along the boards from the right to the left, back behind everybody, and a stop on the way where nobody hides them: on an upright picture they
  // come towards the eye, one behind the other. When the grass is full of people they
  // stop beside the boards, or not at all. The away side sees itself on the other side of the picture (home.js): there the round is mirrored
  plan() {
    const { S, stage: { home: { how } } } = this, l = this.stones(), end = min(11.5, this.side(LANE) + 1.6), me = -how.me[0], tall = this.stage.look.shape < 0.9, free = ([x, y]) => l.every(o => hypot(o[0] - S * x, o[1] - y) > o[2] + 0.75)
    const stop = (tall ? [[1.5, 6.75], [1.65, 7.3], [1.3, 7.8], [-1.5, 7.3], [0.7, 10.4]] : [[1.9, 6.9], [2.6, 7.5], [1.2, 8], [3.4, 8.2], [-3.2, 8.2], [4.4, 7.4], [1.6, 10.4], [3, 10.4], [-2.4, 10.4], [-4.4, 7.6]]).find(free), near = !!stop && stop[1] < LANE - 0.5
    this.way = [[end, LANE], [-end + 0.9, LANE], [-end, LANE - 0.9], [-end + 0.9, near ? BACK + 0.2 : LANE - 1.2], ...(near ? [[me - 0.4, BACK], tall ? [stop[0] - 0.95, stop[1] + 1.85] : [stop[0] - 1.35, max(BACK - 0.2, stop[1] + 0.9)]] : []), ...(stop ? [Object.assign([...stop], { stop: true })] : []), ...(near ? [[stop[0] + 1.5, stop[1] + 0.8]] : []), [end + 2.6, near ? BACK + 0.9 : LANE - 0.4]]; for (const p of this.way) p[0] *= S; return this.way
  }
  // at: from which part of the round on
  begin(at = 0) { const w = this.plan(), [x, y] = at ? [-this.S * (this.side(BACK) + 0.9), BACK] : w[0]; this.at = at + 1; const [n0, n1] = w[this.at], yaw = atan2(n1 - y, n0 - x); this.trail = []; for (let s = -3; s <= 0; s += TRAIL) this.trail.push({ s, x: x + cos(yaw) * s, y: y + sin(yaw) * s, yaw }); this.men.forEach((m, i) => { const back = GAP.slice(1, i + 1).reduce((a, b) => a + b, 0); Object.assign(m, { s: -back, v: SPEED, off: 0, turn: 0, x: x - cos(yaw) * back, y: y - sin(yaw) * back, yaw }) }); this.state = 'go'; this.dreams = false; this.quick = 1; this.fresh = 0 }
  // the morning is over: off they go, whichever way leads out of the picture sooner
  leave() { const [m] = this.men, end = this.side(LANE) + 3.4; this.way = [[m.x < 0 && cos(m.yaw) < 0.2 ? -end : end, max(m.y, BACK)]]; this.at = 0; this.state = 'go'; this.bump = 0; this.dreams = false; this.quick = 1.8; this.fresh = 0 }
  // How far it is from every place of the grass to the next place of the round, counted backwards from there, with a wide berth round everybody.
  // Twice a second it looks whether somebody stands elsewhere; only then it is counted anew
  map([tx, ty]) {
    const stones = this.stones(), key = [tx, ty, ...stones.flat()].map(v => round(v * 6)).join(); if (key === this.key) return; this.key = key
    const near = (this.near ??= new Float32Array(NX * NY)).fill(1), far = (this.far ??= new Float32Array(NX * NY)).fill(1e6), at = (i, j) => i + j * NX, cell = (v, from, n) => clamp(round((v - from) / CELL), 0, n - 1)
    for (const [x, y, r] of stones) { const room = r + 0.42, i0 = floor((x - room - X0) / CELL), j0 = floor((y - room - Y0) / CELL), n = floor(2 * room / CELL) + 2; for (let j = max(0, j0); j <= min(NY - 1, j0 + n); j++) for (let i = max(0, i0); i <= min(NX - 1, i0 + n); i++) { const d = hypot(X0 + i * CELL - x, Y0 + j * CELL - y); if (d < room) near[at(i, j)] += 8 + 30 * (1 - d / room) } }
    far[at(cell(tx, X0, NX), cell(ty, Y0, NY))] = 0
    for (let k = 0, more = true; more && k < 16; k++) { more = false; const [si, sj] = SWEEPS[k % 4]; for (let jj = 0; jj < NY; jj++) for (let ii = 0; ii < NX; ii++) { const i = si ? NX - 1 - ii : ii, j = sj ? NY - 1 - jj : jj, c = at(i, j); let best = far[c]; for (const [di, dj, l] of NEXT) { const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= NX || v >= NY) continue; const f = far[at(u, v)] + l * (near[c] + near[at(u, v)]) * 0.5; if (f < best - 1e-4) best = f } if (best < far[c]) { far[c] = best; more = true } } }
  }
  // the same between the places that were counted
  how(x, y) { const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((y - Y0) / CELL, 0, NY - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, { far } = this, c = i + j * NX; return (far[c] * (1 - a) + far[c + 1] * a) * (1 - b) + (far[c + NX] * (1 - a) + far[c + NX + 1] * a) * b }
  // the first one: to the next place of its round, whichever way is short and free
  lead(dt) {
    const m = this.men[0], p = this.way[this.at]; if (!p) { this.state = 'rest'; this.rest = 5 + random() * 7; return } const dx = p[0] - m.x, dy = p[1] - m.y, d = hypot(dx, dy); if (d < (p.stop ? 0.09 : 0.6) || p.stop && m.v < 0.05 && d < 0.4) { this.at++; this.fresh = 0; if (p.stop) { this.state = 'stand'; this.t = 0; this.bump = 0; m.v = 0 } return }
    if ((this.fresh -= dt) <= 0) { this.fresh = 0.5; this.map(p) } let to = atan2(dy, dx); if (d > 0.7) { let low = 1e9; for (let k = 0; k < 24; k++) { const a = k * PI / 12, f = this.how(m.x + cos(a) * 0.66, m.y + sin(a) * 0.66) + 0.16 * abs(wrap(a - m.yaw)); if (f < low) { low = f; to = a } } } const turn = wrap(to - m.yaw)
    if (p.stop && d < 1.1) this.dreams = true; const want = min(SPEED * this.quick * (1 - 0.45 * clamp(abs(turn) / 1.2)), p.stop ? sqrt(2.4 * d) + 0.04 : 9); m.v += clamp(want - m.v, -4 * dt, 1.8 * dt); m.yaw = wrap(m.yaw + clamp(turn * 3.2, -2.1, 2.1) * dt); const go = m.v * dt; m.x += cos(m.yaw) * go; m.y = min(LANE + 0.06, m.y + sin(m.yaw) * go); m.s += go
    const last = this.trail.at(-1); if (m.s - last.s > TRAIL) { this.trail.push({ s: m.s, x: m.x, y: m.y, yaw: m.yaw }); while (this.trail.length > 90) this.trail.shift() }
  }
  // the others go where it went. Whoever dreams does not see that the one before has stopped
  follow(dt) {
    for (const i of [1, 2]) {
      const m = this.men[i], o = this.men[i - 1], gap = o.s - m.s, asleep = i === 2 && this.dreams, want = asleep ? SPEED * 1.06 : max(0, o.v + (gap - GAP[i]) * 3.4); m.v += clamp(want - m.v, -5 * dt, 3 * dt); m.s += m.v * dt; const fast = m.v - o.v; if (o.s - m.s < TOUCH[i]) { m.s = o.s - TOUCH[i]; if (fast > 0.35) this.bang(m, o, fast); else m.v = min(m.v, o.v) }
      const l = this.trail; let k = l.length - 2; while (k > 0 && l[k].s > m.s) k--; const a = l[k], b = l[k + 1] ?? a, u = b.s > a.s ? clamp((m.s - a.s) / (b.s - a.s), 0, 1) : 0; m.x = a.x + (b.x - a.x) * u; m.y = a.y + (b.y - a.y) * u; m.yaw = a.yaw + wrap(b.yaw - a.yaw) * u
    }
  }
  bang(m, o, k) { const { sound } = this.stage; this.dreams = false; this.bump = 0.001; m.v = -0.5 * k; o.v += 0.3 * k; m.flatV += 3; o.flatV += 1.6; m.leanV += 3; o.leanV -= 1.6; m.capV += 1.3; o.capV += 0.8; m.wide = 0.9; o.wide = 0.5; sound.bonk(m.loud, m.pan) }
  // they stand: the bump, a look back, then all of them look at whoever is watching, and the small one jumps for joy
  stand(dt) {
    this.t += dt; if (this.bump) this.bump += dt; else if (this.t > 2.2) this.bump = 0.6; const b = this.bump, [m0, m1, m2] = this.men, at = (t, fn) => { if (b >= t && b - dt < t) fn() }, eye = m => { const c = this.stage.camera.position, a = wrap(atan2(c.x, -c.y) - A0); return wrap(atan2(this.S * c.z - m.y, -this.S * a * RING - m.x) - m.yaw) }; if (!b) return
    const see = b > 0.95 && b < 4.1; m2.turn = b < 0.7 ? 0.22 * sin(b * 24) * exp(-b * 4) : see ? eye(m2) : 0; m1.turn = b > 0.3 && b < 0.95 ? sign(eye(m1)) * 1.1 : see ? eye(m1) : 0; m0.turn = b > 0.5 && see ? eye(m0) : 0
    at(1.65, () => { m2.hop(2.2); m2.glad = 2.3; m2.peep() }); at(2.15, () => { m1.glad = 1.5; m1.peep(0.7) }); at(2.2, () => m2.hop(2.6)); at(2.45, () => { m0.glad = 1.4; m0.capV += 1.5; m0.leanV -= 2; m0.peep(0.8) }); at(2.8, () => m1.hop(1.9)); if (b > 4.6) { this.state = 'go'; this.bump = 0 }
  }
  // where my robot looks meanwhile (friend.js)
  get star() { const m = this.men?.[this.state === 'stand' ? 2 : 0]; return m && this.here && this.stage.garden.much > 0.3 && abs(m.x) < this.side(m.y) ? m.c : null }
  get here() { return this.state !== 'rest' }
  update(dt) {
    const { stage, men } = this, { S } = stage.home, was = men.map(m => m.v); this.paint(); if (this.here && this.quick === 1 && stage.garden.want < 0.02) this.leave(); if (S !== this.S) { this.S = S; this.state = 'rest'; this.rest = 0 } if (!dt) return
    if (this.state === 'rest') { if ((this.rest -= dt) <= 0 && stage.garden.want > 0.3 && !stage.look.flying) { this.begin(this.first ? 3 : 0); this.first = false } } else if (this.state === 'go') this.lead(dt); else this.stand(dt)
    const on = this.here; for (const m of men) m.frame.visible = on; if (!on) return void stage.sound.mow(0, dt); this.follow(dt); let loud = 0; men.forEach((m, i) => { m.off += wrap(m.turn - m.off) * (1 - exp(-dt * 7)); if (this.state === 'go') m.turn = 0; m.put(S, dt, was[i]); loud = max(loud, clamp(m.v / SPEED, 0.25, 1) * m.loud) }); stage.sound.mow(loud * stage.garden.much, dt)
    // what they cut flies out at the side
    if ((this.cut = (this.cut ?? 0) - dt) < 0) { this.cut = phone ? 0.12 : 0.05; const m = men[floor(random() * 3)]; if (m.v > 0.5 && m.h <= 0 && m.c.distanceToSquared(stage.camera.position) < 170) { A.crossVectors(m.u, m.f).multiplyScalar(random() < 0.5 ? 1 : -1); stage.bits.grass(B.copy(m.c).addScaledVector(m.f, 0.2 * m.size).addScaledVector(A, 0.22 * m.size), m.u, A, 1, 1.5) } }
  }
  // they press the grass down, and take light from it (trace.js)
  *feet() { if (this.here) for (const m of this.men) if (m.h < 0.05) yield { x: m.c.x, y: m.c.y, z: m.c.z, w: 0.34 * m.size } }
  shade(pitch, light) { if (!this.here) return; for (const m of this.men) { const r = m.size; A.copy(m.c).addScaledVector(m.u, 0.17 * r); pitch.body(A, 0.62 * r, [[V().copy(A).addScaledVector(m.f, 0.1 * r), V().copy(A).addScaledVector(m.f, -0.1 * r), 0.2 * r]]); if (m.h < 0.2) light.blob(m.c.x, m.c.y, m.c.z, 0.27 * r) } }
}
