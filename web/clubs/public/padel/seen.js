// SPDX-License-Identifier: Apache-2.0
// The match as this page sees it. The rules (rules.js) know four seats and two sides; here one always stands on the near
// side with the evening sky in front, so for a person of side 1 the whole match is turned round. Slots: 0 is me, 1 my
// partner, 2 and 3 are the others. Everything in seconds and metres, smooth between two ticks.
import { BALL, H, WARN, clamp } from '../play/padel.js'
const { abs, max } = Math, TURNED = ['x', 'z', 'vx', 'vz', 'px', 'pz', 'dx', 'dz', 'dir'], OF_PLAYER = new Set(['swing', 'hit', 'whiff', 'land', 'leap', 'thrown', 'back', 'counter', 'pearl', 'gift', 'dribble', 'begin'])
const LATE = 45 // steps: what happened longer ago is over, and nobody is told of it any more
export class Seen {
  constructor(live) {
    this.live = live; this.me = -9; this.time = 0; this.advance = 0; this.score = { 1: 0, [-1]: 0 }; this.seat = [0, 1, 2, 3]; this.slot = [0, 1, 2, 3]; this.jelly = { x: 0, y: -3, k: 0 }; this.changed = false
    this.balls = [0, 1].map(id => ({ id, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, live: false, dead: false, fire: 0, burnt: 0, by: 1, hits: 0, kind: '', land: { x: 0, z: 0, t: 0, on: false } }))
    this.players = [0, 1, 2, 3].map(i => ({ i, team: i < 2 ? 1 : -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, stroke: null, armed: 0, pearl: 0, charge: 0, out: -1, from: { x: 0, z: 0 }, way: { x: 0, z: 1 }, to: { x: 0, z: 0 }, person: false, name: '', mood: 0, mine: false, wall: 0, due: 9, ball: 0, taught: 0 })); this.read(); this.advance = 0
  }
  get you() { return this.players[0] }
  // the ball that counts most: the one that comes to us, else the first that is alive
  get ball() { const [a, b] = this.balls, A = a.live && !a.dead, B = b.live && !b.dead; return !B ? a : !A ? b : a.by > 0 && b.by < 0 ? b : a }
  update(dt) { this.late(); this.live.update(dt); this.read(); return this.live.events.map(e => this.told(e)) }
  // Nobody looked at this page for a while (another tab lay over it), or the line was slow. The others have played on, and now all of it comes at
  // once: the strokes, the points and the words of a minute in one picture. What is over stays out of it; and the world hears that it missed
  // something (`gap`), so that it goes on from where the game is now (frame.js)
  late() {
    const { live } = this, { log, done, alone } = live; if (!live.time) return; const now = live.time(), away = now - (this.looked ?? now) > LATE * 1000 / 60; this.looked = now; if (alone || !away && !log.some(([, t]) => done - t > LATE)) return
    live.log = away ? [] : log.filter(([, t]) => done - t <= LATE); this.gap = true
  }
  // an event as this page tells it: who by slot, sides by us (1) and them (-1), places turned
  told(e) {
    const s = this.turn, of = seat => seat >= 0 ? this.players[this.slot[seat]] : null, o = { ...e }; for (const k of TURNED) if (k in o) o[k] *= s
    if (OF_PLAYER.has(e.type)) o.player = of(e.who); if (e.type === 'gift') o.to = of(e.to); if (e.type === 'thrown') o.by = of(e.by); if (e.type === 'point') { o.side = (e.who ? -1 : 1) * s; o.player = of(e.by) } return o
  }
  read() {
    const { live, players, balls } = this, g = live.game, me = max(0, live.seat), s = this.turn = me > 1 ? -1 : 1, k = clamp(live.left * 60), late = 1 - k
    if (me !== this.me) { this.changed = this.me >= 0; this.me = me; const far = me > 1 ? 0 : 2; this.seat = [me, me ^ 1, far, far + 1]; this.seat.forEach((seat, slot) => { this.slot[seat] = slot; players[slot].stroke = null }) } this.watching = live.seat < 0
    const u = g.u - g.made * late, t = u * H; this.advance = clamp(t - this.time, 0, 0.1); this.time = t; this.u = u; this.state = g.state; this.since = t - g.stateAt * H; this.phase = g.phase; this.phaseAt = g.phaseAt; this.film = max(0, (g.tick - g.phaseAt - late) / 60); this.score[s] = g.score[0]; this.score[-s] = g.score[1]; this.over = g.over; this.won = (g.won ? -1 : 1) * s; this.air = g.air; this.g = g.g; this.lift = g.lift; this.rally = g.rally; this.held = g.still > 0; this.slowed = g.slow > 0; this.server = this.slot[g.server]; this.persons = g.persons; this.served = g.served; this.why = g.why
    // what the whale does: which, since when (seconds, below 0: it is only called), how much; how far the court leans
    this.wild = g.wild && u < g.wildEnd ? g.wild : ''; this.wildFor = this.wild ? (u - g.wildAt - WARN) * H : 0; this.wildLeft = this.wild ? (g.wildEnd - u) * H : 0; this.much = this.wild ? g.much(u) : 0; this.tilt = this.wild === 'roll' ? g.tilt(u) * s : 0; this.wildDir = g.wildDir * s
    for (let i = 0; i < 4; i++) {
      const seat = this.seat[i], p = g.players[seat], q = players[i], at = live.at(seat); q.x = at.x * s; q.y = max(0, at.y); q.z = at.z * s; q.vx = p.vx * s; q.vy = p.vy; q.vz = p.vz * s; q.armed = p.armed; q.mine = p.mine; q.pearl = p.pearl; q.charge = p.charge; q.person = p.person; q.ready = p.ready; q.mood = p.mood; q.wall = p.wall; q.taught = p.taught; q.seat = seat; q.ball = p.mine && p.plan.ball >= 0 ? p.plan.ball : this.ball.id; q.due = p.mine && p.plan.ball >= 0 ? p.plan.t * H - t : 9
      q.out = p.out ? max(0, t - p.out * H) : -1; if (p.out) { q.from.x = p.ox * s; q.from.z = p.oz * s; q.way.x = p.dx * s; q.way.z = p.dz * s; q.to.x = p.sx * s; q.to.z = p.sz * s }
      // a stroke stays the same stroke when the server's word moves it by a few steps
      const m = p.stroke, o = q.stroke; if (!m) q.stroke = null; else { const e = o && o.kind === m.kind && abs(o.begin - m.begin * H) < 0.3 ? o : q.stroke = { kind: m.kind }; e.begin = m.begin * H; e.at = m.at * H; e.done = m.done; e.fire = m.fire; e.q = m.q; e.lob = m.lob; e.ball = m.ball }
    }
    for (let i = 0; i < 2; i++) {
      const b = g.balls[i], q = balls[i], at = live.at(4 + i); q.x = at.x * s; q.y = at.y; q.z = at.z * s; q.vx = b.vx * s; q.vy = b.vy; q.vz = b.vz * s; q.live = b.live || i === 0 && g.state === 'serve'; q.dead = b.dead; q.fire = b.dead ? 0 : b.fire; q.burnt = b.burnt; q.by = b.by * s; q.hits = b.hits; q.kind = b.kind
      // where it will come down next
      const p = g.paths[i], l = q.land; l.on = false; if (g.state === 'play' && b.live && !b.dead) for (let j = max(0, (u - p.from >> 2) - 1); j < p.n; j++) { const left = (p.from + 4 * j + 4) * H - t; if (left > 0 && p.y[j] < BALL * 1.7) { l.x = p.x[j] * s; l.z = p.z[j] * s; l.t = left; l.on = true; break } }
    }
    const j = live.at(6); this.jelly.x = j.x * s; this.jelly.y = j.y; this.jelly.k = this.wild === 'jelly' ? this.much : 0
    if (this.known !== live.people) { this.known = live.people; this.newPeople = true } for (const q of players) q.name = this.known.find(p => p.seat === q.seat)?.name ?? ''
  }
}
