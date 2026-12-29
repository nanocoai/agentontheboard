// SPDX-License-Identifier: Apache-2.0
// A rally that ends as it was told. The server decides the club's match by the stats of its people and says of each point: who served, how
// many shots, who had the last one, and how it ended. Here four robots play exactly that, by the same rules as everybody (play/padel.js):
// the ball flies, bounces and comes off the glass as always, only what the robots want is chosen. Before each hit the game is kept; if the
// ball that follows does not lead to what was told, it is played again a little differently. No pictures in here, and no clock.
//   const t = new Told({ seed, serve, box, shots, how, by, long }); while (!t.seek()) …;   t.hits: the tick of each hit, t.end: of the dead ball
//   const g = t.play();   the same rally from its start: g.step(NOBODY), or g.run(tick)
import { L, Match, W, clamp, mix, netAt } from '../play/padel.js'
export const NOBODY = [null, null, null, null], MOST = 900
const { hypot, max } = Math, ORDER = [0, 2, 1, 3], side = seat => seat < 2 ? 0 : 1, GROUND = ['forehand', 'backhand']
const KEPT = ['front', 'close'], copy = v => Array.isArray(v) ? [...v] : v // what this file remembers of a game beside the game itself
const scramble = (a, b, c) => { let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 1, 0xC2B2AE35) ^ Math.imul(c + 1, 0x27D4EB2F); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); return (h ^ h >>> 13) | 0 }

// The rules, played by four robots that know how the point ends
class Game extends Match {
  constructor(o, salts) {
    super(o.seed); Object.assign(this, { o, salts, front: [false, false], close: false, why: '' }); this.score = [o.pace, o.pace]
    this.first = 0; this.served = ORDER.indexOf(o.serve) + (o.box < 0 ? 4 : 0); this.haste = o.haste; this.begin(); this.wildHit = 1e9
    for (const p of this.players) { p.x = p.sx; p.z = p.sz; p.run = 5.5 }
  }
  robot() { return ROBOT }
  evening() {}
  dead(b, why) { super.dead(b, why); this.over = false; this.slow = 0; this.score = [this.o.pace, this.o.pace] }
  // ---- how they stand. Whoever serves goes to the net, the others wait at the glass; a good lob changes that
  // (a point is over: the two who have won it run to each other)
  place(p) {
    const b = this.balls[0], m = this.mate(p), t = side(p.i), net = this.front[t], away = m.mine && b.by !== p.team; this.hx = p.half * (net ? 1.95 : 2.35) + clamp(b.x, -4, 4) * (net ? 0.34 : 0.16) + (away && m.x * p.half < 1 ? p.half * 0.5 : 0); this.hz = p.team * (net ? this.close ? 2.5 : 3.2 : 7.3)
    if (this.state === 'point' && this.won === t) { const x = clamp((p.x + m.x) / 2, -3.6, 3.6), z = (p.z + m.z) / 2; this.hx = x + (p.x > m.x || p.x === m.x && p.half > 0 ? 0.46 : -0.46); this.hz = p.team * clamp(z * p.team, 1.6, 8.6) }
  }
  // ---- what they want with the ball that comes: `k`, the number of this hit
  strike(p, m, how) {
    const { o } = this, k = this.rally + 1, end = k === o.shots, over = m.kind === 'smash', q = how.q; if (how.kind !== 'serve') Object.assign(how, { miss: k > o.shots, fire: 0, q: end ? 1 : over ? mix(0.2, 0.5, q) : k === o.shots - 1 && o.how === 'smash' ? -2.2 * this.rnd() : mix(0.45, 0.95, q), lob: k === o.shots - 1 && o.how === 'smash' && !over ? true : end ? false : how.lob && k > 2 }); super.strike(p, m, how)
  }
  // where to: the last but one goes to whoever has the last one, the last one to where nobody is
  choose(p, a, b) { const { o } = this, k = this.rally, to = k === o.shots - 1 ? this.players[o.by] : this.rnd() < 0.5 ? a : b; if (k >= o.shots) return this.gap(a, b, 0.4); return clamp(to.x + to.vx * 0.3 + (k === o.shots - 1 ? to.half * this.R(-0.1, 1) : this.R(-1.7, 1.7)), -4.1, 4.1) }
  hit(p, s, b) {
    const { o, front } = this, k = this.rally + 1, end = k === o.shots, t = side(p.i), flat = !b.bounces && k > 1; this.s = scramble(o.seed, k, this.salts[k] ?? 0); this.struck = { k, who: p.i, kind: s.kind, air: flat }
    p.kp = k === 1 ? 1.12 : end ? { error: 1, winner: 1.34, volley: 1.25, smash: 1.06 }[o.how] : s.kind === 'smash' ? 0.66 : k === o.shots - 1 && o.how === 'volley' ? this.R(1.0, 1.55) : (this.close ? 0.94 : 1) * this.R(0.92, 1.25); this.haste = k === o.shots - 1 && o.how === 'winner' ? -0.25 : o.haste; super.hit(p, s, b); p.kp = 1; if (end && o.how === 'error') this.spoil(p, b); else if (end && s.kind !== 'smash') { b.up = 0.5; b.keep = 0.82; this.look(b) } // (the last ball stays low: it dies in the corner)
    // who is at the net now: the ones who served; whoever played a lob; and for the last ball whoever needs it so
    if (k === 1) front[t] = true; if (b.kind === 'lob') { front[t] = true; front[1 - t] = false } const last = side(o.by), left = o.shots - k; if (left < 4 && left > 0) front[last] = o.how === 'volley' || o.how === 'smash' ? true : o.how === 'winner' ? false : front[last]; this.close = front[0] && front[1]
    if (!b.lob && left > 3 && k > 2 && this.rnd() < o.duel) front[1 - t] = front[t] = true
  }
  // the last one belongs to whoever was told, as long as they can reach it
  share(team, again) {
    const { o } = this, p = this.players[o.by], m = this.sketch[p.i]; if (this.rally === o.shots - 1 && p.team === team && this.meet(p, this.balls[0], m) && m.late < 0.05) { const q = this.mate(p); this.take(p, true, m, again, true); this.take(q, false, this.sketch[q.i], again, false) } else super.share(team, again)
  }
  // a mistake: into the net, or too long, or on the side
  spoil(p, b) {
    const dir = -p.team, r = this.rnd(), g = b.g, v = max(9, hypot(b.vx, b.vz)), serve = b.serve; const aim = (x, y, z, T) => { b.vx = (x - b.x) / T; b.vz = (z - b.z) / T; b.vy = (y - b.y) / T + 0.5 * g * T }
    if (r > 0.58 && !serve) aim(clamp(b.x + this.R(-3, 3), -4, 4), this.R(0.9, 2.2), dir * L, hypot(L * dir - b.z, 2) / (v * 1.12)); else if (r > 0.44 && !serve) aim(this.R(0, 1) < 0.5 ? -W : W, this.R(0.6, 1.6), dir * this.R(2.5, 5), hypot(5, 5 * dir - b.z) / v); else if (serve && r > 0.5) aim(b.x + b.vx * 1.1, 0, dir * this.R(7.6, 8.4), 1.1)
    if (r <= 0.44 || serve && r <= 0.5 || this.low(b) || !['out', 'far', 'fault'].includes(this.fate(b))) { const t = max(0.05, -b.z / b.vz); b.vy = (netAt(0) * this.R(0.35, 0.8) - b.y + 0.5 * g * t * t) / t } this.look(b)
  }
  // why it will be dead
  fate(b) { const t = this.trial; Object.assign(t, b); for (let i = 1; i < 900; i++) { const why = this.fly(t, this.u + i, false); if (why) return why } return '' }
  low(b) { const t = -b.z / b.vz; return t <= 0 || b.y + b.vy * t - 0.5 * b.g * t * t < netAt(b.x + b.vx * t) + 0.12 }
  // nobody goes for a ball that flies out; for the last good one somebody runs, and does not get it
  take(p, ok, m, again, mine = true) { const done = this.rally >= this.o.shots; super.take(p, ok && !(done && this.o.how === 'error'), m, again, mine); p.whiff = done && p.mine }
  mark() { return { g: this.save(), more: KEPT.map(k => copy(this[k])) } }
  back(o) { this.load(o.g); KEPT.forEach((k, i) => { this[k] = copy(o.more[i]) }) }
  // to the tick, in silence
  run(tick) { while (this.tick < tick) { this.step(NOBODY); this.events.length = 0 } return this }
}
const ROBOT = { run: 5.6, wild: 0, q: [0.35, 0.95], kind: 0 }

export class Told {
  // seed. serve: the seat; box: 1 from the right, -1 from the left. shots, how ('winner' 'smash' 'volley' 'error') and by (the seat of the
  // last hit) as the server says; duel: how much they like to stand at the net all four; pace: how quick the ball is (0 to 6)
  constructor({ seed = 1, serve = 0, box = 1, shots = 4, how = 'winner', by = 0, duel = 0.12, pace = 4, haste = 0.5 }) {
    // whoever serves has the odd shots
    let n = max(1, shots); if ((n % 2 === 1) !== (side(by) === side(serve))) n += n > 2 ? -1 : 1; if (n === 1 && how !== 'error') n = 3; if (n === 2) box = this.facing(serve, by)
    Object.assign(this, { o: { seed: seed | 0, serve, box, shots: n, how, by, duel, pace, haste }, salts: [], hits: [], end: 0, tries: 0, done: false, exact: true, kept: [] }); this.game = new Game(this.o, this.salts)
  }
  // the box from which a serve comes to `by`
  facing(serve, by) { const p = by < 2 ? [1, -1][by] : [-1, 1][by - 2], team = serve < 2 ? 1 : -1; return -p * team }
  play() { return new Game(this.o, this.salts) }
  // Does the ball after hit k lead to what was told? 0: yes; more: how far it is from it
  wrong(k) {
    const { o, game: g } = this, left = o.shots - k; if (left <= 0) return 0; const t = side(g.struck.who), pair = g.pairs[1 - t], p = pair.find(p => p.mine); if (!p) return 9; const m = p.plan, air = this.air(m), { kind } = m; let bad = m.late > 0.02 ? 1 + m.late * 9 : 0
    if (left === 1) { if (p.i !== o.by) bad += 4; if (o.how === 'smash' ? kind !== 'smash' : o.how === 'volley' ? !air || kind === 'smash' : o.how === 'winner' ? air || kind === 'smash' : false) bad += 2 }
    if (left === 2) { if (o.how === 'smash' && (air || kind === 'smash')) bad += 1; if (kind === 'smash') bad += 0.5 } if (left > 2 && kind === 'smash') bad += 0.2; return bad
  }
  // before its first bounce?
  air(m) { const q = this.game.paths[m.ball], i = (m.t - q.from >> 2) - 1; return !q.k[clamp(i, 0, q.n - 1)] }
  // A few steps further. true: it is found
  seek(steps = 60) {
    const g = this.game; if (this.done) return true
    for (let i = 0; i < steps; i++) {
      const s = g.players.find(p => p.stroke && !p.stroke.done)?.stroke; if (s && s.at - g.u <= 4 && this.before?.k !== g.rally + 1) this.before = { k: g.rally + 1, at: g.mark(), best: 1e9, salt: 0, n: 0 }
      const was = g.rally; g.step(NOBODY); g.events.length = 0
      if (g.rally > was) { this.duels = g.close ? (this.duels ?? 0) + 1 : this.duels ?? 0; this.hits.length = g.rally - 1; this.hits.push(g.tick); this.fresh = g.rally }
      // two ticks later everybody knows who runs: is it right so?
      if (this.fresh && g.tick >= this.hits.at(-1) + 6 && g.state === 'play') { const k = this.fresh, b = this.before, w = this.wrong(k); this.fresh = 0; if (w < b.best) { b.best = w; b.salt = this.salts[k] ?? 0 } if (w > 0 && !b.last) { this.tries++; b.n++; if (b.n < (this.o.shots - k < 3 ? 14 : 6)) this.salts[k] = (this.salts[k] ?? 0) + 1; else { this.salts[k] = b.salt; b.last = true } g.back(b.at); continue } }
      if (g.state === 'point' || g.tick > MOST) { this.end = g.tick; this.why = g.why; this.won = g.won; this.struck = g.struck; this.exact = g.rally === this.o.shots && g.struck.who === this.o.by && g.won === (this.o.how === 'error' ? 1 - side(this.o.by) : side(this.o.by)); this.close = this.duels > 1; return this.done = true }
    }
    return false
  }
}
