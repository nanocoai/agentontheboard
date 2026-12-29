// SPDX-License-Identifier: Apache-2.0
// One robot on the ring. Somebody says where its middle is and what it does: the rules of the game, the plan of a match, or its own
// head at home. The body follows: feet that stand still on the grass while the body goes over them, a leg that meets the ball in the
// right moment, a body that leans, tumbles and flies. All models can do it: how long their legs are is measured once.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { spring } from '../engine/robots.js'
import { HIP, R } from '../play/soccer.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, sin, sqrt } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }, turnBy = (a, b) => atan2(sin(b - a), cos(b - a)), near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), part = x => x - floor(x)
export const tall = id => id === 'player-bot' ? 1.4 : 1.07 // so many times as large as in their file: about 1.7 m, all of them
// ---- what is measured on a model: the two bones of a leg, the sole, how broad the shoes, how deep the back, how thick the body
const known = new WeakMap()
function measure(m) {
  let s = known.get(m.root); if (s) return s; const { position: P, skinIndex: J, skinWeight: W } = m.g.attributes, at = n => m.bones.findIndex(b => b.name === n), knee = at('kneeR'), body = at('body'), of = i => { let b = 0; for (let k = 1; k < 4; k++) if (W.array[i * 4 + k] > W.array[i * 4 + b]) b = k; return J.array[i * 4 + b] }
  const y0 = -m.bones[knee].at[1], ky = m.bones[at('pelvis')].at[1] + m.bones[at('hipR')].at[1] - y0, shoe = [9, -9, 9, -9]; let back = 0, thick = 0, high = 0; for (let i = 0; i < P.count; i++) { const b = of(i), x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (b === knee && y < 0.03) { shoe[0] = min(shoe[0], x); shoe[1] = max(shoe[1], x); shoe[2] = min(shoe[2], z); shoe[3] = max(shoe[3], z) } else if (b === body) { high = max(high, y); if (abs(x) < 0.12 && y > 0.5 && y < 0.9) back = min(back, z); if (y < 1.2) thick = max(thick, hypot(x, z)) } }
  const fore = (shoe[2] + shoe[3]) / 2; s = { up: y0, low: hypot(ky, fore), bent: atan2(fore, ky), side: abs(m.bones[at('hipR')].at[0]), sole: V(0, -ky, fore), wide: (shoe[1] - shoe[0]) / 2, hips: m.bones[at('pelvis')].at[1], back, thick: thick * 0.86, high, floor: m.bones[at('pelvis')].at[1] }; known.set(m.root, s); return s
}
// ---- a leg of two bones, worked out in the space of the hips. k: 0 the one that kicks, 1 the other one. to: where the sole goes.
const A = V(), D = V(), E = V(), X = V(), Y = V(), Z = V(), K = V(), qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), M = new T.Matrix4()
function leg(b, L, k, to, out = 0) {
  const hip = k ? b.bone.hipR : b.bone.hipL, knee = k ? b.bone.kneeR : b.bone.kneeL, pel = b.bone.pelvis; qa.copy(pel.quaternion).invert(); A.copy(to).sub(pel.position).applyQuaternion(qa).sub(hip.position)
  let l = A.length(); const s = clamp(l / ((L.up + L.low) * 0.985), 1, 1.3), a = L.up * s, c = L.low * s; l = clamp(l, abs(a - c) + 0.004, (a + c) * 0.9992); D.copy(A).normalize(); E.set(out, 0.15, 1); E.addScaledVector(D, -E.dot(D)).normalize()
  const u = (a * a + l * l - c * c) / (2 * l), h = sqrt(max(0, a * a - u * u)); X.crossVectors(E, D).normalize(); K.copy(D).multiplyScalar(u).addScaledVector(E, h)
  Y.copy(K).multiplyScalar(-1 / a); Z.crossVectors(X, Y); hip.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); hip.scale.y = s
  Y.copy(D).multiplyScalar(l).sub(K).multiplyScalar(-1 / c).applyAxisAngle(X, L.bent); Z.crossVectors(X, Y); knee.quaternion.copy(qb.copy(hip.quaternion).invert()).multiply(qc.setFromRotationMatrix(M.makeBasis(X, Y, Z)))
}
function sole(b, L, k, out) { const hip = k ? b.bone.hipR : b.bone.hipL, knee = k ? b.bone.kneeR : b.bone.kneeL, pel = b.bone.pelvis; return out.copy(L.sole).applyQuaternion(knee.quaternion).add(knee.position).multiply(hip.scale).applyQuaternion(hip.quaternion).add(hip.position).applyQuaternion(pel.quaternion).add(pel.position) }
// ---- an arm that reaches for a place in the world
const A1 = V(), B1 = V(), C1 = V(), D1 = V(), E1 = V(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), at = o => V().setFromMatrixPosition(o.matrixWorld)
const swing = (bone, was, to, much) => { q1.setFromUnitVectors(was.normalize(), to.normalize()); bone.parent.getWorldQuaternion(q2); const q = q2.clone().invert().multiply(q1).multiply(q2).multiply(bone.quaternion); bone.quaternion.slerp(q, much); bone.updateWorldMatrix(false, true) }
export function reach(shoulder, elbow, hand, to, out, much = 1, long = 1) {
  for (const j of [elbow, hand]) { j.rest0 ??= j.position.clone(); j.position.copy(j.rest0) } shoulder.updateWorldMatrix(true, true); A1.copy(at(shoulder)); let a = A1.distanceTo(at(elbow)), b = at(elbow).distanceTo(at(hand)); D1.copy(to).sub(A1); const want = D1.length(), k = clamp(want / (a + b) * 1.002, 1, long); if (k > 1.001) { for (const j of [elbow, hand]) j.position.multiplyScalar(k); shoulder.updateWorldMatrix(false, true); a *= k; b *= k }
  const far = clamp(want, abs(a - b) + 1e-3, (a + b) * 0.9995); D1.normalize(); const u = (a * a - b * b + far * far) / (2 * far), h = sqrt(max(0, a * a - u * u)); E1.copy(out).addScaledVector(D1, -out.dot(D1)).normalize(); B1.copy(A1).addScaledVector(D1, u).addScaledVector(E1, h); C1.copy(A1).addScaledVector(D1, far)
  swing(shoulder, at(elbow).sub(A1), B1.clone().sub(A1), much); const e = at(elbow); swing(elbow, at(hand).sub(e), C1.clone().sub(e), much)
}
const F = V(), R1 = V(), G = V(), H = V(), J = V(), ql = new T.Quaternion(), qs = new T.Quaternion(), eul = new T.Euler(), RUNS = new Set(['jog', 'run', 'sprint', 'dribble', 'walk', 'airplane'])
// what a robot without that move does instead
const LIKE = { jog: 'run', sprint: 'run', pass: 'kick', header: 'throw' }, STRIKES = { shoot: 0.285, pass: 0.245, kick: 0.27 }
// a body that nobody drives stands here, like a player of the rules who has nothing to do
export const still = () => ({ act: 'run', at: 0, g: 1, ux: 0, uy: 1, fx: 0, fy: 1, vx: 0, vy: 0, vz: 0, b: -1, jet: 0, load: 0, leg: 0, aim: 0, early: 0, hx: 0, hy: 0, big: 1 })
let count = 0
export class Body {
  // id: a model. dress: other colours for its paints. i: its seat in a game (0 to 7), or -1
  constructor(kit, id, { dress = null, i = -1 } = {}) {
    const b = this.b = kit.make(id, { dress }); this.kit = kit; this.id = id; this.i = i; this.no = count++; this.L = measure(b.model); this.S0 = tall(id); this.player = id === 'player-bot'; const frame = this.frame = new T.Group(); frame.name = 'robot ' + this.no; frame.add(b.group); b.breath = 1
    Object.assign(this, { u: V(0, 1, 0), f: V(0, 0, 1), x: V(1, 0, 0), a: 0, yaw: 0, c: V(), v: V(), over: V(), big: 1, lean: [0, 0], was: [0, 0], acc: [0, 0], spin: V(), dip: { x: 0, v: 0 }, sway: [{ x: 0, v: 0 }, { x: 0, v: 0 }], flame: 0, party: '', glad: 0, act: '', mode: '', since: 0, time: this.no * 1.7, moodFor: 0, T: max(0, i) >> 2, p: still() })
    this.feet = [0, 1].map(k => ({ k, at: V(k ? 0.12 : -0.12, 0, 0), plant: V(), on: false, err: V(), step: -1, start: V(), world: V() }))
  }
  // the jetpack, on the back of whoever plays
  wing() { if (this.jet) return this.jet; const j = this.jet = this.kit.thing('jetpack'); if (this.player) { j.position.set(0, 0.42, -0.17); j.scale.setScalar(0.8) } else { j.position.set(0, 0.56, this.L.back - 0.02); j.scale.setScalar(1.05) } this.b.bone.body.add(j); return j }
  show(on) { this.frame.visible = on }
  // Other colours, and its own ones again. A player has a shape of his own (kit.make), and each new paint goes over the old one in it. A new
  // shape for every game would stay on the graphics card; and whoever puts shoes on these feet (club/things.js) starts from this one
  paint(dress) {
    const { kit, b: { model } } = this, key = JSON.stringify(dress ?? null); if (key === this.painted) return; this.painted = key; const m = kit.models[this.id], { tint } = model.g.attributes; tint.array.set((dress ? kit.dressed(m, dress) : m.g).attributes.tint.array); tint.needsUpdate = true
  }
  // from the world to the space of the feet, and back
  into(p, out) { out.copy(p).sub(this.frame.position); return out.set(out.dot(this.x), out.dot(this.u), out.dot(this.f)) }
  outof(p, out) { return out.copy(this.frame.position).addScaledVector(this.x, p.x).addScaledVector(this.u, p.y).addScaledVector(this.f, p.z) }
  // a place in its own space, laid down on the bent grass; up: which way is up there
  onto(p, up) { this.outof(p, F); const l = hypot(F.x, F.y) || 1; F.x *= R / l; F.y *= R / l; if (up) { G.set(-F.x / R, -F.y / R, 0); up.set(G.dot(this.x), G.dot(this.u), G.dot(this.f)) } this.into(F, p) }
  // a victory move has carried it a little: there is its middle in this picture (mid), and its name goes with it
  carried() { const { b, big, u } = this; this.outof(b.group.position, this.over).addScaledVector(u, 1.75 * big + 0.25); F.set(b.group.position.x, 0, b.group.position.z); this.mid = this.outof(F, this.there ??= V()).addScaledVector(u, HIP * big) }
  // p: what it does, as the rules tell it. c: where its middle is drawn. all: what everybody shares { game, ball, balls, last }.
  // k: how much of the newest tick is over (-1 to 0)
  follow(p, c, all, k, dt) {
    const m = this, { b } = m, { game } = all, big = m.big = p.big, fresh = m.act !== p.act || p.at < m.at - 2, free = !['swing', 'slide', 'tumble', 'dive', 'lie'].includes(p.act), jumped = m.c.distanceToSquared(c) > 9; m.p = p; m.at = p.at; m.time += dt; m.since = fresh ? 0 : m.since + dt; m.c.copy(c); m.mid = null; m.all = all; const tick = max(0, p.at + k)
    // where its up is, where it looks
    { const want = p.g ? atan2(c.x, -c.y) : atan2(-p.ux, p.uy); m.a = p.g && !jumped ? m.a + turnBy(m.a, want) * (1 - exp(-dt * 60)) : jumped ? want : m.a + turnBy(m.a, want) * (1 - exp(-dt * 26)) } const yaw = atan2(p.fx, p.fy); m.yaw = jumped ? yaw : m.yaw + turnBy(m.yaw, p.act === 'dive' ? m.yaw : yaw) * (1 - exp(-dt * (p.slow ?? 24)))
    const sa = sin(m.a), ca = cos(m.a), sy = sin(m.yaw), cy = cos(m.yaw); m.u.set(-sa, ca, 0); m.f.set(ca * cy, sa * cy, sy); m.x.set(ca * sy, sa * sy, -cy); m.frame.quaternion.setFromRotationMatrix(M.makeBasis(m.x, m.u, m.f)); m.frame.position.copy(c).addScaledVector(m.u, -HIP * big); m.over.copy(c).addScaledVector(m.u, (1.75 * big - HIP * big) + 0.25)
    m.v.set(p.vx, p.vy, p.vz); const vf = m.v.dot(m.f), vx = m.v.dot(m.x), vu = m.v.dot(m.u), speed = hypot(vf, vx), S = m.S0 * big
    // it leans into its run, into a curve and into a stop
    if (dt > 0) { const e = 1 - exp(-dt * 13); m.acc[0] += (clamp((vf - m.was[0]) / max(dt, 0.008), -50, 50) - m.acc[0]) * e; m.acc[1] += (clamp((vx - m.was[1]) / max(dt, 0.008), -50, 50) - m.acc[1]) * e; m.was[0] = vf; m.was[1] = vx }
    const away = p.act === 'dash' ? 0.42 : 0, pitch = p.g ? clamp(m.acc[0] * 0.011, -0.4, 0.3) + clamp(vf * 0.021, -0.1, 0.2) + away - (p.b >= 0 && p.act === 'run' ? 0.24 : 0) : clamp(vf * 0.05, -0.5, 0.75) * (p.jet ? 1 : 0.55), roll = p.g ? clamp(m.acc[1] * 0.016, -0.42, 0.42) + vx * 0.012 : clamp(vx * 0.06, -0.6, 0.6); m.lean[0] = near(m.lean[0], free ? pitch : 0, 11, dt); m.lean[1] = near(m.lean[1], free ? roll : 0, 11, dt)
    m.move(p, all, tick, fresh, speed, vu, dt); const { spin } = m
    ql.setFromEuler(eul.set(m.lean[0], 0, -m.lean[1], 'YXZ')); qs.setFromEuler(eul.set(spin.x, spin.y, spin.z, 'YXZ')); H.set(0, HIP * big, 0); G.copy(H).applyQuaternion(qs).multiplyScalar(-1).add(H).applyQuaternion(ql); b.group.position.copy(G); b.group.quaternion.copy(ql).multiply(qs); b.group.scale.setScalar(S)
    // eyes on the ball, or on whoever did it
    m.into(m.aim ?? all.ball, J); b.lookAt(J); b.lookable = p.act === 'tumble' || p.blind ? 0 : 1; m.looks(p, game, dt); b.update(dt)
    // the knees give when it lands
    spring(m.dip, m.crouch ?? 0, dt, 260, 21); b.bone.pelvis.position.y += clamp(m.dip.x, -0.15, 0.035); { const sx = spring(m.sway[0], clamp(-m.acc[0] * 0.022 - vf * 0.03 + vu * 0.02, -0.9, 0.9), dt, 150, 7), sz = spring(m.sway[1], clamp(m.acc[1] * 0.022, -0.8, 0.8), dt, 150, 7); b.feeler.quaternion.setFromEuler(eul.set(sx, 0, sz, 'XYZ')) }
    m.stand(p, game, tick, speed, vf, vx, vu, S, dt)
    if (p.act === 'hold' || m.hug > 0) m.hold(all); if (p.hands) m.point(p.hands)
    m.flame = near(m.flame, p.jet ? 1 : 0, p.jet ? 26 : 12, dt); m.act = p.act
  }
  // the body as a few rounded sticks: this is the shape of its shadow under the lamp. The most important ones first.
  sticks() {
    const m = this, B = m.b.bone, S = m.S0 * m.big, l = m.rods ??= Array.from({ length: 9 }, () => [V(), V(), 0]), Q = B.body.matrixWorld, to = (o, v) => v.setFromMatrixPosition(o.matrixWorld), rod = (k, r, x0, y0, z0, x1, y1, z1) => { l[k][0].set(x0, y0, z0).applyMatrix4(Q); l[k][1].set(x1, y1, z1).applyMatrix4(Q); l[k][2] = r * S }; m.frame.updateMatrixWorld(true)
    if (m.player) { rod(0, 0.262, -0.045, 0.64, 0, 0.045, 0.64, 0); rod(1, 0.135, 0, 0.03, 0, 0, 0.27, 0); rod(4, 0.1, 0, 0.27, -0.2, 0, 0.46, -0.2) } else { const { thick, high, hips } = m.L, r = min(thick, (high - hips) * 0.42), y0 = r - 0.05, y1 = max(y0 + 0.02, high - hips - r), w = max(0.02, thick - r * 0.92); rod(0, r, -w, y1, 0, w, y1, 0); rod(1, r, -w, y0, 0, w, y0, 0); rod(4, 0.12, 0, y0, m.L.back * 0.8, 0, y1, m.L.back * 0.8) }
    m.feet.forEach((f, k) => { const [hip, knee] = k ? [B.hipR, B.kneeR] : [B.hipL, B.kneeL], T1 = l[2 + k], S1 = l[7 + k]; to(hip, T1[0]); S1[1].copy(f.world).addScaledVector(m.u, 0.05 * S); T1[2] = 0.062 * S; S1[2] = 0.056 * S; if (phone) T1[1].copy(S1[1]); else { to(knee, T1[1]); S1[0].copy(T1[1]) } })
    to(B.armS, l[5][0]); to(B.hand, l[5][1]); to(B.cardS, l[6][0]); to(B.cards, l[6][1]); l[5][2] = l[6][2] = 0.047 * S; return l
  }
  // which move of the puppet, and how far in it
  move(p, all, tick, fresh, speed, vu, dt) {
    const m = this, { b } = m, { game } = all, like = n => b.moves[n] ? n : LIKE[n] ?? 'idle', { spin } = m
    const now = (name, t, fade = 0.07) => { const n = like(name); if (b.doing !== n) b.play(n, { fade, speed: 0, loop: false }); const c = b.clips.at(-1); c.speed = 0; c.loop = false; c.t = min(t, c.m.long - 1e-3) }, go = (name, speed = 1, fade = 0.16) => { const n = like(name); if (b.doing !== n) b.play(n, { fade, speed, loop: true, from: random() }); else { const c = b.clips.at(-1); c.speed = speed; c.loop = true } }, back = (r = 9) => { for (const k of ['x', 'y', 'z']) { spin[k] = turnBy(0, spin[k]); spin[k] = near(spin[k], 0, r, dt) } }
    m.kick = null; m.legs = true; m.hug = 0; m.crouch = 0
    if (p.free || m.free) { m.legs = false; back(9); return } // a victory move has the puppet (club/moves.js)
    // ---- somebody else than the rules knows what it does: a move by its name, its legs on the grass or as the move has them
    if (p.clip) { const n = like(p.clip); if (p.when !== undefined) now(n, p.when, p.fade ?? 0.2); else if (p.once) { if (b.doing !== n || fresh || m.nth !== p.nth) { m.nth = p.nth; b.play(n, { fade: p.fade ?? 0.2, speed: p.rate ?? 1, loop: false, again: true }) } } else go(n, p.rate ?? 1, p.fade ?? 0.25); m.legs = !p.loose; m.crouch = p.low ?? 0; if (p.turn) for (const [i, k] of ['x', 'y', 'z'].entries()) spin[k] = near(spin[k], p.turn[i], p.soon ?? 9, dt); else back(p.soon ?? 9); return }
    if (p.act === 'swing') {
      if (p.b >= 0) m.ballAt = p.b; if (fresh) { m.hit = null; const q = all.balls?.[m.ballAt ?? 0] ?? all.ball; m.into(q, J); m.way = p.way ?? (!p.g ? J.y - HIP * m.big > 0.35 * m.big ? J.z < 0.05 ? 'overhead' : 'header' : 'volley' : p.early === 9 ? p.aim < 0 ? 'throw' : 'punt' : p.aim < 0 ? 'pass' : 'shot') }
      const w = m.way, t = tick < 4 ? tick / 4 : 1, after = max(0, tick - 4) / 60
      if (w === 'header') { if (b.moves.header) now('header', tick < 4 ? mix(0.12, 0.31, t) : 0.31 + after * 1.2, 0.05); else now('cheer', 0.2 + after, 0.05); spin.x = tick < 4 ? mix(-0.45, 0.35, t * t) : 0.35 * exp(-after * 7) }
      else if (w === 'overhead') { now('shoot', tick < 4 ? mix(0.18, 0.285, t) : 0.285 + after, 0.04); const u = clamp(tick / 18); spin.x = -TAU * (tick < 4 ? 0.3 * t : 0.3 + 0.7 * soft(0, 1, (u - 0.222) / 0.778)); m.kick = [t, after, 0.9] }
      else if (w === 'throw') now('throw', tick < 4 ? mix(0.26, 0.4, t) : 0.4 + after, 0.04)
      else if (w === 'punt') { now('punt', tick < 4 ? mix(0.3, 0.41, t) : 0.41 + after, 0.04); m.kick = [t, after, 1.2] }
      else { const s = w === 'shot' || w === 'volley', n = like(s ? 'shoot' : 'pass'), hit = STRIKES[n]; now(n, tick < 4 ? mix(hit - (p.strike ?? 0.1), hit, t) : hit + after * (s ? 1.1 : 1.3), p.strike ? 0.1 : 0.04); m.kick = [t, after, s ? 1 : 0.5]; if (w === 'volley') spin.z = -0.55 * sin(min(1, tick / 16) * PI); else back(12) }
      return
    }
    if (p.act === 'slide') { now('tackle', tick < 7 ? mix(0.06, 0.4, tick / 7) : tick < 23 ? 0.4 + (tick - 7) * 0.012 : mix(0.8, 1.16, (tick - 23) / 11), 0.06); m.legs = false; back(16); return }
    if (p.act === 'tumble') { // over and over, then sitting up with a laugh
      const u = tick / 66, roll = 1 - (1 - clamp(u / 0.62)) ** 2.2, side = m.no % 2 ? 1 : -1; if (fresh) { m.rolls = all.hard > 10 ? 2 : 1; m.sideways = random() * 0.6 - 0.3 } spin.x = roll * TAU * (m.rolls ?? 1); spin.z = sin(roll * PI) * (m.sideways ?? 0) * side; now('fall', u < 0.5 ? mix(0.25, 0.6, u / 0.5) : u < 0.7 ? 0.6 + (u - 0.5) : mix(0.8, 1.36, (u - 0.7) / 0.3), 0.08); m.legs = false; m.crouch = u < 0.6 ? 0.02 : 0; return }
    if (p.act === 'dive') { const u = tick / 46, d = turnBy(m.yaw, atan2(p.fx, p.fy)), over = (u < 0.2 ? soft(0, 1, u / 0.2) : u < 0.62 ? 1 : 1 - soft(0.62, 1, u)) * 1.42; spin.x = cos(d) * over; spin.z = sin(d) * -over; now('dive', u < 0.2 ? mix(0.16, 0.34, u / 0.2) : u < 0.62 ? 0.5 : mix(0.95, 1.85, (u - 0.62) / 0.38), 0.05); m.legs = u > 0.7; m.hug = all.balls?.[0] && u < 0.62 ? 0.8 : 0; return }
    if (p.act === 'thud') { const u = tick / 22; back(14); now('tackle', 0.12, 0.05); m.crouch = -0.13 * (1 - soft(0.45, 1, u)); spin.x = 0.5 * (1 - soft(0.4, 1, u)) * soft(0, 0.15, u); return }
    if (p.act === 'hold') { back(); go('hold'); return }
    if (!p.g) { const up = p.jet || game.pull < 0.5; back(p.jet ? 5 : 8); if (up) go('airplane', 0.6, 0.2); else if (vu > 1.5 && b.moves.header) now('header', 0.2, 0.1); else go('airplane', 0.3, 0.25); return }
    back(12)
    const joy = game.phase === 'goal' || game.phase === 'end'
    if (joy && m.party) { if (speed > 1.2) this.runs(m.party === 'joy' ? 'airplane' : 'jog'); else go(m.dance ?? (m.party === 'joy' ? 'cheer' : 'complain'), 1, 0.2); if (m.party === 'joy' && m.dance === 'kneeslide' && speed < 1.2) m.legs = false; return }
    if (speed > 0.35) { this.runs(p.b >= 0 && speed < 5.4 ? 'dribble' : speed < 3.1 ? 'jog' : speed < 5.4 ? 'run' : 'sprint'); if (p.load > 4) m.crouch = -0.03; return }
    if (game.phase === 'ready') { go(m.keeper ? 'keeper' : 'idle', 1.2); m.crouch = -0.02 - 0.02 * abs(sin(m.time * 5 + m.no)); return }
    go(m.keeper ? 'keeper' : 'idle', 1)
  }
  // the arms run with the steps
  runs(name) { const { b } = this, n = b.moves[name] ? name : LIKE[name] ?? 'run'; if (b.doing !== n) b.play(n, { fade: 0.13, speed: 0, loop: true, from: 0 }); for (const c of b.clips) if (RUNS.has(c.name)) { c.speed = 0; c.loop = true; c.t = part(this.leg + 0.29) * c.m.long } if (n === 'airplane') b.clips.at(-1).t = part(this.time * 0.9) * b.moves.airplane.long }
  // ---- where the soles go
  stand(p, game, tick, speed, vf, vx, vu, S, dt) {
    const m = this, { b, big, L } = m, long = (0.9 + 0.33 * speed) * big, step = 1 / 60, broad = m.player ? 1 : 1.18; m.leg = part(p.leg + (tick - p.at) * speed * step / long + 2)
    const mode = !m.legs ? 'clip' : !p.g ? 'air' : speed > 0.35 && p.act !== 'thud' ? 'run' : 'stand', turned = mode !== m.mode, reachOf = 0.25 * big, share = clamp(2 * reachOf / long, 0.1, 0.52)
    for (const f of m.feet) {
      const { k } = f, side = k ? 1 : -1, to = R1
      if (mode === 'clip') { sole(b, L, k, f.at); f.at.multiplyScalar(S).applyQuaternion(b.group.quaternion).add(b.group.position); f.on = false; f.err.set(0, 0, 0); (k ? b.bone.hipR : b.bone.hipL).scale.y = 1; m.outof(f.at, f.world); continue }
      if (mode === 'run') {
        const dx = vx / speed, dz = vf / speed, q = part(m.leg + (k ? 0.5 : 0) - 0.04), wide = side * mix(0.12, 0.085, clamp(speed / 6)) * big * broad
        if (q < share) { const want = reachOf * (1 - 2 * q / share); if (!f.on || turned) { f.on = true; F.set(wide * abs(dz) + dx * want, 0, side * wide * dx * 0 + dz * want); m.outof(F, f.plant); ground(f.plant, p.lift); f.fresh = true } m.into(f.plant, to); const l = hypot(to.x, to.z), most = reachOf * 1.5; if (l > most) { to.x *= most / l; to.z *= most / l } to.y = max(0, to.y) }
        else { f.on = false; const r = (q - share) / (1 - share), c = cos(PI * r), up = (0.075 + 0.034 * min(speed, 8)) * big * sin(PI * r) ** 0.85 * (1 + 0.6 * c); to.set(wide * abs(dz) - dx * c * reachOf, up, -dz * c * reachOf * (r > 0.5 ? 1.12 : 1)) }
      } else if (mode === 'stand') {
        const w = p.wide ?? 1; F.set(side * (m.player ? 0.13 * big : L.side * S) * w, 0, L.sole.z * S + side * (p.stagger ?? 0)); // straight down from the hip: the soles lie flat
        if (p.act === 'thud') F.set(side * 0.24 * big, 0, side * 0.12 * big); if (!f.on) { f.on = true; f.step = -1; m.outof(F, f.plant); ground(f.plant, p.lift) } m.into(f.plant, to); const off = hypot(to.x - F.x, to.z - F.z), other = m.feet[1 - k]
        if (f.step < 0 && off > 0.15 * big && (other.step < 0 || off > 0.4 * big)) { f.step = 0; f.start.copy(to) }
        if (f.step >= 0) { f.step += dt / 0.15; if (f.step >= 1) { f.step = -1; m.outof(F, f.plant); ground(f.plant, p.lift); to.copy(F) } else { const u = f.step * f.step * (3 - 2 * f.step); to.lerpVectors(f.start, F, u); to.y = 0.07 * big * sin(PI * f.step); m.outof(to, f.plant) } } to.y = max(0, to.y)
      } else { // in the air: knees up, a slow scissor, feet that look for the ground
        f.on = false; const w = m.time * (p.jet ? 9 : game.pull < 0.5 ? 6.5 : 4) + m.no, wave = sin(w + (k ? PI : 0)), up = clamp(vu / 7), down = clamp(-vu / 8); to.set(side * 0.11 * big * broad, (0.1 + 0.13 * up * (k ? 0.4 : 1) - 0.07 * down + 0.03 * wave) * big, ((k ? 0.09 : -0.13) * (0.4 + 0.6 * up) + wave * (p.jet || game.pull < 0.5 ? 0.13 : 0.05) - 0.06 * up) * big) }
      if (turned) f.err.copy(f.at).sub(to); if (f.err.lengthSq() > 1e-7) { f.err.multiplyScalar(exp(-dt * 19)); to.add(f.err) }
      // a foot that somebody else moves: it keeps a ball up. [place in the world, how much]
      if (p.foot && p.foot[2] === k && p.foot[1] > 0) { m.into(p.foot[0], J); to.lerp(J, p.foot[1]); f.on = false }
      // the leg that meets the ball
      if (m.kick && k === 0) { const [t, after, hard] = m.kick, q = m.all.balls?.[m.ballAt ?? 0] ?? m.all.ball; if (t < 1 || !m.hit) { m.into(q, J); if (J.length() > 1.2 * big) J.setLength(0.7 * big); m.hit ??= V(); m.hit.copy(J); m.hit.z -= 0.15; m.hit.y -= 0.05; F.set(-0.12 * big, 0.34 * hard * big, -0.42 * big); if (p.strike) { const go = clamp((t - 0.6) / 0.4); to.lerp(F, soft(0, 0.6, t)); to.lerp(m.hit, go * go) } else to.lerpVectors(F, m.hit, t * t) } else { const u = clamp(after / 0.09), r = clamp((after - 0.06) / 0.2); F.copy(m.hit).add(J.set(0.06, 0.38 * hard, 0.3 * hard).multiplyScalar(big)); to.lerp(J.lerpVectors(m.hit, F, 1 - (1 - u) ** 2), 1 - r * r * (3 - 2 * r)) } f.on = false; f.err.set(0, 0, 0); m.mode = 'kick' }
      f.at.copy(to); m.outof(to, f.world); to.sub(b.group.position).applyQuaternion(qa.copy(b.group.quaternion).invert()).multiplyScalar(1 / S); leg(b, L, k, to, side * 0.12)
    }
    if (!(m.kick && m.mode === 'kick')) m.mode = mode
  }
  // both hands on the ball
  hold(all) { const m = this, B = m.b.bone, q = all.balls?.[all.last ?? 0] ?? all.ball; if (q.distanceTo(m.c) > 1.5 * m.big) return; const much = m.hug || 1; m.frame.updateMatrixWorld(true); for (const s of [1, -1]) { H.copy(q).addScaledVector(m.x, s * 0.15 * min(m.big, 1.2)); G.copy(m.x).multiplyScalar(s).addScaledVector(m.u, -0.7); if (s > 0) reach(B.armS, B.armE, B.hand, H, G, much, 1.35); else reach(B.cardS, B.cardE, B.cards, H, G, much, 1.35) } }
  // hands that are told where to go: [[x, y, z in its own space, how much, which way the elbow], the same for the other hand]
  point(l) { const m = this, B = m.b.bone; m.frame.updateMatrixWorld(true); for (const s of [1, -1]) { const q = l[s > 0 ? 0 : 1]; if (!q || q[3] <= 0) continue; H.set(q[0], q[1], q[2]).multiplyScalar(m.S0).applyMatrix4(M.compose(m.b.group.position, m.b.group.quaternion, G.set(1, 1, 1))).applyMatrix4(m.frame.matrixWorld); G.copy(m.x).multiplyScalar(s).addScaledVector(m.u, q[4] ?? -0.7); if (s > 0) reach(B.armS, B.armE, B.hand, H, G, q[3], 1.2); else reach(B.cardS, B.cardE, B.cards, H, G, q[3], 1.2) } }
  // ---- faces
  looks(p, game, dt) {
    const m = this; if (m.moodFor > 0) { m.moodFor -= dt; m.shows = ''; return } const joy = game.phase === 'goal' || game.phase === 'end', want = p.mien ?? (joy && m.party ? (m.party === 'joy' ? 'joy' : 'oops') : p.act === 'tumble' ? (p.at < 34 ? 'surprised' : 'joy') : p.act === 'thud' ? 'surprised' : p.load > 5 || p.act === 'swing' || p.act === 'dive' ? 'focus' : p.jet ? 'excited' : p.b >= 0 ? 'happy' : !p.g ? 'wonder' : game.wild && game.wn >= 0 ? 'excited' : 'happy'); if (m.shows !== want) m.b.feel(m.shows = want) }
  feel(name, long = 1.2) { this.b.feel(name); this.moodFor = long }
}
// onto the grass, or onto a floor so high over it
const ground = (p, high = 0) => { const f = (R - high) / hypot(p.x, p.y); p.x *= f; p.y *= f }
