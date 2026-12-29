// SPDX-License-Identifier: Apache-2.0
// What the whale does in the middle of a rally, and what a burning ball does to a player: how it looks, sounds and what is said.
// When it comes, and what it does to the ball, the match decides (rules.js); everything here is worked out from the match, so
// all pages show the same, also one that comes in the middle of it.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { AXIS } from './build.js'
import { lean } from './lean.js'
import { LEAN, OUT, H, WARN, clamp, mix, smooth } from '../play/padel.js'
import { Bubbles, Medusa, Pearls, Shards } from './wonders.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, exp, max, min, sin, cos, sign, round, random } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), R = (a, b) => a + (b - a) * random()
// somebody who was thrown out: in the sea, out of the blowhole, home (seconds)
const SPLASH = 1.75, SPOUT = 2.5, HOME = OUT * H, CALL = WARN * H, BODY = 0.8, FALL = 22, RISE = 18
const FIRE = [1.5, 0.55, 0.12], BLUE = [0.3, 0.8, 1.7], PEARL = [[1, 0.62, 0.32], [0.35, 0.8, 1.35]]
const SAID = { jelly: ['A guest at the net', 'It plays the ball too'], two: ['Two balls!', 'Each of them is a point'], roll: ['The whale rolls', 'The ball runs downhill'], breath: ['It breathes out', 'Everybody flies'], sky: ['All the way round', 'Hold on!'] }

export class Wild {
  constructor(s) { Object.assign(this, { s, tip: 0, on: 0, rate: 0, routes: [0, 1, 2, 3].map(() => null), gifts: [], shot: -1, p: V(), q: V(), up: V(), turn: new T.Quaternion(), spin: new T.Quaternion(), axis: V(), struck: 0, wasY: -9, taught: 0 }) }
  build() {
    const { light, sea, sky, court, scene, twice } = this.s; this.medusa = new Medusa(light, sea, sky).build(); this.bubbles = new Bubbles(light, sea, sky); this.shards = new Shards(light, sky); this.pearls = new Pearls(light, sea, sky)
    scene.add(this.medusa.mesh, this.bubbles.build(), this.shards.build(), this.pearls.build()); twice.below.add(this.medusa.shade); this.court = court; return this
  }
  warm(i) { if (i === 0) { this.medusa.update(0, 0, 1.6, 1); this.bubbles.put(0, 1, 4, 0.1, 0.5, 2); this.shards.burst(0, -1, 0, 1.2); this.pearls.set(0, 1, 1, 4, 0.07, PEARL[0]); this.pearls.update(0, true); this.bubbles.update(0) } if (i === 4) { this.medusa.update(0, 0, -9, 0); this.shards.age = 99; this.shards.update(0); this.pearls.update(0, false); this.bubbles.last = -99; this.bubbles.update(0) } }

  // ---- big words, that lean with the court
  call(title, more = '') {
    const e = this.words ??= (() => { const d = document.createElement('div'); d.id = 'call'; d.innerHTML = '<b></b><i></i>'; document.body.insertBefore(d, document.getElementById('words')); return d })(); e.children[0].textContent = title; e.children[1].innerHTML = more; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.quiet); this.quiet = setTimeout(() => e.classList.remove('on'), 2300)
  }

  update(real, dt) {
    const { s } = this, m = s.match; this.roll(real, dt, m); this.guest(real, dt, m); this.breath(real, dt, m); for (const p of m.players) this.flying(p, real, dt); this.shine(real, dt, m); this.bubbles.update(dt)
    const gone = this.shards.update(dt); if (this.hurt && gone < 0.5) s.song.mend(clamp((this.shards.x ?? 0) / 7, -1, 1)); this.hurt = gone > 0.5; this.court.gone.value.set(this.shards.x ?? 0, this.shards.side ?? 1, gone, 0)
  }
  heard(e) { this['on_' + e.type]?.(e) }
  on_wild(e) { const { s } = this, { song } = s, [a, b] = SAID[e.kind === 'roll' && s.aloft ? 'sky' : e.kind]; this.call(a, b); song.call(e.kind); s.story.pulse = 1; s.story.wave(1.6); s.story.wink = 0.01; if (e.kind === 'two') s.story.flick(); if (e.kind === 'roll') { song.groan(); this.side = 0 } s.cast.gasp() }

  // ==== IT ROLLS. The club stands still in our numbers, so the world turns round it; the eye goes halfway with the court.
  roll(real, dt, m) {
    const { s, court } = this, { light, house, sea, cast, song } = s, a = m.tilt * (s.aloft ? 1 : 1.5), w = court.wash.value, most = LEAN * 1.5, k = clamp(abs(a) / most)
    if (a || lean.angle) {
      lean.set(a, s.aloft ? 2 : AXIS); const to = light.emberTo.value; this.ember ??= to.clone(); to.copy(this.ember); if (a) lean.unturn(to); else this.ember = null
      const y = house.meshes.boats.position.y - lean.pivot; house.meshes.boats.rotation.z = a; house.meshes.boats.position.set(-y * lean.s, lean.pivot + y * lean.c, 0)
    }
    const slope = s.aloft ? sin(a) * 0.3 : a; this.tip = near(this.tip, slope * 0.45, 9, real); cast.slope = near(cast.slope ?? 0, slope * 0.75, 7, real)
    // water runs over the glass to the low side
    const side = a > 0 ? 1 : -1; if (s.aloft || k < 0.02) { w.z = near(w.z, 0, 5, real) } else { if (w.y !== side) { w.y = side; w.x = 5.6 } w.x = near(w.x, 5.2 - 6.4 * smooth(0.1, 1, k), 2.6, real); w.z = near(w.z, smooth(0.06, 0.4, k), 5, real) }
    if (m.wild === 'roll' && !s.aloft && k > 0.55 && this.side !== side) { this.side = side; song.swash(side); song.wonder(0.9); for (let i = 0; i < (phone ? 10 : 46); i++) { const z = R(-13, 15), x = side * R(13.2, 15.5); this.s.story.surf.clump([x, sea.level.value + 4.4, z], [side * R(-2.6, 0.6), R(8, 14.5), R(-1.5, 1.5)], R(0.9, 2.4), [0.05, 0.34, 0.4], R(1.4, 2.6)); if (i % 3 === 0) s.story.spray.thread([x, sea.level.value + 4.6, z], [side * R(-3, 0), R(10, 16), 0], 3, phone ? 5 : 16, 0.05, [0.2, 0.45, 0.5]) } }
    if (m.wild === 'roll' && s.aloft && m.wildFor > 0 && m.wildLeft > 2 && this.side !== 2) { this.side = 2; song.swash(1); s.cast.cheer(0.7, 3); song.joy(0.7, true) }
  }

  // ==== THE JELLYFISH AT THE NET
  guest(real, dt, m) {
    const here = m.wild === 'jelly', u = clamp(1 + m.wildFor / CALL), j = m.jelly, { medusa, court } = this, g = court.guest.value; this.on = near(this.on, here ? smooth(0, 0.7, u) : 0, here ? 6 : 3, real); if (this.on < 0.004 && !here) { if (g.w) { g.w = 0; medusa.update(dt, 0, -9, 0) } return }
    const y = here ? m.wildFor < 0 ? mix(-6.5, -2.6, smooth(0, 1, u)) : j.y : this.wasY - real * 2.4, x = here ? j.x : this.wasX; this.struck = near(this.struck, 0, 3, real); medusa.update(dt, x, y, this.on); const beat = 0.5 + 0.5 * sin(medusa.t.value * 1.9), c = court.guestHue.value; c.set(0.34 + this.struck, 0.42 + this.struck * 0.8, 0.95 + this.struck * 0.5); g.set(x, max(0.35, y), 0, this.on * (0.8 + beat * 0.4) * (y < 0 ? 1.5 : 1))
    // through the glass as if it were the skin of the water
    if ((this.wasY < -0.6) !== (y < -0.6) && this.on > 0.3) { const { s } = this; s.court.pulse(x, 0, 1.6, [0.4, 0.8, 1.3]); s.sea.touch(x, 0, x, 0, 1.6, -2.4, 1.6); s.sparks.drops(V(x, 0.04, 0), 26, 3.4, [0.5, 0.85, 1.2]); s.sparks.mist(V(x, 0.1, 0), 9, 0.5, [0.14, 0.3, 0.45], 1.1, 0.6); s.song.plop() } this.wasY = y; this.wasX = x
  }
  on_jelly(e) { const { s } = this, hue = s.orbs[e.who].hue; this.medusa.strike(e.x, e.y, e.z, hue); this.struck = 1; s.song.boing(e.v, clamp(e.x / 7, -1, 1)); s.sparks.flash(V(e.x, e.y, e.z), 0.5, hue, 0.2); s.sparks.burst(V(e.x, e.y, e.z), V(0, 0.4, sign(e.z) || 1), 12, 4, [0.6, 0.8, 1.4], 0.01); s.cast.cheer(0.25, 0.8) }

  // ==== THE SECOND BALL: the tail of the whale throws it. While it is only called, a comet flies from the tail to the club.
  thrownIn(m) { if (m.wild !== 'two' || m.wildFor >= 0.04) return null; const u = clamp((1 + m.wildFor / CALL - 0.34) / 0.66); if (u <= 0) return null; const a = this.s.ride.point(0, 0.3, -5.6, this.p), b = this.q.set(m.wildDir * 1.5, 7.5, 0), w = 4.4 * (1 - u) * smooth(0, 0.25, u), k = u ** 0.85; return this.up.set(mix(a.x, b.x, k) + sin(u * 11) * w, mix(a.y, b.y, k) + sin(u * PI) * 1.6 + cos(u * 11) * w * 0.55 - w * 0.5, mix(a.z, b.z, k)) }
  on_second(e) { const { s } = this, at = V(e.x, e.y, e.z), hue = s.orbs[1].hue; s.sparks.flash(at, 1.7, hue, 0.3); s.sparks.burst(at, V(0, -0.3, 0), phone ? 20 : 54, 9, hue, 0.02); s.sparks.mist(at, 6, 0.4, hue.map(v => v * 0.4), 0.7, 0.2); s.song.second(); s.cast.cheer(0.5, 1.2); s.court.pulse(e.x, e.z, 1.2, hue) }

  // ==== ITS BREATH: bubbles through the floor, and nobody weighs anything
  breath(real, dt, m) {
    const { s, bubbles } = this, up = !s.aloft && m.lift > 0.5, soon = m.wild === 'breath' && !up && m.wildLeft > 0.5; this.rate = near(this.rate, up ? 1 : soon ? 0.4 : 0, up ? 3 : 2, real); if (!s.aloft && (s.story.phase === 'match' || s.story.phase === 'free')) s.cast.float = near(s.cast.float ?? 0, up ? 0.9 : 0, up ? 1.6 : 2.4, real)
    if (this.rate < 0.02) return; this.owed = (this.owed ?? 0) + dt * this.rate * (phone ? 26 : 74); while (this.owed > 1) { this.owed--; const big = random() ** 3, wide = random() < 0.3; bubbles.put(wide ? (random() < 0.5 ? 1 : -1) * R(5.4, 8.5) : R(-4.8, 4.8), R(0.02, 0.2), wide ? R(-11, 11) : R(-9.8, 9.8), 0.025 + big * 0.17 + random() * 0.03, 0.55 + random() * 0.6 + big * 0.7, R(4, 8.5)) }
    s.court.tide.value = max(s.court.tide.value, this.rate * 0.42); if (up && random() < real * 7) s.song.bubble()
  }
  on_float(e) {
    const { s } = this, { song, sparks, story, court } = s; if (!e.on) { song.land(2.4); for (const p of s.match.players) sparks.drops(V(p.x, 0.03, p.z), 6, 1.2, [0.5, 0.85, 1]); return }
    song.blow(1.2); song.whale(0.7); song.bubbles(); story.spout(); s.cam.shake = max(s.cam.shake, 0.06); s.cam.lean = max(s.cam.lean, 4); s.cast.cheer(0.8, 3); for (let i = 0; i < (phone ? 40 : 130); i++) this.bubbles.put(R(-4.9, 4.9), R(0, 0.3), R(-9.8, 9.8), 0.03 + random() ** 2.5 * 0.2, R(1.2, 2.8), R(2.6, 6)); for (const x of [-3, 0, 3]) for (const z of [-7, -2.5, 2.5, 7]) { court.pulse(x, z, 0.9, [0.4, 1, 1.1]); sparks.mist(V(x, 0.1, z), phone ? 2 : 5, 0.6, [0.1, 0.24, 0.3], 1.4, 1.2) }
  }

  // ==== THROWN OUT: through the wall, over the deck, into the sea; the whale spits them out again
  route(p) {
    const far = p.team < 0 ? -1 : 1, left = max(0.3, 10 - abs(p.from.z)), k = left / max(0.4, abs(p.way.z)), wx = clamp(p.from.x + p.way.x * k * 0.7, -4.3, 4.3), tw = clamp(left / 21, 0.1, 0.42), side = wx + p.from.x * 0.2 + p.i * 0.01 >= 0 ? 1 : -1
    return { far, wx, tw, sx: side * (far < 0 ? 10.5 : 21), sz: far < 0 ? -37 : 28, side, wall: false, splash: false, spout: false, home: false }
  }
  // the middle of the body, t seconds after it was hit. Returns how far it has turned over.
  where(p, t, r, out) {
    const { ride, sea } = this.s; if (t < r.tw) { const u = t / r.tw; out.set(mix(p.from.x, r.wx, u), mix(BODY, 1.5, sin(u * PI / 2)), mix(p.from.z, 10 * r.far, u)); return u * 1.2 }
    if (t < SPOUT) { const T1 = SPLASH - r.tw, w = min(t, SPLASH + 0.2) - r.tw, y = this.s.aloft ? -21 : sea.level.value, vy = (y - 1.5 + FALL / 2 * T1 * T1) / T1; out.set(mix(r.wx, r.sx, w / T1), 1.5 + vy * w - FALL / 2 * w * w, mix(10 * r.far, r.sz, w / T1)); return 1.2 + w * 8.5 }
    const u = clamp((t - SPOUT) / (HOME - SPOUT)), T2 = HOME - SPOUT, w = u * T2, a = ride.point(0, 0.8, 3.1, this.p), vy = (BODY - a.y + RISE / 2 * T2 * T2) / T2; out.set(mix(a.x, p.to.x, u ** 1.15), a.y + vy * w - RISE / 2 * w * w, mix(a.z, p.to.z, u ** 1.6)); return -4 * PI * (1 - (1 - u) ** 1.7)
  }
  on_thrown(e) {
    const { s } = this, p = e.player, at = V(e.x, e.y, e.z), hue = e.level > 1 ? BLUE : FIRE, { sparks, song, cam } = s; this.routes[p.i] = this.route(p); sparks.flash(at, 1.9, hue, 0.3); sparks.burst(at, V(e.dx, 0.35, e.dz), phone ? 26 : 70, 15, hue, 0.02); sparks.mist(at, phone ? 4 : 10, 0.5, hue.map(v => v * 0.3), 0.7, 0.4); song.burn(1); song.fling(p.i === 0); cam.shake = max(cam.shake, p.i === 0 ? 0.22 : 0.12); cam.lean = max(cam.lean, 6); s.hands.rumble(p.i === 0 ? 1 : 0.5, p.i === 0 ? 500 : 180); s.cast.gasp(); song.wonder(1)
    const b = s.cast.players[p.i]; b.feel('surprised'); b.hop(0.6); if (p.i === 0) this.call('Splash!', 'The whale brings you back. Choose where you land')
  }
  // everything on the way, frame by frame
  flying(p, real, dt) {
    const { s } = this, t = p.out; let r = this.routes[p.i]; if (t < 0) { this.routes[p.i] = null; return } r ??= this.routes[p.i] = Object.assign(this.route(p), t > 0.3 ? { wall: true, splash: t > SPLASH + 0.2, spout: t > SPOUT + 0.2 } : {}); const at = this.up, { song, sparks, story, cam } = s; this.where(p, t, r, at)
    if (!r.wall && t >= r.tw) { r.wall = true; const pane = clamp(round(r.wx / 2) * 2, -4, 4); this.shards.burst(pane, r.far, clamp(r.wx, pane - 0.8, pane + 0.8), 1.5); song.shatter(r.wx / 6); sparks.flash(V(r.wx, 1.5, r.far * 10), 1.3, [1, 1.1, 1.2], 0.2); sparks.burst(V(r.wx, 1.5, r.far * 10), V(0, 0.3, r.far), phone ? 16 : 40, 9, [0.8, 1.1, 1.2], 0.012); cam.shake = max(cam.shake, 0.1) }
    if (t > 0.05 && t < SPLASH && dt > 0) sparks.put(at, [R(-0.6, 0.6), R(-0.2, 0.8), R(-0.6, 0.6)], R(0.16, 0.34), FIRE.map(v => v * 0.45 * (1 - t / SPLASH)), 0.5, 1, 2, 0.02)
    if (!r.splash && t >= SPLASH) { r.splash = true; this.plunge(r); song.plunge(r.sx / 25) }
    if (!r.eye && t > 2.22) { r.eye = true; if (p.i === 0) story.wink = 0.26 }
    if (!r.spout && t >= SPOUT - 0.12) { r.spout = true; song.blow(1.1); song.spit(); story.wave(1.5); story.pulse = 1; const q = s.ride.point(0, 0.95, 3.1, this.p); for (let i = 0; i < (phone ? 18 : 46); i++) this.jet(q, p, 1, 0.35 + random() * 0.4) }
    if (t > SPOUT && t < SPOUT + 0.85 && dt > 0) { const q = s.ride.point(0, 0.95, 3.1, this.p); this.poured = (this.poured ?? 0) + dt * (phone ? 34 : 105); while (this.poured > 1) { this.poured--; this.jet(q, p, 1 - (t - SPOUT) / 0.85, R(0.35, 0.92)) } }
    if (t > SPOUT && t < HOME && dt > 0) for (let i = 0; i < (phone ? 1 : 3); i++) sparks.put(at, [R(-1, 1), R(-0.5, 1.5), R(-1, 1)], R(0.008, 0.02), s.aloft ? [1.2, 1.1, 0.8] : [0.5, 0.85, 1.1], R(0.3, 0.8), 0, 0.6)
  }
  jet(q, p, k, way) { const { story, aloft } = this.s, T2 = HOME - SPOUT, vy = (BODY - q.y + RISE / 2 * T2 * T2) / T2 * way * 0.72, dz = (p.to.z - q.z) / T2 * 0.35 * way, dye = aloft ? [0.2, 0.22, 0.3] : [0.035, 0.2, 0.25]; story.surf.clump([q.x + R(-0.4, 0.4), q.y, q.z + R(-0.4, 0.4)], [R(-1.5, 1.5) + (p.to.x - q.x) / T2 * way * 0.5, vy + R(-1, 1), dz + R(-1.4, 1.4)], R(0.3, 0.9) * (0.5 + k * 0.6), dye, R(1, 2)); if (random() < 0.3) story.spray.thread([q.x, q.y, q.z], [R(-1.4, 1.4), vy * 1.05, dz], 1.6, phone ? 5 : 16, 0.035, [0.3, 0.5, 0.55]) }
  // a column of water; up in the sky a cloud that bursts
  plunge(r) {
    const { story, sea, aloft, sparks } = this.s, y = aloft ? -20 : sea.level.value, x = r.sx, z = r.sz, n = phone ? 22 : 80, cold = [0.03, 0.24, 0.29]; if (aloft) { for (let i = 0; i < (phone ? 7 : 26); i++) story.spray.puff([x + R(-4, 4), y + R(-1, 6), z + R(-4, 4)], [R(-3, 3), R(5, 15), R(-3, 3)], R(3, 7), [0.4, 0.46, 0.6], R(1.6, 3)); return }
    for (let i = 0; i < n; i++) { const a = random() * 2 * PI, d = random() ** 1.6, up = (r.far < 0 ? 25 : 19) * (1.05 - d * 0.72) * R(0.55, 1); story.surf.clump([x + cos(a) * d * 1.6, y + 0.2, z + sin(a) * d * 1.6], [cos(a) * (0.6 + d * 5.5), up, sin(a) * (0.6 + d * 5.5)], R(0.9, 2.3), cold, R(1.4, 2.9)); if (i % 2 === 0) story.spray.thread([x, y + 0.3, z], [cos(a) * (1 + d * 6), up * 1.1, sin(a) * (1 + d * 6)], 3, phone ? 6 : 22, 0.05, [0.2, 0.5, 0.55]) }
    for (let i = 0; i < (phone ? 3 : 8); i++) story.spray.puff([x + R(-1, 1), y + R(1, 8), z + R(-1, 1)], [R(-1.5, 1.5), R(3, 8), R(-1.5, 1.5)], R(3, 6), [0.12, 0.18, 0.22], R(2, 3.4)); sea.touch(x, z, x, z, 3, -5, 2, 1.4)
  }
  on_back(e) { const { s } = this, p = e.player, at = V(e.x, 0.05, e.z), { sparks, song, court, sea } = s, b = s.cast.players[p.i]; sparks.drops(at, phone ? 16 : 44, 3.6, [0.5, 0.85, 1.1]); sparks.mist(at, 9, 0.42, [0.14, 0.26, 0.34], 0.9, 0.6); court.pulse(e.x, e.z, 1.5, [0.4, 0.95, 1.2]); sea.touch(e.x, e.z, e.x, e.z, 1.3, -2, 1.4); song.land(3); song.plop(); b.feel('oops'); b.hop(-0.7); b.wet = 1.1; s.cast.cheer(0.6, 1.4); song.joy(0.4, true); if (p.i === 0) s.cam.shake = max(s.cam.shake, 0.08) }
  // the body of somebody who flies. Called by cast.js instead of the usual steps.
  pose(b, p, dt) {
    const t = p.out, r = this.routes[p.i] ?? this.route(p), a = this.where(p, t, r, this.up), back = t >= SPOUT, want = back ? t > HOME - 0.42 ? 'padel_ready' : 'airplane' : 'fall'; if (b.flies !== want) { b.flies = want; b.play(want, { fade: 0.1, again: true, speed: back ? 1.6 : 1.2 }); if (back) b.feel(want === 'airplane' ? 'excited' : 'joy') } b.stroke = null; b.wound = 0
    // it turns over the way it flies
    this.axis.set(back ? 1 : -r.far * cos(0.3), 0, back ? 0 : r.side * 0.3).normalize(); this.spin.setFromAxisAngle(this.axis, a); this.turn.setFromAxisAngle(this.axis.set(0, 1, 0), p.team > 0 ? PI : 0).premultiply(this.spin); b.group.quaternion.copy(this.turn); b.group.position.copy(this.axis.set(0, -BODY, 0).applyQuaternion(this.turn).add(this.up)); b.group.visible = !(t > SPLASH + 0.1 && t < SPOUT); b.yaw = p.team > 0 ? PI : 0; b.lx = b.lz = 0; b.vx = b.vz = 0
    b.look.copy(this.s.view.camera.position); b.lookAt(b.look); b.update(dt); b.group.updateMatrixWorld(true); for (const q of b.soles) q.at.copy(q.local).applyMatrix4(q.bone.matrixWorld)
  }
  // ---- when it is me the eye comes along: the splash, the eye of the whale that winks, the fountain and the way home
  eye(home) {
    const { s } = this, p = s.match.you, t = p.out, r = this.routes[0], { light, sea } = s; if (t < 0.5 || !r || s.place.still) { if (this.shot >= 0) this.leave(); return null }
    const shot = t < 2.12 ? 0 : t < 2.72 ? 1 : 2; if (shot !== this.shot) { this.shot = shot; s.view.cut(); s.outside(shot < 2); s.behind(shot < 2, true); const k = shot === 1 ? 7 : 0; light.lampAt.value.set(r.side * 19.6, -7.6, 15.4); light.lampHue.value.set(1 * k, 0.62 * k, 0.34 * k); this.seen = null }
    const at = this.where(p, t, r, this.up) && this.up, o = this.view ??= { at: V(), to: V(), fov: 45, roll: 0 }; o.roll = 0; if (shot === 0) { const y = s.aloft ? -14 : sea.level.value + 2.3; this.seen ??= at.clone(); this.seen.lerp(at, 1 - exp(-s.real * 16)); o.at.set(r.side * 31.5, y, 41.5); o.to.copy(this.seen); o.to.y = max(o.to.y, y - 0.4) + 0.5; o.fov = mix(21, 47, smooth(0.5, 1.7, t)) }
    else if (shot === 1) { const u = clamp((t - 2.12) / 0.6); o.at.set(r.side * mix(23.6, 22.4, u), -10.7, mix(19, 18.1, u)); o.to.set(r.side * 14.2, -12.1 + (s.swell ?? 0), 12.3); o.fov = 31 }
    else { const u = smooth(0.35, 1, (t - 2.72) / (HOME - 2.72)); o.at.set(r.side * 5.5, 9.6, 35).lerp(home.at, u); o.to.copy(at).setY(max(0.6, at.y)).lerp(home.to, u); o.fov = mix(47, home.fov, u) } s.lens(mix(o.at.distanceTo(o.to), 13, shot === 2 ? smooth(0.6, 1, (t - 2.72) / (HOME - 2.72)) : 0)); return o
  }
  leave() { const { s } = this; this.shot = -1; s.light.lampHue.value.set(0, 0, 0); s.outside(false); s.behind(false, true); s.lens(13) }

  // ==== PEARLS AND FIRE
  shine(real, dt, m) {
    const { s, pearls, court } = this, { sparks, cast } = s, t = s.time0, seen = s.on && s.story.phase === 'match', mark = court.mark.value, y = m.you; let any = false
    for (const p of m.players) {
      const b = cast.players[p.i], burns = p.stroke && !p.stroke.done && p.stroke.fire || p.armed > 0 && p.pearl && s.held.power > 0, on = p.pearl && p.out < 0 && seen && !this.gifts.some(g => g.to === p); pearls.set(p.i, 0, -50, 0, 0.001, PEARL[0]); if (on) { any = true; const a = t * 2.3 + p.i * 1.7, h = p.pearl > 1 ? 0.165 : 0.125, x = p.x + cos(a) * 0.62, z = p.z + sin(a) * 0.62, yy = p.y + 1.25 + sin(t * 3.1 + p.i) * 0.12, dye = PEARL[p.pearl > 1 ? 1 : 0]; pearls.set(p.i, x, yy, z, h, dye); if (dt > 0 && random() < real * 34) { sparks.put(V(x, yy, z), [R(-0.12, 0.12), R(-0.25, 0.05), R(-0.12, 0.12)], R(0.07, 0.13), dye.map(v => v * 0.62), 0.75, 1, 1, 0.05); if (random() < 0.35) sparks.put(V(x, yy, z), [R(-0.5, 0.5), R(-0.2, 0.9), R(-0.5, 0.5)], 0.011, dye, 0.6, 0, 1.4, 0.3) } }
      // the racket burns before it strikes
      if (burns && dt > 0) { const at = b.racket.localToWorld(V(0, 0.27, 0)), dye = p.pearl > 1 || p.stroke?.fire > 1 ? BLUE : FIRE; { const was = b.flame ??= at.clone(); if (was.distanceTo(at) > 1.5) was.copy(at); sparks.flames(was, at, V(0, 4, 0), 0.17, dye, 0.09); was.copy(at) } }
    }
    // a pearl on its way from one to the other
    this.gifts = this.gifts.filter(g => { g.t += real / 0.6; if (g.t >= 1) { g.to.pearl && s.sparks.flash(V(g.to.x, g.to.y + 1.2, g.to.z), 0.8, PEARL[g.level - 1], 0.25); return false } any = true; const a = g.from, b = g.to, u = smooth(0, 1, g.t), x = mix(a.x, b.x, u), z = mix(a.z, b.z, u), yy = 1.3 + sin(u * PI) * 1.7, d = PEARL[g.level - 1]; pearls.set(a.i, x, yy, z, mix(0.125, g.level > 1 ? 0.165 : 0.125, u), d); if (dt > 0) for (let i = 0; i < 3; i++) sparks.put(V(x, yy, z), [R(-0.4, 0.4), R(-0.4, 0.4), R(-0.4, 0.4)], R(0.06, 0.13), d.map(v => v * 0.6), 0.6, 1, 1, 0.05); return true }); pearls.update(dt, any)
    mark.x = y.x; mark.y = y.z; mark.z = y.charge; mark.w = near(mark.w, y.pearl ? 1 : 0, 6, real); court.markOn.value = near(court.markOn.value, seen && y.out < 0 && !m.watching ? 1 - clamp(y.y * 0.35) * 0.6 : 0, 5, real); const h = y.pearl > 1 ? [0.35, 0.8, 1.4] : y.pearl ? [1.1, 0.75, 0.4] : [1, 0.5, 0.16]; court.markHue.value.set(...h); { const p = m.players[1], k = court.mark2.value; k.x = p.x; k.y = p.z; k.z = p.charge; k.w = near(k.w, p.pearl ? 1 : 0, 6, real); court.mark2On.value = near(court.mark2On.value, s.two && seen && p.out < 0 && !m.watching ? 1 - clamp(p.y * 0.35) * 0.6 : 0, 5, real); court.mark2Hue.value.set(...(p.pearl > 1 ? [0.35, 0.8, 1.4] : p.pearl ? [1.1, 0.75, 0.4] : [1, 0.22, 0.7])) }
  }
  key() { const by = this.s.by; return by === 'touch' ? '<em>the pearl button</em>' : by === 'pad' ? '<em>LB</em>' : by === 'mouse' ? '<em>double click</em>' : '<em>Q</em>' }
  on_pearl({ player: p, level }) { const { s } = this; s.sparks.flash(V(p.x, p.y + 1.1, p.z), 1.3, PEARL[level - 1], 0.35); s.sparks.burst(V(p.x, p.y + 1.1, p.z), V(0, 1, 0), 22, 4, PEARL[level - 1], 0.012); if (p.i === 0) { s.song.pearl(level); s.cast.cheer(0.4, 1); if (this.taught++ < 3) this.call('A pearl!', `${this.key()} sets your next hit on fire`) } else if (p.team > 0) s.song.pearl(level, 0.5) }
  on_gift({ player: p, to, level }) { const { s } = this; this.gifts.push({ from: p, to, level, t: 0 }); s.song.gift(); if (to.i === 0) this.call(level > 1 ? 'Two pearls in one!' : 'A pearl for you!', `${this.key()} sets your next hit on fire`) }
  on_counter(e) { const { s } = this, at = V(e.x, e.y, e.z); s.sparks.flash(at, 2.4, [1.6, 1.5, 1.3], 0.35); s.sparks.burst(at, V(0, 0.5, 0), phone ? 20 : 60, 12, [1.4, 1.1, 0.7], 0.018); s.song.clang(); s.bolts.strike(at, [V(e.x + 2, 0.03, e.z + 1), V(e.x - 2, 0.03, e.z - 1), V(e.x, 4, e.z), V(e.x + 1.5, 2.4, e.z - 2), V(e.x - 1.5, 2.6, e.z + 1.6)], [1.3, 0.75, 0.3], 1); s.cast.cheer(1, 1.8); s.song.joy(0.9, true); if (e.player.i === 0) this.call('What an answer!') }
  on_hit(e) { if (!e.fire) return; const { s } = this, at = V(e.x, e.y, e.z), hue = e.fire > 1 ? BLUE : FIRE; s.song.burn(0.8); s.sparks.flash(at, 1.6, hue, 0.28); s.sparks.burst(at, V(e.vx, e.vy, e.vz).normalize(), phone ? 20 : 56, 13, hue, 0.018); s.cam.shake = max(s.cam.shake, 0.09); s.court.pulse(e.px, e.pz, 1.7, hue); if (e.hot && !this.warned) { this.warned = true; this.call('The ball burns!', 'Only a perfect hit sends it back') } }
  on_begin() { this.warned = false }
}
