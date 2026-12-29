// SPDX-License-Identifier: Apache-2.0
// The cup. Two hold it up together in the first sun, the other two clap, everybody from the steps has come onto the deck, and
// the eye goes round them in a slow half circle until the sun stands in the notch of the tail, close beside the gold.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { reach } from './cast.js'
import { DECK } from './build.js'
import { clamp, mix, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, exp, floor, hypot, max, min, sin, cos, random } = Math, R = (a, b) => a + (b - a) * random()
const Z = 15.7, UP = 0.62, BEAT = 0.6, TALL = 1.62, SUN = [0.004, 0.121, -1] // where they stand; when the cup goes up; one jump; how large the cup is
const GOLD = [[1, 0.62, 0.16], [1, 0.82, 0.42], [1, 0.95, 0.82], [0.95, 0.34, 0.16], [1, 0.62, 0.16]]
// things on the deck that nobody stands in: x, z, radius
const TAKEN = [[0, 14.6, 0.85], [-4.9, 12.3, 0.9], [4.9, 12.3, 0.9], [-3.0, 13.1, 0.95], [3.0, 13.1, 0.95]]
// one jump after the other, each a little lower: how high, and which one it is
const jumps = (u, high) => { if (u < UP) return [0, -1]; const x = (u - UP) / BEAT, n = floor(x), f = x - n; return [4 * f * (1 - f) * (high * exp(-n * 0.24) + 0.035), n] }

const UPWARD = V(0, 1, 0)
export const podium = {
  // won: your side has it. says: what is said when it is up (left out: to you). sun: the first sun comes for it
  ceremony(won, { says = won ? 'The cup is yours!' : 'So close! What a match.', sun = true } = {}) {
    const { s } = this, { cast } = s; this.u = 0; this.turned = -0.62; this.says = says; this.beats = [-1, -1, -1, -1]; this.glint = 0; this.cupAt = V()
    // you and your partner, or the other two; the losers stand at the side, half a step behind
    const first = won ? 0 : 2; this.part = [0, 1, 2, 3].map(i => { const win = (i < 2) === won, side = i % 2 ? -1 : 1; return win ? { win, side, x: side * (s.view.camera.aspect < 0.8 ? 0.56 : 0.68), z: 0, turn: 0, late: i === first ? 0 : 0.035 } : { win, side, x: side * 1.94, z: -0.66, turn: -side * 0.5, late: 0 } })
    for (const b of cast.players) { b.play('idle', { fade: 0, from: b.i * 0.27 }); b.stroke = null; b.wound = 0; const o = this.part[b.i]; b.feel(o.win ? 'happy' : 'content'); cast.arm(b.i, false) }
    const cup = this.cup; cup.removeFromParent(); s.scene.add(cup); cup.scale.setScalar(TALL); cup.visible = true
    cast.stage = (b, p, dt) => this.pose(b, p, dt); this.gather(true); s.behind(false); if (sun) { s.sunrise(SUN, 0.42); this.star(true) } document.getElementById('words').classList.add('low')
  },
  // everybody comes down from the steps: small ones in front, large ones behind, the way of the eye stays free
  gather(on) {
    const { cast } = this.s, c = cast.crowd; if (!on) { for (const g of c.list) { if (g.gone) c.hide(g) /* somebody of the club sleeps on its seat */; else c.place(g, g.seat.x, g.seat.y, g.seat.z, g.seat.turn); c.jump(g, -9, 0.3, 0); cast.calm(g, 0.01) } cast.watch = null; return }
    const spots = [], free = (x, z, r) => TAKEN.every(([a, b, q]) => hypot(x - a, z - b) > q) && spots.every(o => hypot(x - o.x, z - o.z) > r) && [-1.94, 1.94].every(a => hypot(x - a, z - Z + 0.62) > 0.95); for (const [r, need, big] of [[2.55, 0.74, 0], [3.3, 0.8, 0], [3.85, 1.02, 1], [4.75, 1.06, 1], [5.6, 1.06, 1]]) for (let a = 0.72; a < 4.6; a += 0.13) { const q = r + sin(a * 7.7) * 0.16, x = sin(a) * q, z = Z + cos(a) * q; if (z > 10.5 && free(x, z, need)) spots.push({ x, z, big, turn: Math.atan2(-x, Z + 0.4 - z) }) }
    for (const g of c.list) { const o = spots.shift(); if (o) c.place(g, o.x, DECK, o.z, o.turn); else c.hide(g); g.sits0 = g.sits; c.play(g, g.seed < 0.3 ? 'wave' : 'cheer', { fade: 0.01, from: g.seed }); c.feel(g, g.seed < 0.5 ? 'joy' : 'excited'); g.until = c.now + 1e6; g.glad = 1; g.next = c.now + UP - 0.2 + g.seed * 0.5; g.moodUntil = 0 }
    cast.watch = V(0, 1.5, Z)
  },
  // rays round the sun, where it touches the notch
  star(on) { const { sparks } = this.s; if (on) { this.starAt = sparks.next; sparks.put(V(SUN[0] * 58 - 0.1, 1.16 + SUN[1] * 58, Z + 3 - 58), [0, 0, 0], 5.2, [2.4, 1.5, 0.7], 900, 2, 1, 0) } else if (this.starAt !== undefined) { sparks.data[2].array[this.starAt * 4 + 3] = 0.01; sparks.fresh = true; this.starAt = undefined } },
  // ---- one of the four
  pose(b, p, dt) {
    const o = this.part[b.i], u = this.u - o.late, eye = this.s.view.camera.position, turn = o.win ? this.turned : this.turned * 0.4, cT = cos(turn), sT = sin(turn), ox = o.x * cT + o.z * sT, oz = o.z * cT - o.x * sT, [y, n] = o.win ? jumps(u, o.late ? 0.31 : 0.27) : [0, floor(this.u / 0.42)], down = o.win ? smooth(0.12, 0.46, u) * (1 - smooth(UP - 0.08, UP + 0.02, u)) : 0
    if (n !== this.beats[b.i]) { if (o.win) b.hop(n ? -0.26 : 0.5); this.beats[b.i] = n; if (n === 0) b.feel('joy') } const calm = exp(-max(0, u - UP) * 0.2), sway = sin(u * PI / BEAT) * 0.05 * calm
    b.group.position.set(ox + sway * (o.win ? 0.35 : 0), DECK + y - down * 0.045, Z + oz); b.group.rotation.set(0, o.turn + turn, o.win ? o.side * (0.05 + sway * 0.6) : sin(this.u * 2.1 + b.i) * 0.03, 'YXZ'); if (down > 0.02) b.puff.x = -0.2 * down
    // first they look at the cup, then at whoever holds the camera
    const see = smooth(UP + 0.25, UP + 0.8, this.u); b.look.copy(this.cupAt).setY(this.cupAt.y + 0.5).lerp(eye, o.win ? see : see * (0.55 + 0.45 * sin(this.u * 0.8 + b.i * 2))); b.lookAt(b.look); b.update(dt); const S = b.group, at = (x, y, z) => S.localToWorld(V(x, y, z).multiplyScalar(1 / S.scale.x)), left = [b.bone.armS, b.bone.armE, b.bone.hand], right = [b.bone.cardS, b.bone.cardE, b.bone.cards]
    S.updateMatrixWorld(true)
    if (o.win) { // one hand on the foot of the cup, the other high in the air
      const s = o.side, inner = s > 0 ? right : left, outer = s > 0 ? left : right, k = smooth(UP - 0.02, UP + 0.24, u), pump = sin((u - UP) / BEAT * 2 * PI) * (0.35 + 0.65 * calm); reach(...inner, V(s * 0.2, 0.06, -0.02).applyAxisAngle(UPWARD, turn).add(this.cupAt), at(-s * 0.5, -0.4, 0.5).sub(S.position), 1, 1.22)
      reach(...outer, at(s * mix(0.36, 0.5 + pump * 0.03, k), mix(0.52, 1.06 + pump * 0.05, k), mix(0.1, 0.09, k)), V(s, -0.3, -0.35), 1, 1.12)
    } else { const w = abs(sin(this.u * 7.4 + b.i)) ** 0.7 * 0.15 + 0.105; for (const [arm, s] of [[left, 1], [right, -1]]) reach(...arm, at(s * w, 0.69, 0.315), at(s, -0.7, -0.1).sub(S.position), 1, 1.12) }
    p.x = S.position.x; p.z = S.position.z; p.y = y; p.vx = p.vz = 0; S.updateMatrixWorld(true); for (const q of b.soles) q.at.copy(q.local).applyMatrix4(q.bone.matrixWorld)
  },
  // ---- all of it, frame by frame. The clock of this scene slows down when the cup is at the top.
  honour(real, dt) {
    const { s } = this, { cast, song, sparks, paper } = s; this.u += dt; const u = this.u, v = u - UP + 0.1, [y0] = jumps(u, 0.27), [y1] = jumps(u - 0.035, 0.31), lift = v < 0 ? 0 : 1 - exp(-v * 6.4) * cos(v * 8.6)
    const cup = this.cup, away = Math.atan2(s.view.camera.position.x, s.view.camera.position.z - Z), front = mix(0.27, 0.19, clamp(lift)); this.turned = away * 0.62; this.cupAt.set(sin(this.turned) * front + sin(u * PI / BEAT) * 0.012, DECK + mix(0.46, 1.12, lift) + (y0 + y1) * 0.46, Z + cos(this.turned) * front); cup.position.copy(this.cupAt); cup.rotation.set(0.04, away * 0.75 + sin(u * 1.25 - 0.6) * 0.42, sin(u * PI / BEAT) * 0.05 * exp(-max(0, v) * 0.3), 'YXZ')
    const shine = (k, size, life) => { const a = V(k * 0.085, 0.45 - abs(k) * 0.05, 0.01).applyMatrix4(cup.matrixWorld); sparks.flash(a, size, [1.9, 1.35, 0.72], life) }
    if (u > UP - 0.1 && !this.told.heave) { this.told.heave = 1; song.cup(); song.joy(1, true); cast.cheer(0, 0); s.hands.rumble(0.8, 260); this.burst(phone ? 40 : 120) }
    if (u > UP + 0.2 && !this.told.top) { this.told.top = 1; cup.updateMatrixWorld(true); shine(1, 1.15, 0.75); s.lag.left = 0.75; s.lag.k = 0.26; if (this.says) s.say(this.says, 5200) }
    if (u > this.glint + 1.9 && u > UP + 1.2) { this.glint = u; shine(random() < 0.5 ? -1 : 1, 0.5, 0.5) } if (u > UP + 1 && random() < real * (u < 9 ? 1.6 : 0.4)) this.burst(phone ? 8 : 22)
  },
  burst(n) { for (const a of [-1, 1]) this.s.paper.throw(a * 2.5, 0.7, Z + R(-0.9, 0.4), n, [-a * R(1.5, 3.2), 9.5, R(-0.5, 1.2)], GOLD) },
  // ---- where the eye is: low at the side, then round to the front
  round(t) {
    const tall = this.s.view.camera.aspect < 0.8, flat = !tall && globalThis.innerHeight < 480 /* the score and the words take much of it */, u = smooth(0, 6.4, t - 14), late = smooth(6.4, 12, t - 14), a = mix(-1.0, -0.042, u) + sin(max(0, t - 20.4) * 0.17) * 0.2 * late, far = mix(3.55, 3.12, u) * (tall ? 1.32 : 1) + late * 0.25, o = { at: V(sin(a) * far, mix(0.6, 1.16, u), Z + cos(a) * far), to: V(0, mix(1.22, tall ? 1.32 : 1.38, u), Z + 0.05), fov: tall ? 37 : flat ? 45 : 36, roll: mix(-0.035, 0, u) }
    this.s.picture.focus.value = far - 0.12; this.s.picture.blur.value = 0.3; return o
  },
  leavePodium() {
    const { s } = this, { cast } = s; if (!this.part) return; this.part = null; cast.stage = null; this.gather(false); this.star(false); for (const b of cast.players) { cast.arm(b.i, true); b.group.rotation.z = 0; for (const j of ['armE', 'hand', 'cardE', 'cards']) if (b.bone[j].rest0) b.bone[j].position.copy(b.bone[j].rest0) } this.cup.visible = false; document.getElementById('words').classList.remove('low'); s.sunrise(null); s.lens(13)
  }
}
