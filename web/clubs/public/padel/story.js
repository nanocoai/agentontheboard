// SPDX-License-Identifier: Apache-2.0
// What goes on round the points: the whale. It breathes, it looks, light runs through it after every hit, it slaps the sea
// when it liked a rally; and the great moments of the evening. When they come, the match decides (rules.js): every page is at
// the same place of the story, also one that comes in the middle of it.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { SEA } from './build.js'
import { Spray, Surf } from './deep.js'
import { podium } from './podium.js'
import { saga } from './saga.js'
import { tricks } from './shots.js'
import { voyage } from './voyage.js'
import { clamp, mix, smooth } from '../play/padel.js'
import { Crash } from './crash.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, exp, max, min, sin, cos, random, hypot } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), R = (a, b) => a + (b - a) * random(), widen = (fov, k) => Math.atan(Math.tan(fov * PI / 360) * k) * 360 / PI
// a flight of the eye through places: [seconds, at, to, field of view]
export const track = keys => t => {
  const n = keys.length - 1; let i = 0; while (i < n - 1 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), u2 = u * u, u3 = u2 * u, w = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2]
  const slope = (j, get) => { const p = keys[j - 1], q = keys[j + 1]; return !p || !q ? 0 : (get(q) - get(p)) / (q[0] - p[0]) }, at = get => get(a) * w[0] + slope(i, get) * h * w[1] + get(b) * w[2] + slope(i + 1, get) * h * w[3], v = k => V(at(q => q[k].x), at(q => q[k].y), at(q => q[k].z)); return { at: v(1), to: v(2), fov: at(q => q[3]) }
}
export class Story {
  constructor(s) {
    Object.assign(this, { s, phase: '', t: 0, tide: 0, sound: { sea: 1, wind: 0 }, plays: true, takes: false, eyes: false, pulse: 0, awake: 0.16, back: 0, long: 1, after: null, slaps: null, wink: 0, still: 1, stir: 0, told: {}, track, place: 'evening', base: 0, key: '', unsure: 0, mask: 0, mute: 0 })
    const { light, sea, sky, scene } = s; this.surf = new Surf(light, sea, sky); this.spray = new Spray(light, sea, sky); this.crash = new Crash(light, sea, sky); this.crash.whale = this.spray.whale = s.whale; this.surf.build(); this.spray.build(); scene.add(this.surf.mesh, this.spray.mesh, this.crash.build()); this.surf.level.value = this.spray.level.value = SEA; this.p = V(); this.q = V()
  }
  // a film runs that needs no match
  get film() { return this.phase === 'arrive' || this.phase === 'journey' }
  warm(i) { if (i === 0) { this.surf.clump([0, -5, -20], [0, 1, 0], 1, [0.1, 0.4, 0.4], 0.5); this.spray.crown(0, -5, -20, 1, 2, [0.1, 0.4, 0.4], 6) } }
  go(phase) { if (this.s.wild?.shot >= 0) this.s.wild.leave(); this.phase = phase; this.t = 0; this.goOn = false; this.after = null; this.slaps = null; this['to_' + phase]?.() }
  update(real, dt, input) {
    const { s } = this, m = s.match; this.mute = max(0, this.mute - real); if (s.on) this.follow(real)
    // the films run by the clock of the match. Whoever comes in the middle, or skips, gets the missed steps at once and in silence
    const was = this.t, film = s.on && (m.phase === this.phase || this.phase === 'dive' && m.phase === 'cup'), { song } = s, { on } = song; this.t = film ? m.film + (m.phase === 'cup' ? 14 : 0) : this.t + real; const late = film && this.t - was > 0.7; if (late) song.on = false
    this.abide(real); this[this.phase]?.(real, dt, input); if (late) { song.on = on; this.surf.clear(); this.spray.clear() }
    if (this.mask > 0) { this.mask = max(0, this.mask - real * 1.5); const k = smooth(0, 0.8, this.mask); if (!film || k > (s.veiled ?? 0)) s.veil(k, s.toned ?? 'night') }
    this.living(real, dt); this.surf.update(dt); this.spray.update(dt); this.crash.update(dt)
  }

  // ---- which part of the evening it is. A page that plays ahead can be wrong for a moment, so a change has to last a little.
  follow(real) {
    const { s } = this, m = s.match, key = m.phase + m.phaseAt; if (key === this.key) { this.unsure = 0; return } if (this.key && !s.live.alone && (this.unsure += real) < 0.1) return; this.key = key; this.unsure = 0
    // a match begins where the club lives: in the sea, or at the place of its last journey
    const here = this.base ? 'away' : 'evening', to = { evening: () => this.reset(), away: () => this.toAway(this.base), sky: () => this.toSky(), morning: () => this.toSea() }, at = place => { if (this.place !== place) { this.mask = 1; s.veil(1, place === 'sky' || place === 'away' ? 'night' : 'dawn'); to[place]() } }, { phase } = m; if (s.veiled) this.mask = max(this.mask, s.veiled * 0.8)
    if (phase === 'sea') { at(here); this.go('match'); s.say('') } else if (phase === 'rise') { at(here); this.go('rise') } else if (phase === 'sky') { at('sky'); this.go('match'); s.say('Up here everything is lighter. Jump!', 3600) }
    else if (phase === 'dive') { at('sky'); this.go('dive') } else if (this.phase !== 'dive') { this.mask = 1; this.go('dive') }
  }
  // another seat: the whole court is turned round for this page
  moved() { const { s } = this; this.mask = 1; for (const o of s.orbs) o.comet.cut(); s.cam.x = s.cam.z = 0 }

  // ---- the whale lives all the time
  living(real, dt) {
    const { s } = this, { whale, ride, sea, match: m } = s, t = s.time0, breath = sin(t * 0.52), rally = m.state === 'play' ? 1 : 0
    s.swell = breath * 0.14 - (this.inhale ?? 0) * 0.85; s.height(s.high); this.pulse = near(this.pulse, 0, 1.6, real); this.awake = near(this.awake, max(0.16 + s.heat * 0.6 + s.heart.full * (s.on ? 0.1 : 0.5) + s.heart.glad * 0.15, this.stir), this.stir > 0.3 ? 2 : 0.9, real)
    whale.glow.value = this.awake * this.still + this.pulse * 0.5; whale.waves.array.forEach(w => { w.x += dt * (4.2 + w.x * 0.9); w.y *= exp(-dt * 0.75) })
    // the eye: heavy lid, now and then it blinks; wide open when the rally is long
    this.wink -= real; if (this.wink < -R(2.5, 6)) this.wink = 0.24; const open = this.lid ?? mix(0.42, 0.72, clamp(this.awake * 1.3)); whale.lid.value = near(whale.lid.value, this.wink > 0 ? -0.9 : open, this.wink > 0 ? 22 : this.phase === 'arrive' ? 6 : 8, real)
    this.slapping(dt); ride.update(dt)
  }
  // light that runs from the court to the head and to the tail
  wave(strong) { const w = this.s.whale.waves.array, i = this.nextWave = ((this.nextWave ?? 0) + 1) % w.length; w[i].set(0.9, strong) }
  // the tail goes up, waits, and comes down on the sea
  slap(k = 1) { if (!this.slaps) this.slaps = { t: 0, k, done: false } }
  // it goes down a little and flicks up: that throws something into the club
  flick() { this.slaps = { t: 0, flick: true } }
  slapping(dt) {
    const o = this.slaps, { ride, song, sea } = this.s; if (!o) { ride.wantTail = 1.16; ride.speedTail = 0.9; return } o.t += dt
    if (o.flick) { const u = o.t; ride.wantTail = u < 0.26 ? 0.9 : u < 0.62 ? 1.62 : 1.16; ride.speedTail = u < 0.26 ? 7 : u < 0.62 ? 11 : 1.6; if (u > 1.8) this.slaps = null; return }
    if (o.t < 0.7) { ride.wantTail = 1.42; ride.speedTail = 3.2 } else if (o.t < 1.75) { ride.wantTail = -0.16; ride.speedTail = 1.2 + (o.t - 0.7) * 6 } else if (o.t > 2.5) { ride.wantTail = 1.16; ride.speedTail = 0.75; if (o.t > 4.6) this.slaps = null }
    const p = ride.point(0, 0, -6.4, this.p); if (!o.done && o.t > 0.75 && p.y < sea.level.value + 1.2) { o.done = true; this.splash(o.k); song.rush(0.5 * o.k, 2.6, 900, 0.18); this.s.cam.shake = max(this.s.cam.shake, 0.05 * o.k); this.s.cast.gasp(); song.wonder(0.7); this.s.hands.rumble(0.7, 260) }
    // water runs off the flukes while they rise
    if (o.t > 2.5 && o.t < 4.4 || o.t < 0.6) for (let i = 0; i < (phone ? 2 : 7); i++) { const u = R(-1, 1), q = ride.point(u * 2.7, 0, -6.1 - abs(u) * 0.75 + R(-0.2, 0.1), this.q); if (q.y > sea.level.value + 1) { this.surf.clump([q.x, q.y - 0.3, q.z], [R(-0.4, 0.4), R(-2.5, -0.5), R(-0.4, 0.4)], R(0.3, 0.75), [0.02, 0.1, 0.11], R(0.8, 1.7)); if (i === 0) this.spray.thread([q.x, q.y, q.z], [0, R(-1, 0.5), 0], 0.5, 5, 0.03, [0.1, 0.16, 0.16]) } }
  }
  splash(k) {
    const { ride, sea } = this.s, y = sea.level.value, cold = [0.05, 0.4, 0.45], n = phone ? 26 : 90; for (let i = 0; i < n; i++) { const u = R(-1, 1), q = ride.point(u * 2.8, 0, -6.4 + R(-0.7, 0.7), this.q), up = R(7, 19) * k * (1.15 - abs(u) * 0.45), out = R(-3, 3) + u * 4; this.surf.clump([q.x + R(-1.5, 1.5), y + 0.2, q.z + R(-1.5, 1.5)], [out, up, R(-3, 3.5)], R(1.3, 3.4), cold, R(1.5, 3.1)); if (i % 2 === 0) this.spray.thread([q.x, y + 0.3, q.z], [out * 1.2, up * 1.12, R(-3, 5)], 5, phone ? 8 : 26, 0.075, [0.2, 0.5, 0.5]) }
    for (let i = 0; i < (phone ? 5 : 14); i++) { const u = R(-1, 1), q = ride.point(u * 2.6, 0, -6.4, this.q); this.spray.puff([q.x, y + R(1, 6), q.z], [R(-2, 2), R(2, 6), R(-2, 3)], R(4, 9), [0.12, 0.16, 0.2], R(3, 5)) }
  }

  // ---- what happened on the court
  heard(e) {
    const { s } = this; if (e.type === 'hit') { this.pulse = min(1, this.pulse + 0.25 + e.power * 0.7); this.wave(0.5 + e.power * 1.1 + s.heat * 0.5); if (e.kind === 'smash' && e.power > 0.72 && e.player.i === 0) this.slap(0.8) }
    if (e.type === 'point' && e.hits >= 7 && !e.more) this.slap(1)
  }

  // ---- the opening: the eye that one has seen while the world was loading (padel-first.webp is its first picture) blinks, and opens wide;
  // then one sees how large it is, what it carries, and who is there. Who has been here before goes the short way.
  to_arrive() {
    const { s } = this; Object.assign(this, { hurry: 0, takes: false, plays: true, eyes: true, back: 0, wink: 0, told: {}, short: s.place.known }); this.base = this.abode(); this.remember(true); if (this.place !== (this.base ? 'away' : 'evening') || (s.away ?? 0) !== this.base) this.homeward(); this.lid = s.whale.lid.value = 0.62; s.outside(true); s.behind(true); s.hint(''); const h = s.place.stay('home'), eye = [V(23.2, -10.4, 18.6), V(14.2, -11.2, 12.2), 30], end = [h.at.clone(), h.to.clone(), h.fov]
    this.fly = this.short ? track([[0, ...eye], [0.3, V(23.25, -10.37, 18.64), V(14.2, -11.2, 12.2), 30], [1.5, V(27, 5.5, 33), V(5, -2.6, 3), 43], [2.9, ...end]]) : track([[0, ...eye], [0.9, V(23.3, -10.34, 18.67), V(14.2, -11.2, 12.2), 30], [1.7, V(24.8, -9.4, 19.8), V(14, -10.8, 11.8), 31], [2.95, V(39, 1.8, 26), V(5, -4, 0), 41], [3.95, V(21, 10.5, 32), V(0, -1, -5), 45], [5, ...end]]); this.lasts = this.short ? 2.9 : 5; this.last = null
    if (s.place.still) { this.fly = () => ({ at: end[0], to: end[1], fov: end[2] }); this.lasts = 0.35 } // less motion: the curtain goes, and one is there
  }
  arrive(real, dt, input) {
    const { s, told, lasts: long, short } = this, t = this.t, near_ = long - (short ? 1.0 : 1.35); this.lid = t < 0.9 || t > 1.8 ? 0.62 : 0.82; if (t > (short ? 0.1 : 0.7) && !told.wink) { told.wink = 1; this.wink = 0.26 } if (t > 0.25 && !told.voice) { told.voice = 1; s.song.whale(0.9) } if (t > (short ? 0.4 : 1.1) && !told.wave) { told.wave = 1; this.wave(2); this.pulse = 1 } if (t > 1.9 && !short && !told.slap) { told.slap = 1; this.slaps = { t: 2.4, k: 1, done: true } }
    { const k = 9 * (1 - smooth(0.32 * long, 0.58 * long, t)); s.light.lampAt.value.set(19.6, -7.6, 15.4); s.light.lampHue.value.set(1 * k, 0.62 * k, 0.34 * k); const o = this.fly(t); s.lens(mix(o.at.distanceTo(o.to), s.place.stay('home').lens, smooth(near_, long, t))) }
    if (t > near_ && s.isOutside) s.outside(false); s.court.mirror.value = smooth(near_, near_ + 0.4, t); if (t > near_ + 0.5) s.behind(false)
    // who cannot wait flies the same way, only much faster
    if (!this.hurry && t > 0.3 && t < long - 0.7 && (input.press || input.next || input.pointers.some(p => p.fresh))) { this.hurry = 0.01; s.song.rush(0.7, 1.1, 420, 5) }
    if (this.hurry) this.t += real * 4.4 * smooth(0, 0.35, this.hurry += real) * (1 - 0.6 * smooth(long - 1.1, long - 0.1, this.t)); if (this.t >= long) this.go('home')
  }
  // ---- nobody plays here at the moment: the eye stands at a place (place.js), the club is at home (home.js)
  to_home() { const { s } = this; Object.assign(this, { takes: false, plays: true, eyes: true, lid: undefined, back: 0 }); s.hint(''); s.light.lampHue.value.set(0, 0, 0); s.outside(false); s.behind(false); s.wantDim = 1; if (this.stop) this.title(0); s.place.arrived(); this.settle() }
  // ---- the match
  to_match() { const { s } = this; s.hint(''); this.hinted = false; s.lag.left = 0; s.lens(13); s.light.lampHue.value.set(0, 0, 0); this.takes = true; this.plays = true; this.eyes = false; this.lid = undefined; s.outside(false); s.behind(false); if (this.place === 'sky') { s.wantDim = 1; s.sky.flare.value = 1; s.cast.float = 1; s.whale.shade.visible = false; this.stir = 0.6 } }
  match(real, dt, input) { const { s } = this, m = s.match; this.teach(input); if (!s.aloft) s.hour = 1.32 + (m.score[1] + m.score[-1]) * 0.06 }
  // three small hints; the first balls wait a little for the one who has never played
  teach(input) {
    const { s } = this, m = s.match, you = m.you, by = input.by, hit = by === 'touch' ? '<b>Tap</b>' : by === 'pad' ? '<b>A</b>' : by === 'keys' ? '<b>Space</b>' : '<b>Click</b>', run = by === 'touch' ? '<b>left thumb</b> runs' : by === 'pad' ? '<b>stick</b> runs' : by === 'keys' ? '<b>W A S D</b> runs' : 'the <b>mouse</b> leads'
    if (you.taught > 3) { if (this.hinted) { s.hint(''); this.hinted = false; this.more = 0 } // what else one can do, once, while one waits for the next ball
      if (this.more !== undefined && this.more < 9 && (m.state === 'serve' || this.more > 0)) { this.more += this.s.real; s.hint(this.more > 7 ? '' : by === 'touch' ? '<b>Pull down</b> for a lob' : by === 'pad' ? '<b>X</b> lob · <b>B</b> jump' : by === 'keys' ? '<b>E</b> lob · <b>Shift</b> jump' : '<b>Right button</b> lob · <b>Shift</b> jump') } return } this.hinted = true
    if (m.state === 'serve') s.hint(m.server === 0 ? `${hit} to serve` : m.server === 1 && s.two ? `Player 2 serves: <b>${s.input?.second?.pad ? 'A' : 'Enter'}</b>` : ''); else if (m.state === 'play') s.hint(m.ball.by < 0 ? `${hit} to hit · ${run}` : ''); else s.hint('')
  }
  // ---- where the eye goes when it is not behind the player. home: where that would be
  shot(real, home) { if (this.phase === 'arrive') return this.fly(this.t); if (this.phase === 'journey') return this.scene.fly(this.t - this.scene.from); if (this.phase === 'rise' || this.phase === 'dive') return !this.soft ? this.playReel(this.t, this.s) : this.part ? this.round(20) : null; return null }
  eye(real, v, home) {
    const o = this.shot(real, home); if (o) { v.at.copy(o.at); v.to.copy(o.to); v.fov = o.own ? o.wide && v.camera.aspect < 0.72 ? widen(o.fov, min(1.34, 0.72 / v.camera.aspect)) : o.fov : v.camera.aspect >= 0.8 ? o.fov : o.fov * 1.45; v.roll = o.roll ?? 0; v.go(real, 0); const far = o.at.distanceTo(o.to); if (this.phase === 'rise' || this.phase === 'journey' || this.phase === 'dive' && this.t < 14) this.s.lens(o.lens ?? this.lens ?? far); this.last = { at: v.at.clone(), to: v.to.clone(), fov: v.fov, lens: this.phase === 'rise' ? far : 13 }; this.back = this.long = this.s.place.still ? 0 : o.back ?? 0.8; return true }
    if (this.back > 0) { this.back -= real; const k = smooth(0, 1, clamp(this.back / this.long)), l = this.last; v.at.lerpVectors(home.at, l.at, k); v.to.lerpVectors(home.to, l.to, k); v.fov = mix(home.fov, l.fov, k); v.roll = 0; if (this.phase === 'match') this.s.lens(mix(13, l.lens, k)); v.go(real, 0); return true }
    return false
  }
}

Object.assign(Story.prototype, saga, podium, voyage, tricks)
