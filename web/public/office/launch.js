// SHIP IT. The red button, the countdown on every screen, the fall down the open middle, the engines, the way through the clouds
// and the quiet above them; and the way home. The tower itself never moves: the world sinks away under it.
import * as T from 'three/webgpu'
import { Flames } from './flames.js'
import { clamp, mix, smooth, wrap } from './me.js'
import { SEA } from './city.js'
import { Smoke } from './smoke.js'
import { EDGE, FH, POST, SEG, bridgeAngle, postAt } from './plan.js'
const { sin, cos, exp, max, min, PI, abs, floor, round, hypot, atan2, tan } = Math, $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), ease = (t, a, b) => smooth(clamp((t - a) / (b - a), 0, 1))
const SKY = { w: [2.5, 1.42, 1.32], e: [0.4, 0.45, 1.05], lw: [1.15, 0.66, 0.74], le: [0.28, 0.27, 0.6] }, HIGH = 90000
export class Launch {
  constructor(s) {
    Object.assign(this, { s, tower: s.tower, city: s.city, state: 'ground', film: null, t: 0, shake: 0, H: 0, burn: 0, eve: 0, k: 0, mist: 0, down: 0, downV: 0, time: 0, siren: 0, extra: [] }); this.flames = new Flames(s.tower, s.city); this.smoke = new Smoke(s.tower, s.city); this.sun = s.light.sun.value.clone(); this.posts = new Map()
    const b = $('ship'); if (b) { b.addEventListener('click', () => { this.press(); $('view').focus({ preventScroll: true }) }); this.pill = b }
    this.label(); this.mood()
  }
  label() { const b = this.pill; if (!b) return; const t = this.s.together?.state, space = this.state === 'space'; b.textContent = space ? 'Land' : t?.phase === 'join' ? 'Fly after them' : 'Ship it'; b.classList.toggle('home', space); b.hidden = !!t && !space && !['ready', 'join'].includes(t.phase) }
  // the button gives way under the hand, and nothing more: the tank is not full
  poke() { const { me } = this.s.game, f = min(me.floor, this.tower.floors); this.pressed = f; this.down = 1; if (me.mode === 'walk' && this.near(me) < 1.6) { const p = this.post(f); me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); me.robot.play('poke', { loop: false, then: 'idle', again: true }); me.busy = 0.6; me.feel('thinking', 1.6) } }
  // ---- the button
  post(f) { let p = this.posts.get(f); if (p) return p; const a = postAt(f), at = V(-cos(a) * POST, f * FH, -sin(a) * POST), rec = (y, hue) => new Float32Array([at.x, at.y + y, at.z, 1, 0, sin((-a + PI / 2) / 2), 0, cos((-a + PI / 2) / 2), ...hue, 1, a, PI, f * FH, this.tower.hall]); p = { a, at, f, post: rec(0, [1, 1, 1]), button: rec(0.79, [1, 0.03, 0.015]) }; this.posts.set(f, p); return p }
  // how near is somebody to the button of his floor?
  near(me) { if (me.floor > this.tower.floors) return 9; const p = this.post(me.floor); return hypot(me.pos.x - p.at.x, me.pos.z - p.at.z) + abs(me.pos.y - p.at.y) }
  props(camera) {
    const l = this.extra; l.length = 0; if (this.tower.bent.value > 1e-4) return l; const f0 = this.tower.apart.value ? this.tower.home : round((camera.position.y - 1) / FH); for (let f = max(0, f0 - 3); f <= min(this.tower.floors, f0 + 3); f++) { const p = this.post(f), d = p.at.distanceTo(camera.position), level = d < 5 ? 0 : d < 13 ? 1 : 2, on = f === this.pressed ? this.down : 0, pulse = this.film ? 1.5 : 0.62 + 0.5 * max(0, sin(this.time * 2.4)) ** 3; p.button[1] = p.at.y + 0.79 - on * 0.052; p.button[8] = pulse * (1 + on * 2); p.button[9] = pulse * 0.03 + on * 0.35; p.button[10] = pulse * 0.012 + on * 0.1; l.push({ what: 'post', level, record: p.post }, { what: 'button', level, record: p.button }) }
    return l
  }
  press() {
    if (this.film) { this.skip(); return true } const { game, together } = this.s; if (!['me', 'tower'].includes(game.mode)) return false; if (together) return together.press()
    this.begin(this.state === 'space' ? ['burnBack', 'touch', 'welcome'] : ['button', 'dive', 'fire', 'climb', 'orbit']); return true
  }
  // ---- the film: a list of shots. A shot has a length and says where the eye is
  begin(list) {
    document.body.classList.remove('riding')
    const { game, people } = this.s, { me } = game; this.s.office?.leave(); if (game.mode === 'tower' || game.mode === 'flight') { game.bend(0); game.mark.set(null); game.words('tag', '') } this.was = { mode: 'me', floor: min(me.floor, this.tower.floors), tower: game.mode === 'tower' }; game.mode = 'film'; game.greet = null; me.robot.lookAt(null); me.robot.group.visible = true; this.s.hint(''); game.words('where', ''); document.body.classList.add('film'); this.film = list; this.i = -1; people.excite(true); this.next()
  }
  next() { this.i++; this.t = 0; this.fresh = true; if (this.i >= this.film.length) this.end() }
  // straight to where the film ends
  skip() { if (this.i === 0 && this.t < 0.5) return; this.i = this.film.length; this.end() }
  end() {
    const up = this.film.includes('orbit'), { game, view, people } = this.s, { me } = game; this.film = null; this.smoke.on = this.tower.quick = false; this.state = up ? 'space' : 'ground'; this.H = up ? HIGH : 0; this.k = up ? 1 : 0; this.eve = up ? 1 : 0; this.burn = this.shake = this.mist = this.rattle = 0; this.lit = 1; this.white = 0; this.risen = 0; this.down = 0; this.tower.call.value = 0; this.count(''); document.body.classList.remove('film'); this.mood(); people.hide(false); people.excite(false); game.mode = 'me'; me.robot.group.visible = true; me.busy = 0; const f = this.was.floor, { weight, apart, tower } = this.s; if (up) { tower.home = apart.middle = f; weight.begin(); apart.k = apart.want = 1 } else { weight.end(); apart.k = apart.want = 0 }
    const q = up ? this.s.journey?.first : null /* where the place is seen best */; if (up) { me.at(f, q ? q.al : postAt(f) + 0.75, 3.3); weight.rise(0).c.y += 1.0; me.inRoom = null } else if (me.mode !== 'walk' || me.floor !== f) me.at(f, postAt(f), POST + 0.75); if (!me.inRoom && !up) me.settle(f, me.pos.x, me.pos.z); game.yaw = q ? q.yaw : up ? atan2(me.pos.x, me.pos.z) + 0.2 : atan2(me.pos.x, me.pos.z) + 0.3; game.pitch = up ? -0.12 : 0.2; game.far = 4.1; game.reach = 4.1; game.roll = 0; game.rest = 0; game.place(0, true); view.shake = 0; this.label(); this.s.view.roll = 0
  }
  step(dt, input) {
    this.time += dt; this.flames.update(dt); if (!this.film) { if (this.siren > 0.002 || this.lamps) { this.lamps = this.siren > 0.002; if (this.state === 'ground') this.mood() } if (this.state === 'ground' && this.down) this.down = max(0, this.down - dt * 3.2); this.k += ((this.state === 'space' ? 1 : 0) - this.k) * min(1, dt * 3); this.city.spin.value += dt * (this.k > 0 ? 0.012 : 0); if (this.state === 'space') { this.risen += dt; this.earthAt(1 + ease(this.risen, 1.2, 17)); this.mood() }
      // the button next to you, the one on the screen, L on the keys, X on a controller
      const { game } = this.s, { me } = game; const fly = me.mode === 'float'; this.close = game.mode === 'me' && !game.greet && (me.mode === 'walk' && !me.jump && this.near(me) < 1.2 || fly && !!this.s.weight.aim?.button); const tap = input.pointers.some(p => p.ended && p.far < 0.035 && performance.now() - p.since < 420 && !p.walks); return !!(input.hits.has('KeyL') || input.pad?.fresh(2) || this.close && (fly ? input.hits.has('KeyE') || input.hits.has('Enter') || input.pad?.fresh(0) || tap : input.press || tap)) && this.press() }
    const any = input.press || input.hits.has('Escape') || input.pad?.fresh(1) || input.pointers.some(p => p.ended && p.far < 0.035); if (any && this.i + this.t > 0.6) { this.skip(); return true }
    this.t += dt; this.smoke.on = false; const name = this.film[this.i]; this.tower.quick = name === 'dive'; const long = this[name](this.t, dt, this.fresh); this.fresh = false; this.flash = max(0, (this.flash ?? 0) - dt * 3.4); this.tower.flash.value = this.flash * 1.6; this.mood(); this.city.spin.value += dt * 0.012; if (this.film && this.t >= long) this.next(); return true
  }
  // after the eye has its place
  before(dt) { const { smoke } = this, v = this.s.view.seenAt, H = min(this.H, 5000); smoke.update(dt, this.s.camera, { high: H, fast: dt > 1e-3 ? (H - (this.wasH ?? H)) / dt : 0, burn: this.burn, look: atan2(-v.z, -v.x) }); this.wasH = H }
  // the light of the hour: evening, the darker blue of the start, space
  mood() {
    const { tower, city } = this, { light, picture } = this.s, { k, eve, burn } = this, day = 1 - eve, D = [mix(0.34, 1, day), mix(0.36, 1, day), mix(0.56, 1, day)], set = (u, a) => u.value.set(...a), fire = burn * (0.95 * exp(-this.H / 70) + 0.16), pulse = 1 + 0.12 * sin(this.time * 39) * burn
    set(tower.dusk, D.map(v => mix(v, 1, k))); set(city.dusk, D); set(city.inside, [0.2 * D[0], 0.2 * D[1], 0.32 * D[2]].map(v => v * (1 - k))); city.thick.value = mix(0.0013, 0.0001, k)
    set(tower.skyWest, SKY.w.map((v, i) => mix(v, [0.1, 0.12, 0.22][i], k))); set(tower.skyEast, SKY.e.map((v, i) => mix(v, [0.03, 0.035, 0.075][i], k))); set(tower.lowWest, SKY.lw.map((v, i) => mix(v, [0.2, 0.46, 1.05][i], k) + fire * pulse * [4.4, 1.35, 0.32][i])); set(tower.lowEast, SKY.le.map((v, i) => mix(v, [0.12, 0.26, 0.62][i], k) + fire * pulse * [4.4, 1.35, 0.32][i]))
    light.sun.value.copy(this.sun).multiplyScalar(mix(mix(0.32, 1, day), 1, k)); if (k) light.sun.value.lerp(V(5.8, 5.2, 4.6), k); const dim = this.dim ?? 1; light.lamps.value = dim; { const w = this.siren * (0.5 + 0.5 * sin(this.time * 6.6)) ** 1.6, red = [1 + 0.7 * w, 1 - 0.74 * w, 1 - 0.86 * w]; set(tower.lampsOf, [0.95, 1, 1.2].map((v, i) => v * dim * mix(1, 1.12, eve) * (this.lit ?? 1) * red[i])) } picture.glow.value = mix(0.42, 0.62, max(eve * 0.8, k)); picture.edge.value = 0.32
    set(tower.fire, [mix(0.012, 9, burn), mix(0.014, 6.2, burn), mix(0.022, 4.2, burn)]); this.flames.power.value = burn; city.burn.value = burn ** 1.5 * pulse; city.high.value = min(this.H, 9000); tower.sink.value = min(this.H, 9000); city.space.value = k; city.mist.value = this.mist; city.group.visible = k < 0.5; this.white = max(0, (this.white ?? 0) - 0.055); picture.gain.value = 1 + 6 * this.white ** 2
  }
  count(text) { const e = $('count'); if (!e || this.said === text) return; this.said = text; e.textContent = text; e.classList.remove('on', 'long'); void e.offsetWidth; if (text) { e.classList.add('on'); if (text.length > 3) e.classList.add('long') } }
  // the eye for a film: at, to, how wide; it trembles with the engines
  eye(at, to, fov, roll = 0) { const { view } = this.s, rush = this.s.journey?.speed ?? 0, a = this.shake + 0.022 * rush, t = this.time, n = (p, q) => sin(t * p + q) + 0.7 * sin(t * p * 1.61 + q * 2.3); view.seenAt.copy(at); view.seenTo.copy(to); if (a) { view.seenAt.x += n(37, 0) * a; view.seenAt.y += n(43, 2) * a; view.seenAt.z += n(31, 4) * a; view.seenTo.x += n(29, 1) * a * 2; view.seenTo.y += n(47, 3) * a * 2; view.seenTo.z += n(35, 5) * a * 2 } fov += 14 * rush; if (this.s.phone && innerHeight > innerWidth) fov = min(100, fov * 1.35); view.seenFov = fov; view.roll = roll + (a ? n(27, 6) * a * 0.12 : 0) }
  // how high the eye must be at least at this place, so that the ring in the clouds goes under it
  above(x, z, y) { const { x: at, y: high } = this.city.blast.value, wide = at * 0.16 + 9, o = SEA + 6.5 + 1.25 * high * exp(-(((hypot(x, z) - at) / wide) ** 2)); return (y + o + ((y - o) ** 2 + 3) ** 0.5) / 2 }
  // a free place at a window for you, and one for the eye behind you: as far to the west as the floor allows
  window(f) {
    const { me } = this.s.game; let best = null; for (const p of this.tower.byFloor[f]) if (p.room && !['theatre', 'server'].includes(p.kind)) { const half = p.data[8] - 0.09; for (let d = -half; d <= half + 1e-6; d += max(0.03, half / 7)) { const a = p.A + d; for (let r = EDGE - 0.95; r > EDGE - 3; r -= 0.15) { const x = -cos(a) * r, z = -sin(a) * r, [X, Z] = me.settle(f, x, z); if (hypot(X - x, Z - z) > 0.02) continue; me.inRoom = p; for (const e of [0.07, -0.07, 0.13, -0.13, 0.02]) { let q = r, ok = true; for (; q > r - 3.4; q -= 0.2) { const b = a + e * (r - q) / 3.4; if (me.clear(-cos(b) * q, f * FH + 1.55, -sin(b) * q, f) !== true) break } const l = r - q; if (l < 1.9) ok = false; const s = min(l, 3.3) * 1.2 + r * 0.8 - abs(wrap(a)) * 2.2 - abs(e) * 2; if (ok && (!best || s > best.s)) best = { p, a, r, q: r - l + 0.25, e, s } } break } } } me.inRoom = null; return best
  }
  see(focus, blur = 0) { const p = this.s.picture; p.focus.value = focus; p.blur.value = blur }
  // 1. The hand comes down on the button.
  button(t, dt, first) {
    const { game } = this.s, { me } = game, f = this.was.floor, p = this.post(f), r = me.robot
    if (first) { if (me.mode === 'lift') me.mode = 'walk'; me.at(f, p.a, POST + 0.72); me.inRoom = null; me.busy = 9; r.play('smack', { loop: false, then: 'cheer', speed: 1.15, fade: 0.12, again: true }); r.feel('excited', 3); this.pressed = f; this.s.noise?.arm() }
    if (t > 0.5 && !this.hit) { this.hit = true; this.down = 1; this.flash = 1; r.hop(0.8); r.feel('joy', 4); this.s.noise?.slam(); this.dim = 0.35 } this.dim = this.hit ? mix(this.dim, 1, 1 - exp(-dt * 6)) : 1; this.eve = 0.55 * ease(t, 0.5, 1.3); this.down += ((t > 0.5 && t < 0.95 ? 1 : 0.35 * (this.hit ? 1 : 0)) - this.down) * (1 - exp(-dt * 16)); this.shake = this.hit ? 0.012 * exp(-(t - 0.5) * 6) : 0; this.rattle = this.hit ? exp(-(t - 0.5) * 4) : 0
    const a = p.a - 0.42 + 0.1 * t, q = 3.85 - 0.12 * t, y = f * FH; this.eye(V(-cos(a) * q, y + 1.32, -sin(a) * q), V(-cos(p.a - 0.03) * 5.35, y + 0.98, -sin(p.a - 0.03) * 5.35), 50); this.see(1.75, 0.05); r.lookAt(null); if (t > 1.45) this.hit = false; return 1.5
  }
  // 2. Three, two, one: down through all floors.
  dive(t, dt, first) {
    const f = this.was.floor, { people } = this.s; if (first) { people.hide(true); this.said = null; const a = postAt(f); this.way = round(a / SEG) * SEG; this.tick = -1; this.s.game.me.robot.group.visible = false; this.s.noise?.dive() }
    const n = floor((t + 0.1) / 1.0); if (n !== this.tick && n < 3) { this.tick = n; this.tower.call.value = n + 1; this.flash = 1; this.count(String(3 - n)); this.s.noise?.count(3 - n) }
    const k = clamp(t / 3.1, 0, 1), e = k ** 2.4, y0 = f * FH + 2.5, y = mix(y0, 1.1, e), a = this.way, r = mix(2.55, 2.15, ease(t, 0, 0.8)), tilt = ease(t, 0, 0.75), look = V(mix(cos(a) * 4, -cos(a) * 3.5, tilt), y - mix(1.2, 6, tilt), mix(sin(a) * 4, -sin(a) * 3.5, tilt)); this.burn = 0.18 * ease(t, 2.3, 3.1); this.shake = 0.004 + 0.016 * ease(t, 2.1, 3.1); this.eve = mix(0.55, 1, ease(t, 0, 2.4)); this.eye(V(-cos(a) * r, y, -sin(a) * r), look, mix(66, 88, e), 0.22 * k); this.see(6, 0); this.white = ease(t, 2.88, 3.08); return 3.1
  }
  // 3. The engines light one after the other, the clouds jump back, and it goes.
  fire(t, dt, first) {
    const { city, tower } = this; if (first) { this.s.noise?.ignite(); this.tower.call.value = 4; this.flash = 1; this.count(''); this.push = 0 } const F = this.tower.floors * FH
    this.burn = min(1, 0.06 + 0.94 * clamp(t / 1.15, 0, 1) ** 1.2); const go = max(0, t - 1.75); this.H = 1.5 * go ** 2 + 0.75 * go ** 3; this.push += dt * (3 + 15 * this.burn); city.roll.value = this.push
    const w = max(0, t - 0.35), ring = 16 + 52 * w ** 0.8; this.smoke.on = true; this.smoke.clock = t - 0.4; city.blast.value.set(ring, 13 * ease(t, 0.35, 0.9) * exp(-max(0, ring - 30) / 85), 9 * this.burn * exp(-this.H / 60), 1.0 * ease(t, 0.3, 1.6)); this.shake = (0.03 + 0.1 * this.burn) * exp(-this.H / 160); this.count(t > 0.2 && t < 1.4 ? 'GO!' : '')
    const pull = ease(t, 0.7, 5.4), size = clamp(F * 0.95, 60, 108), at = V(mix(-25, -size * 0.9, pull), mix(-17, 2, pull) - this.H, mix(23, size * 0.72, pull)); at.y = this.above(at.x, at.z, at.y + this.H) - this.H; const to = V(0, mix(-7, clamp(F * 0.3, 8, 26), pull) - this.H * mix(1, 0.62, ease(t, 1.7, 4.6)), 0); this.eye(at, to, mix(66, 60, pull)); this.see(40, 0); void tower; return 5.7
  }
  // 4. Inside: the city falls away, the clouds come and go, the evening turns into stars.
  climb(t, dt, first) {
    const { game, people } = this.s, { me } = game, f = min(this.was.floor, this.tower.floors - 1), r = me.robot, w = first ? this.place = this.window(f) ?? { p: this.tower.byFloor[f].find(p => p.room), a: 0, r: EDGE - 1.4, q: EDGE - 4.3, e: 0.07 } : this.place
    if (first) { const { p, a } = w; this.look = a; me.at(f, a, w.r, atan2(-cos(a), -sin(a))); me.inRoom = p; me.on = p; r.group.visible = true; r.play('idle', { fade: 0 }); r.feel('wonder', 9); me.busy = 9; people.hide(false); this.tower.call.value = 5; this.flash = 0.6; this.s.noise?.climb() }
    const a = this.look, y = f * FH, q = mix(w.q, min(w.q + 0.6, w.r - 1.7), t / 4), b = a + w.e * (w.r - q) / 3.4; this.H = 160 * exp(1.62 * t); this.mist = ease(t, 1.35, 2.0) * (1 - ease(t, 2.5, 3.2)); this.k = t > 2.2 ? 1 : 0; this.city.run.value += dt * 1.5; this.burn = 1 - ease(t, 2.6, 3.5); this.shake = 0.009 * (1 - ease(t, 2.4, 3.6)); this.rattle = this.burn; this.earthAt(0); if (t > 2.7 && this.tick !== 9 && this.tick !== 11) { this.tick = 9; r.play('cheer', { loop: false, then: 'idle' }); r.feel('joy', 4) }
    { const { weight } = this.s; if (t > 3.55 && this.tick === 9) { this.tick = 11; people.excite(false); this.tower.home = this.s.apart.middle = f; weight.begin(true); weight.sets[f % 3] = weight.loose(f); weight.rising(me.pos, w.a); weight.rise(0.42); weight.me.w.set(0.1, 0, 0.1); r.feel('surprised', 1.2); this.s.noise?.lighter?.() } if (t > 4.7 && !this.warped) { this.warped = true; this.s.noise?.warp?.() } if (first) this.warped = false; if (this.tick === 11) { weight.fly(dt, V(), false); if (t > 4.9 && r.now === 'surprised') r.feel('joy', 6) } }
    const up = ease(t, 3.5, 7); this.eye(V(-cos(b) * q, y + 1.55 + 0.35 * up, -sin(b) * q), V(-cos(a - 0.03) * 40, y + mix(-3.5, -1.5, ease(t, 0, 3)) + 3 * up, -sin(a - 0.03) * 40), 62, 0.09 * up); this.see(5, 0.02); return 7
  }
  // 5. Silence. The tower hangs over the earth and turns.
  orbit(t, dt, first) {
    const { people } = this.s; if (first) { this.s.game.me.robot.group.visible = false; people.hide(true); this.H = HIGH; this.k = 1; this.burn = this.shake = this.mist = 0; this.s.noise?.silence() } const F = this.tower.floors * FH, mid = min(F * 0.52, 110), size = clamp(F * 1.02, 46, 190), k = smooth(clamp(t / 6.4, 0, 1)), a = 0.62 - 0.55 * k, far = mix(size * 0.62, size * 1.24, k); this.earthAt(k); this.lit = 1.7; if (first) { const { tower, apart, weight } = this.s; tower.home = apart.middle = this.was.floor; weight.begin() } if (t > 1.1 && !this.s.apart.want) { this.s.apart.want = 1; this.s.apart.pace = 0.36; this.s.noise?.unlock?.() }
    const q = this.s.journey.shot(t); if (q) this.eye(q.at, q.to, q.fov, q.roll); else this.eye(V(cos(a) * far, mid + mix(-8, size * 0.2, k), sin(a) * far), V(-6 * k, mid - size * 0.06 * k, 0), 52, 0.1 * (1 - k)); this.see(far, 0); if (t > 3.4 && this.tick !== 10) { this.tick = 10; this.count('Shipped') } if (t > 6.2) this.count(''); return q?.long ?? 6.8
  }
  // the earth: its edge stands just under the evening sun. k moves it a little
  earthAt(k) { const low = max(0, k - 1), wide = 1.13 - 0.05 * min(k, 1) + 0.2 * low, up = -0.05 - 0.1 * min(k, 1) + 0.045 * low, tip = PI / 2 - wide + up, w = this.s.city; w.earth.value.set(-sin(tip), -cos(tip), 0.03, cos(wide)); const e = w.earth.value, l = hypot(e.x, e.y, e.z); e.x /= l; e.y /= l; e.z /= l }
  // ---- home: the engines once more, the tower comes out of the sky and stands down on its legs
  burnBack(t, dt, first) {
    const { people } = this.s, F = this.tower.floors * FH, mid = min(F * 0.45, 90), size = clamp(F, 46, 170); if (first) { this.s.game.me.robot.group.visible = false; people.hide(true); this.tower.call.value = 6; this.flash = 1; this.s.noise?.back(); this.s.weight.end(); this.s.apart.want = 0; this.s.apart.pace = 0.85 } this.burn = ease(t, 1.0, 1.8); this.shake = 0.03 * this.burn; this.mist = ease(t, 2.3, 3.2); this.k = 1; this.city.run.value -= dt * 1.6
    const a = 0.3 + 0.1 * t, far = size * mix(1.15, 0.9, t / 3.3); this.eye(V(cos(a) * far, mid - size * 0.42, sin(a) * far), V(0, mid * 0.75, 0), 56); this.see(far, 0); return 3.3
  }
  down_(t) { const k = clamp(1 - t / 4.2, 0, 1); return 330 * k ** 2.5 }
}
// the rest of the way home (kept apart from the fields of the class: `down` is also how far the button is pressed)
Launch.prototype.touch = function (t, dt, first) {
  const { city } = this, F = this.tower.floors * FH; if (first) { this.k = 0; this.eve = 1; this.push = 0; this.landed = false; this.s.noise?.descend() } this.H = this.down_(t); this.mist = 1 - ease(t, 0.05, 0.9); this.city.run.value -= dt * 0.8; const on = t < 4.15; this.burn = on ? 0.9 : max(0, 0.9 - (t - 4.15) * 4.5); this.push += dt * 16 * this.burn * exp(-this.H / 90); city.roll.value = this.push
  this.smoke.on = t < 5.1; this.smoke.clock = t - 2.7; const near = exp(-this.H / 45), w = max(0, t - 2.7), ring = 16 + 50 * w ** 0.8; city.blast.value.set(ring, 6.5 * ease(t, 2.9, 3.5) * exp(-max(0, ring - 30) / 80), 8 * this.burn * near, near); if (!on && !this.landed) { this.landed = true; this.s.noise?.thud() } this.shake = on ? 0.02 + 0.07 * near : 0.16 * exp(-(t - 4.15) * 5)
  const size = clamp(F * 0.95, 60, 108), k = ease(t, 0.6, 4.3), at = V(-mix(size * 0.92, 27, k), 0, mix(size * 0.62, 25, k)), y = this.above(at.x, at.z, mix(4, -11.5, k)); at.y = y - this.H; this.eye(at, V(0, mix(6, -5, k) - this.H * mix(0.1, 0.3, k), 0), mix(58, 66, k)); this.see(50, 0); return 5.2
}
Launch.prototype.welcome = function (t, dt, first) {
  const { game } = this.s, { me } = game, f = this.was.floor, p = this.post(f), r = me.robot; if (first) { this.H = this.burn = this.mist = 0; this.city.blast.value.set(0, 0, 0, 0); this.city.roll.value = 0; this.s.people.hide(false); this.tower.call.value = 6; me.at(f, p.a, POST + 0.72); me.inRoom = null; me.busy = 9; r.group.visible = true; r.feel('joy', 5); r.play('cheer', { fade: 0 }); r.hop(-1.2); this.s.noise?.cheer() }
  this.eve = 1 - ease(t, 0, 1.8); this.shake = 0.03 * exp(-t * 7); this.rattle = exp(-t * 4); const a = p.a - 0.36 + 0.12 * t, q = 3.7; this.eye(V(-cos(a) * q, f * FH + 1.35, -sin(a) * q), V(-cos(p.a) * 5.6, f * FH + 1.0, -sin(p.a) * 5.6), 54); this.see(2.1, 0.04); return 2.2
}
export { EDGE, bridgeAngle, tan }
