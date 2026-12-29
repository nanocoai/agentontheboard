// SPDX-License-Identifier: Apache-2.0
// The animals one can have: corgi, hamster, turtle, robot dog, small dragon. Their shapes are those of the tower; here they live on a
// bench, beside a court, on a shelf. A move is a few angles that always glide to where they should be, so every move flows into the
// next one, and the legs run as fast as somebody carries or moves the animal.
//   const pet = things.pet('corgi')      the same words as the animals of engine/robots.js: group, at, place(x, z, turn, y), play(name),
//                                        doing, lookAt(place), glad, update(dt) (things.update does it for whoever has a parent)
//   play: idle (it chooses by itself) stand sit lie sleep sniff; and once: jump spin shake roll beg hide flutter
import * as T from 'three/webgpu'
import { clamp, mix, smooth } from './things-body.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, sin } = Math, TAU = PI * 2
// [height, body, head, tail, front legs, hind legs, legs higher, legs apart]
const LIKE = {
  corgi: { stand: [0.1496, 0, 0, 0.35, 0, 0], sit: [0.121, -0.234, 0.141, 0.1, 0.234, -0.979], lie: [0.076, 0.02, 0.05, 0.05, -1.47, 1.5, 0.02, 0.12], nod: 0.42, leg: 0.088, wag: 1, runs: true, tricks: ['jump', 'spin', 'shake', 'roll'] },
  'robo-pup': { stand: [0.272, 0, 0, 0.35, 0, 0], sit: [0.199, -0.572, 0.344, 0.25, 0.572, -0.64], lie: [0.1, 0, 0.1, 0.2, -1.5, -1.35, 0.012, 0.1], nod: 0.62, leg: 0.204, wag: 1.2, runs: true, tricks: ['jump', 'spin', 'shake'] },
  hamster: { stand: [0.0962, 0, 0, 0, 0, 0], sit: [0.086, -0.31, 0.185, -0.1, 0.31, -0.9], lie: [0.093, 0.06, 0.1, 0, -0.5, -0.9, 0.01, 0], nod: 0.3, beg: [0.128, -0.95, 0.85, 0, 0.5, 0.95], leg: 0.039, wag: 0.4, tricks: ['jump', 'beg', 'shake'] },
  turtle: { stand: [0.108, 0, 0, 0, 0, 0], sit: [0.092, -0.2, 0.12, 0, 0.2, -0.6], lie: [0.063, 0, 0.12, 0, -0.9, 0.9, 0.01, 0.5], nod: 0.1, leg: 0.065, wag: 0.5, tricks: ['hide', 'jump'] },
  dragon: { stand: [0.1824, 0, 0, 0.1, 0, 0], sit: [0.136, -0.492, 0.295, 0.46, 0.492, -0.72], lie: [0.124, 0.02, 0.2, -0.12, -1.35, -1.15, 0.012, 0.2], nod: 0.55, leg: 0.115, wag: 0.8, runs: true, tricks: ['flutter', 'jump', 'spin'] }
}
const Y = 0, PITCH = 1, ROLL = 2, HP = 3, HY = 4, HR = 5, TP = 6, TY = 7, FL = 8, FR = 9, BL = 10, BR = 11, LID = 12, WING = 13, EAR = 14, TUCK = 15, UP = 16, SPLAY = 17, SQ = 18, MANY = 19, LONG = { jump: 0.66, spin: 1.1, shake: 0.8, roll: 1.2, beg: 2, hide: 1.8, flutter: 1.6 }
const TO = new Float32Array(MANY), H = new Float32Array(MANY), V = new T.Vector3(), W = new T.Vector3(), E = new T.Euler()
// which bones a corner hangs on. In its shape: 0 to 7 a bone, 8 to 23 between body and head, 24 and 25 eyes, 26 and 27 wings, 28 ears
export const EYES = 8, WR = 9, WL = 10, EARS = 11
export function hang(e, pos, part) {
  const n = part.length, joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), put = (i, a, b, w) => { const k = Math.round(clamp(w, 0, 1) * 255); joints[i * 4] = a; joints[i * 4 + 1] = b; weights[i * 4] = 255 - k; weights[i * 4 + 1] = k }
  for (let i = 0; i < n; i++) { const p = part[i], x = pos[i * 3], y = pos[i * 3 + 1]; if (p < 8) put(i, p, 0, 0); else if (p < 24) put(i, 1, 2, (p - 8) / 15); else if (p < 26) put(i, EYES, 0, 0); else if (p < 28) put(i, 1, x > 0 ? WR : WL, smooth((abs(x) - (e.wing?.[0] ?? 0) + 0.01) / 0.07)); else put(i, 2, EARS, smooth((y - (e.ear ?? 9)) / 0.09)) } return { joints, weights }
}
export class Animal {
  // e: of the pack; mesh: a T.SkinnedMesh that is not bound yet, count: how many bones all skeletons have
  constructor(id, name, e, mesh, count) {
    Object.assign(this, { id, name, e, k: LIKE[name], mesh, J: new Float32Array(MANY), want: 'idle', pose: 'sit', time: Math.random() * 9, seed: Math.random(), step: 0, run: 0, glad: 0, wags: 0, blink: 1 + Math.random() * 3, gaze: [0, 0, 0], aim: null, trick: null, hover: 0, beat: 0, next: 2 + Math.random() * 5, was: new T.Vector3(), v: 0, fresh: true, ear: 0, earV: 0, up: 0 })
    // root turns (a spin), frame is the body; everything else hangs on the body
    const group = this.group = new T.Group(), root = this.root = new T.Bone(), frame = this.frame = new T.Group(), B = e.bones, bones = this.bones = [root]; group.name = id; group.add(mesh); mesh.add(root); root.add(frame)
    const bone = (at, up, from) => { const b = new T.Bone(); b.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]); up.add(b); b.home = b.position.clone(); bones.push(b); return b }, body = B[1]; for (let i = 1; i < 8; i++) bone(B[i], frame, body)
    const eye = e.eye ? [0, e.eye.y, e.eye.z] : B[2], w = e.wing ?? [0, 0], ears = [0, e.ear ?? B[2][1], B[2][2]]; bone(eye, bones[2], B[2]); bone([w[0], w[1], 0], frame, body); bone([-w[0], w[1], 0], frame, body); bone(ears, bones[2], B[2]); const rest = [[0, 0, 0], ...B.slice(1), eye, [w[0], w[1], 0], [-w[0], w[1], 0], ears]; while (bones.length < count) { const b = new T.Bone(); root.add(b); bones.push(b); rest.push([0, 0, 0]) }
    mesh.bind(new T.Skeleton(bones, rest.map(([x, y, z]) => new T.Matrix4().makeTranslation(-x, -y, -z))), new T.Matrix4()); this.tall = e.box[1][1]; this.hold(1, true)
  }
  get at() { return this.group.position }
  get doing() { return this.trick?.what ?? this.pose }
  place(x, z, turn = 0, y = 0) { this.group.position.set(x, y, z); this.group.rotation.y = turn; this.fresh = true; return this }
  play(what) { if (LONG[what]) this.trick = { what, t: 0, long: LONG[what] }; else { this.want = what; this.pose = what === 'idle' ? this.pose : what === 'walk' || what === 'run' ? 'stand' : what } return this }
  lookAt(v) { this.aim = v; return this }
  feel(name) { this.glad = /happy|joy|excited|love|proud/.test(name) ? 1 : this.glad; return this }
  hop() { return this.play('jump') }
  sing() {}
  // by itself: it sits most of the time, stands up, looks around, does something nice when it is glad
  alone(dt) { if (this.want !== 'idle' || (this.next -= dt) > 0) return; const r = Math.random(); this.next = 3 + Math.random() * 6; if (r < 0.2 + this.glad * 0.5) this.play(this.k.tricks[floor(Math.random() * this.k.tricks.length)]); else this.pose = r < 0.66 ? 'sit' : r < 0.85 ? 'stand' : 'lie' }
  update(dt) {
    this.time += dt; this.group.getWorldPosition(V); if (this.fresh || dt <= 0) { if (this.fresh) this.v = 0; this.fresh = false } else { const v = hypot(V.x - this.was.x, V.z - this.was.z) / dt / this.group.scale.x; this.v += (min(v, 9) - this.v) * (1 - exp(-dt * 10)) } this.was.copy(V); if (this.v > 0.12 && !/lie|sleep/.test(this.want)) this.pose = 'stand'; else this.alone(dt); this.glad = max(0, this.glad - dt * 0.12); this.hold(dt)
  }
  // the angles of this moment: they glide to the goal, then comes what goes round and round
  hold(dt, at_once = false) {
    const { k, J, trick: tr, name } = this, t = this.time, sleeps = this.pose === 'sleep', s = k[sleeps ? 'lie' : this.pose === 'sniff' ? 'stand' : this.pose] ?? k.stand; if (tr) { tr.t += dt; if (tr.t >= tr.long) this.trick = null }
    TO.fill(0); TO[Y] = s[0]; TO[PITCH] = s[1]; TO[HP] = s[2]; TO[TP] = s[3]; TO[FL] = TO[FR] = s[4]; TO[BL] = TO[BR] = s[5]; TO[UP] = s[6] ?? 0; TO[SPLAY] = s[7] ?? 0; if (name === 'dragon') TO[WING] = this.pose === 'stand' ? -0.25 : -0.5; if (sleeps) { TO[HP] += k.nod; TO[HY] = 0.35; TO[HR] = -0.12; TO[TY] = 1; TO[LID] = 1; TO[EAR] = 0.5; if (name === 'turtle') TO[TUCK] = 1 } if (this.pose === 'sniff') { TO[HP] = 0.75; TO[PITCH] = 0.08 }
    // the head looks at what it has in mind, else here and there
    if (!sleeps) { if (this.aim && this.group.parent) { this.group.worldToLocal(W.copy(this.aim)); const yaw = clamp(atan2(W.x, W.z), -1.15, 1.15); TO[HY] = yaw; TO[HP] = clamp(-atan2(W.y - this.e.bones[2][1], max(0.25, hypot(W.x, W.z))) - TO[PITCH], -0.95, 0.5); TO[HR] = yaw * 0.12 } else { const g = this.gaze; if ((g[2] -= dt) < 0) { g[2] = 1.2 + Math.random() * 3.2; g[0] = (Math.random() - 0.5) * 1.4; g[1] = (Math.random() - 0.6) * 0.5 } TO[HY] += g[0]; TO[HP] += g[1]; TO[HR] += g[0] * 0.12 } if ((this.blink -= dt) < 0) { TO[LID] = 1; if (this.blink < -0.11) this.blink = 1.6 + Math.random() * 4.5 } }
    const flies = name === 'dragon' && (tr?.what === 'flutter' || this.v > 1.6); this.hover += ((flies ? tr ? 0.32 : 0.55 : 0) - this.hover) * (1 - exp(-dt * 3.4)); if (this.hover > 0.03) { const h = min(1, this.hover * 3); TO[PITCH] = mix(TO[PITCH], 0.12 + min(0.3, this.v * 0.09), h); TO[HP] = mix(TO[HP], -0.2, h); TO[FL] = TO[FR] = mix(TO[FL], 0.55, h); TO[BL] = TO[BR] = mix(TO[BL], 0.75, h); TO[WING] = mix(TO[WING], 0.05, h) }
    const a = 1 - exp(-dt * (tr ? 16 : sleeps ? 3 : 8.5)), lid = 1 - exp(-dt * (sleeps ? 2.5 : 22)); for (let i = 0; i < MANY; i++) J[i] = at_once ? TO[i] : J[i] + (TO[i] - J[i]) * (i === LID ? lid : i === HY || i === HP ? 1 - exp(-dt * 6) : a); H.set(J)
    // steps: legs crosswise when it walks, front and hind together when it runs, and then the back swings
    let up = 0, spin = 0; const v = this.hover > 0.2 ? 0 : tr?.what === 'spin' ? 1.4 : this.v; if (v > 0.05) { this.run += ((k.runs && v > 1.15 ? 1 : 0) - this.run) * (1 - exp(-dt * 7)); const A = min(0.95, 0.42 + v * 0.3), f = mix(min(name === 'hamster' ? 7 : 4.6, v / (4 * k.leg * sin(A))), 2.1 + v * 0.3, this.run); this.step += dt * f * TAU; const x = this.step, s = sin(x), c = cos(x), w = min(1, v * 5), walk = (1 - this.run) * w, g = this.run * w, q = min(1.05, 0.55 + v * 0.13); H[FL] += A * s * walk - q * cos(x) * g; H[FR] += -A * s * walk - q * cos(x - 0.45) * g; H[BL] += -A * s * walk + q * cos(x - 0.2) * g; H[BR] += A * s * walk + q * cos(x + 0.2) * g; H[PITCH] += 0.15 * s * g; H[ROLL] += 0.045 * s * walk; H[HP] += 0.05 * cos(x * 2) * walk - 0.1 * s * g; up += abs(c) * k.leg * (0.13 * walk + 0.75 * g); H[SQ] -= 0.05 * c * g; H[EAR] += (0.25 + 0.5 * max(0, s)) * g; H[TP] += 0.35 * g } else this.run *= exp(-dt * 8)
    // breath, tail, ears that swing after
    H[SQ] += sleeps ? 0.022 * sin(t * 1.35) : 0.008 * sin(t * 2.6); const glad = sleeps ? 0 : min(1, this.glad + (v > 0.4 ? 0.25 : 0)); this.wags += dt * (4.5 + 11 * glad); H[TY] += k.wag * (sleeps ? 0 : 0.1 + 0.55 * glad) * sin(this.wags); H[ROLL] += 0.025 * glad * sin(this.wags) * k.wag
    if (tr) {
      const x = clamp(tr.t / tr.long, 0, 1), w = sin(PI * x), hold = smooth(x * 5) * (1 - smooth(x * 5 - 4)); if (tr.what === 'jump') { const j = clamp((x - 0.16) / 0.68, 0, 1), h = 4 * j * (1 - j); up += h * (0.2 + k.leg * 1.3); H[PITCH] -= 0.33 * sin(TAU * j); H[FL] -= 0.95 * h; H[FR] -= 0.95 * h; H[BL] += 0.85 * h; H[BR] += 0.85 * h; H[HP] -= 0.35 * h; H[SQ] += 0.16 * (smooth(x / 0.13) * (1 - smooth((x - 0.13) / 0.07)) + smooth((x - 0.82) / 0.06) * (1 - smooth((x - 0.9) / 0.1))) - 0.07 * h; H[EAR] += 0.7 * h }
      else if (tr.what === 'spin') { spin = TAU * 2 * smooth(x); H[HY] += 0.7 * w; H[TY] -= 0.6 * w } else if (tr.what === 'shake') { const f = (1 - x) * min(1, x * 6); H[ROLL] += 0.26 * f * sin(tr.t * 46); H[HR] -= 0.3 * f * sin(tr.t * 46 - 0.8) } else if (tr.what === 'roll') { const r = TAU * smooth(x); H[ROLL] += r; up += (1 - cos(r)) * 0.5 * (this.e.box[1][0] - 0.02); H[FL] -= 0.7 * w; H[BR] += 0.6 * w; H[LID] = max(H[LID], 0.4 * w) } else if (tr.what === 'hide') { H[TUCK] = max(H[TUCK], hold); H[Y] -= 0.045 * H[TUCK]; H[LID] = max(H[LID], H[TUCK] * 0.7) } else if (tr.what === 'beg') { const s = k.beg ?? k.sit; H[Y] = mix(H[Y], s[0], hold); H[PITCH] = mix(H[PITCH], s[1], hold); H[HP] = mix(H[HP], s[2], hold); H[FL] = mix(H[FL], 0.4 + 0.5 * sin(t * 11), hold); H[FR] = mix(H[FR], 0.4 - 0.5 * sin(t * 11), hold); H[BL] = H[BR] = mix(H[BL], s[5], hold) }
    }
    if (this.hover > 0.02) { this.beat += dt * 13.5; const h = min(1, this.hover * 2.5); H[WING] += h * (0.15 + 0.75 * sin(this.beat)); up += this.hover + h * 0.028 * sin(this.beat - 1.1) } else if (name === 'dragon') H[WING] += 0.05 * sin(t * 1.7)
    const jolt = (up - this.up) / max(dt, 4e-3); this.up = up; this.earV += ((clamp(jolt * 0.5, -0.5, 0.7) - this.ear) * 160 - this.earV * 14) * min(dt, 0.03); this.ear += this.earV * min(dt, 0.03); H[EAR] += this.ear; this.write(up, spin)
  }
  // from the angles to the bones
  write(up, spin) {
    const { frame, bones: b, root } = this, sq = H[SQ], sx = 1 + sq * 0.6, sy = 1 - sq, k = H[TUCK], turn = (o, x, y, z) => o.quaternion.setFromEuler(E.set(x, y, z, 'YXZ')), at = (o, x, y, z) => o.position.set((o.home.x + x) * sx, (o.home.y + y) * sy, (o.home.z + z) * sx); root.position.y = up; root.rotation.y = spin; frame.position.y = H[Y]; turn(frame, H[PITCH], 0, H[ROLL]); b[1].scale.set(sx, sy, sx)
    turn(b[2], H[HP], H[HY], H[HR]); at(b[2], 0, -0.02 * k, -0.078 * k); turn(b[3], H[TP], H[TY], 0); at(b[3], 0, 0, 0.03 * k); for (let j = 4; j < 8; j++) { const s = j % 2 ? -1 : 1, f = j < 6 ? 1 : -1; turn(b[j], H[FL + j - 4], 0, s * H[SPLAY]); at(b[j], -s * 0.035 * k, H[UP] + 0.014 * k, -f * 0.032 * k) }
    b[EYES].scale.y = this.e.eye ? 1 - clamp(H[LID], 0, 1) * 0.86 : 1; turn(b[WR], 0, 0.55, H[WING]); turn(b[WL], 0, -0.55, -H[WING]); turn(b[EARS], -H[EAR], 0, 0)
  }
}
