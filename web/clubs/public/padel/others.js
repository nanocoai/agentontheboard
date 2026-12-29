// SPDX-License-Identifier: Apache-2.0
// Who plays on our court while I stand at its edge: the four of the club's match as long as it is live, and before it they come and get
// warm; or friends who have met in an open room. One sees that something goes on, with the real points on the far wall; the ball is this
// page's own. Whoever wants the true one goes to the stands (place.watch) or onto the court (place.play).
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { Match, clamp } from '../play/padel.js'
import { pairOf } from './clips.js'
import { flags, teamsOf, tint } from './colours.js'
import { Seen } from './seen.js'
import { Strip } from './strip.js'
import { NOBODY } from './told.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { min, random, floor } = Math, HZ = 60
const SOON = 150, COUNT = 10 // seconds before a match: they come onto the court; the ten lamps on the wall count
const STEP = 0.32, READY = 0.9, GLAD = 3.6 // seconds between one and the next when they come or go; until the first ball; how long they are glad at the end
const FAR = 0.36 // how loud a ball is from here

// Rallies without an end: nobody counts, nothing burns, and the whale sleeps
class Evening extends Match {
  constructor(seed) { super(seed, null, 'hard'); this.rest = false; this.begin(); for (const p of this.players) { p.x = p.sx; p.z = p.sz } }
  begin() { super.begin(); this.wildHit = 1e9 }
  evening() { if (!this.rest) super.evening() }
  dead(b, why) { super.dead(b, why); this.over = false; this.slow = 0; this.score = [0, 0] }
  hit(p, s, b) { this.rally = min(this.rally, 12); super.hit(p, s, b); p.charge = 0 }
  // it ends here. team: 1 or -1, whoever has won it
  close(team) { const b = this.balls[0]; this.rest = true; if (this.state === 'play') this.dead(b, b.by === team ? 'twice' : 'out'); else if (this.state !== 'point') { b.live = false; this.to('point') } }
  run(tick) { while (this.tick < tick) this.step(NOBODY); this.events.length = 0; return this }
}

export class Others {
  constructor(s) { Object.assign(this, { s, strip: new Strip(), on: false, what: null, bye: null, worn: [], t: 0, tick: 0, ask: 0 }) }

  // ---- what goes on in the club: { kind: 'match' | 'soon' | 'court', id, m: the match, four: ids on their seats (null: a robot), teams }
  find() {
    const { club, story } = this.s, { live, next } = club.world ?? {}; if (club.tank.next || story.phase === 'journey') return null // the whale sets off: everybody holds on
    const of = (kind, m) => ({ kind, id: m.id, m, four: ['home', 'away'].flatMap(k => pairOf(m, k)).map(p => p.id), teams: ['home', 'away'].map(k => tint({ id: m[k].team, name: m[k].name, colour: m[k].colour })) })
    if (live?.timeline?.length && club.clock(live) < live.timeline.at(-1).t) return of('match', live)
    const [court] = club.courts.filter(c => !c.waiting && c.people.some(p => !p.me)).sort((a, b) => b.people.length - a.people.length); if (court) return { kind: 'court', id: court.id, m: null, four: court.seats.map(p => p && !p.me ? p.id : null), teams: teamsOf(club) }
    const left = next?.home.players.length ? -club.clock(next) : 1e9; return left < SOON && left > -20 ? of('soon', next) : null
  }
  // now: nobody has seen how the court was before
  look(now = false) {
    const { s } = this, was = this.what, what = s.on || s.watching ? null : this.find(); this.ask = 0.4; if (!what) { if (this.on && !this.bye) this.part(); return } this.what = what; this.bye = null
    if (!this.on) this.start(now); else { this.strip.game.rest = false; this.dress(!now) } if (what.kind === 'match' && was?.kind === 'soon') this.begins()
  }
  start(now) {
    const { s } = this; this.on = true; this.worn = []; this.t = now ? 99 : 0; this.tick = now ? 260 + floor(random() * 90) : 1; this.strip.set(new Evening(floor(random() * 1e9)), this.tick); s.play.end(); s.live = this.strip; s.match = new Seen(this.strip); s.calm(); s.cast.show(true); this.dress(false); if (!now) { for (const b of s.cast.players) b.group.visible = false; s.song.arrive(true) } s.home.fresh = true
  }
  // the court is wanted for something else (whoever wants it puts the four in their places), or it is empty
  clear() { if (this.on) this.s.home.fresh = true; this.on = false; this.what = this.bye = null }
  // Who stands where, in what. grace: somebody else comes in the middle of it, and light runs up the body
  dress(grace) {
    const { s, what } = this, { club } = s; flags(s, ...what.teams); const key = what.teams.map(t => t.hex).join(); what.four.forEach((id, i) => { const k = `${id}|${key}`; if (this.worn[i] === k) return; this.worn[i] = k; s.home.fresh = true; s.cast.suit(i, id ? club.person(id) : null, s.sides[i < 2 ? 1 : -1], grace) })
    this.strip.people = what.four.flatMap((id, seat) => id ? [{ seat, id, name: club.person(id).first, me: id === club.me }] : [])
  }
  // the match begins: light goes over the court, and everybody is awake
  begins() { const { s } = this; for (const k of [1, -1]) s.court.answer(0, k * 5, 1.5, s.sides[k].lit); s.song.point(true); s.cast.cheer(0.9, 2.4); s.home.all('cheer') }
  // it is over: whoever won is glad, and then they go
  part() { const { s, what } = this, [a, b] = what.kind === 'match' ? what.m.timeline.at(-1).score.sets : [0, 0]; this.bye = { t: 0, won: Math.sign(a - b) }; this.strip.game.close(this.bye.won || 1); if (this.bye.won) { s.cast.cheer(1, 2.6, true); s.song.joy(0.5); s.home.all('cheer') } }

  // ---- once a frame, when nobody plays on this page
  turn(real) {
    const { s, strip } = this; if ((this.ask -= real) < 0) this.look(); if (!this.on) return; const { cast, court } = s, { players } = cast; this.t += real
    if (this.bye) { const o = this.bye; o.t += real; players.forEach((b, i) => { if (b.group.visible && o.t > (o.won ? GLAD : 1.2) + i * STEP) this.flash(i, false) }); if (!players.some(b => b.group.visible)) return s.play.idle() } else players.forEach((b, i) => { if (!b.group.visible && this.t > 0.15 + i * STEP) this.flash(i, true) })
    if (this.t > 0.15 + 4 * STEP + READY) this.tick += real * HZ; strip.to(this.tick); const m = s.match, told = m.update(real); for (const e of told) s.song.from(FAR, () => this['on_' + e.type]?.(e)); if (this.bye && m.ball.dead && this.bye.t > 1) strip.game.balls[0].live = false
    for (const o of s.orbs) { s.orb(o, real, real); court.lands.array[o.i].w = 0 } if (players.some(b => !b.group.visible)) s.orbs[0].mesh.visible = false; s.sweep.update(real, [s.hue(0.12), [0.36, 0.66, 1.15]])
  }
  flash(i, on) { const { s } = this, b = s.cast.players[i], q = s.match.players[i], p = V(q.x, 0.85, q.z), { lit } = s.sides[q.team]; b.group.visible = on; if (on) b.hop(1.1); s.sparks.flash(p, 1.4, lit, 0.32); s.sparks.burst(p, V(0, 1, 0), phone ? 8 : 18, 2.4, lit); s.court.pulse(q.x, q.z, 0.8, lit); s.song.from(FAR, () => s.song.wisp(i, clamp(q.x / 6, -1, 1))) }

  // ---- what one sees and hears of it from here
  on_hit(e) { const { s } = this, p = e.player, k = e.power, hue = s.hue(clamp((e.rally - 1) / 14)), at = V(e.x, e.y, e.z), pan = clamp(e.x / 7, -1, 1); s.cast.players[p.i].hop(-0.3 - k * 0.4); s.orbs[e.ball].flat = 0.6; s.sparks.burst(at, V(e.vx, e.vy, e.vz).normalize(), 6, 3 + k * 6, hue, 0.01); s.sparks.flash(at, 0.2 + k * 0.3, hue, 0.13); s.court.pulse(p.x, p.z, 0.26 + k * 0.5, hue); s.song.hit(k, { pan, smash: e.kind === 'smash' && k > 0.72 }) }
  on_floor(e) { const { s } = this, { hue } = s.orbs[e.who]; s.court.pulse(e.x, e.z, 0.2 + e.v * 0.04, hue); s.sea.touch(e.x, e.z, e.x, e.z, 0.5, -e.v * 0.08, 0.4 + e.v * 0.04); s.song.floor(e.v, clamp(e.x / 7, -1, 1)) }
  on_glass(e) { const { s } = this; s.court.print(e.x, e.y, e.z, 0.5 + e.v * 0.06, s.orbs[e.who].hue); s.song.glass(e.v, clamp(e.x / 7, -1, 1)) }
  on_mesh(e) { this.s.song.mesh(e.v, clamp(e.x / 7, -1, 1)) }
  on_net(e) { const { s } = this; s.court.pull.value.set(e.x, e.y, 0, clamp(e.v * 0.08, 0.2, 1.3)); s.song.net(e.v) }
  on_cord(e) { const { s } = this; s.court.pull.value.set(e.x, 0.85, 0, 0.5); s.song.cord() }
  on_dribble(b) { const { s } = this; s.song.floor(3, b.x / 7); s.court.pulse(b.x, b.z, 0.12, s.hue(0)) }
  on_begin() { for (const b of this.s.cast.players) b.party = b.mien = null }
  on_point(e) { const { s } = this; s.cast.enjoy(s.match, this.bye?.won || e.side, !!this.bye || e.hits >= 7, false); if (!this.bye) { s.cast.cheer(e.hits >= 7 ? 0.5 : 0.16, 1.5); if (e.hits >= 7) s.song.joy(0.5) } }

  // the points on the far wall: only what everybody may know by now
  get points() { const { what, s } = this; if (!this.on || !what || what.kind === 'soon') return null; const [a, b] = (what.m ? s.club.shown(what.m).score.points : s.club.courts.find(c => c.id === what.id)?.score) ?? [0, 0]; return { 1: a, [-1]: b } }
  // the last seconds before the match
  get left() { const { what, s } = this, left = this.on && what?.kind === 'soon' ? -s.club.clock(what.m) : 99; return left < COUNT ? left : null }
  // somebody who plays here: where they stand; null: they are not on the court
  at(id) { const p = this.on && !this.bye ? this.strip.people.find(p => p.id === id && !p.me) : null; return p ? this.s.match.players[p.seat] : null }
  // hands can take them like everybody at home
  get targets() { return this.on ? this.strip.people.filter(p => !p.me).map(({ id, seat }) => (this.hands ??= new Map()).get(id + seat) ?? (o => { this.hands.set(id + seat, o); return o })({ kind: 'person', id, size: 0.66, wide: 0.72, at: () => { const p = this.at(id); return p && V(p.x, p.y + 0.85, p.z) }, ground: () => this.at(id), act: () => this.glad(id) })) : [] }
  glad(id) { const p = this.at(id); if (!p) return; const b = this.s.cast.players[p.i]; b.hop(0.8); this.s.cast.face(p.i, 'joy', 1.6) }
}
