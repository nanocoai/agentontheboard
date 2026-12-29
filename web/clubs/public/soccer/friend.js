// SPDX-License-Identifier: Apache-2.0
// One person of the club at home: their robot, and a head of its own that knows what to do when nobody plays. It keeps a ball up with
// the others (rondo.js), stretches, lies on its back and looks at the grass on the other side of the sky, talks, dances, waves. Away, it dreams in the first row.
import * as T from 'three/webgpu'
import { HIP, R } from '../play/soccer.js'
import { Body } from './body.js'
import { rowH, rowW } from './build.js'
import { castOf } from './dress.js'
import { Walk } from './walk.js'
const { PI, abs, atan2, cos, exp, floor, hypot, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = x => { const t = clamp(x); return t * t * (3 - 2 * t) }, wrap = a => atan2(sin(a), cos(a)), pick = l => l[floor(random() * l.length)], between = (a, b) => a + random() * (b - a)
const A = V(), B = V(), UP = [0.9, 0.62, 0.24]
// what flies up from the ground when somebody slides over it on the knees
export class Friend {
  constructor(home, person) {
    const { stage } = home; this.home = home; this.person = person; this.id = person.id; this.me = person.me; const cast = castOf(person); this.body = new Body(stage.kit, cast); this.walk = new Walk(this.body); this.p = this.walk.p; this.aim = V(0, -10, 0); this.body.aim = this.aim; this.t = 0; this.next = between(2, 6); this.lamp = 0; this.seat = null; this.seed = random() * 9; home.group.add(this.body.frame); this.state = 'dream'; this.here = false; this.likes = 0.4 + ((this.id.length * 7 + (this.id.codePointAt(0) ?? 0) * 13) % 10) / 10 * 3.6
  }
  dress() { const { person, home } = this, key = JSON.stringify([person.worn, person.colour]); if (key === this.wears) return; this.wears = key; home.stage.dress.wear(this.body, this.tried ?? person.worn, { team: home.stage.teams.all[home.stage.teams.of(person) ?? 0] }) }
  // Not shown any more. Nothing of them stays behind: a page is open for a day, and in a large club people come and go all the time
  gone() { const { body, home: { stage } } = this, { all } = body.kit, i = all.indexOf(body.b); this.here = false; this.rise(); this.drop(); this.move?.end(); this.move = null; stage.dress.bare(body); body.frame.removeFromParent(); if (i >= 0) all.splice(i, 1) }
  drop() { this.p.foot = this.p.hands = null }
  // ---- where they are when the page opens
  settle(here) { this.here = here; if (here) { this.state = 'stand'; this.fresh = true } else { this.state = 'dream'; this.home.seat(this); this.walk.put(...this.bench); this.lamp = 1 } }
  // my seat in the stand (home.js): where one sits, and the step before it, as [angle, height, across]
  get bench() { const { a, k } = this.seat; return [a, rowH(k) + 0.04, this.home.S * (rowW(k) + 0.44)] }
  get stair() { const { a, k } = this.seat; return [a, rowH(k), this.home.S * (rowW(k) + 0.24)] }
  // a new place on the grass was given
  moved() { if (!this.here || !['stand', 'go'].includes(this.state)) return; if (this.fresh) { this.fresh = false; this.walk.put(this.spot[0], 0, this.spot[1]); this.say('idle', between(0.5, 3)) } else { this.drop(); this.do('go'); this.walk.to(this.spot[0], this.spot[1], between(2.6, 3.6)) } }
  // somebody opened the club: wakes up, over the glass with a jump, onto the grass
  come() { this.here = true; this.drop(); this.do('wake'); this.body.feel('surprised', 0.7) }
  leave() { this.here = false; this.home.seat(this); this.drop(); this.do('bye'); this.body.feel('happy', 1.4); this.say('wave', 1.2) }
  do(state) { this.state = state; this.t = 0; this.step = 0 }
  // a move by its name, so long
  say(clip, long = 2, more = {}) { this.doing = { clip, long, t: 0, ...more } }
  // ---- something happened that has to do with them
  wave(to = null, long = 1.6) { if (this.move || !this.here || !['stand', 'lie'].includes(this.state) && this.state !== 'watch') return; this.rise(); this.say('wave', long, { to }); this.body.feel(to ? 'love' : 'happy', long) }
  cheer(long = 2) { if (!this.here) return; this.rise(); this.say(pick(['cheer', 'dance', 'highfive']), long); this.body.feel('joy', long) }
  rise() { if (this.play) this.stop() }
  // somebody taps on them
  meet() { if (this.here) return this.wave(null, 1.7); if (this.state === 'dream') { this.stir = 1.6; this.home.stage.sound?.pop?.({ loud: 0.06, hz: 340 }) } }
  // what I try on in the shop; null: my own things again
  try(id) { this.tried = id ? { ...this.person.worn, [this.home.stage.club.thing(id)?.slot ?? 'hat']: id } : null; this.wears = ''; this.dress() }
  celebrate(move) { const { dress } = this.home.stage; if (!dress.moves || !move || !this.here || !['stand', 'shop'].includes(this.state)) return false; this.rise(); this.drop(); this.doing = null; this.move?.end(); this.move = dress.celebrate(this.body, move, this.state === 'shop' ? 2.2 : 1.2); return true }
  // in front of the shop, and home again with one leap
  shopping(dt) { this.home.stage.shop.guest(this, dt) }
  homewards() { if (this.walk.leap) { this.p.clip = 'airplane'; return } this.walk.landed = false; this.land(); this.do('stand'); this.say('wave', 1.2) }
  // ---- every frame
  update(dt, quiet) {
    const { walk, p, body, home } = this, { S, stage } = home; this.t += dt; p.clip = null; p.once = p.loose = false; p.when = undefined; p.turn = null; p.mien = null; p.act = 'run'; p.wide = 1; p.blind = false; p.low = 0; p.soon = 9; p.slow = 10; p.free = !!this.move; walk.back = false; walk.tall = HIP
    const seated = stage.act?.seated(this.id, this.me); body.show(!seated); if (seated) { this.away = true; return } if (this.away) { this.away = false; if (this.here && this.state !== 'watch') this.back() }
    // a game is on: who is here and does not play sits down in the first row and looks on
    if (!quiet && this.here && !['watch', 'sit down'].includes(this.state)) { this.drop(); this.do('sit down'); walk.to(home.seat(this).a, S * 9.7, 5) } else if (quiet && this.here && this.state === 'watch') this.come()
    if (this.later && (this.later.t -= dt) <= 0) { const { go } = this.later; this.later = null; go() }
    this[STATES[this.state]](dt); walk.step(dt); body.follow(p, walk.c, this.all(), 0, dt); if (this.move && !this.move.update(dt)) this.move = null; this.after(dt)
  }
  all() { const h = this.home, s = this.shared ??= { game: h.live.game, ball: this.aim, balls: null, last: 0 }; s.game = h.live.game; return s }
  back() { const { walk, spot: at } = this; if (at) { walk.put(at[0], 3.2, at[1]); walk.jump(at[0], 0, at[1], 0.2) } this.do('stand'); this.drop(); this.play = null; this.say('wave', 1.4); this.body.feel('joy', 1.6) }
  // the eyes wander there
  gaze(to, dt, k = 6) { this.aim.lerp(to, 1 - exp(-dt * k)) }
  eye(out = A) { return out.copy(this.home.stage.camera.position) }
  // turned to the eye of the page, more or less
  face(off = 0) { const c = this.eye(), a = atan2(c.x, -c.y), r = atan2(c.z - this.walk.w, wrap(a - this.walk.a) * R) + off; this.walk.turn(cos(r), sin(r)) }
  // to the eye, and a little to the ball at `q`: the head does the rest (body.js), and one always sees the face
  between(q, a = this.walk.a, w = this.walk.w) { const c = this.eye(), e = atan2(c.z - w, wrap(atan2(c.x, -c.y) - a) * R), b = atan2(q[2] - w, wrap(q[0] - a) * R), m = this.me ? 0.08 : 0.24, t = e + clamp(wrap(b - e) * 0.3, -m, m); this.walk.turn(cos(t), sin(t)) }
  // ---- asleep in the first row: a small warm light over the head, slow breath
  dream(dt) { const { p, home } = this; p.clip = 'sit'; p.loose = true; p.rate = 0.22; p.mien = 'asleep'; p.blind = true; const b = sin(this.home.time * 1.15 + this.seed); p.turn = [0.1 + 0.035 * b, 0, 0.05 * sin(this.seed * 7)]; p.soon = 3; this.walk.turn(sin(this.seed * 5) * 0.25, -home.S); this.lamp += (1 - this.lamp) * (1 - exp(-dt * 0.9)); this.body.b.breath = 1.5 + 0.5 * b
    // without weight they sleep on, over their seats
    const up = home.stage.cup?.loose ? 1 : 0; this.hang = (this.hang ?? 0) + (up - (this.hang ?? 0)) * (1 - exp(-dt * (up ? 0.35 : 2.4))); if (this.hang > 0.002) { const h = this.hang, t = home.time * 0.5 + this.seed * 5; this.walk.h = this.bench[1] + h * (0.9 + 0.5 * sin(this.seed * 7) + 0.12 * sin(t * 1.3)); p.turn = [p.turn[0] + h * 0.5 * sin(t), 0, h * 0.4 * sin(t * 0.8 + 1)] } else this.walk.h = this.bench[1] }
  // the ring stands still: where they are and what they do up there is told in flyers.js
  aloft(dt) { this.home.stage.cup.flyers.step(this, dt) }
  // the whistle blew: twelve seconds that everybody counts together
  count(dt) { this.home.stage.cup.flyers.count(this, dt) }
  // the first thing is a jump
  wake() {
    const { walk, body, home } = this, { S, stage } = home; this.lamp *= 0.92; body.b.breath = 1; this.p.mien = 'joy'
    if (this.step === 0) { this.p.clip = 'sit'; this.p.loose = true; walk.turn(0, -S); if (this.t > 0.55) { this.step = 1; walk.jump(...this.stair, 0.12); stage.sound?.pop?.() } }
    else if (this.step === 1) { this.p.clip = 'cheer'; if (!walk.leap && this.t > 0.95) { this.step = 2; const { a } = this.seat; walk.jump(clamp(this.spot?.[0] ?? a, a - 0.09, a + 0.09), 0, S * 9.75, 1.42); stage.sound?.jump?.(this.loud()) } }
    else if (this.step === 2) { this.p.clip = 'airplane'; if (!walk.leap) { this.step = 3; home.rise(this); body.dip.v -= 2.6; this.land(); if (this.spot) walk.to(this.spot[0], this.spot[1], 4.6); body.feel('joy', 1.4) } }
    else if (!walk.goal) { this.do('stand'); this.say('wave', 1.7); this.next = 3 }
  }
  bye() { const { walk, home } = this, { S, stage } = home; if (this.step === 0) { this.p.clip = 'wave'; this.face(); if (this.t > 1.3) { this.step = 1; walk.to(this.seat.a, S * 9.8, 3.4) } } else if (this.step === 1) { if (!walk.goal) { this.step = 2; walk.jump(...this.stair, 1.42); stage.sound?.jump?.(this.loud()) } } else if (this.step === 2) { this.p.clip = 'airplane'; if (!walk.leap) { this.step = 3; walk.jump(...this.bench, 0.1); this.t = 0 } } else { this.p.clip = 'sit'; this.p.loose = true; walk.turn(0, -S); this.p.mien = this.t > 1 ? 'content' : 'happy'; if (this.t > 2.4) this.do('dream') } }
  // a game: they look on from the first row, and jump up at a goal
  down() { const { walk } = this; if (this.step === 0) { if (!walk.goal) { this.step = 1; walk.jump(...this.stair, 1.42) } } else if (!walk.leap) { this.do('watch'); walk.put(...this.bench) } else this.p.clip = 'airplane' }
  watch(dt) { const { p, home, walk } = this, { stage, S } = home, { cast, crowd } = stage; walk.turn(0, -S); this.gaze(cast.ball, dt, 5); if (crowd?.joy?.[S > 0 ? 0 : 1] > 0) { walk.put(...this.stair); p.clip = 'cheer'; p.mien = 'joy' } else { walk.put(...this.bench); p.clip = 'sit'; p.loose = true; p.rate = 0.9; p.mien = 'happy' } }
  // how far from the own place; the places are given anew while somebody is still on the way
  get off() { const { walk, spot } = this; return spot ? hypot(wrap(spot[0] - walk.a) * R, spot[1] - walk.w) : 0 }
  // running to a new place
  go() { if (!this.walk.goal) { this.do('stand'); this.next = between(0.5, 2) } }
  // ---- on the grass
  stand(dt) {
    const { p, home, walk } = this, d = this.doing, r = home.rondo; if (this.move) return; if (home.stage.cup?.counts) { this.rise(); this.drop(); this.doing = null; return this.do('count') }
    if (!walk.goal && this.off > 0.6 && !r.has(this)) { this.rise(); this.drop(); this.doing = null; this.do('go'); return void walk.to(...this.spot, 2.8) } if (this.play) return this[this.play.kind](dt, this.play)
    if (d) { d.t += dt; p.clip = d.clip; p.rate = d.rate ?? 1; if (d.to) { const o = home.person(d.to)?.walk; if (o) { walk.see(o.a, o.w); this.gaze(home.person(d.to).body.over, dt) } } else { this.face(d.off ?? 0); this.gaze(this.eye(), dt) } if (d.t > d.long) this.doing = null; return }
    if (!this.me && home.stage.place?.who !== this.id && !r.has(this) && (this.next -= dt) <= 0) if (r.men.length > 2 || !r.fit(this)) return this.begin(); else this.next = 4
    if (r.ball && r.fit(this) && home.stage.place?.who !== this.id) return this.touch(dt, r); if (this.me) return r.has(this) ? this.touch(dt, r) : this.mine(dt)
    // others look about
    p.clip = 'idle'; p.foot = p.hands = null; if (home.stage.place?.who === this.id) { this.face(); this.gaze(this.eye(), dt, 6); return } if (!(this.look > 0)) { this.look = between(1.2, 3.5); const l = [...home.friends.values()].filter(f => f !== this && f.here); this.sees = random() < 0.4 || !l.length ? null : pick(l) } this.look -= dt; if (this.sees) { this.gaze(this.sees.body.over, dt, 4); if (random() < dt * 0.5) walk.see(this.sees.walk.a, this.sees.walk.w) } else { this.gaze(this.eye(), dt, 4); this.face(sin(this.seed * 3) * 0.6) }
  }
  begin() { const k = random(); this.next = between(5, 12); this.p.foot = null; if (k < 0.36) return this.start('stretch'); if (k < 0.62 && ![...this.home.friends.values()].some(f => f.play?.kind === 'lie')) return this.start('lie'); if (k < 0.78) return this.say('dance', between(2.4, 4)); if (k < 0.9) return this.say('talk', 2.4, { to: pick([...this.home.friends.values()].filter(f => f !== this && f.here))?.id }); this.say('wave', 1.5) }
  start(kind) { this.play = { kind, t: 0, n: 0, long: between(7, 16) }; this.p.at = 0; this.p.foot = this.p.hands = null; return true }
  stop() { if (this.play?.kind === 'lie') this.body.dip.v += 1; this.play = null; this.drop(); this.next = between(2, 5) }
  // my own robot: it looks where the pointer is, or after the small gardeners; when nobody has touched anything for a while it plays with the others. Whoever has just come back sees its face
  mine(dt) { const { p, home } = this, { glad, idle } = home; p.clip = 'idle'; p.foot = p.hands = null; this.face(0.18); this.gaze(glad ? this.eye() : idle < 5 ? home.point : home.stage.garden?.mowers?.star ?? this.eye(), dt, glad || idle < 5 ? 9 : 3) }
  // the ball of all of them: who gets it meets it with the foot or the head, the others follow it with their eyes
  touch(dt, r) {
    const { p, body, walk } = this, h = r.part(this), mine = r.to === this || r.from === this, wide = body.player ? 0.2 : 0.27, deep = body.player ? 0.4 : max(0.46, 0.16 - body.L.back), x = body.player ? 0.36 : body.L.thick + 0.32; p.clip = 'idle'; p.wide = 1.12; p.mien = mine ? 'focus' : null; p.soon = 14; walk.back = true; if (mine) this.gaze(r.ball.at, dt, 14); else { this.eye(); this.gaze(B.copy(r.ball.at).lerp(A, this.me ? 0.6 : 0.3), dt, 6) }
    if (!mine && !walk.goal && (this.look = (this.look ?? 0) - dt) <= 0) { this.look = between(0.8, 2); this.between(r.at) }
    if (!h) { p.foot = null; p.hands = mine ? [[x, 0.66, 0.1, 0.45], [-x, 0.7, 0.1, 0.45]] : null; return } const k = ease(h.k)
    if (h.how === 'head') { p.foot = null; walk.tall = HIP + 0.11 * k; p.turn = [h.up ? 0.2 * k : -0.13 * k, 0, 0]; p.hands = [[x, 0.86, -0.05, 0.7 * k], [-x, 0.86, -0.05, 0.7 * k]]; return }
    A.set(h.side * wide, 0.2 + 0.09 * h.up, deep - 0.13); body.outof(A, this.toe ??= V()); p.foot = [this.toe, k, h.side > 0 ? 1 : 0]; p.turn = [-0.06 * k, 0, 0.09 * h.side * k]; p.hands = [[x, 0.68 + 0.1 * k, 0.1, 0.65], [-x, 0.72 + 0.06 * k, 0.1, 0.65]]
  }
  // three exercises, one after the other
  stretch(dt, o) {
    const { p, body } = this, x = body.player ? 0.34 : body.L.thick + 0.2; o.t += dt; this.face(sin(this.seed) * 0.5); const u = o.t / 3.4, i = floor(u) % 3, k = sin(clamp(u % 1) * PI) ** 0.6, s = sin(o.t * 1.85); p.clip = 'idle'; p.mien = k > 0.5 ? 'content' : 'happy'; p.soon = 6; this.gaze(this.eye(B), dt, 3)
    if (i === 0) { p.wide = 1.5; p.turn = [0, 0, 0.3 * s * k]; p.hands = [[x * 0.5 + 0.25 * s, 1.55, 0, 0.9 * k, 0.4], [-x * 0.5 + 0.25 * s, 1.55, 0, 0.9 * k, 0.4]] }
    else if (i === 1) { p.wide = 2; p.turn = [0.75 * k, 0.4 * s * k, 0]; p.low = -0.05 * k; p.hands = [[x * 0.55, 0.12 + 0.1 * s, 0.55, 0.9 * k, 0], [-x * 0.55, 0.12 - 0.1 * s, 0.55, 0.9 * k, 0]] }
    else { p.stagger = 0.2 * k; p.low = -0.11 * k * (0.6 + 0.4 * abs(s)); p.turn = [-0.12 * k, 0.5 * s * k, 0]; p.hands = [[x + 0.22, 0.86, 0, 0.8 * k], [-x - 0.22, 0.86, 0, 0.8 * k]] } if (i !== 2) p.stagger = 0
    if (o.t > min(o.long, 10.2)) { p.stagger = 0; this.stop(); p.hands = null }
  }
  // on the back in the grass: up there is grass too
  lie(dt, o) {
    const { p, body, walk } = this, on = ease(o.t / 0.8) * (1 - ease((o.t - o.long) / 0.7)), back = -body.L.back * body.S0 + 0.03; o.t += dt; p.act = 'lie'; p.clip = on > 0.5 ? 'idle' : 'sit'; p.rate = 0.6; p.loose = on > 0.25; p.soon = 60; p.turn = [-PI / 2 * on, 0, 0]; walk.tall = HIP + (back - HIP) * on; p.mien = on > 0.8 ? (sin(o.t * 0.4 + this.seed) > 0 ? 'content' : 'wonder') : 'happy'; const x = body.player ? 0.24 : body.L.thick * 0.62; p.hands = [[x, body.player ? 1 : 1.38, body.L.back * 0.55, on * 0.95, 0.9], [-x, body.player ? 1 : 1.38, body.L.back * 0.55, on * 0.95, 0.9]]; if (!o.way) { o.way = this.home.S * -0.5 + (random() - 0.5) * 0.8 } walk.turn(cos(o.way), sin(o.way)); A.copy(body.u).multiplyScalar(26).add(body.c); this.gaze(A, dt, 3); if (o.t > o.long + 0.7) { p.hands = null; this.stop() }
  }
  land() { const { sparks, bits, sound } = this.home.stage, { body } = this; A.copy(body.c).addScaledVector(body.u, -HIP); sparks.dust(A, body.u, 7, 0.16, [0.09, 0.1, 0.05], 2); bits.grass(A, body.u, body.u, 12, 2.4); sound?.land?.(9, this.loud()) }
  loud() { return clamp(1.1 - this.body.c.distanceTo(this.home.stage.camera.position) / 24, 0.05, 1) }
  after() { const { walk } = this; if (walk.landed) { walk.landed = false; if (walk.h < 0.1 && this.state !== 'wake') { this.body.dip.v -= 2.2; this.land() } } this.dress() }
  // the lamp: a warm light that stands over the head and drifts a little
  light(l) { if (this.lamp < 0.02 || !this.body.frame.visible) return; const { body, home } = this, t = home.time * 0.7 + this.seed * 3; A.copy(body.c).addScaledVector(body.u, 1.02 + 0.05 * sin(t)).addScaledVector(body.x, 0.09 * sin(t * 0.6)).addScaledVector(body.f, 0.1); const b = 0.82 + 0.18 * sin(home.time * 1.15 + this.seed); l.one(A, 0.42, UP, this.lamp * 0.62 * b); l.one(A, 0.1, [1.6, 1.25, 0.8], this.lamp * b) }
}
const STATES = { dream: 'dream', wake: 'wake', bye: 'bye', stand: 'stand', go: 'go', watch: 'watch', 'sit down': 'down', count: 'count', float: 'aloft', shop: 'shopping', back: 'homewards' }
