// SPDX-License-Identifier: Apache-2.0
// Everybody flies, in the house: the hand on the red button, three, two, one while the crew hops aboard, the rocket lifts off from
// the roof, goes up through the clouds, and is out there among the stars. Then one is back in the quiet office. The rocket stays up
// for some minutes (office/together.js: STAY) and lands softly on its pad. The names of the shots and their lengths are the ones of
// the Tower: people in both see the engines light in the same second.
import * as T from 'three/webgpu'
import { CAST, PETS } from '../office/crowd.js'
import { pill } from '../office/labels.js'
import { SHIP, BUTTON } from './moves.js'
import { phone } from '../engine/load.js'
import { Sky, rnd } from './sky.js'
import { SUN } from './plan.js'
import { DEEP } from './voyage.js'
import { DECK } from './ways.js'
const { sin, cos, max, min, PI, exp, hypot, atan2 } = Math, $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k, ease = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
const mixTurn = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k
const HIGH = 3000, CREW = 10, UP = V(0, 1, 0), SPOT = V(0, 2.8, 0) // (out there the rocket is where the Tower is in its places: voyage.js)
export class Launch {
  constructor(s) {
    Object.assign(this, { s, state: 'ground', film: null, i: 0, t: 0, siren: 0, burn: 0, H: 0, k: 0, down: 0, time: 0, away: false, crew: [], rattle: 0 }); this.sky = new Sky(s); this.at = V(); this.lean = new T.Quaternion(); const b = $('ship'); if (b) { b.addEventListener('click', () => { this.press(); $('view').focus({ preventScroll: true }) }); this.pill = b } this.label()
  }
  label() { const b = this.pill; if (!b) return; const t = this.s.together?.state; b.textContent = t?.phase === 'join' ? 'See the flight' : 'Ship it'; b.hidden = !!t && !['ready', 'join'].includes(t.phase) }
  get roof() { const { house } = this.s; return house.y(house.n) }
  /** Where the rocket stands on its pad. */
  pad(out = V()) { return out.set(SHIP.x, this.roof + SHIP.y, SHIP.z) }
  /** The button gives way under the hand, and nothing more: the tank is not full. */
  poke() { const { me } = this.s.game; this.down = 1; if (me.mode === 'walk' && this.near(me) < 1.6) { me.turn = atan2(BUTTON.x - me.pos.x, BUTTON.z - me.pos.z); me.robot.play('poke', { loop: false, then: 'idle', again: true }); me.busy = 0.6; me.feel('thinking', 1.6) } }
  near(me) { return me.floor === this.s.house.n ? hypot(me.pos.x - BUTTON.x, me.pos.z - BUTTON.z) : 9 }
  press() { if (this.film) { this.skip(); return true } const { together } = this.s; if (together) return together.press(); this.begin(['button', 'dive', 'fire', 'climb', 'orbit']); return true }
  // ---- the film
  begin(list, crew = null) {
    const { game, people, eye, office, house } = this.s, { me } = game; office?.leave(); document.body.classList.add('film'); this.was = { mode: eye.mode, floor: eye.floor, near: eye.inTo, turn: eye.turn }; game.greet = game.opens = null; me.robot.lookAt(null); this.s.hint(''); game.words('where', ''); game.words('tag', '')
    this.film = list; this.i = -1; this.comes = undefined; this.stood = this.heard = false; people.hide(true); this.board(crew); this.hour = document.body.dataset.hour; this.sky.late.value = this.hour === 'evening' ? 1 : 0; eye.go('film', { now: true, floor: house.n }); this.s.light.still.shadow.needsUpdate = true; this.next()
  }
  // who is on it: whoever works right now, I first; or the ones the office says. (On the screen on the wall there is no "you": whoever
  // signed in there flies under their own name, and only if the office says so)
  board(ids) {
    const { people, kit, scene, game, link } = this.s, wall = game.tv?.on, own = wall && link?.person(link.me), i = !wall || own && ids?.includes(own.id) ? 0 : 1, all = people.all.filter(p => p.soul && !p.you && (ids ? ids.includes(p.soul.id) : ['working', 'around'].includes(p.state))).slice(0, CREW - 1), n = all.length + 1; for (const p of all) { let r = people.pool.find(r => !r.who && !r.crew && r.id === CAST[p.cast]); if (!r) { r = kit.make(CAST[p.cast] ?? CAST[p.id % PETS]); scene.add(r.group); people.pool.push(r) } r.crew = p; p.robot = r }
    this.crew = [{ r: game.me.robot, name: wall ? own?.name : 'You', me: true }, ...all.map(p => ({ r: p.robot, p, name: p.soul.name, bot: p.soul.kind === 'agent' }))].slice(i).map((c, j) => ({ ...c, i: i + j })).map(({ i, ...c }) => ({ ...c, i, k: 0, size: 1, a: n > 1 ? (i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) / (n / 2) : 0) : 0, own: rnd() * 6.3 })); for (const c of this.crew) { c.r.gone = 0; c.r.group.visible = true; c.r.group.scale.setScalar(1); c.r.feel(['joy', 'excited', 'wonder'][c.i % 3], 40) }
  }
  free() { for (const c of this.crew) if (c.p) { c.p.robot = null; c.r.crew = null; c.r.group.visible = false; c.r.group.scale.setScalar(1); c.r.group.rotation.set(0, 0, 0) } this.crew = [] }
  // On the roof everybody comes who works right now. A few seconds after the start the office has told who really was aboard, and only they
  // are out there: the same names as on the card and the patch afterwards
  truth() { const { up, going } = this.s.together ?? {}; if (!up?.crew?.length || up.number !== going?.number) return; this.free(); this.board(up.crew) }
  next() { this.i++; this.t = 0; this.fresh = true; if (this.i >= this.film.length) this.end() }
  skip() { if (this.i === 0 && this.t < 0.5) return; this.end() }
  end() {
    const { game, people, eye, ship, house } = this.s, { me } = game, flew = this.film.some(n => n === 'fire'); this.film = null; this.burn = this.H = this.rattle = 0; document.body.classList.remove('film'); this.count(''); this.free(); this.sky.group.visible = false; this.sky.clean(); this.sky.world(0, 0, 0, 0); ship.burn(0); ship.press(0); this.s.light.fill.value.setScalar(1); this.home(); if (this.space) { this.space = false; house.hour(this.hour) }
    const r = me.robot; r.group.visible = !game.tv?.on; r.group.scale.setScalar(1); r.group.quaternion.identity(); r.group.rotation.set(0, me.turn, 0); r.lookAt(null); r.feel('joy', 5); me.show(me.mode === 'sit' ? me.chair.at.y : me.pos.y + me.up); people.hide(false); if (flew || this.gone) { this.gone = false; this.leave(true) } else if (!this.away) ship.at()
    const w = this.was; if (w.mode === 'house') { game.whole(true); game.mode = 'tower' } else { eye.go('floor', { floor: w.floor, now: true, near: w.near }); eye.turn = w.turn; game.mode = 'me' } this.white = 1; this.label()
  }
  // the house is there again, and the place it was put away for is not
  home() { const { journey, house, light } = this.s; journey.leave(); this.far = house.away = false; house.space.value = 0; light.mirror.value = 1; light.to.value.set(...SUN).normalize() }
  /** The rocket is up there, or it stands on its pad. */
  leave(on, softly = false) { const { ship } = this.s; if (on === this.away) return; this.away = on; if (on) { ship.at(V(SHIP.x, -9000, SHIP.z)); ship.burn(0) } else if (softly) this.comes = 0; else ship.at() }
  // ---- every moment. True: a film has the picture
  step(dt, input) {
    this.time += dt; this.down = max(0, this.down - dt * 2.6); const { ship, picture, game } = this.s; if (this.white > 0 || this.whitened) { this.white = max(0, (this.white ?? 0) - dt * 1.7); picture.gain.value = 1 + 5 * this.white ** 2; this.whitened = this.white > 0 }
    if (!this.film) { ship.press(this.down); if (this.comes !== undefined) this.landing(dt); const { me } = game; this.close = game.mode === 'me' && !game.greet && me.mode === 'walk' && !me.jump && this.near(me) < 1.35; return !!((input.hits.has('KeyL') || input.pad?.fresh(2)) && !this.s.office?.busy && this.press()) }
    const any = input.press || input.hits.has('Escape') || input.pad?.fresh(1) || input.pointers.some(p => p.ended && p.far < 0.035); if (any && this.i + this.t > 0.6) { this.skip(); return true }
    this.t += dt; const name = this.film[this.i], long = this[name](this.t, dt, this.fresh); this.fresh = false; ship.press(this.down); for (const c of this.crew) if (!c.me) c.r.update(dt); this.names(dt); if (this.film && this.t >= long) this.next(); return true
  }
  before(dt) { if (this.film || this.sky.puffs.length || this.sky.clouds.visible) this.sky.update(dt, this.s.camera) }
  // (line: one more sentence under it, for the name of a place)
  count(text, line) { const e = $('count'); if (!e || this.said === text) return; this.said = text; e.textContent = text; e.classList.remove('on', 'long', 'place'); if (line) { const q = document.createElement('small'); q.textContent = line; e.append(q) } void e.offsetWidth; if (text) { e.classList.add('on'); if (line) e.classList.add('place'); else if (text.length > 3) e.classList.add('long') } }
  /** The eye for this moment. */
  eye(to, a, b, r, lens = 30) { const { eye } = this.s, { aspect } = eye; eye.reel = { to, a, b, r: r * max(1, 1.25 / aspect), lens, deep: this.deep } }
  // the light of the sky behind it: k 0 behind the house, 1 in space
  air(k, haze = 1) { const { sky } = this; sky.group.visible = k > 0; sky.k.value = k; sky.haze.value = haze; this.k = k }
  // a member of the crew on the roof: I at the button, the others in an arc behind it, round the pad: so one sees every face
  post(c, out = V()) { if (c.me) return out.set(BUTTON.stand.x, this.roof + DECK, BUTTON.stand.z); const n = this.crew.length - 1, back = n > 5 && c.i % 2 === 0, k = n > 1 ? (c.i - 1) / (n - 1) : 0, a = -1.32 - k * min(1.42, n * 0.24), r = back ? 5.5 : 4.35; return out.set(SHIP.x + sin(a) * r, this.roof + DECK, SHIP.z + cos(a) * r) }
  stand(c, clip = 'idle') { const p = this.post(c, this.q ??= V()), { r } = c; r.group.visible = true; r.group.scale.setScalar(1); r.at.copy(p); r.group.rotation.set(0, mixTurn(atan2(SHIP.x - p.x, SHIP.z - p.z), 0.6, 0.42) + (c.i % 3 - 1) * 0.16, 0); if (c.clip !== clip) { c.clip = clip; r.play(clip, { speed: 0.9 + (c.i % 3) * 0.12, again: true }) } }
  // smoke over the roof: white in the sun, dark blue in the evening, where only the fire lights it
  grey() { const { tone } = this.sky; if (document.body.dataset.hour === 'evening') tone.value.set(0.36, 0.37, 0.5); else tone.value.setScalar(0.84) }
  smoke(n, fire, wide = 1) { const p = this.pad(this.q2 ??= V()); for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, v = (2.4 + rnd() * 3.8) * wide; this.sky.add({ x: p.x + cos(a) * 0.6, y: p.y + 0.35 + rnd() * 0.35, z: p.z + sin(a) * 0.6, vx: cos(a) * v, vy: 0.3 + rnd() * 0.75, vz: sin(a) * v, from: 0.45, to: 1.7 + rnd() * 1.6, long: 2.8 + rnd() * 2.4, thick: 0.86, fire, drag: 1.05, floor: this.roof }) } }
  // 1. The hand comes down on the button.
  button(t, dt, first) {
    const { me } = this.s.game, r = me.robot, y = this.roof, { stand } = BUTTON; if (first) { this.air(0); this.s.ship.at(); this.away = false; r.play('smack', { loop: false, then: 'cheer', speed: 1.15, fade: 0.12, again: true }); r.feel('excited', 3); this.s.noise?.arm() } for (const c of this.crew) if (!c.me) this.stand(c)
    r.at.set(stand.x, y + DECK, stand.z); r.group.rotation.set(0, stand.turn, 0); r.group.scale.setScalar(1); if (t > 0.5 && this.hit !== this.film) { this.hit = this.film; this.down = 1; r.hop(0.7); r.feel('joy', 4); this.s.noise?.slam(); this.s.bits.burst({ at: { x: BUTTON.x, y: y + 1.3, z: BUTTON.z }, kind: 'star', n: 14, fast: 2 }) } if (t > 0.5) this.down = max(this.down, 0.4); this.eye(V(6.9, y + 1.35, 3.4), 0.62 - 0.05 * t, 0.2, 8.4 - 0.4 * t, 30); return 1.5
  }
  // 2. Three, two, one: they hop aboard, one after the other.
  dive(t, dt, first) {
    const { noise, bits, ship } = this.s, p = this.pad(this.p ??= V()), n = Math.floor((t + 0.1) / 1), glass = this.g ??= V(); if (first) { this.air(0); ship.at(); this.away = false; ship.fuel(1); this.tick = -1; this.said = null; for (const c of this.crew) { c.in = false; c.clip = null } } if (n !== this.tick && n < 3) { this.tick = n; this.count(String(3 - n)); noise?.count(3 - n) }
    glass.set(p.x + 0.33, p.y + 3.2, p.z + 1.16); const N = this.crew.length; let last = 0; for (const c of this.crew) {
      const go = 0.35 + (c.i ? (c.i - 1) : N - 1) / max(1, N) * 1.75, k = clamp((t - go) / 0.72); if (k <= 0) { this.stand(c, c.i % 2 ? 'cheer' : 'wave'); continue } const from = this.post(c, this.q ??= V()), e = k * k * (3 - 2 * k), { r } = c; r.at.set(mix(from.x, glass.x, e), mix(from.y, glass.y - 0.3, e) + sin(e * PI) * 1.5, mix(from.z, glass.z, e)); r.group.rotation.y += dt * 9 * e; const size = 1 - 0.9 * ease(k, 0.35, 1); r.group.scale.setScalar(size); r.group.visible = k < 1; if (k < 1 && k > 0.2) bits.trail({ x: r.at.x, y: r.at.y + 0.6 * size, z: r.at.z }, ['#ffd27a', '#ffb0c8', '#a8e0ff'][c.i % 3], 0.09, 0.7); if (k >= 1 && !c.in) { c.in = true; last = 1; bits.burst({ at: glass, kind: 'spark', n: 12, fast: 1.6, up: 1, long: 0.6 }); noise?.pop?.({ loud: 0.1, hz: 420 + c.i * 45 }) }
    } this.squeeze = max(last, (this.squeeze ?? 0) - dt * 5); this.lean.identity(); ship.at(p, this.lean, 1 + 0.03 * this.squeeze); this.burn = 0.12 * ease(t, 2.4, 3.1); ship.burn(this.burn); this.rattle = 0; const e = ease(t, 0, 3.1); this.eye(V(mix(6.6, 8.6, e), this.roof + mix(1.9, 2.9, e), mix(2, 1.6, e)), mix(0.5, 0.36, e), mix(0.24, 0.13, e), mix(19, 15.5, e), 34); return 3.1
  }
  // 3. The fire lights, the smoke rolls over the garden, and it goes.
  fire(t, dt, first) {
    const { ship, noise, bits } = this.s, p = this.pad(this.p ??= V()); if (first) { this.count('GO!'); noise?.ignite(); this.white = Math.max(this.white ?? 0, 0.35); for (const c of this.crew) c.r.group.visible = false; bits.burst({ at: { x: p.x, y: p.y + 5, z: p.z }, n: 150, fast: 6, up: 5, long: 4 }); this.puffed = 0 } if (t > 1.3) this.count('')
    this.burn = min(1, 0.12 + 0.88 * ease(t, 0, 0.9)); const go = max(0, t - 1.0); this.H = 0.95 * go ** 2 + 0.62 * go ** 3; const low = exp(-this.H / 9), j = 0.018 * this.burn * low; this.puffed += dt * ((phone ? 14 : 30) * low + 4) * this.burn; this.grey(); this.sky.shines(p.x, this.roof + 0.24, p.z, this.burn * low * (0.92 + 0.08 * sin(t * 37))); while (this.puffed > 1) { this.puffed--; if (low > 0.12) this.smoke(1, 0.9); else this.sky.add({ x: p.x + (rnd() - 0.5) * 0.4, y: p.y + this.H - 1.6, z: p.z + (rnd() - 0.5) * 0.4, vy: -2, from: 0.3, to: 1.1, long: 1.6, thick: 0.34, fire: 0.7 }) }
    this.sky.warm.value = this.burn; ship.burn(this.burn); this.lean.setFromAxisAngle(V(0, 0, 1), -0.03 * sin(go * 1.4)); ship.at(p.clone().add(V(sin(t * 47) * j, this.H, cos(t * 41) * j)), this.lean); this.rattle = this.burn * low; const pull = ease(t, 0.6, 5.2), up = min(this.H, 400); this.air(0.34 * ease(t, 2.2, 5.2)); this.eye(V(mix(8.6, 8.2, pull), this.roof + 2.9 + up * mix(0.35, 0.92, ease(t, 2.0, 5.2)), 1.6), mix(0.36, 0.22, pull), mix(0.13, 0.02, pull) - 0.12 * ease(t, 2.6, 5.4), mix(15.5, 44, pull), 34); return 5.7
  }
  // the light above the clouds: in the evening the sun is still to be seen from up there
  sun() { if (this.space) return; this.space = true; if (this.hour !== 'day') { this.s.house.hour('day'); this.s.house.ball() } }
  // 4. Up through the clouds, until the blue is gone.
  climb(t, dt, first) {
    const { ship, noise, journey } = this.s; this.deep = journey.ready ? DEEP : undefined; journey.rise(dt, t); if (journey.ready && t > 6.5) this.white = max(this.white ?? 0, ease(t, 6.5, 7)); if (first) { this.truth(); for (const c of this.crew) c.r.group.visible = false; this.sky.clean(); this.sun(); if (this.sky.late.value) { this.sky.tone.value.set(1.02, 0.72, 0.74); this.s.light.fill.value.set(1.05, 0.72, 0.56) } else this.sky.tone.value.setScalar(1); noise?.climb?.(); this.count(''); this.drop = 0 } const y = this.H = 600 + t * 40; this.burn = 1 - 0.75 * ease(t, 4.6, 6.6); ship.burn(this.burn); this.sky.warm.value = 0.25 * this.burn; ship.fuel(1 - 0.8 * ease(t, 0, 7)); const at = this.at.set(SHIP.x, y, SHIP.z), tilt = 0.1 + 0.32 * ease(t, 0.5, 6); this.lean.setFromAxisAngle(V(0, 0, 1), -tilt); ship.at(at.clone().add(V(sin(t * 0.9) * 0.3, sin(t * 1.3) * 0.2, 0)), this.lean)
    // clouds come from above and go by, some before the rocket and most behind it
    const thick = 1 - ease(t, 3.4, 5.4); this.drop += dt * 11 * thick; while (this.drop > 1) { this.drop--; const front = rnd() < 0.22; this.sky.add({ x: at.x + (rnd() - 0.5) * 46, y: y + 24 + rnd() * 6, z: at.z + (front ? 7 + rnd() * 4 : -6 - rnd() * 26), vx: -3, vy: -30 - rnd() * 8, from: 3 + rnd() * 4, to: 5 + rnd() * 5, long: 2.4, thick: front ? 0.3 : 0.62, drag: 0 }) } for (const p of this.sky.puffs) p.y += dt * 40 // (the picture goes up with the rocket)
    this.air(mix(0.34, 1, ease(t, 0.8, 6.8)), 0); const a = mix(0.1, 0.5, ease(t, 0, 7)); this.eye(V(at.x, y + 2.6, at.z), a, mix(-0.14, 0.1, ease(t, 0, 6)), mix(20, 15, ease(t, 0, 6)), 34 + 11 * journey.speed ** 2); this.sky.world(0, -240, -260, 210 * ease(t, 3.6, 7)); return 7
  }
  // 5. Out there. It is quiet; the crew comes out and floats around the rocket, and the earth turns below.
  orbit(t, dt, first) {
    const { ship, noise, house, journey, light, eye } = this.s; if (first) { this.sky.clean(); noise?.silence?.(); this.sun(); this.tick = 0; this.far = house.away = journey.arrive(); house.space.value = this.far ? HIGH : 0; light.mirror.value = this.far ? 0.35 : 1; for (const c of this.crew) { c.clip = null; c.r.group.visible = false } }
    const { far } = this, yaw = far ? journey.yaw : 0; this.H = HIGH; this.burn = 0.25 * (1 - ease(t, 0, 0.8)); ship.burn(this.burn); ship.fuel(0.2 - 0.12 * ease(t, 0, 9)); this.air(1, 0); this.sky.group.visible = !far; this.sky.warm.value = 0; if (far) { light.fill.value.setScalar(1); light.sun.value.copy(journey.sun); light.to.value.copy(journey.key) } else light.fill.value.set(0.4, 0.43, 0.56)
    this.lean.setFromEuler(new T.Euler(0.12 * sin(t * 0.3), t * 0.09, -0.5 + 0.06 * sin(t * 0.42))); if (yaw) this.lean.premultiply(new T.Quaternion().setFromAxisAngle(UP, yaw)); const half = V(0, 3.1, 0).applyQuaternion(this.lean), at = far ? this.at.copy(SPOT).sub(half) : this.at.set(SHIP.x + t * 0.05, HIGH, SHIP.z), mid = this.mid = half.add(at), N = this.crew.length; ship.at(at, this.lean)
    const tall = far && innerWidth < innerHeight, [wide, high] = tall ? [0.92, 1.25] : far ? [1.36, 0.88] : [1.5, 0.86]; for (const c of this.crew) {
      const go = 0.7 + c.i * 0.16, k = ease(t, go, go + 1.7), { r } = c; r.group.visible = k > 0; if (!k) continue; const w = c.own + t * 0.13, out = 2.7 + 0.75 * sin(c.own * 3) + (N > 6 ? 0.5 : 0), ring = far ? 0.2 + (c.i - 0.5) / max(1, N - 1) * 4.7 + 0.08 * sin(t * 0.4 + c.own) : c.i / N * PI * 2 + t * 0.075, spot = c.me ? far ? tall ? V(1.75, -3.1 + 0.12 * sin(t * 0.9), 2.6) : V(3.5, -1.6 + 0.12 * sin(t * 0.9), 3) : V(1.5, -0.9 + 0.12 * sin(t * 0.9), 5.2) : V(cos(ring) * out * wide, sin(ring) * out * high + 0.15 * sin(w * 3), 1.4 + 1.6 * sin(ring * 2 + c.own)); r.at.copy(mid).addScaledVector(spot.applyAxisAngle(UP, yaw), k); r.at.y -= 0.6; r.group.scale.setScalar(0.12 + 0.88 * k); r.group.rotation.set(0.24 * sin(w * 2.1), yaw + (c.me ? 0.15 : 0.4 * sin(w * 1.7)) + (1 - k) * 5, (c.me ? -0.12 : 0.45 * sin(w + c.i)) + 0.05 * sin(t + c.own))
      const clip = (t * 0.4 + c.i * 0.7) % 3 < 1 || c.me && t > 2.6 && t < 6 ? 'wave' : c.i % 4 === 2 ? 'cheer' : 'idle'; if (clip !== c.clip) { c.clip = clip; r.play(clip, { speed: 0.55, fade: 0.4 }) }
    }
    if (far) eye.reel = journey.path(t, SPOT); else { const e = ease(t, 0, 9); this.deep = undefined; this.eye(mid.clone().add(V(0.2, -0.1, 1)), mix(0.62, 0.12, e), mix(0.26, 0.1, e), mix(11, 15.5, ease(t, 0, 5)), 36); this.sky.world(-60, -250, -330, 265) } if (t > 2.2 && this.tick !== 10) { this.tick = 10; if (far || journey.number === 1) { const { name, line } = journey.name(); this.count(name, line) } else this.count('Shipped') } if (t > 7) this.count(''); if (t > 9.3) this.white = max(this.white ?? 0, ease(t, 9.3, 10)); if (first) this.gone = true; return 10
  }
  // the names of the crew, when it is out there
  names() {
    const { names } = this.s, { labels } = names; if (this.film?.[this.i] !== 'orbit' || !labels) return; const c = this.s.camera, fine = innerHeight / 2 / Math.tan(c.fov * PI / 360) / c.position.distanceTo(this.mid ?? this.at), a = ease(this.t, 2.4, 3.2) * (1 - ease(this.t, 8.8, 9.4)) * (this.far ? ease(fine, 22, 31) : 1); if (a <= 0) return; const px = 1 / fine
    for (const c of this.crew) if (c.r.group.visible) { const p = c.r.point('feeler', this.v ??= V()); labels.put({ key: `crew ${c.name} ${c.bot}`, draw: pill({ text: c.name, chip: c.bot ? 'AI' : null, ink: '#fff', paper: 'rgba(30,32,58,.72)', line: 'rgba(255,255,255,.22)' }), x: p.x, y: p.y, z: p.z, high: 26 * px, side: 0, up: 22 * px, alpha: a, front: 3 }) }
  }
  // the crew comes home: whoever looks at the roof just now sees it land
  landing(dt) {
    const { ship, house, noise } = this.s, t = this.comes += dt, p = this.pad(), k = clamp(1 - t / 5, 0, 1), h = 60 * k ** 2.4, seen = house.seen?.includes(house.n); if (seen && !this.heard) { this.heard = true; noise?.descend?.() } this.lean.setFromAxisAngle(V(0, 0, 1), 0.05 * sin(t * 1.7) * k); ship.at(p.clone().add(V(0.8 * sin(t * 0.8) * k, h, 0)), this.lean); const burn = t < 5 ? 0.35 + 0.45 * exp(-h / 14) : max(0, 0.8 - (t - 5) * 3); ship.burn(burn); this.grey(); this.sky.shines(p.x, this.roof + 0.24, p.z, seen ? burn * exp(-h / 5) : 0); this.sky.warm.value = burn; if (seen && h < 9 && t < 5.1) { this.puffed = (this.puffed ?? 0) + dt * 20; while (this.puffed > 1) { this.puffed--; this.smoke(1, 0.6, 0.7) } }
    if (t > 5 && !this.stood) { this.stood = true; if (seen) { noise?.thud?.(); this.s.bits.burst({ at: { x: p.x, y: p.y + 3, z: p.z }, n: 70, fast: 3, up: 3 }) } } if (t > 5.4) { this.comes = undefined; this.stood = this.heard = false; this.away = false; ship.burn(0); ship.at() }
  }
}
