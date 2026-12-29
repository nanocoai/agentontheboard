// SPDX-License-Identifier: Apache-2.0
// Victory moves: three that the clubs sell, five that everybody has. Each has weight: down before it goes up, late arms, a landing.
//   const m = celebrate(robot, 'move-backflip', { up, ground, room })
//   in every frame, after robot.update(dt) and after the world has put the robot in its place:  m.update(dt) → false when it is over
//   m.end()        stop early: whatever the robot is doing, it is back on its feet a moment later, without a jump
// Every move ends where it began, so a world has nothing to put right: who is far away then (after a slide) turns round and runs home.
// up: which way is up where the robot stands (in the frame its group lies in; left out: y). ground(place, up): moves a place onto the
// ground and may turn `up` there (in soccer the pitch is a ring; left out: a plain floor). room: how many metres are free in front (a
// member on the bench has none: 0, and the move stays on the spot).
// A world may set the robot's place again in every frame, or once: the move only adds to it. grains: the colour of what flies up from the
// ground under the knees (left out: sand).
// However the legs are bent, their lowest place (a knee, a heel, the tip of a shoe) is on the ground: nobody sinks in and nobody hovers.
import * as T from 'three/webgpu'
import { Grains, Hearts } from './things-props.js'
const { PI, abs, cos, exp, floor, max, min, sin } = Math, TAU = PI * 2
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t); return t * t * (3 - 2 * t) }, ramp = (t, a, b) => soft((t - a) / (b - a)), line = (t, a, b) => clamp((t - a) / (b - a)), bell = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d))
// arrives fast, goes a little too far, comes back: 0 → 1 from the moment a on
const snap = (t, a, quick = 9, wild = 1) => { const u = t - a; return u <= 0 ? 0 : 1 - exp(-quick * u) * (cos(quick * 1.35 * u * wild)) }
// what a body does at a moment. at: metres to its left, up, forward; pitch, yaw, roll: the whole body, about its middle; lean: the trunk;
// arms: [raise, forward, turn of the elbow up, elbow forward]; legs: [back, knee, out]; w: how much of it counts over the clip below;
// air: 1 while it flies (nothing holds it to the ground); run: 1 while it runs (both feet may leave the ground for a moment)
const still = () => ({ at: [0, 0, 0], pitch: 0, yaw: 0, roll: 0, lean: [0, 0, 0], armR: [0, 0, 0, 0], armL: [0, 0, 0, 0], legR: [0, 0, 0], legL: [0, 0, 0], arms: 0, legs: 0, trunk: 0, press: 0, air: 0, run: 0 })
const both = (p, name, v) => { p[name + 'R'] = v; p[name + 'L'] = v }, DOWN = -1.15
// a jump: how high after u of its time, and how deep the knees bend before and after it. A foot turns with its shin (there is no ankle), so
// the shins stay upright: knees forward, hips down and back, both soles flat where they stood. (At the moment of a take-off the legs are
// still stretching, at a landing they are bending already: both bends have their middle there)
const leap = u => u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u)
const crouch = (p, d, m) => { if (d <= 0) return; const a = d * 1.15; p.at[1] -= m.thigh * (1 - cos(a)); p.at[2] -= m.thigh * sin(a); p.legs = max(p.legs, clamp(d * 6)); for (const l of ['legR', 'legL']) p[l] = [p[l][0] - a, p[l][1] + a, p[l][2]]; p.lean[0] += d * 0.3; p.trunk = 1 }
export const MOVES_OF = {
  cheer: { long: 2.1, clip: 'idle', face: 'joy', pose(p, t, m) {
    const dip = bell(t, 0, 0.14, 0.18, 0.3), j1 = leap(line(t, 0.24, 0.72)), d1 = bell(t, 0.66, 0.79, 0.89, 1.03), j2 = leap(line(t, 0.96, 1.36)), land = bell(t, 1.3, 1.43, 1.46, 1.7), up = bell(t, 0.18, 0.36, 1.55, 2.0), pump = sin((t - 0.3) * TAU * 1.9) * bell(t, 0.3, 0.5, 1.5, 1.7)
    p.arms = max(up, dip); both(p, 'arm', [mix(DOWN - 0.1, 0.95 + pump * 0.22, up), 0.25 * dip, 0.35 - pump * 0.3, 0]); p.at[1] += (j1 * 0.34 + j2 * 0.22) * m.tall; const fly = max(j1, j2); p.legs = clamp(fly * 3); p.air = clamp(fly * 9); both(p, 'leg', [-0.5 * fly, 1.1 * fly, 0.12 * fly]); crouch(p, dip * 0.9 + d1 * 0.8 + land * 0.75, m); p.lean[0] -= up * 0.1; p.roll = sin((t - 0.24) * 5) * 0.05 * up; p.press = (j1 + j2) * 0.05 - (dip + d1 + land) * 0.1
  } },
  wave: { long: 2.4, clip: 'idle', face: 'happy', then: [[1.3, 'wink', 0.6]], pose(p, t) {
    const up = bell(t, 0.02, 0.36, 1.85, 2.3), w = sin((t - 0.34) * TAU * 1.55) * bell(t, 0.3, 0.5, 1.7, 1.95); p.arms = up; p.only = 'L'; p.armL = [mix(DOWN, 0.42 + w * 0.08, up), 0.12, 0.95 + w * 0.5, 0.1]; p.trunk = 1; p.lean[2] = 0.09 * up + w * 0.025; p.lean[1] = -0.1 * up; p.press = abs(w) * 0.008; p.roll = 0.02 * w
  } },
  heart: { long: 2.6, clip: 'idle', face: 'love', heart: [0.72, 2.3], pose(p, t, m) {
    const near = bell(t, 0, 0.34, 0.52, 0.66), give = snap(t, 0.56, 8) * (1 - ramp(t, 1.95, 2.5)), a = max(near, clamp(give)); p.arms = clamp(a); both(p, 'arm', [mix(mix(DOWN, -0.62, near), -0.12, clamp(give, 0, 1.2)), mix(mix(0, 1.35, near), 0.95, clamp(give, 0, 1.2)), mix(0.5 * near, 0.35, clamp(give)), mix(1.25 * near, 0.15, clamp(give))]); p.trunk = 1; p.lean[0] = 0.14 * near - 0.1 * give; p.lean[2] = sin(t * 4.2) * 0.05 * clamp(give); crouch(p, near * 0.4, m); const hop = leap(line(t, 0.55, 0.88)); p.at[1] += hop * 0.06 * m.tall; p.air = clamp(hop * 9)
  } },
  robot: { long: 3.0, clip: 'idle', face: 'focus', then: [[2.45, 'wink', 0.6]], pose(p, t) {
    // a machine from an old film: it goes from pose to pose at once, stops dead and trembles a little
    const beat = 0.3, S = [[-1.2, 0, 0, 0, -1.2, 0, 0, 0, 0, 0], [0, 0, 1.5, 0, 0, 0, -1.5, 0, 0.35, 0], [0, 0, -1.5, 0, 0, 0, 1.5, 0, -0.35, 0], [-0.1, 1.5, 0, 0, -1.2, 0, 0, 1.5, 0.5, 0.1], [-1.2, 0, 0, 1.5, -0.1, 1.5, 0, 0, -0.5, -0.1], [0, 0, 1.5, 0, 0, 0, 1.5, 0, 0, 0], [0, 0, -1.5, 0, 0, 0, -1.5, 0, 0, 0.12], [0, 0, 1.5, 0, -1.2, 0, 0, 0, 0.25, 0], [-1.2, 0, 0, 0, -1.2, 0, 0, 0, 0, 0]], i = min(S.length - 1, floor(t / beat)), u = snap(t, i * beat, 26, 1.1), A = S[max(0, i - 1)], B = S[i], v = A.map((x, k) => mix(x, B[k], u)); p.arms = bell(t, 0, 0.12, 2.6, 2.95); p.armR = v.slice(0, 4); p.armL = v.slice(4, 8); p.trunk = 1; p.lean = [0, v[8], v[9]]; p.press = -(1 - abs(1 - 2 * line(t % beat, 0, 0.1))) * 0.014
  } },
  bow: { long: 2.5, clip: 'idle', face: 'content', then: [[1.75, 'happy', 0]], pose(p, t, m) {
    const wide = bell(t, 0, 0.4, 0.5, 0.95), down = bell(t, 0.42, 0.95, 1.4, 1.95), out = bell(t, 0.1, 0.5, 1.7, 2.3); p.arms = max(out, down); p.armL = [mix(mix(DOWN, 0.55, wide), -0.55, down), mix(0.2, 1.5, down), 0.1, 1.2 * down]; p.armR = [mix(mix(DOWN, 0.35, wide), 0.12, down), -0.45 * down, 0.15, 0]; p.trunk = 1; p.lean[0] = -0.12 * wide + 0.78 * down * m.bend; p.lean[1] = 0.12 * wide; p.legs = clamp(out * 2); /* (one foot goes back and stands on its tip) */ p.legR = [0.35 * out, m.toe * out, 0]
  } },
  'move-airplane': { long: 3.2, clip: 'run', face: 'joy', pose(p, t, m) {
    const go = bell(t, 0, 0.35, 2.75, 3.2), k = line(t, 0.05, 3.05), th = TAU * (k - sin(TAU * k) / TAU * 0.55), r = 1.15 * m.room1, bank = (1 - cos(TAU * k)) / 2, step = abs(sin(t * PI * 4.4)); p.at[0] = r - r * cos(th); p.at[2] = r * sin(th); p.yaw = th; p.roll = -0.14 * bank; p.lean[2] = -0.28 * bank; /* (the hips stay nearly level, else the outer foot runs on air) */ p.at[1] += step * 0.045 * go * m.tall; p.arms = go; const flap = sin(t * 8.5) * 0.07 * go; p.armR = [0.02 + flap, 0, 0.05, 0]; p.armL = [0.02 + flap * 0.8, 0, 0.05, 0]; p.trunk = go; p.lean[0] = 0.24 * go; p.run = bell(t, 0, 0.2, 2.9, 3.2)
  } },
  'move-knee-slide': { long: 3.12, clip: 'run', rest: 0.6, face: 'joy', dust: true, pose(p, t, m) {
    // three steps, a flat jump, on the knees over the ground, arms wide; then one hop, and it stands
    const far = m.room1, run = line(t, 0, 0.62), j = line(t, 0.56, 0.86), s = line(t, 0.82, 1.95), slide = 1 - (1 - s) ** 2.6, knees = bell(t, 0.62, 0.84, 2.5, 2.74), wide = bell(t, 0.66, 0.95, 2.3, 2.52), shake = t > 1.9 ? sin((t - 1.9) * 15) * exp((1.9 - t) * 2.4) : 0, up = line(t, 2.5, 2.86), sink = bell(t, 2.3, 2.46, 2.48, 2.56), land = bell(t, 2.8, 2.92, 2.94, 3.12), throwUp = bell(t, 2.46, 2.6, 2.8, 3.1)
    p.run = 1 - ramp(t, 0.5, 0.6); p.at[2] = (0.95 * (run * run * 0.6 + run * 0.4) + 1.55 * slide) * far; p.at[1] += (leap(j) * 0.17 + leap(up) * 0.16) * m.tall - m.kneel * (t < 1.5 ? j * j : 1 - up); p.air = max(bell(t, 0.56, 0.6, 0.8, 0.88), bell(t, 2.5, 2.54, 2.78, 2.88)); p.legs = clamp(knees * 4); both(p, 'leg', [-0.2 * knees, (m.fold + 0.2) * knees, 0.16 * knees])
    p.arms = max(wide, sink, throwUp); const open = snap(t, 0.8, 7) * 0.55 + 0.05, high = clamp(max(sink, throwUp)), h = mix(-0.75, 0.75, throwUp); p.armR = [mix(open + shake * 0.12, h, high), mix(-0.25, -0.3 * sink, high), 0.25, 0]; p.armL = [mix(open - shake * 0.1, h, high), mix(-0.25, -0.3 * sink, high), 0.25, 0]
    p.trunk = 1; p.lean[0] = 0.22 * p.run - 0.3 * knees * (1 - 0.35 * ramp(t, 1.9, 2.3)) * (1 - 1.7 * sink) + shake * 0.05; p.dust = s > 0 && s < 0.8 ? 1 - s : 0; p.press = leap(up) * 0.05 - bell(t, 0.84, 0.9, 0.92, 1.1) * 0.08 - land * 0.09; crouch(p, land * 0.65, m)
  } },
  'move-backflip': { long: 2.0, clip: 'idle', face: 'excited', then: [[1.15, 'joy', 0]], pose(p, t, m) {
    const dip = bell(t, 0, 0.26, 0.3, 0.42), air = line(t, 0.36, 1.06), high = leap(air), turn = soft(air) * 0.5 + air * 0.5, tuck = bell(air, 0.12, 0.38, 0.66, 0.92), land = bell(t, 1.0, 1.13, 1.17, 1.5), up = bell(t, 1.2, 1.42, 1.7, 2.0), throwUp = ramp(t, 0.28, 0.44); p.arms = clamp(max(ramp(t, 0, 0.2) * (1 - ramp(t, 1.5, 2.0)), up)); const swing = mix(mix(DOWN, DOWN - 0.1, dip), 1.05, throwUp * (1 - tuck)); both(p, 'arm', [air >= 1 ? mix(-0.25, 0.95, up) : mix(swing, -0.35, tuck), mix(-0.75 * dip, 1.0 * tuck, clamp(tuck * 1.4)), 0.2 + tuck * 0.5, 0.9 * tuck]); p.pitch = -TAU * turn; if (air >= 1) p.pitch = 0; p.at[1] += high * 0.88 * m.tall; p.legs = clamp(high * 5); p.air = clamp(high * 9); both(p, 'leg', [-1.35 * tuck, 1.7 * tuck, 0]); crouch(p, dip * 1.05 + land * 1.0, m); p.press = high * 0.03 + bell(t, 0.34, 0.42, 0.46, 0.6) * 0.12 - land * 0.12
  } }
}
export const MOVES_ALL = Object.keys(MOVES_OF)
const V = new T.Vector3(), C = new T.Vector3(), U = new T.Vector3(), X = new T.Vector3(), Z = new T.Vector3(), P = new T.Vector3(), Q = new T.Quaternion(), R = new T.Quaternion(), E = new T.Euler(), M = new T.Matrix4(), MP = new T.Matrix4(), MH = new T.Matrix4(), LEGS = [['hipR', 'kneeR'], ['hipL', 'kneeL']]
// the outermost corners of the legs and of what is on them, each as its bone sees it: name of the bone → a few places round its side view
const known = new WeakMap()
function outer(mesh) {
  if (!mesh.isSkinnedMesh) return null; const { geometry: g, skeleton: { bones, boneInverses } } = mesh; let out = known.get(g); if (out) return out; known.set(g, out = {}); const { position: p, skinIndex: { array: J }, skinWeight: { array: W } } = g.attributes, of = bones.map(b => LEGS.flat().includes(b.name) ? out[b.name] ??= Array.from({ length: 16 }, () => [-9, -1]) : null)
  for (let i = 0; i < p.count; i++) { let k = i * 4; for (let a = k + 1; a < i * 4 + 4; a++) if (W[a] > W[k]) k = a; const best = of[J[k]]; if (best) { const y = p.getY(i), z = p.getZ(i); best.forEach((b, n) => { const far = y * cos(n * PI / 8) + z * sin(n * PI / 8); if (far > b[0]) { b[0] = far; b[1] = i } }) } }
  bones.forEach((b, k) => { if (of[k]) out[b.name] = [...new Set(of[k].map(b => b[1]))].filter(i => i >= 0).map(i => new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(boneInverses[k])) }); return out
}
export class Move {
  constructor(robot, id, { up = null, ground = null, room = 9, grains } = {}) {
    this.id = MOVES_OF[id] ? id : MOVES_OF['move-' + id] ? 'move-' + id : 'cheer'; const how = this.how = MOVES_OF[this.id]; Object.assign(this, { robot, up, ground, long: how.long, t: 0, over: false, fade: 1, leaving: 0, home: new T.Vector3().copy(robot.group.position), stand: robot.group.quaternion.clone(), put: null, turned: null, said: 0 })
    const size = robot.group.scale.x, tall = robot.model.tall * size, small = robot.id === 'player-bot'; this.size = size; this.tall = tall / 1.5; this.middle = tall * 0.46; this.room1 = clamp(room / 2.5, 0, 1) * clamp(tall / 1.5, 0.6, 1.3); this.bend = small ? 1 : 0.62; this.legs(); this.was = robot.now; this.did = { lookable: robot.lookable }; robot.feel(how.face); robot.play(how.clip === 'run' && robot.moves.jog ? 'jog' : how.clip, { fade: 0.18, speed: how.clip === 'run' ? 1.25 : 1 });
    robot.props?.off(); this.hearts = how.heart ? new Hearts(robot) : null; this.grains = how.dust && this.room1 ? new Grains(robot.group.parent, grains) : null; robot.props = { off: () => { this.hearts?.off(); this.grains?.off() } }
  }
  // its legs, with the shoes: how long the thigh is; how far the shin folds back until knee and foot both lie on the ground, and how far the
  // hips come down then; how far the knee bends when one foot stands behind on its tip
  legs() {
    const { robot, size } = this, all = name => robot.group.children.flatMap(c => outer(c)?.[name] ?? []), foot = all('kneeR'), long = -robot.bone.kneeR.position.y, deep = turn => foot.reduce((d, p) => max(d, p.z * sin(turn) - p.y * cos(turn)), 0), knee = all('hipR').reduce((d, p) => max(d, -p.y - long), 0.03), tall = long + deep(0); let fold = 2.1, tip = 1.9
    while (fold < 2.9 && deep(fold) > knee + 0.012) fold += 0.04; while (tip > 0.5 && long * cos(0.35) + deep(tip) < tall) tip -= 0.04; Object.assign(this, { thigh: long * size, fold, toe: tip - 0.35, kneel: (tall - long * cos(0.2) - max(knee, deep(fold))) * size })
  }
  // how high over the place where the robot stands the lowest corner of its legs is, seen along `up` (in the frame of the robot)
  low(up) {
    const { bone, mesh, group } = this.robot; let y = 9; MP.identity(); for (let b = bone.pelvis; b && b !== mesh; b = b.parent) { b.updateMatrix(); MP.premultiply(b.matrix) } const see = (name, m) => { for (const c of group.children) for (const p of outer(c)?.[name] ?? []) y = min(y, V.copy(p).applyMatrix4(m).multiply(mesh.scale).dot(up)) }
    for (const [hip, knee] of LEGS) { bone[hip].updateMatrix(); bone[knee].updateMatrix(); see(hip, MH.multiplyMatrices(MP, bone[hip].matrix)); see(knee, MH.multiply(bone[knee].matrix)) } return y * this.size
  }
  // stop now: the body comes back on its feet from wherever it is
  end() { if (!this.leaving && !this.way) { this.leaving = 1e-6; const p = this.now(); this.gone = 0.28 + max(0, p.at[1]) * 0.25; this.whole = p.pitch < -PI * 0.6 ? -TAU : 0; this.homeward(p) } return this }
  now() { const p = still(); this.how.pose(p, min(this.t, this.long), this); return p }
  // the way home: turn, run, turn on in the same direction until it looks where it looked before. x, z, yaw: where it is now
  homeward({ at: [x, , z], yaw }) {
    const far = Math.hypot(x, z); if (far < 0.35) return false; yaw %= TAU; const to = Math.atan2(-x, -z), turn = ((to - yaw) % TAU + TAU) % TAU, left = turn < PI + 0.01; /* (by the shorter side) */ const there = yaw + (left ? turn : turn - TAU), end = left ? TAU * Math.ceil(there / TAU - 1e-3) : TAU * floor(there / TAU + 1e-3)
    this.way = { t: 0, long: 0.55 + far / 2.4, x, z, yaw, there, end }; this.robot.play(this.robot.moves.jog ? 'jog' : 'run', { fade: 0.2, speed: 1.35 }); this.doing = 'home'; return true
  }
  // … and where that is after a while, laid over a pose
  along(p, dt) { const o = this.way, t = o.t = min(o.long, o.t + dt), k = 1 - ramp(t, 0.12, o.long - 0.12); p.at[0] = o.x * k; p.at[2] = o.z * k; p.yaw = o.yaw + (o.there - o.yaw) * ramp(t, 0, 0.42) + (o.end - o.there) * ramp(t, o.long - 0.45, o.long); p.run = bell(t, 0, 0.15, o.long - 0.3, o.long); if (t > o.long - 0.3 && this.doing === 'home') { this.doing = 'rest'; this.robot.play('idle', { fade: 0.3 }) } }
  update(dt) {
    if (this.over) return false; const { robot, how, long } = this, { group } = robot
    // whoever placed the robot since the last picture is right: the move adds to that
    if (!this.put || group.position.distanceToSquared(this.put) > 1e-10) this.home.copy(group.position); if (!this.turned || abs(group.quaternion.dot(this.turned)) < 1 - 1e-9) this.stand.copy(group.quaternion)
    if (this.leaving) this.leaving += dt; else this.t += dt; const w = this.leaving ? 1 - soft(this.leaving / this.gone) : 1, t = min(this.t, long); if (t >= long && !this.way) this.homeward(this.now()); if (this.way ? this.way.t >= this.way.long : t >= long || w <= 0) return this.finish()
    for (const [i, [at, face, long]] of (how.then ?? []).entries()) if (t >= at && this.said <= i) { this.said = i + 1; robot.feel(face, long) } if (t > (how.rest ?? long - 0.42) && !this.doing) { this.doing = 'rest'; if (how.clip === 'run') robot.play('idle', { fade: how.rest ? 0.2 : 0.35 }) }
    const p = this.now(); if (this.way) this.along(p, dt); this.pose(p, w); if (this.hearts) this.hearts.update(line(t, ...how.heart), w, dt); if (this.grains) this.grains.fly(dt, (p.dust ?? 0) * w, P.addScaledVector(U, 0.01), U, X, Z, this.size, robot.mesh.layers.mask); return true
  }
  // puts the body into a pose. w: how much of it (who runs home is at its place and turned in any case)
  pose(p, w) {
    const { robot } = this, { group, bone } = robot, g = this.way ? 1 : w; U.copy(this.up ?? Y).normalize(); Z.set(0, 0, 1).applyQuaternion(this.stand); X.crossVectors(U, Z).normalize(); Z.crossVectors(X, U)
    P.copy(this.home).addScaledVector(X, p.at[0] * g).addScaledVector(Z, p.at[2] * g); if (this.ground && (p.at[0] || p.at[2])) this.ground(P, U)
    // arms, legs, trunk over what the clip does
    const lay = (b, q, much) => { if (b && much > 0) b.quaternion.slerp(q, min(1, much)) }, arm = (s, S, F, a, much) => { E.set(0, -s * a[1], s * a[0], 'YZX'); lay(S, Q.setFromEuler(E), much); E.set(0, -s * a[3], s * a[2], 'YZX'); lay(F, Q.setFromEuler(E), much) }, leg = (s, H, K, l, much) => { lay(H, Q.setFromEuler(E.set(l[0], 0, s * l[2], 'XYZ')), much); lay(K, Q.setFromEuler(E.set(l[1], 0, 0, 'XYZ')), much) }
    const A = p.arms * w, L = p.legs * w; if (p.only !== 'R') arm(1, bone.armS, bone.armE, p.armL, A); if (p.only !== 'L') arm(-1, bone.cardS, bone.cardE, p.armR, A); leg(1, bone.hipR, bone.kneeR, p.legL, L); leg(-1, bone.hipL, bone.kneeL, p.legR, L); if (p.trunk) bone.body.quaternion.multiply(Q.setFromEuler(E.set(p.lean[0] * w, p.lean[1] * w, p.lean[2] * w, 'YXZ'))); if (p.press) { const k = p.press * w; robot.mesh.scale.x *= 1 - k * 0.5; robot.mesh.scale.y *= 1 + k; robot.mesh.scale.z *= 1 - k * 0.5 }
    // the whole body turns about its middle (and who is stopped upside down turns on, not back)
    Q.setFromEuler(E.set(mix(this.whole ?? 0, p.pitch, w), p.yaw * g, p.roll * w, 'YXZ')); C.set(0, this.middle, 0).applyQuaternion(Q); C.set(-C.x, this.middle - C.y + p.at[1] * w, -C.z)
    // the legs on the ground: down to it (but who runs may leave it for a moment), and never into it. At both ends of the move the clip counts
    const hold = (this.way ? 1 - ramp(this.way.t, this.way.long - 0.15, this.way.long) : bell(this.t, 0, 0.1, this.long - 0.15, this.long) * clamp(w * 3)) * (1 - p.air * w); if (hold > 0) { const gap = -C.y - this.low(X2.set(0, 1, 0).applyQuaternion(R.copy(Q).invert())); C.y += (gap > 0 ? gap : gap * (1 - p.run)) * hold }
    R.copy(this.stand); if (this.up) R.setFromRotationMatrix(M.makeBasis(X, U, Z)); group.position.copy(P).addScaledVector(X, C.x).addScaledVector(U, C.y).addScaledVector(Z, C.z); group.quaternion.copy(R).multiply(Q); this.put = (this.put ?? new T.Vector3()).copy(group.position); this.turned = (this.turned ?? new T.Quaternion()).copy(group.quaternion)
  }
  finish() { this.over = true; const { robot, how } = this; robot.props?.off(); robot.props = null; if (how.clip === 'run' && !this.doing) robot.play('idle', { fade: 0.3 }); if (robot.now === how.face || how.then?.some(([, f]) => f === robot.now)) robot.feel(this.was ?? 'happy'); robot.lookable = this.did.lookable; this.way = null; this.whole = 0; this.pose({ ...still(), air: 1 }, 1); return false }
}
const Y = new T.Vector3(0, 1, 0), X2 = new T.Vector3()
export const celebrate = (robot, id, how) => new Move(robot, id, how)
