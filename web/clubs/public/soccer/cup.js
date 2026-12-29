// SPDX-License-Identifier: Apache-2.0
// Cup Night. When every seat is taken a great golden whistle hangs over home; whoever blows it starts twelve seconds that the whole
// club sees at the same second: the sky races round the ring, faster and faster. Then the ring stands still, and nothing weighs
// anything. A light leaves every seat and all of them become the cup. Then the ring turns again, and everybody falls into the grass.
// T: seconds since the ring stopped, by the clock of the club. t: the same second of the show; with less motion it leaves some out.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { A0 } from './home.js'
import { BACK, COUNT, FREE, GATHER, GOLD, LAND, LONG, mix, soft } from './cupspace.js'
import { CupEye } from './cupeye.js'
import { Flyers } from './flyers.js'
import { Halo, gather } from './glory.js'
import { Hymn } from './hymn.js'
import { NAMES } from './keeps.js'
import { nightOf, paper } from './nights.js'
import { Shells, programme } from './shells.js'
import { Clock } from './swarm.js'
import { Treasure } from './treasure.js'
import { spot } from './walk.js'
const { PI, abs, ceil, cos, exp, floor, max, min, random, sin } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), SUN = [1.7, 1.15, 0.5], TURN = 1.15 * PI / 180, STOP = A0 + 2.5, FAST = 1.05, HOUR = 36e5
// with less motion: [from this second of the club, it shows that one]. The eye stands still, and between two pictures it is dark
const CALM = [[0, 0], [5.2, 13.2], [12.4, LAND + 0.3]], DAY = 24
export class Cup {
  constructor(stage) { Object.assign(this, { stage, T: null, at: null, number: 1, clock: new Clock(), eye: new CupEye(stage), hymn: new Hymn(stage.sound), done: new Set(), parts: [], dark: 0, sun: 0, air: null, aside: false, begun: false, calm: false, held: 0 }); this.flyers = new Flyers(stage, this); this.group = new T.Group(); this.group.name = 'cup night'; this.gold = new Treasure(stage, this.group) }
  build(scene) { scene.add(this.group); this.gold.build(); return this }
  // it is a film, and nobody touches anything
  get on() { return this.T !== null && this.T >= 0 && !this.aside }
  // the twelve seconds before it
  get counts() { return this.T !== null && this.T < 0 && !this.aside }
  get t() { const { T: t } = this; if (t === null || t < 0 || !this.calm) return t; const [a, b] = CALM.findLast(l => t >= l[0]); return b + t - a }
  // whoever plays for a bet or looks at a match stays there, and nothing of all this comes near them
  get apart() { const { game, match } = this.stage; return !!match || String(game?.room).startsWith('bet') }
  // the ring stands still
  get loose() { const { t } = this; return this.on && t >= FREE && t < BACK }
  // how far the fans have left their seats, 0 to 1 (crowd.js)
  get lift() { const { t } = this; return t < BACK ? clamp((t - FREE) / 3.6) : 1 - clamp((t - BACK) / 2.5) }
  get whistle() { return this.gold.whistle }
  // for a day after the last night the stadium wears its night dress: 1, and slowly less in the last two hours
  get dress() { const f = this.last ?? this.stage.club?.tank.flown?.[0], h = f ? (this.stage.club.now - Date.parse(f.at)) / HOUR : -1; return h < 0 ? 0 : clamp((DAY - h) / 2) }
  // ---- the club's word
  sync(first = false) {
    const { club, keeps } = this.stage; if (!club?.tank.on) return; const { tank } = club; if (tank.next && this.T === null && tank.next.left > 300) this.start(tank.number, -tank.next.left / 1000, club.now + tank.next.left); if (this.T === null || first) keeps.sync(tank.number - 1, first)
  }
  // by hand, for the makers and for a film: show(1) begins with the count, show(1, 11) in the middle
  show(number = 1, T0 = -COUNT) { this.end(); this.start(number, T0); this.last = { number, at: new Date(this.stage.club?.now ?? Date.now()).toISOString() }; this.stage.keeps.sync(number - 1); if (T0 > 0) { this.film(); for (const n of ['stop', 'free', 'gather', 'gold', 'back', 'land', 'keep', 'renew']) if (T0 > WHEN[n]) this.done.add(n) } }
  start(number, T0, when = null) { Object.assign(this, { number, T: T0, at: when, aside: false, begun: false, way: null, page: null, given: false }); this.done.clear(); this.gold.hide(); const { club } = this.stage; this.goal = club?.tank.goal ?? 0; this.crew = (club?.tank.by ?? []).map(([id]) => club.person(id)?.first).filter(Boolean); this.make(number) }
  // ---- everything the night needs, made ahead, so that nothing is drawn for the first time in the middle of it
  make(number) {
    if (this.made === number) return; this.free(); this.made = number; const { stage: s, clock } = this, kind = this.kind = nightOf(number); this.shells = new Shells(s, clock, programme(GOLD + 1.5 - FREE, BACK - 1.1 - FREE, number + 3), s.home.S); this.halo = new Halo(s); this.parts = [...kind.make(s, clock), paper(s, clock), this.shells, gather(s, clock), this.halo]; for (const p of this.parts) this.group.add(p.mesh); this.gold.make(); this.ahead()
  }
  // the card builds its programs for all of it while the count runs
  ahead() { const { picture, camera, scene } = this.stage, { renderer } = picture, l = [...this.parts.map(p => p.mesh), ...this.gold.meshes], was = l.map(o => o.visible); if (!picture.lit?.renderTarget) return; l.forEach(o => { o.visible = true }); const to = renderer.getRenderTarget(), mrt = renderer.getMRT?.() ?? null; renderer.setRenderTarget(picture.lit.renderTarget); renderer.setMRT?.(picture.lit.getMRT?.() ?? null); try { renderer.compileAsync(this.group, camera, scene).catch(() => {}) } finally { renderer.setRenderTarget(to); renderer.setMRT?.(mrt); l.forEach((o, i) => { o.visible = was[i] }) } }
  free() { for (const p of this.parts) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p.mesh.material.dispose() } this.parts = []; this.made = null }
  // ---- once a frame, before everything else
  update(dt) {
    const { stage: s, clock, gold } = this; if (this.T !== null) {
      this.T += dt; if (this.at) { const want = (s.club.now - this.at) / 1000, d = want - this.T; this.T = abs(d) > 0.5 ? want : this.T + d * (1 - exp(-dt * 2)) }
      if (this.T < 0) { if (this.apart) this.clear(); else this.counting() } else if (!this.begun) { if (this.T > 1.6 || document.hidden || s.act) { this.aside = this.begun = true; this.clear() } else this.film() }
      if (this.t >= LONG) this.end(); else if (this.on) this.play(dt)
    }
    const { t } = this, off = t === null || this.aside; if (off) this.rest(dt); clock.t.value = off ? -9 : t - FREE; clock.b.value = off ? -1 : t - BACK; clock.free.value = off ? 3.2 : 3.2 + 2 * soft(GOLD - 1, GOLD + 1.5, t) * (1 - soft(BACK - 0.6, BACK + 0.2, t)); if (!s.act) s.home.live.game.pull = this.loose ? 0 : 1; const { club } = s, ready = !!club?.tank.on && club.tank.ready && !club.tank.next; gold.hangs(this.aside ? 1 : t, ready, dt); if (ready && off && this.made !== club.tank.number && s.ready && !s.act) this.make(club.tank.number)
  }
  // ---- twelve seconds: the light runs round the ring, faster and faster
  counting() {
    const { stage: s, T: t, hymn } = this, left = -t, k = 1 - clamp(left / COUNT); this.dark = 0.5 * soft(-COUNT, -COUNT + 1.4, t) + 0.5 * soft(-7, -1, t); this.shine(0.34 * soft(-COUNT, -COUNT + 1.2, t) + 0.3 * soft(-6, -0.6, t), 0); this.air = [SUN, 0.4 + 0.6 * k, SUN]; this.sun = 1.7 * soft(-10, -4, t)
    if (left < 2.6 && s.game) s.place.leave(); if (left < 1.5 && s.place.where !== 'home' && !s.act) s.place.go('home')
    this.once('trill', -COUNT, () => { hymn.trill(); s.crowd.surge(1); s.wave.run(A0, SUN, 1.2, 1.4) }); this.once('rush', -COUNT + 2.4, () => hymn.rush(left)); const n = ceil(left); if (n === this.tick) return; this.tick = n; if (n >= COUNT || s.act) return
    // the number stands on every board round the ring, and jumps with the drum
    hymn.count(n); this.gold.puff = 1; s.crowd.surge(0.12 + 0.5 * k); s.side.loud(String(n), n % 2 ? '#ffbe45' : '#fff0d2', 20); s.axis.share = n / COUNT; s.axis.title = [String(n), 'CUP NIGHT']; if (n <= 6) s.wave.run(this.lap = ((this.lap ?? 0) + PI * 0.7) % TAU, SUN, 0.06, 2.6)
  }
  // the sky over the ring: null as always, else where the sun stands. It races, stops with a jolt, and comes up again
  sky(noon) {
    const { t } = this; if (t === null || this.aside) return null; if (this.stage.look.calm.matches) return t < 0 || t > BACK ? null : STOP
    if (t < 0) { const w = this.way ??= (() => { const left = max(0.5, -t); let far = ((STOP - noon) % TAU + TAU) % TAU; while (far < 0.36 * left) far += TAU; return { from: noon, far, left, p: max(1.2, FAST * left / far) } })(); return w.from + w.far * clamp(1 + t / w.left) ** w.p }
    if (t < BACK) return STOP + 0.075 * exp(-2.6 * t) * sin(8.5 * t); const s = t - BACK; return STOP + TURN * s + 0.5 * (s - (1 - exp(-1.1 * s)) / 1.1) * exp(-s * 0.55)
  }
  // lamps and boards go out, the picture darkens for a breath
  shine(black, boards = black) { const { stage: s } = this; s.light.exposure.value = 0.7 * (1 - 0.72 * black); s.wave.dim.value = 1 - 0.97 * boards }
  clear() { this.air = null; this.dark = this.sun = 0; this.shine(0) }
  // ---- the ring stands still: from here on it is a film
  film() {
    const { stage: s } = this, { place, home, look } = s, way = (dt, out) => this.eye.pose(this.t ?? LONG, dt, out); this.begun = true; this.calm = look.calm.matches; this.held = 0; if (place.where !== 'home') { place.where = 'home'; place.who = null; place.tell('where', 'home') }
    s.opening = null; home.quietly(); place.taps.quiet(); document.body.classList.add('quiet'); if (look.flying) look.to(way, 0.7); else look.cut(way); this.flyers.begin(); for (const p of this.parts) p.mesh.visible = true
  }
  // it is over; or somebody has seen enough of it (soon)
  end(soon = false) {
    const { stage: s } = this; if (this.T === null) return; const film = this.begun && !this.aside; if (this.at && !s.act) this.give(); this.T = this.at = null; this.clear(); this.calm = false; for (const p of this.parts) p.mesh.visible = false; this.gold.hide(); this.gold.hung = 1; s.keeps.sync(max(this.number, (s.club?.tank.number ?? 1) - 1), false); if (!film) return
    this.flyers.end(); if (soon) s.look.to(s.home.view, 1); else s.look.cut(s.home.view); s.home.back(); s.sound.mode = ''; document.body.classList.remove('quiet'); s.stands.renew()
  }
  // whoever holds a key, a button or a finger for a moment has seen enough
  hold(dt, input) { if (this.t < 2) return; if (input.hits.has('Escape')) return this.end(true); const held = input.act || input.codes.size > 0 || input.pointers.some(p => p.down); if (held && !this.held) this.stage.signs.hint('skip'); this.held = held ? this.held + dt : 0; if (!held && this.asked) this.stage.signs.hint(''); this.asked = held; if (this.held > 0.9) { this.stage.signs.hint(''); this.end(true) } }
  // what happens at which second, once, and not at all if the page comes much later
  once(name, t, fn) { if (this.t < t || this.done.has(name)) return; this.done.add(name); if (this.t < t + 0.7) fn() }
  play(dt) {
    const { stage: s, t, hymn, kind, eye, gold, number } = this, [hue, much, rows] = kind.air, dusk = kind.dim ?? 0, gone = CALM.slice(1).some(l => abs(this.T - l[0]) < 0.5) && this.calm ? max(...CALM.slice(1).map(l => 1 - soft(0.05, 0.45, abs(this.T - l[0])))) : 0
    // the light: everything goes out with the jolt, comes back in the colour of this night, and a little more when the cup is there
    const bright = 1 - 0.35 * soft(GOLD - 0.4, GOLD + 0.8, t), black = t < 0.12 ? 0.64 + 0.36 * t / 0.12 : 1 - soft(0.45, 2.4, t); this.air = [hue, much * soft(1.2, 5, t), rows]; this.dark = mix(1, 0.6 + 0.4 * dusk, soft(1, 5, t)) * bright; this.sun = 1.7 * (1 - soft(0, 3, t)); this.shine(max(gone * 1.3, black, dusk * soft(1.2, 5, t) * bright * (1 - soft(BACK - 0.5, LAND, t))), max(black, gone))
    const at = (name, fn) => this.once(name, WHEN[name], fn); at('stop', () => { hymn.stop(); eye.shake = 1; for (const f of this.flyers.list) { f.body.dip.v -= 2.4; f.body.feel('surprised', 1.4) } }); at('free', () => { hymn.loose(); s.mood.floats(A0, 1, 1); this.dew(); for (const f of s.crowd.fans) f.left = random() * 0.8 }); for (const n of [2.6, 3.7, 4.8, 5.9]) this.once('heart' + n, n, () => hymn.heart(1.1 - n * 0.08)); at('gather', () => hymn.gather(GOLD - GATHER))
    const golden = () => { hymn.gold(); hymn.play(); s.station.flash.value.set(6, 4, 1.8); s.side.loud('CUP NIGHT', '#ffbe45') }; at('gold', () => { golden(); eye.shake = 0.6; s.wave.run(A0, SUN, 2.5); gold.spray(V(), phone ? 60 : 260, 7) }); if (this.calm) this.once('calm', CALM[1][1], golden)
    at('back', () => { hymn.back(); s.wave.run(A0 + PI, [0.5, 0.85, 1.6], 1.6) }); at('land', () => { hymn.home(); s.crowd.surge(1) }); at('keep', () => { s.keeps.show((number - 1) % 6); hymn.new() }); at('renew', () => s.stands.renew())
    const eyeAt = s.camera.position; for (const o of this.shells.opened((this.before ?? t) - FREE, t - FREE)) { hymn.burst(clamp(1.2 - o.at.distanceTo(eyeAt) / 26, 0.1, 1), clamp((o.at.x - eyeAt.x) / 14, -0.7, 0.7)); s.station.flash.value.x += o.hue[0] * 1.5; s.station.flash.value.y += o.hue[1] * 1.5; s.station.flash.value.z += o.hue[2] * 1.5 } this.before = t
    const u = t - GOLD; this.halo.time.value += dt; this.halo.big.value = soft(GOLD - 2, GOLD + 0.6, t) * (1 - soft(BACK, BACK + 1.4, t)); this.halo.hot.value = u > 0 ? clamp(1 - u / 1.5) : 0.55 * soft(GOLD - 1.6, GOLD, t); this.tell(t); gold.rises(t, dt); gold.gift(t, this.flyers)
  }
  // the boards tell whose night it is: everybody who filled the stands, one after the other
  tell(t) {
    const { side, axis } = this.stage, { crew, goal, number, kind } = this, up = x => String(x).toLocaleUpperCase(), page = t < 2.2 || t > GOLD && t < GOLD + 3 ? -1 : floor(t / 3.4), night = `CUP NIGHT ${number}`; axis.share = 1; axis.title = t < GOLD ? [String(goal), crew.length > 1 ? `minutes of ${crew.length} of us` : 'minutes'] : t < WHEN.keep ? [night, kind.name] : ['It stays', NAMES[(number - 1) % 6]]
    if (page === this.page || page < 0) return; this.page = page; const l = crew.length ? crew : [this.stage.club?.name ?? 'ALL OF US'], n = i => up(l[(page * 6 + i) % l.length]); side.tell([night, n(0), n(1), n(2), `${goal} MINUTES`, n(3), n(4), n(5)])
  }
  // the coins are mine: the purse of the page counts them (only if I was there when the ring stopped)
  give() { if (this.given) return; this.given = true; const { club, place } = this.stage, flown = club?.tank.flown?.[0], coins = club?.office?.rules?.flight?.gift ?? 0; if (!this.at || !coins || !flown?.crew?.includes(club.me)) return; const w = place.spot({ person: club.me }); place.tell('got', { coins, x: w?.x ?? innerWidth / 2, y: w?.y ?? innerHeight / 2 }) }
  // drops leave the grass round everybody who stands at home
  dew() { const { sparks, home } = this.stage, u = V(), p = V(); for (let i = 0; i < (phone ? 70 : 340); i++) { const a = A0 + (random() - 0.5) * 0.75, k = 0.5 + random(); u.set(-sin(a), cos(a), 0); spot(a, 0.05, home.S * (5.4 + random() * 6), p); sparks.one(p, u.multiplyScalar(0.25 + random() * 1.3), 0.008 + random() * 0.016, [0.9 * k, 1.25 * k, 1.6 * k], 4 + random() * 5, 2, 0.16, 0) } }
  // ---- when nothing goes on: the light of the last night, for a day
  rest(dt) { const d = this.stage.act ? 0 : this.dress, k = this.worn = (this.worn ?? d) + (d - (this.worn ?? d)) * (1 - exp(-dt * 0.8)); if (k > 0.01) { const [hue, much, rows] = nightOf((this.last ?? this.stage.club.tank.flown[0]).number).air; this.air = [hue, much * 0.62 * k, rows]; this.dark = 0.42 * k } else { this.air = null; this.dark = 0 } this.gold.rests(d, dt) }
}
const WHEN = { stop: 0, free: FREE + 0.2, gather: GATHER, gold: GOLD, back: BACK, land: LAND, keep: LAND + 1, renew: LAND + 2 }
