// SPDX-License-Identifier: Apache-2.0
// The light and the weather of the ring: the sunlight that wanders round, the colour of the air while something crazy goes on, stones
// that burn up outside, frost over the ice, and what leaves the grass when nobody weighs anything.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { ICE, R, ang } from '../play/soccer.js'
import { SUNS } from './build.js'
import { COLOURS } from './wild.js'
import { KEY } from './world.js'
const { PI, abs, atan2, cos, exp, hypot, max, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), wrap = a => atan2(sin(a), cos(a)), A = V(), B = V(), N = V()
const DAWN = 0.98, TURN = 1.15 * PI / 180, DIRT = [0.09, 0.1, 0.05] // TURN: so fast the station turns under the sun, each second
// the light of the whole ring while something crazy goes on: [colour of the heart and of the lamps under the rows, how much, the rows by themselves]
const AIR = { gravity: [[0.3, 0.56, 1.3], 1, [0.85, 0.3, 1.7]], rain: [[0.62, 0.2, 0.16], 0.85, [1.7, 0.42, 0.08]], puppy: [[1.1, 0.75, 0.35], 0.35], giant: [COLOURS.giant, 0.4], comet: [COLOURS.comet, 0.45], magnet: [COLOURS.magnet, 0.45], ice: [COLOURS.ice, 0.5] }, LAMPS = [1, 0.62, 0.3], NIGHT = [0.1, 0.13, 0.22]
export class Mood {
  constructor(stage) { this.stage = stage; this.noon = DAWN; this.much = 0; this.dark = 0; this.tone = this.tone2 = LAMPS; this.storm = 0; this.stones = []; this.back = false } // noon: when the page opens the sun stands over the side line where one stands
  // The station turns, always. In a game everybody has the same light: it hangs on the clock of the game. Who comes home has the sun over
  // home again. And early in the day it stands as high as the seats say: the club sees its own work
  wander(dt) {
    const { live, station, heaven, look, cup } = this.stage, own = cup?.sky(this.noon, dt) ?? null; if (own !== null) { this.noon = own; station.update(dt, own); return heaven.noon(own) } const game = !live.quiet && live.game, early = station.dawn = this.stage.garden?.much ?? 0, to = game ? SUNS[0] + game.tick / 60 * TURN : early > 0.02 ? DAWN + 0.34 * (1 - early) : this.back ? DAWN : this.noon, off = wrap(to - this.noon), big = abs(off) > 0.35
    this.back = game || this.back && abs(off) > 0.02; if (!this.stage.ready && early) this.noon = to; this.noon += dt * TURN * (1 - early) + (big && look.calm.matches ? off : off * (1 - exp(-dt * (big ? 3.2 : 0.8)))); station.update(dt, this.noon); heaven.noon(this.noon)
  }
  // the colour of the light follows what goes on; when weight goes the floodlights flicker and nearly die
  air(dt) {
    const { live, station, wave, beams, cup, shop, light } = this.stage, { game } = live, own = cup?.air, [hue, much, rows = hue] = own ?? (game && game.wn >= 0 && AIR[game.wild] || [LAMPS, 0]), off = 1 - (game?.pull ?? 1); this.much += (much - this.much) * (1 - exp(-dt * 3)); if (much) { this.tone = hue; this.tone2 = rows } const t = this.tone, t2 = this.tone2, m = this.much, storm = game?.wild === 'rain' && game.wn >= 0
    station.calm.set(...NIGHT.map((v, i) => v + (t[i] * 0.55 - v) * m)); wave.mood.value.set(...LAMPS.map((v, i) => v + (t2[i] * 1.25 - v) * m)); this.dark += (max(off, storm ? 0.55 : 0, cup?.dark ?? 0) - this.dark) * (1 - exp(-dt * 4)); const d = this.dark; station.share = 1 - 0.72 * d
    const flick = d > 0.04 && d < 0.9 && random() < 0.3 && !cup?.on ? 0.35 : 1; const calm = shop?.warm ?? 0; station.w.floods.value = 0.66 * (1 - 0.74 * d) * flick * (1 - 0.32 * calm) * (1 - 0.5 * (station.dawn ?? 0)); light.front.value.set(0.34, 0.36, 0.4).multiplyScalar(1 + 0.55 * calm); beams.update(dt, (1 - 0.6 * d) * flick); const cold = m * m * 0.8; station.key.value.set(...KEY.map((v, i) => v + (t[i] * 1.3 - v) * cold)).multiplyScalar((1 - 0.35 * d) * flick * (1 + (cup?.sun ?? 0)))
  }
  // a meteor hits the grass: a flash, a fountain of earth, a burnt place that glows for a while
  crash(at, up, near) {
    const { sparks, bits, pitch, eye, sound, hands, crowd } = this.stage, x = along(ang(at)); pitch.hurt(x, at.z, x + 0.01, at.z, 0.95 + random() * 0.4, 1); A.copy(at).addScaledVector(up, 0.1); sparks.flash(A, 2.6, COLOURS.comet, 0.3); sparks.burst(A, up, phone ? 14 : 40, 11, COLOURS.comet, 0.022); sparks.dust(A, up, phone ? 8 : 20, 0.34, [0.16, 0.1, 0.07], 3.4, 1.3); bits.grass(A, up, up, phone ? 14 : 46, 4.6); sound.boom(0.75, near); if (near > 0.15) { eye.hit(0.8 * near, A.copy(up).multiplyScalar(-0.8 * near)); hands.rumble(0.7 * near, 120) } crowd.surge(0.4)
  }
  // stones that burn up outside, all round the station, as long as the storm goes on; frost over the ice
  weather(dt) {
    const { sparks, live, cast, film, eye, trace } = this.stage, { game } = live
    if (this.storm > 0) { this.storm -= dt; if (game.wild !== 'rain') this.storm = 0; this.next = (this.next ?? 0) - dt; if (this.next <= 0) { this.next = phone ? 0.22 : 0.075; const s = random() < 0.5 ? 1 : -1, a = random() * PI * 2, r = random() * 13, p = V(cos(a) * r, sin(a) * r, s * (24 + random() * 24)), v = V(random() - 0.5, -0.9 - random() * 0.5, (random() - 0.5) * 0.7).normalize(), l = 26 + random() * 20; for (let k = 0; k < (phone ? 6 : 15); k++) { B.copy(v).multiplyScalar(l * (1 - k * 0.012)); A.copy(p).addScaledVector(v, -k * 0.42); sparks.one(A, B, 0.24 * (1 - k / 20), k < 2 ? [2.2, 1.7, 1.1] : COLOURS.comet, 0.75 + random() * 0.35, k < 2 ? 1 : 3, 0.05, 0) } } }
    // and some of them come in by the open sides and strike the grass where one looks, never near a robot
    const L = this.stones; if (this.storm > 0 && game.wn >= 0 && dt && !film.on && random() < dt * (phone ? 1.1 : 2.6) && L.length < 4) { const me = cast.men[live.seat], a = (me ? me.a : 0) + eye.s * (0.35 + random() * 1.5), to = V(sin(a) * R, -cos(a) * R, (random() - 0.5) * 18); if (!cast.men.some(m => m.c.distanceTo(to) < 3.4)) { const s = random() < 0.5 ? 1 : -1, b = a + (random() - 0.5) * 1.6, p = V(sin(b) * -5, cos(b) * 5, s * (19 + random() * 5)); L.push({ p, to, v: to.clone().sub(p).normalize().multiplyScalar(27 + random() * 8), was: p.clone() }) } }
    for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; s.was.copy(s.p); s.p.addScaledVector(s.v, dt); if (dt) { sparks.flames(s.was, s.p, s.v, 0.26, COLOURS.comet, 0.16); sparks.one(s.p, s.v, 0.3, [2.6, 1.9, 1.1], 0.07, 1, 0.05, 0) } if (hypot(s.p.x, s.p.y) > R - 0.15) { L.splice(i, 1); s.p.copy(s.to); N.set(-s.to.x, -s.to.y, 0).normalize(); this.crash(s.to, N.clone(), trace.near(s.to) * 0.7) } }
    if (game.wild === 'ice' && game.wn >= 0) for (let k = 0; k < (phone ? 1 : 3); k++) { const y = game.who >> 2 ? -1 : 1, x = (random() - 0.5) * 2 * ICE, a = Math.asin(x / R), h = random() * 3.4; A.set(sin(a) * (R - h), y * cos(a) * (R - h), (random() - 0.5) * 21); B.set((random() - 0.5) * 0.7, -y * (random() - 0.35) * 0.6, (random() - 0.5) * 0.7); sparks.one(A, B, 0.012 + random() * 0.016, [0.7, 1.05, 1.4], 1.6 + random() * 1.8, 0, 0.4, 0.004) }
  }
  // nobody weighs anything: grass, dust and paper leave the ground all round the ring, and dust that glows. here: where one looks
  floats(here, way = 1, much = 1) {
    const { bits, sparks, teams } = this.stage, u = V(), at = V(), n = (few, many) => (phone ? few : many) * much, place = () => random() < 0.6 ? here + way * (random() * 2.3 - 0.3) : random() * PI * 2, from = (a, h) => { u.set(-sin(a), cos(a), 0); at.set(sin(a) * (R - h - 0.05), -cos(a) * (R - h - 0.05), (random() - 0.5) * 21) }, paper = teams.all.flatMap(t => t.paper)
    for (let i = 0; i < n(40, 170); i++) { from(place(), random() ** 2 * 4); sparks.one(at, u.multiplyScalar(0.3 + random() * 0.8), 0.05 + random() * 0.07, i % 3 ? [0.35, 0.8, 1.7] : [1.5, 0.45, 1.6], 7 + random() * 4, 1, 0.13, 0) }
    for (let i = 0; i < n(110, 620); i++) { from(place(), random() ** 2 * 5); sparks.one(at, u.multiplyScalar(0.25 + random() * 0.9), 0.016 + random() * 0.024, i % 3 ? [0.5, 1.0, 1.9] : [1.5, 0.5, 1.7], 6 + random() * 5, 0, 0.13, 0) }
    for (let i = 0; i < n(90, 620); i++) { from(place(), 0); const v = 0.3 + random() * 1.1, k = 0.7 + random() * 0.7, sheet = random() < 0.22; bits.put([at.x, at.y, at.z], [u.x * v, u.y * v, (random() - 0.5) * 0.5, sheet ? 0.045 : 0.02], sheet ? [...paper[i % paper.length], 9 + random() * 3] : [0.08 * k, 0.17 * k, 0.02 * k, 9 + random() * 3], [1 + random() * 2, 0.12, 0, sheet ? 1 : 0]) }
  }
}
export const along = a => ((a % (PI * 2)) + PI * 2) % (PI * 2) * R
export { DIRT }
