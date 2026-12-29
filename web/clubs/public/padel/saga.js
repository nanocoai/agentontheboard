// SPDX-License-Identifier: Apache-2.0
// The great moments. The lamps go down, the light under the glass is the whale itself, and it carries the whole club out of the
// sea, through the clouds, to the moon. The last points are played there; then it dives, and there is a cup in the morning.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { DECK, SEA } from './build.js'
import { clamp, mix, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, exp, max, min, sin, cos, random } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), R = (a, b) => a + (b - a) * random()
const COLD = [0.05, 0.16, 0.2]
export const saga = {
  // several flights of the eye, one after the other, with cuts between them: [until, flight, seconds it started]
  cutTo(list) { this.reel = list; this.reelAt = -1 },
  playReel(t, s) { const i = this.reel.findIndex(([end]) => t < end), k = i < 0 ? this.reel.length - 1 : i; if (k !== this.reelAt) { this.reelAt = k; s.view.cut() } return this.reel[k][1](t) },
  once(name, at, make) { if (this.t >= at && !this.told[name]) { this.told[name] = 1; make() } },

  // ==== LESS MOTION: the eye stays behind the player. A veil comes softly over the court, and when it goes the club is somewhere else.
  // Then this page asks the game to go on (wish.js); with several people it goes on when all of them have seen their way.
  softly(t, tone, there) {
    const { s } = this; s.veil(smooth(0.9, 2.0, t) * (1 - smooth(2.6, 4.0, t)), tone); if (t > 2.2 && !this.told.there) { this.told.there = 1; there() }
    this.goOn = t > 4.6; if (t > 7 && !this.told.wait && s.match.persons > 1) { this.told.wait = 1; s.say('The others are still on their way', 5000) }
  },

  // ==== THE RISE
  to_rise() {
    const { s } = this; Object.assign(this, { takes: false, plays: false, eyes: true, told: {}, stir: 0.3, soft: s.place.still }); s.hint(''); s.say(''); s.behind(false); if (this.soft) return; const h = s.behindMe(), sea = y => SEA - this.lift(this.t) + y
    this.cutTo([
      [2.0, this.track([[0, h.at.clone(), h.to.clone(), h.fov], [0.5, h.at.clone(), h.to.clone(), h.fov], [2.1, V(0.6, 5.6, 10.5), V(0, -0.6, 0.6), 46]])],
      [3.5, this.track([[2.0, V(23.4, -10.2, 18.8), V(14.2, -11.2, 12.2), 30], [3.6, V(21.4, -10.6, 16.6), V(14.4, -11.2, 12.4), 28]])],
      ...this.base ? this.offReel() : [[7.9, t => { const u = (t - 3.5) / 4.4; return { at: V(mix(66, 58, u), sea(mix(3.4, 1.9, u)), mix(40, 52, u)), to: V(mix(-2, 2, u), mix(-9, -1.5, smooth(0, 0.7, u)) - smooth(0.55, 1, u) * 2, mix(-8, -4, u)), fov: mix(46, 43, u), roll: 0 } }],
      [10.1, this.track([[7.9, V(17.4, 2.0, 19.5), V(3, 0.6, -6), 56], [10.1, V(16.4, 5.6, 17.5), V(1, -2.2, -10), 60]])]],
      [13.6, this.track([[10.0, V(-24, 18, 66), V(3, 4.5, -20), 45], [13.7, V(-13.5, 12, 51), V(2.4, 3.6, -20), 43]])],
      [99, this.track([[13.6, V(9, 9, 34), V(1, 2.4, -14), 45], [16.0, h.at.clone(), h.to.clone(), h.fov]])]
    ])
  },
  // how high above the water, second by second
  lift(t) { const u = max(0, t - 3.7); return t < 7.9 ? 58 * (u / 4.2) ** 2.3 : 58 + (t - 7.9) * 60 + (t - 7.9) ** 2 * 70 },
  rise(real, dt, input) {
    const { s } = this, { song, ride, whale, sea, court, clouds } = s, t = this.t
    if (this.soft) { this.once('hush', 0.05, () => { song.tick(1); song.wonder(0.5); s.cast.gasp() }); this.once('back', 0.8, () => { song.heart(); song.whale(0.9); this.wave(2.4) }); return this.softly(t, this.base ? 'white' : 'night', () => { this.toSky(); song.glory(); s.cast.cheer(1, 2.4) }) }
    // the lamps go down, the water under the glass turns dark; what shines there now is the back of the whale
    s.wantDim = t < (this.base ? 3.4 : 4.6) ? 0.07 : t < 10 ? 0.55 : 1; if (!s.aloft) { sea.sea.value = near(sea.sea.value, t < 3.7 ? 0.05 : 0.5, 2.5, real); s.waters(near(s.watered ?? 1, 0, 3.2, real)); this.stir = near(this.stir, t < 1 ? 0.1 : 0.85, t < 3 ? 2.2 : 1, real) }
    this.once('hush', 0.05, () => { song.tick(1); song.wonder(0.5); s.cast.gasp() }); this.once('dark', 0.5, () => song.heart()); this.once('back', 1.0, () => { if (!s.aloft) { s.lagoon.visible = false; whale.shade.visible = true } song.heart(); song.whale(0.5) }); this.once('wave1', 1.35, () => this.wave(2.4))
    this.once('eye', 2.0, () => { this.lid = 0.5; this.wave(2.6); this.pulse = 1; song.whale(1); this.wink = 0.01; s.outside(true); s.behind(true) }); if (t > 2.0) this.lid = t < 2.5 ? 0.42 : 0.95
    this.once('shake', 3.3, () => { song.rumble(5.5, 1); s.hands.rumble(0.6, 900) })
    if (t > 3.5 && !s.aloft) { s.height(this.lift(t)); sea.edgeOn.value = clamp(1 - s.high / 14); ride.nose = near(ride.nose, 0.24, 0.9, real); ride.swim = near(ride.swim, 0.5, 0.8, real); s.cam.shake = 0 }
    if (this.base) this.offAgain(t, real, dt); else {
    this.once('out', 3.75, () => { song.rush(0.55, 5, 160, 1.6); this.ring(0.7); s.cast.cheer(1, 2.4) }); this.once('push', 4.5, () => this.slap(1)); if (t > 3.9 && t < 8.6) this.pour(dt, clamp((8.6 - t) / 2.6)); this.once('leave', 5.55, () => { this.ring(1.5); song.rush(0.7, 3.4, 1200, 0.2); song.joy(1, true) })
    this.once('wind', 7.4, () => song.rush(0.6, 3.6, 260, 5)); this.sound.sea = clamp(1 - s.high / 60); this.sound.wind = clamp((t - 5) / 3) * (t > 10.4 ? 0.35 : 1)
    if (t > 8.2 && t < 10.1) for (let i = 0; i < (phone ? 1 : 3); i++) this.spray.puff([R(-26, 26), R(20, 34), R(-34, 22)], [0, R(-60, -44), 0], R(5, 12), [0.34, 0.42, 0.56], 1.3)
    }
    s.veil(t < 10.02 ? smooth(9.1, 9.95, t) : 1 - smooth(10.45, 11.7, t), this.base ? 'white' : 'night')
    this.once('sky', 10.02, () => { this.offEnd(); this.place = 'sky'; s.hour = 2; s.sky.hour.value = 2; s.outside(false); s.heaven(true); s.waters(0.12); whale.shade.visible = false; s.lagoon.visible = true; s.sky.flare.value = 0.1; clouds.level.value = -20; song.mode = 'sky'; song.glory(); this.stir = 0.7; ride.nose = 0.1; ride.swim = 0.42; s.cast.float = 0; s.fish.sky = 1; s.behind(true, true); this.surf.clear(); this.spray.clear() })
    if (t > 10.1) { s.sky.flare.value = near(s.sky.flare.value, 1, 0.9, real); s.cast.float = near(s.cast.float ?? 0, 1, 0.8, real) } this.once('close', 13.6, () => s.behind(false))
    this.skips(input)
  },
  // whoever holds the button wants to go on; with several people everybody has to
  skips(input) { const { s } = this, key = input.by === 'pad' ? 'A' : input.by === 'touch' ? 'a finger' : input.by === 'mouse' ? 'the button' : 'Space'; if (input.act || input.pointers.some(p => p.down && !p.walks)) this.told.skip = this.t; s.hint(this.t - (this.told.skip ?? -9) < 1.5 ? `Hold <b>${key}</b> ${s.match.persons > 1 ? 'together ' : ''}to skip` : '') },
  // the sky at once, without the way there
  toSky() { const { s } = this; this.place = 'sky'; s.outside(false); s.hour = s.sky.hour.value = 2; s.heaven(true); s.waters(0.12); s.lagoon.visible = true; s.fish.sky = 1; s.song.mode = 'sky'; s.wantDim = 1; s.height(0); s.sky.flare.value = 1; s.cast.float = 1; s.whale.shade.visible = false; s.clouds.level.value = -20; s.ride.nose = 0.1; s.ride.swim = 0.42; this.stir = 0.6; this.lid = undefined; this.leavePodium() },
  // the sea in the first sun
  toSea() { const { s } = this; s.morning(); this.place = 'morning'; s.outside(false); s.hour = s.sky.hour.value = 0.55; s.waters(1); s.lagoon.visible = true; s.fish.sky = 0; s.song.mode = 'night'; s.wantDim = 1; s.height(0); s.cast.float = 0; s.whale.shade.visible = false; s.sea.sea.value = 0.34; s.sea.edgeOn.value = 1; s.ride.nose = 0.04; s.ride.swim = 0; this.stir = 0; this.lid = undefined },
  // water runs off the body while it comes out of the sea
  pour(dt, k) {
    const { ride, sea } = this.s, y0 = sea.level.value; this.poured = (this.poured ?? 0) + dt * (phone ? 40 : 170) * k; while (this.poured > 1) {
      this.poured--; const z = R(-4.6, 4.9), side = random() < 0.5 ? -1 : 1, wide = 1.55 * Math.sqrt(max(0.05, 1 - ((z - 1.2) / 5.6) ** 2)), q = ride.point(side * wide * R(0.45, 0.98), R(-1.35, -0.55) * wide / 1.4, z, this.q); if (q.y < y0 + 0.6) continue
      this.surf.clump([q.x, q.y, q.z], [side * R(0, 1.4), R(-5, -1), R(-0.5, 0.5)], R(0.6, 1.7), COLD, R(1.1, 2.3)); if (random() < 0.3) this.spray.thread([q.x, q.y, q.z], [side * R(0.2, 1.6), R(-4, -1), 0], 0.7, phone ? 4 : 12, 0.06, [0.2, 0.34, 0.4])
    }
  },
  // the sea breaks all round the body
  ring(k) {
    const { ride, sea } = this.s, y = sea.level.value, n = phone ? 26 : 110; for (let i = 0; i < n; i++) { const z = R(-5, 5.2), side = random() < 0.5 ? -1 : 1, wide = 1.6 * Math.sqrt(max(0.05, 1 - ((z - 1.2) / 5.6) ** 2)), q = ride.point(side * wide, 0, z, this.q), up = R(4, 13) * k; this.surf.clump([q.x + side * R(0, 2), y + 0.2, q.z], [side * R(1.5, 6) * k, up, R(-1.5, 1.5)], R(1.2, 3) * (0.7 + k * 0.4), COLD, R(1.4, 2.6 + k * 0.6)); if (i % 2 === 0) this.spray.thread([q.x + side, y + 0.3, q.z], [side * R(2, 8) * k, up * 1.15, 0], 3, phone ? 6 : 22, 0.07, [0.25, 0.45, 0.5]) }
    for (let i = 0; i < (phone ? 4 : 12); i++) { const z = R(-4, 4.6), side = i % 2 ? 1 : -1, q = ride.point(side * 1.5, 0, z, this.q); this.spray.puff([q.x + side * 3, y + R(1, 4), q.z], [side * R(1, 4), R(1, 4) * k, 0], R(5, 10), [0.13, 0.17, 0.22], R(2.5, 4.5)) }
  },

  // ==== THE DIVE
  to_dive() {
    const { s } = this; Object.assign(this, { takes: false, plays: true, eyes: true, told: {}, soft: s.place.still }); s.hint(''); if (this.soft) return
    const h = s.behindMe(), low = t => SEA - this.fall(t)
    this.cutTo([
      [2.5, this.track([[0, h.at.clone(), h.to.clone(), h.fov], [2.6, h.at.clone().add(V(0, -1.3, -2.6)), h.to.clone().add(V(0, 0.4, 0)), h.fov - 3]])],
      [5.3, this.track([[2.5, V(50, 13, 38), V(0, 0, -9), 46], [5.4, V(44, 3, 32), V(0, -3, -9), 48]])],
      [7.15, this.track([[5.2, V(-15.6, 7.6, 24.5), V(1, -7.5, -12), 58], [7.5, V(-14.6, 5.6, 22.5), V(1, -9, -14), 64]])],
      [14.0, t => { const u = min(1, (t - 7.15) / 6.4), lift = this.crash.high(mix(33, 25, u), mix(95, 86, u)); return { at: V(mix(33, 25, u), low(t) + mix(3.0, 4.6, u) + lift * 1.2, mix(95, 86, u)), to: V(mix(-1, 2, u), low(t) + mix(25, 12, smooth(0.05, 0.33, u)) + lift * 0.4, -4), fov: 50, roll: lift * 0.02 } }],
      [999, t => this.round(t)]
    ])
  },
  fall(t) { return t < 5.2 ? 0 : t < 7.4 ? 620 - 560 * ((t - 5.2) / 2.2) ** 0.9 : max(0, 60 * (1 - ((t - 7.4) / 0.95) ** 1.35)) },
  dive(real, dt, input) {
    const { s } = this, { song, match: m } = s, t = this.t, won = m.won > 0
    this.once('end', 0.02, () => { song.joy(1, true); s.cast.cheer(1, 3.5); if (won) song.glory(); else song.pity(0.6) }); if (t < 2.4 && t > 0.3 && random() < real * 5) s.party(won)
    if (this.soft) { if (t < 14) this.softly(t - 1.5, 'dawn', () => { this.toSea(); song.whale(0.8) }); else { this.goOn = false; s.veil(1 - smooth(14, 15, t), 'dawn') } } else this.falls(t, real, dt)
    this.once('cup', 14.0, () => { s.sky.space.value = 0; this.surf.clear(); this.spray.clear(); this.crash.stop(); s.outside(false); s.lagoon.visible = true; this.stir = 0.3; this.ceremony(won) }); if (t > 14 && this.part) this.honour(real, dt)
    if (t < 13 && !this.soft) this.skips(input); if (t > (m.persons > 1 ? 19 : 17)) { const late = m.players.filter(p => p.i && p.person && !p.ready).map(p => s.people.name(p.i)).filter(Boolean).join(' and '), hit = input.by === 'touch' ? '<b>Tap</b>' : input.by === 'pad' ? '<b>A</b>' : input.by === 'keys' ? '<b>Space</b>' : '<b>Click</b>'
      // with panels over the picture they ask whether to play again
      if (m.persons > 1 && m.you.ready) s.hint(''), s.say(`Waiting for ${late || 'the others'}`); else if (!s.place.panels) { s.hint(`${hit} a new match`); if (input.press || input.pointers.some(p => p.fresh)) s.again = true } }
  },
  // the film of it: up, down through the morning clouds, and into the sea
  falls(t, real, dt) {
    const { s } = this, { song, ride, sea, clouds } = s
    this.once('call', 2.5, () => { s.behind(true); song.whale(1); this.pulse = 1; this.wave(2.4); s.lagoon.visible = false })
    if (t > 2.5 && t < 5.3) { ride.nose = near(ride.nose, -0.5, 1.3, real); this.slaps = null; ride.wantTail = 1.5; ride.speedTail = 1; clouds.level.value = -20 + 56 * smooth(3.4, 5.2, t); this.sound.wind = clamp((t - 3) / 2) }
    if (t > 2.4) this.plays = false; if (t > 5.22 && t < 7.4) { s.sky.space.value = clamp(s.high / 380) * 0.9; for (let i = 0; i < (phone ? 1 : 3); i++) this.spray.puff([R(-34, 34), R(-46, -20), R(-40, 14)], [0, R(50, 90), 0], R(4, 11), [0.5, 0.34, 0.3], 1.1) }
    s.veil(t > 13 ? 0.97 * smooth(13.3, 13.9, t) * (1 - smooth(14.0, 14.4, t)) : t < 5.25 ? smooth(4.35, 5.15, t) : t < 7.6 ? 1 - smooth(5.4, 6.0, t) : 0.34 * smooth(8.35, 8.39, t) * (1 - smooth(8.41, 8.7, t)), t < 7.6 ? 'dawn' : 'white'); this.once('wind', 4.3, () => song.rush(0.75, 4.2, 300, 4))
    this.once('morning', 5.22, () => { this.place = 'morning'; s.morning(); s.waters(1); s.fish.sky = 0; s.cast.float = 0; song.mode = 'night'; s.outside(true); s.height(620); this.stir = 0.5; s.sea.sea.value = 0.34; sea.edgeOn.value = 0; ride.swim = 0.1; s.behind(true) })
    if (t > 5.22 && t < 8.4) { s.height(this.fall(t)); s.cam.shake = 0; this.sound.sea = clamp(1 - s.high / 200) }
    if (t > 8.35 && !this.told.hit) { this.told.hit = 1; s.height(0); this.splashAll(); song.rumble(3, 1.3); song.rush(1, 4.5, 2400, 0.12); s.hands.rumble(1, 700); ride.nose = 0.04; ride.wantTail = 1.16; this.slaps = null }
    this.once('hang', 8.9, () => { s.lag.left = 1.9; s.lag.k = 0.3 }); if (t > 10.4 && t < 12.6) this.drift(dt)
    if (t > 13.1 && t < 13.7) this.over(dt)
    if (t > 8.4) { sea.edgeOn.value = near(sea.edgeOn.value, 1, 1.2, real); ride.nose = near(ride.nose, 0.04, 1, real); this.sound.sea = 1; this.sound.wind = near(this.sound.wind, 0, 1, real) }
    this.once('spout', 11.7, () => { song.blow(1); song.whale(0.6); this.spout(); this.wave(1.6) })
  },
  // the crown of water, the drops that fly ahead of it, and the mist it leaves behind
  splashAll() {
    const { sea } = this.s, { crash } = this, y = sea.level.value, o = {}, now = this.spray.time; crash.start(); this.misted = 0
    for (let i = 0; i < (phone ? 24 : 120); i++) { crash.edge(o); const k = R(0.82, 1.22), w = R(0.7, 1.5); this.spray.time = now + R(0, 0.3); this.spray.thread([o.x + o.nx * R(0.2, 2) + R(-1, 1), y + 0.2, o.z + o.nz * R(0.2, 2) + R(-1, 1)], [o.nx * o.out * w, o.up * k, o.nz * o.out * w], 9, phone ? 10 : 30, 0.055, [0.3, 0.26, 0.32]) } this.spray.time = now
    for (let i = 0; i < (phone ? 24 : 110); i++) { crash.edge(o); const k = R(0.25, 0.74), w = R(0.8, 1.7); this.surf.clump([o.x + o.nx * R(0.2, 3), y + 0.3, o.z + o.nz * R(0.2, 3)], [o.nx * o.out * w, o.up * k, o.nz * o.out * w], R(0.9, 2.6), [0.05, 0.06, 0.09], R(1.2, 2.5)) }
    for (let i = 0; i < (phone ? 5 : 14); i++) { crash.edge(o); this.spray.puff([o.x + o.nx * 5, y + R(1, 5), o.z + o.nz * 5], [o.nx * R(3, 9), R(2, 7), o.nz * R(3, 9)], R(6, 11), [0.17, 0.15, 0.24], R(3, 5)) }
  },
  // the ring wave breaks over the eye
  over(dt) { const c = this.s.view.camera, y = SEA; this.overs = (this.overs ?? 0) + dt * (phone ? 36 : 110); while (this.overs > 1) { this.overs--; const a = R(-0.75, 0.75), d = R(4, 11), fx = -c.matrixWorld.elements[8], fz = -c.matrixWorld.elements[10], x = c.position.x + (fx * cos(a) - fz * sin(a)) * d, z = c.position.z + (fz * cos(a) + fx * sin(a)) * d; this.surf.clump([x, y + 0.2, z], [-fx * R(2, 8), R(7, 12.5), -fz * R(2, 8)], R(0.6, 1.7), [0.05, 0.06, 0.09], R(0.8, 1.5)); if (random() < 0.4) this.spray.thread([x, y + 0.3, z], [-fx * R(3, 8), R(7, 12), -fz * R(3, 8)], 3, phone ? 5 : 14, 0.03, [0.3, 0.26, 0.32]) } },
  // what is left of it hangs in the air for a while and goes with the wind
  drift(dt) { const { crash } = this, y = this.s.sea.level.value, o = this.edgeOf ??= {}; this.misted = (this.misted ?? 0) + dt * (phone ? 4 : 11); while (this.misted > 1) { this.misted--; crash.edge(o); this.spray.puff([o.x + o.nx * R(4, 16), y + R(2, 15), o.z + o.nz * R(4, 16)], [R(1.5, 4), R(-0.6, 1), R(-1.5, 0.5)], R(5, 13), [0.2, 0.15, 0.2], R(3, 5.5)) } },
  // it breathes out: a tall breath of mist in the first sun
  spout() { const { ride } = this.s, q = ride.point(0, 0.95, 3.1, this.q); for (let i = 0; i < (phone ? 40 : 150); i++) { const u = random(); this.surf.clump([q.x + R(-0.4, 0.4), q.y, q.z + R(-0.4, 0.4)], [R(-1.5, 1.5), R(6, 19) * (0.4 + u * 0.6), R(-1.5, 1.5)], R(0.5, 1.5), [0.16, 0.14, 0.12], R(1.4, 2.8)) } for (let i = 0; i < 14; i++) this.spray.puff([q.x + R(-1, 1), q.y + i * 1.1, q.z + R(-1, 1)], [R(-0.6, 0.9), R(2, 6), R(-0.5, 0.5)], R(2.5, 6), [0.26, 0.2, 0.16], R(3, 5)) },
  // everything as it was in the evening
  reset() {
    const { s } = this; this.place = 'evening'; s.hour = s.sky.hour.value = 1.32; s.sky.sunAt.value.set(...s.dusk).normalize(); s.fill(); s.heaven(false); s.height(0); s.waters(1); s.wantDim = 1; s.veil(0); s.fish.sky = 0; s.cast.float = 0; this.leavePodium(); if (this.cup) this.cup.visible = false; s.song.mode = 'night'; s.whale.shade.visible = false; s.lagoon.visible = true; s.sea.sea.value = 0.34; s.sea.edgeOn.value = 1; s.ride.nose = 0.04; s.ride.swim = 0; this.stir = 0; this.lid = undefined; this.surf.clear(); this.spray.clear(); this.crash.stop(); s.outside(false); this.slaps = null; this.sound = { sea: 1, wind: 0 }
  }
}
