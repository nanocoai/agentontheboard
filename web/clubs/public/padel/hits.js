// SPDX-License-Identifier: Apache-2.0
// What happens in a rally, and what the whole place does about it: light, spray, the floor, the crowd, the eye, the sound.
import * as T from 'three/webgpu'
import { clamp } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs, exp, max, sin, cos, random } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
export const hits = {
  // ---- what happened, and what it does
  heard(e) { this['on_' + e.type]?.(e); this.story.heard(e); this.wild.heard(e) },
  on_swing({ player: p }) { if (p.i === 0 || this.watching) this.song.swish(this.watching ? 0.5 : 0.9) },
  on_hit(e) {
    const m = this.match, p = e.player, mine = p.i === 0 && !this.watching, ours = p.team > 0, // (whoever looks on is nobody of them)
      k = e.power, smash = e.kind === 'smash', big = smash && k > 0.72, great = big && mine && (this.time0 - (this.greatAt ?? -99) > 6 || this.heat > 0.55), { sparks, court, sea, cam } = this, at = V(e.x, e.y, e.z), go = V(e.vx, e.vy, e.vz).normalize(), hits = e.rally; this.wantHeat = clamp((hits - 1) / 12); const hue = this.hue(max(this.heat, this.wantHeat * 0.8)), pan = clamp(e.x / 7, -1, 1)
    // the rules let time hold its breath; here is what it looks like
    if (big) this.thunder(at, p, great); this.cast.players[p.i].hop(-0.35 - k * 0.5); if (e.perfect || big) this.cast.face(p.i, 'excited', 0.8); if (big) for (const q of m.players) if (q.team !== p.team && q.out < 0) this.cast.face(q.i, 'surprised', 0.5); this.orbs[e.ball].flat = mine ? 1 : 0.6
    // light, spray, the floor
    sparks.burst(at, go, mine ? 12 + k * 26 : 8, 4 + k * 10, hue, 0.011); sparks.flash(at, (0.26 + k * 0.55) * (mine ? 1 : 0.75) * (e.perfect ? 1.35 : 1), hue.map(v => v * (0.7 + k * 0.7)), 0.15 + k * 0.08); if (p.y < 0.3) { sparks.drops(V(p.x, 0.03, p.z), mine ? 14 : 6, 1.3 + k * 1.6, [0.5, 0.85, 1]); sparks.mist(V(p.x, 0.07, p.z), mine ? 5 : 2, 0.2, [0.16, 0.24, 0.3], 0.7, 0.35) } if (big) sparks.mist(at, 8, 0.34, hue.map(v => v * 0.5), 0.5, 0.2)
    court.pulse(p.x, p.z, 0.32 + k * 0.85, hue); sea.touch(p.x, p.z, p.x, p.z, 0.9, -0.5 - k, 0.5 + k)
    // the eye leans in
    if (mine) { cam.lean = max(cam.lean, 1.5 + k * 3.2 + (big ? 5 : 0)); cam.kick.addScaledVector(go, 0.1 + k * 0.24); cam.shake = max(cam.shake, big ? 0.09 : k * 0.018); this.hands.rumble(0.25 + k * 0.7, 50 + k * 110) } else { cam.lean = max(cam.lean, ours ? 0.7 : 0.4 + k); cam.shake = max(cam.shake, big ? 0.05 : 0) }
    this.song.hit(k, { mine: mine || ours, pan, perfect: e.perfect || hits > 5 && mine, smash: big })
    if (hits >= 5 && (hits - 5) % 3 === 0) { const w = clamp((hits - 3) / 12, 0.2, 1); this.cast.cheer(w * 0.7, 1.2); this.song.joy(w * 0.6, hits > 7) } else if (big) { this.cast.gasp(); this.song.wonder(0.9) } if (big && mine) this.cast.cheer(0.6, 1.4)
  },
  on_floor(e) { const { court, sea, sparks } = this, at = V(e.x, 0.03, e.z), { hue } = this.orbs[e.who]; court.pulse(e.x, e.z, 0.24 + e.v * 0.045, hue); sea.touch(e.x, e.z, e.x, e.z, 0.5, -e.v * 0.1, 0.45 + e.v * 0.05); sparks.drops(at, 5 + e.v * 0.8, 0.7 + e.v * 0.2, [0.55, 0.85, 1]); if (e.v > 4) sparks.flash(at, 0.16 + e.v * 0.012, hue.map(v => v * 0.6), 0.12); this.song.floor(e.v, clamp(e.x / 7, -1, 1)) },
  on_glass(e) { const at = V(e.x, e.y, e.z), { hue } = this.orbs[e.who], { sparks, cam } = this; this.court.print(e.x, e.y, e.z, 0.55 + e.v * 0.07, this.orbs[e.who].hue); sparks.flash(at, 0.24 + e.v * 0.02, hue, 0.16); sparks.burst(at, V(-Math.sign(e.x) * (abs(e.x) > 4.8 ? 1 : 0), 0.2, abs(e.z) > 9.8 ? -Math.sign(e.z) : 0), 5 + e.v * 0.5, 2 + e.v * 0.2, [0.6, 1, 0.95], 0.008); if (e.z > 0) cam.shake = max(cam.shake, e.v * 0.0016); this.song.glass(e.v, clamp(e.x / 7, -1, 1)) },
  on_mesh(e) { this.song.mesh(e.v, clamp(e.x / 7, -1, 1)); this.sparks.burst(V(e.x, e.y, e.z), V(0, 0.4, -Math.sign(e.z)), 5, 2, [0.8, 0.8, 0.7], 0.007) },
  on_net(e) { this.court.pull.value.set(e.x, e.y, 0, clamp(e.v * 0.08, 0.2, 1.3)); this.song.net(e.v) },
  on_cord(e) { this.court.pull.value.set(e.x, 0.85, 0, 0.5); this.song.cord(); this.cast.gasp() },
  on_dribble(b) { this.song.floor(3.4, b.x / 7); this.court.pulse(b.x, b.z, 0.14, this.hue(0)); this.sea.touch(b.x, b.z, b.x, b.z, 0.35, -0.2, 0.3) },
  on_land({ player: p }) { this.sparks.drops(V(p.x, 0.03, p.z), 10, 1.8, [0.55, 0.85, 1]); this.sparks.mist(V(p.x, 0.06, p.z), 4, 0.2, [0.16, 0.24, 0.3], 0.6, 0.3); this.sea.touch(p.x, p.z, p.x, p.z, 0.8, -0.9, 0.8); this.court.pulse(p.x, p.z, 0.3, this.hue(this.heat)); this.song.land(2.2) },
  on_begin() { for (const b of this.cast.players) b.party = b.mien = null },
  on_point(e) { const all = !!this.watching, mine = e.side > 0 || all, long = e.hits >= 7; if (!e.more) this.wantHeat = 0; this.cast.enjoy(this.match, e.side, long, e.more); this.song.point(mine); if (long && !e.more) this.cast.cheer(1, 2.6, true); else this.cast.cheer(mine ? 0.95 : 0.3, 1.9); if (mine) { this.song.joy(0.6 + this.heat * 0.4); const { paper } = this.sides[e.side]; this.paper.throw(-3.6, 0.4, 2, 26, [1.4, 7, 0], paper); this.paper.throw(3.6, 0.4, 2, 26, [-1.4, 7, 0], paper) } else this.song.pity(0.5); this.hands.rumble(mine ? 0.5 : 0.2, mine ? 180 : 60) },
  party(ours) { const c = this.sides[ours ? 1 : -1].paper, s = random() < 0.5 ? -1 : 1; this.paper.throw(s * 5.6, 0.5, 12 + random() * 4, 34, [-s * (1.2 + random()), 7 + random() * 2, 0], c); this.paper.throw(s * 3.6, 0.4, 2 + random() * 5, 20, [-s * 1.4, 7, 0], c) },
  // ---- a perfect smash: the lamps give way for a moment, lightning runs from the racket to the posts, up to the lamps and over
  // the glass, the water answers with light, and the eye rushes in on the side of the racket
  hushed() { return this.great > 0 ? 0.34 : 1 },
  thunder(at, p, great) {
    const R = (a, b) => a + (b - a) * random(), ends = [], z0 = Math.round(at.z / 2) * 2; for (const s of [1, -1]) for (const dz of great ? [0, -2, 2] : [0]) ends.push(V(s * 5.02, R(1.4, 3.4), clamp(z0 + dz, -9.9, 9.9))); for (let i = 0; i < (great ? 4 : 2); i++) { const a = R(0, 6.3), r = R(1.2, 3.1); ends.push(V(clamp(at.x + cos(a) * r, -4.9, 4.9), 0.03, clamp(at.z + sin(a) * r, -9.8, 9.8))) } if (great) ends.push(V(at.x + R(-2.5, -1), 6.1, at.z + R(-3, 1)), V(at.x + R(1, 2.5), 6.1, at.z + R(-3, 1)))
    this.bolts.strike(at, ends.sort(() => random() - 0.5), [0.45, 0.78, 1.45], great ? 1.1 : 0.6); this.flash = great ? 1 : 0.5; if (!great) return
    const c = this.cam; this.great = 0.6; this.greatAt = this.time0; c.far = 0.74; c.pushAt.set(clamp(p.x + 2.1, -4.4, 4.7), 1.55 + p.y * 0.5, p.z + 5.0); c.pushTo.copy(at).lerp(V(p.x, 1.2 + p.y, p.z), 0.35)
  },
  glare(real) { const f = this.flash; if (!f) return; this.flash = f < 0.004 ? 0 : near(f, 0, 5.5, real); const k = this.flash * this.flash, { light, court } = this; this.fill(k); const w = (this.watered ?? 1) * (1 + k * 3.2); court.deepHue.value.set(0.0025, 0.036, 0.085).multiplyScalar(w); court.pool.value.set(0.05, 0.42, 0.52).multiplyScalar(w) },
}
