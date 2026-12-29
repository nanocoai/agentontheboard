// SPDX-License-Identifier: Apache-2.0
// What bodies and balls leave behind: light that is missing under them, blades they press down, flames and dust, and the sound of steps.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { HIP, R, ang } from '../play/soccer.js'
import { lands } from './eye.js'
import { DIRT, along } from './mood.js'
import { COLOURS } from './wild.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V()
export class Trace {
  constructor(stage) { this.stage = stage; this.trod = []; this.heat = 0; this.vents = null; this.furrow = null; this.foot = null }
  // how near something is to the ear, and on which side
  near(p) { return clamp(1.28 - p.distanceTo(this.stage.camera.position) / 25, 0.05, 1) ** 1.3 }
  pan(p) { const { camera } = this.stage; A.copy(p).sub(camera.position); B.setFromMatrixColumn(camera.matrixWorld, 0); return clamp(A.dot(B) / max(4, A.length()), -0.85, 0.85) }
  // everybody whose body is on the grass or near it
  get bodies() { const { cast, home } = this.stage, l = this.all ??= []; l.length = 0; if (cast.on) l.push(...cast.men); if (home) for (const m of home.bodies()) if (R - hypot(m.c.x, m.c.y) < 4 && abs(m.c.z) < 11) l.push(m); return l }
  // everything that stands or rolls on the grass and presses it down: place and how wide
  steps() { const { balls, live } = this.stage, l = this.trod; l.length = 0; for (const m of this.bodies) for (const f of m.feet) if (l.length < 40) l.push({ x: f.world.x, y: f.world.y, z: f.world.z, w: 0.24 * m.big }); for (let i = 0; i < 5; i++) if (live.game.balls[i].on) l.push({ x: balls.at[i].x, y: balls.at[i].y, z: balls.at[i].z, w: 0.3 }); const { garden } = this.stage; if (garden?.much > 0) l.push(...garden.mowers.feet()); return l }
  // contact: feet, bodies and balls take light from the grass under them; what burns gives it some. Where the own robot is, and where a high ball comes down
  shade() {
    const { light, pitch, cast, balls, live, film, camera, wild } = this.stage, { game } = live, me = film.on || !cast.on ? null : cast.men[live.seat] ?? cast.men[live.mine]; light.clearBlobs(); pitch.clear()
    // the grass has room for so many bodies: the nearest ones
    const l = this.bodies; if (l.length > 9) l.sort((a, b) => a.c.distanceToSquared(camera.position) - b.c.distanceToSquared(camera.position))
    l.forEach((m, i) => { if (i < 13) pitch.body(m.mid ?? m.c, 1.18 * m.big, m.sticks()); if (i < 14) for (const f of m.feet) { const k = 0.06 * m.big; light.blob(f.world.x + m.u.x * k, f.world.y + m.u.y * k, f.world.z, 0.105 * m.big) } })
    balls.list.forEach((b, i) => { const q = game.balls[i]; if (!q.on) return; pitch.body(b.at, 0.18, [[b.at, b.at, 0.17]]); light.blob(b.at.x, b.at.y, b.at.z, 0.16); const hot = q.fire || q.how === 'meteor'; pitch.orb(b.at, hot ? COLOURS.comet : b.hue.toArray(), 0.05 + b.heat * 0.5 + (hot ? 1.7 : 0)) })
    if (game.pup.on) pitch.body(wild.pupFrame.position, 1.5, wild.sticks())
    wild.caps.forEach(c => { if (c.o.visible) { A.copy(c.o.position).setZ(0).normalize().multiplyScalar(R - 0.8).setZ(c.o.position.z); pitch.orb(A, COLOURS[c.kind], 1.1 * c.big) } }); for (const m of l) if (m.flame > 0.05) { A.copy(m.c).addScaledVector(m.u, -0.75).addScaledVector(m.f, -0.25); pitch.orb(A, [1.5, 0.75, 0.35], m.flame * 0.5) } this.stage.shop?.shine(pitch); if (this.stage.garden?.much > 0) this.stage.garden.mowers.shade(pitch, light)
    const { taps } = this.stage.place, on = me ? game.phase === 'end' || me.free /* it celebrates */ ? null : me : taps.lit && abs(taps.lit.c.z) < 11 ? taps.lit : null // at home: whom one means
    if (on) { const h = max(0, R - hypot(on.c.x, on.c.y) - HIP * on.big), x = on.f.x * cos(on.a) + on.f.y * sin(on.a), l = hypot(x, on.f.z) || 1; pitch.mark.value.set(along(on.a), on.c.z, h, (me ? 1.15 : taps.glow) / (1 + h * 0.16)); pitch.way.value.set(x / l, on.f.z / l); pitch.dye.value.copy(me ? me.own.shine : taps.dye) } else pitch.mark.value.w = 0
    const b = game.balls[cast.last], high = !live.quiet && !live.tv && b.on && b.by < 0 ? R - hypot(b.x, b.y) : 0, down = !film.on && high > 1.6 && game.pull > 0.5 ? lands(b, 0.17) : null; if (down) pitch.fall.value.set(along(down[1]), b.z + b.vz * down[0], down[0], min(1, (high - 1.6) * 0.8) * (abs(b.z + b.vz * down[0]) < 11 ? 1 : 0)); else pitch.fall.value.w = 0
  }
  // ---- what burns and what it leaves in the air
  trails(dt) {
    const { live, cast, balls, sparks, film, wild, look, pitch } = this.stage, { game } = live; if (!dt) return
    const f0 = this.furrow; if (f0 && (f0.left -= dt) > 0) { const h = pitch.scars.array[f0.i * 2]; h.z = along(f0.man.a); h.w = f0.man.c.z } else this.furrow = null; pitch.heal(dt)
    // columns of steam beside the goal
    if (this.vents?.left > 0) { this.vents.left -= dt; const y = this.vents.G ? 1 : -1, k = min(1, this.vents.left * 2); for (const w of [-9.4, -7.2, 7.2, 9.4]) for (let i = 0; i < (phone ? 1 : 2); i++) { A.set((random() - 0.5) * 0.3, y * (R - 0.2), w + (random() - 0.5) * 0.3); B.set((random() - 0.5) * 1.6, -y * (9 + random() * 7) * k, (random() - 0.5) * 1.6); sparks.one(A, B, 0.34 + random() * 0.3, [0.5, 0.55, 0.62], 0.9 + random() * 0.8, 1, 1.5, 0.05) } }
    game.balls.forEach((b, i) => { const l = balls.list[i]; if (b.on && (b.fire || b.how === 'meteor')) sparks.flames(l.was, l.at, l.v, 0.16, [1.5, 0.5, 0.1], 0.14) }); if (!cast.on) return
    if (game.wild === 'comet' && game.wn >= 0) { const m = cast.men[game.who], f = m?.feet[0]; if (m) { A.copy(f.world); if (this.foot) sparks.flames(this.foot, A, m.v, 0.13, COLOURS.comet, 0.1); this.foot = (this.foot ?? V()).copy(A) } } else this.foot = null
    if (wild.pulls > 0.1 && random() < dt * 40) { const m = cast.men[game.who]; A.copy(m.c).addScaledVector(m.f, 0.5); B.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(5); sparks.one(A, B, 0.013, COLOURS.magnet, 0.3 + random() * 0.3, 0, 3, 0) }
    // the wind of a fast flight rushes past the eye
    { const m = cast.men[live.seat], v = m && !film.on && !m.party && !look.flying ? m.v.length() : 0; if (v > 8 && m.act !== 'tumble' && R - hypot(m.c.x, m.c.y) > 1.8 && random() < dt * (v - 6) * 6) { const { eye } = this.stage, a = random() * PI * 2, r = 1.6 + random() * 3.4; B.copy(m.v).normalize(); A.copy(m.c).addScaledVector(B, 5 + random() * 9).addScaledVector(eye.right, cos(a) * r).addScaledVector(eye.up, sin(a) * r); sparks.one(A, B.multiplyScalar(-7), 0.011 + random() * 0.008, [0.55, 0.7, 0.95], 0.35 + random() * 0.3, 0, 0.3, 0) } }
    for (const m of cast.men) if (m.flame > 0.4 && random() < dt * 34) { A.copy(m.c).addScaledVector(m.u, -0.45).addScaledVector(m.f, -0.25); B.copy(m.v).multiplyScalar(0.4).addScaledVector(m.u, -4 - random() * 3); B.x += random() - 0.5; B.y += random() - 0.5; B.z += random() - 0.5; sparks.one(A, B, 0.07 + random() * 0.05, [0.2, 0.22, 0.26], 0.5 + random() * 0.5, 1, 2.6, 0) }
  }
  // ---- the sounds that go on, and the steps
  hear(dt) {
    const { sound, cast, live, balls, eye, sparks, bits, stands } = this.stage, { game } = live, me = cast.on ? cast.men[live.seat] : null, p = me ? game.players[live.seat] : null, joy = game.phase === 'goal' || game.phase === 'end', to = live.quiet ? 0.1 : joy ? 0.95 : 0.22 + 0.5 * clamp(1 - min(...[0, PI].map(a => abs(atan2(sin(ang(game.balls[0]) - a), cos(ang(game.balls[0]) - a))))) * R / 14); this.heat += (to - this.heat) * (1 - exp(-dt * 0.55))
    for (const m of this.bodies) if (m.mode === 'run') { const h = floor(m.leg * 2 + 0.9); if (h !== m.half) { m.half = h; const n = this.near(m.c); if (n > 0.35 && game.pull > 0.5) sound.foot(n * (m === me ? 1 : 0.55) * (m.big > 1.5 ? 3 : 1), this.pan(m.c)); if (m.big > 1.6) { eye.hit(0.2 * n); if (n > 0.4) sound.boom(0.22, n); const f = m.feet[h & 1].world; sparks.dust(f, m.u, phone ? 4 : 11, 0.3, DIRT, 3.2); bits.grass(f, m.u, m.u, phone ? 5 : 14, 2.6) } } }
    let fire = 0, jet = 0; if (cast.on) for (const m of cast.men) jet = max(jet, m.flame * this.near(m.c) * (m === me ? 1 : 0.6)); balls.list.forEach((b, i) => { if (game.balls[i].on && (game.balls[i].fire || game.balls[i].how === 'meteor')) fire = max(fire, this.near(b.at)) }); sound.update(dt, { hot: this.heat, jets: jet, fire, wind: p ? clamp((hypot(p.vx, p.vy, p.vz) - 5) / 14) : 0, play: !live.quiet && !this.stage.paused, full: stands?.share ?? 1 })
  }
}
