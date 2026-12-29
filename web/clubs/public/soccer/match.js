// SPDX-License-Identifier: Apache-2.0
// The club's match on this grass. The server has decided it; plan.js knows each second of it; this puts the players there, lets one hear
// and see what happens, and tells nobody anything before the ball has done it. pictures.js holds the cameras. Live, the server's clock says
// which second it is, so everybody sees the same ball; seen again, one stops it, turns it back, makes it faster.
import * as T from 'three/webgpu'
import { HIP, R } from '../play/soccer.js'
import { still } from './body.js'
import { CREAM, wins } from './deeds.js'
import { WAYS } from './game.js'
import { Pictures } from './pictures.js'
import { Plan } from './plan.js'
import { TURN, WIND, clamp, ease } from './story.js'
const { PI, abs, cos, hypot, max, min, random, sin } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), pick = l => l[Math.floor(random() * l.length)], A = V(), HIDE = 0.16, OFF = { on: 0 }, GLAD = ['cheer', 'robot', 'heart', 'cheer', 'bow']
const thing = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, on: 0, by: -1, fire: 0, net: false, how: '', big: 1, g: 1, act: '' })
export class Match {
  // match: as the club has it. live: the server's clock leads
  constructor(stage, match, { live = false } = {}) {
    this.stage = stage; this.m = match; this.id = match.id; this.on = live; this.plan = new Plan(match); this.pictures = new Pictures(this.plan, stage.look); this.long = match.duration ?? this.plan.end; this.t = this.plan.from; this.i = -1; this.rate = 1; this.paused = false; this.settle = 3; this.moves = new Map(); this.seen = null; this.fire = 0; this.boards = 0
    const { club } = stage, { men } = this.plan, n = men.length, people = men.map(({ id }, seat) => { const p = club.person(id); return p && !p.bot ? { id, seat, name: p.first || p.name, me: id === club.me, person: p } : null }).filter(Boolean), players = men.map(() => Object.assign(still(), thing(), { act: 'run' })), balls = Array.from({ length: 5 }, thing)
    // what everybody who draws a game asks for (cast.js, ball.js, signs.js ...): here it is a match
    this.live = { quiet: false, tv: true, men: n, seat: -1, seats: [], people, names: new Set(), mine: people.find(p => p.me)?.seat ?? -1, events: [], moods: [], hands: [], left: 1 / 60, alone: false, state: 'match', game: { players, balls, pup: OFF, caps: [OFF, OFF, OFF], phase: 'ready', tick: 0, n: 0, score: [0, 0], clock: 0, golden: 0, wild: '', wn: -1, who: -1, pull: 1, mid: 1, round: 1, won: -1 }, at: i => i < n ? players[i] : balls[i - n] ?? balls[4] }
  }
  open() {
    const { stage, plan, live } = this, { cast, dress, signs, side, teams } = stage; cast.field(plan.men.length, plan.story.n[0]); cast.calm(); for (const m of cast.men) dress.player(m, live.people.find(p => p.seat === m.i)?.person ?? null); signs.clear(); teams.called = [this.m.home?.name, this.m.away?.name]; signs.colours(); side.score([0, 0]); document.body.classList.add('watching'); if (this.on) this.t = this.clock()
    this.i = this.index(this.t); this.fresh()
  }
  close() { const { stage } = this, { cast, signs, axis, goals, sound } = stage; this.closed = true; for (const [i] of this.moves) this.rest(i); for (const m of cast.men) stage.dress.player(m, null); goals.swap.value = 0; stage.crowd.ola = null; stage.teams.called = null; signs.colours(); signs.clear(); signs.hint(''); axis.text = ''; sound.mode = ''; document.body.classList.remove('watching', 'quiet') }
  seated(id) { return this.live.people.some(p => p.id === id) }
  // ---- for the panels. While the teams come in it is the moment right before the kick-off: at 0 the voice of the club says that they are off
  get told() { const { id, long, on, paused, t } = this; return { id, t: t < 0 ? -0.001 : min(t, long), long, live: on, paused } }
  // a ball is in play: nothing opens by itself
  get hot() { return !this.paused && this.t < this.plan.end + 1 }
  seek(t) { if (this.on) return; this.t = clamp(t, this.plan.from, this.plan.to); this.i = this.index(this.t); this.fresh() }
  pause(on) { if (!this.on) this.paused = !!on }
  speed(k) { this.rate = this.on ? 1 : clamp(k, 1, 2) }
  clock() { return clamp(this.stage.club.clock(this.m), this.plan.from, this.plan.to) }
  // the moment that has been seen last
  index(t) { const { L } = this.plan.story; let i = -1; while (i + 1 < L.length && L[i + 1].t <= t) i++; return i }
  // another second than the next one: nothing of what lies between is told
  fresh() { const { stage } = this, { signs, crowd, sparks, axis, look } = stage; this.seen = null; this.settle = 3; signs.clear(); crowd.calm(); axis.text = ''; this.boards = 0.01; sparks.clear?.(); for (const [i] of this.moves) this.rest(i); if (!look.flying) look.cut(); document.body.classList.remove('quiet') }
  rest(i) { const m = this.moves.get(i); m?.move?.end(); m?.move?.finish(); this.moves.delete(i) }

  // ---- one frame
  step(dt) {
    const { stage, plan, pictures } = this, was = this.t; if (this.on) { const t = this.clock(); this.t = t; if (abs(t - was) > 0.6) { this.i = max(this.i, this.index(t) - 1); this.fresh() } } else if (!this.paused && !stage.paused && !(stage.look.flying && was <= plan.from)) this.t = min(plan.to, was + dt * this.rate)
    const { t } = this, seen = pictures.at(t), last = this.seen, cut = last?.shot !== seen.shot; if (last && cut) { stage.look.cut(); if (seen.again !== last.again || seen.shot.kind === 'wave' || last.shot.kind === 'wave' || seen.shot.kind === last.shot.kind) this.settle = 2; document.body.classList.toggle('quiet', seen.again || seen.shot.kind === 'wave') }
    const { next } = seen; if (last && next?.wipe !== undefined && next.t - t < HIDE * this.rate && this.wiped !== next) { this.wiped = next; stage.signs.wipe(next.wipe) }
    // (what has been told is told, also when something goes wrong in it: else the picture would stand still there)
    this.seen = { ...seen }; this.put(seen.show, dt); if (last) for (const e of plan.events) { if (e.t > seen.show) break; if (e.t > (cut && seen.again !== last.again ? seen.show - 0.02 : last.show)) this.happen(e, seen.again) }
    { const { L } = plan.story; while (this.i + 1 < L.length && L[this.i + 1].t <= t) { this.i++; stage.place.tell('match', { i: this.i }) } }
    const rate = this.paused ? 0 : seen.rate * (this.on ? 1 : this.rate); if (this.settle > 0) { this.settle--; return { live: this.live, slow: 1 } } return { live: this.live, slow: rate }
  }
  view(dt, out) { return this.pictures.pose(this.t, this.seen ?? this.pictures.at(this.t), out) }
  // ---- everybody where the plan has them
  put(t, dt) {
    const { plan, live, pictures } = this, { game } = live, o = plan.at(t), { kind } = o.phase, T1 = o.phase.T ?? -1; game.phase = { enter: 'ready', restart: 'ready', half: 'ready' }[kind] ?? kind; game.tick = max(0, this.t) * 60 | 0; game.clock = max(0, plan.end - this.t) * 60; game.won = kind === 'end' ? T1 : -1; { const l = plan.story.L; let s = [0, 0]; for (let k = this.index(this.t); k >= 0; k--) if (l[k].score) { s = l[k].score; break } game.score = s }
    this.stage.goals.swap.value = this.t > plan.story.half + TURN ? 1 : 0; { const f = pictures.front(this.t); this.stage.crowd.ola = f === null ? null : f / R } o.men.forEach((q, i) => this.man(q, game.players[i], i, o, t)); this.ball(o.ball, game.balls[0], dt); game.balls[0].big = pictures.big(pictures.at(this.t)); o.others.forEach((b, i) => this.ball(b, game.balls[i + 1], dt))
    // whose name is to be read: whoever has the ball, all of them when they come in and when they have won, and always my own
    const { names } = live; names.clear(); if (live.mine >= 0) names.add(live.mine); if (kind === 'enter') { for (const e of plan.events) if (e.type === 'name' && e.t < t && t < -3.3) names.add(e.who) } else if (kind === 'end') { if (t > plan.end + 2.4) for (const i of plan.story.won.row) names.add(i) } else if (kind === 'goal') names.add(o.phase.by); else if (o.who >= 0) names.add(o.who)
  }
  ball(b, q, dt) {
    const a = b.s / R, r = R - b.h, x = sin(a) * r, y = -cos(a) * r; if (dt > 0 && q.on && b.on) { const k = 1 / dt; q.vx = (x - q.x) * k; q.vy = (y - q.y) * k; q.vz = (b.w - q.z) * k; if (hypot(q.vx, q.vy, q.vz) > 60) q.vx = q.vy = q.vz = 0 } q.x = x; q.y = y; q.z = b.w; q.on = b.on ? 1 : 0; q.net = !!b.net; q.by = b.who ?? -1; q.how = b.how ?? ''
  }
  // one player: his place, and what he does told in the words of the rules (body.js)
  man(q, p, i, o, t) {
    const a = q.s / R, r = R - HIP - q.h, sa = sin(a), ca = cos(a), v = q.vs * r / R, { act, foot, spin } = q, yaw = q.yaw + (spin ? spin.side * TAU * ease((t - spin.t) / (spin.to - spin.t)) : 0), ball = o.ball, has = ball.on && ball.who === i
    Object.assign(p, { x: sa * r, y: -ca * r, z: q.w, ux: -sa, uy: ca, vx: ca * v - sa * q.vh, vy: sa * v + ca * q.vh, vz: q.vw, fx: sin(yaw), fy: cos(yaw), slow: 60, g: q.air ? 0 : 1, jet: q.air && q.vh > 2.6 ? 1 : 0, leg: q.leg, act: 'run', at: 0, b: has && ball.how !== 'hands' ? 0 : -1, clip: null, once: false, loose: false, turn: null, soon: 9, rate: 1, low: 0, mien: act?.mien ?? null, foot: null, hands: null, way: undefined, strike: undefined, early: 0, aim: 0, free: this.moves.get(i)?.move ? true : false })
    if (foot && !act) { const u = (t - foot.t) / (foot.to - foot.t), at = A.set(sin(ball.s / R) * (R - ball.h + 0.1), -cos(ball.s / R) * (R - ball.h + 0.1), ball.w); if (at.distanceTo(V(p.x, p.y, p.z)) < 1.25) p.foot = [at.clone(), 0.9 * sin(PI * clamp(u)) ** 0.7, foot.side] }
    if (!act) { if (has && ball.how === 'hands') p.act = 'hold'; return } const s = t - act.t
    switch (act.kind) {
      case 'swing': p.act = 'swing'; p.at = s < WIND ? 4 * s / WIND : 4 + (s - WIND) * 60; p.aim = act.aim; p.early = act.early ?? 0; p.way = act.way; p.strike = 0.2; break
      case 'slide': case 'tumble': case 'thud': p.act = act.kind; p.at = s * 60; break
      case 'dive': p.act = 'dive'; p.at = s * 60; p.fy = act.look[0]; p.fx = act.look[1]; break
      case 'hold': p.act = 'hold'; break
      case 'catch': p.clip = 'catch'; p.when = undefined; p.once = true; p.nth = act.t; break
      case 'flip': p.clip = 'airplane'; p.loose = true; p.turn = [-TAU * ease(s / (act.to - act.t)), 0, 0]; p.soon = 90; break
      case 'move': if (!p.free) p.clip = 'cheer'; break
      case 'clip': p.clip = act.clip; p.loose = !!act.loose; break
    }
  }
  // after the bodies stand: a victory move has the puppet of whoever does it. Everybody shows the one that they wear
  after(dt, input, slow) {
    dt *= slow; const { stage, plan, live } = this, { cast, dress, deeds, side, look } = stage, { men } = plan.now
    men.forEach((q, i) => { const { act } = q, now = this.moves.get(i); if (act?.kind === 'move' && dress.moves && cast.men[i]) { if (now?.act !== act || !now.move && this.t > now.again) { if (now?.move) return; const body = cast.men[i], id = live.people.find(p => p.seat === i)?.person.worn?.celebration ?? GLAD[i % GLAD.length]; this.moves.set(i, { act, again: 0, move: dress.celebrate(body, id, 1.5) }) } } else if (now?.move && !now.move.leaving) now.move.end() })
    for (const [i, m] of this.moves) { if (!m.move) continue; if (!m.move.update(dt)) { m.move = null; m.again = this.t + 1.6; if (men[i].act !== m.act) this.moves.delete(i) } cast.men[i].carried() }
    // nobody fills the picture of a camera that stands: whoever goes by right before it is not there for that moment
    { const still = this.seen?.shot.hold !== undefined; for (const m of cast.men) { const on = !still || m.c.distanceTo(look.at) > 2.4; if (m.frame.visible !== on) m.frame.visible = on } }
    if (this.boards > 0 && (this.boards -= dt) <= 0) side.score(live.game.score); const { won } = plan.story; if (won && this.t > plan.end + 1.6 && this.t < plan.end + 11 && !this.paused) { const m = cast.men[won.row[0]]; A.set(1, 0, 0).applyQuaternion(look.now.q); deeds.rain(m, dt, A.clone(), A.set(0, 0, -1).applyQuaternion(look.now.q).clone()); if ((this.fire -= dt) <= 0) { this.fire = 0.25 + random() * 0.3; const { at, q } = look.now; deeds.rocket(V().copy(at).add(A.set((random() - 0.5) * 16, 2.5 + random() * 5, -10 - random() * 7).applyQuaternion(q)), pick([stage.teams.all[max(0, won.T)].dye, CREAM, stage.teams.all[won.T < 0 ? 1 : won.T].dye])) } }
  }
  // ---- what one hears and sees of it. again: the goal is shown once more, a little quieter and without any words
  happen(e, again) {
    const { stage, plan } = this, { deeds, sound, signs, cast, teams, crowd, trace, wave, side, station, goals } = stage, man = cast.men[e.who], w = e.at ? deeds.at(sin(e.at[0] / R) * (R - e.h), -cos(e.at[0] / R) * (R - e.h), e.at[1]) : man ? deeds.at(...Object.values(this.middle(e.who))) : null, hot = k => { trace.heat = max(trace.heat, k) }
    if (again && !['kick', 'goal', 'dive', 'jump', 'slide', 'touch', 'post'].includes(e.type)) return
    switch (e.type) {
      case 'whistle': sound.whistle(e.n); break
      case 'cannon': deeds.cannon(); break
      case 'kick': { const hard = !['pass', 'throw'].includes(e.kind), l = this.speedAt(e.t + 0.03); deeds.kick(w, { b: 0, v: l, dye: teams.all[plan.story.T(e.who)].dye, k: e.power, hard, kind: e.kind }); if (hard) hot(0.6); if (e.kind === 'header' || e.kind === 'volley') { sound.gasp(0.8); crowd.surge(0.4) } break }
      case 'touch': deeds.touch(w, 0, e.v); break
      case 'steal': sound.touch(14, w.near, w.pan); hot(0.4); break
      case 'tackle': sound.touch(15, w.near, w.pan); hot(0.45); crowd.surge(0.2); break
      case 'skill': if (e.past >= 0) { sound.gasp(0.55); crowd.surge(0.25); hot(0.5) } break
      case 'jump': deeds.jump(w); break
      case 'land': deeds.land(w, man, e.v); break
      case 'slide': case 'dive': deeds.low(w, man, e.type === 'slide'); break
      case 'tumble': deeds.tumble(w, e.who, e.v); break
      case 'catch': sound.touch(8, w.near, w.pan); break
      case 'bounce': deeds.bounce(w, 0, e.v); break
      case 'save': deeds.save(w, 0, 16); hot(0.85); signs.big('SAVED!', { small: this.name(e.who), hue: teams.all[man.T].ink, long: 1, size: 0.42 }); break
      case 'post': deeds.post(w, 0, 16); hot(0.8); if (!again) crowd.surge(0.6); break
      case 'wide': sound.pity(0.7); hot(0.6); crowd.surge(0.35); break
      case 'goal': if (again) { sound.net(); goals.flash.value[w.at.y < 0 ? 'x' : 'y'] = 1; break } deeds.goal(w, e.T); sound.goal(true); this.boards = 5; signs.big('GOAL!', { small: `${this.name(e.who)}${WAYS[e.kind] ? ' · ' + WAYS[e.kind] : ''}`, hue: teams.all[e.T].ink, long: 1.12 }); break // gone before the camera is with whoever scored
      case 'half': signs.big('Half time', { small: `${e.score?.join(' : ') ?? ''}`, long: 2.4, size: 0.62 }); sound.cheer(0.5); break
      case 'end': { const { T: T1 } = e; if (T1 < 0) { sound.cheer(0.9); wave.run(0, CREAM, 5); side.loud('A DRAW', '#fff3dc') } else { deeds.won(T1, wins(teams.name(T1))); crowd.goal(T1); station.flash.value.multiplyScalar(0.8) } signs.big(T1 < 0 ? 'A DRAW' : `${wins(teams.name(T1))}!`.toUpperCase(), { small: e.score?.join(' : ') ?? '', hue: T1 < 0 ? '#fff3dc' : teams.all[T1].ink, long: 2.6, size: 0.6 }); sound.got(); this.boards = 9; break }
    }
  }
  // the middle of a player at this moment
  middle(i) { const { x, y, z } = this.live.game.players[i]; return { x, y, z } }
  name(i) { const p = this.live.people.find(p => p.seat === i); return p ? p.me ? 'You' : p.name : this.m[this.plan.men[i].T ? 'away' : 'home'].players.find(o => o.id === this.plan.men[i].id)?.name ?? '' }
  // how the ball flies at a second, in the world
  speedAt(t) { const at = t => { const b = this.plan.ball(t, {}), a = (b.s ?? 0) / R; return V(sin(a) * (R - b.h), -cos(a) * (R - b.h), b.w) }; const v = at(t + 0.03).sub(at(t)).divideScalar(0.03); return Number.isFinite(v.x) && v.length() > 0.1 ? v : V(0.1, 0.1, 0) }
}
