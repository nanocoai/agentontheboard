// SPDX-License-Identifier: Apache-2.0
// The club's match, from its great moments to the whole story. The server decides the match and sends who passes to whom, who shoots, who
// scores, each with its second and its place. This works out what lies between two of them: which foot sends the ball and when, how it
// flies, where it is taken on the run, who slides, who jumps, how the keeper falls. Once, and with luck that comes from the match's own
// seed: so everybody sees the same match, and any second of it can be shown at any time. Then runs.js moves the ten, plan.js answers.
// Numbers only. The pitch lies flat here: a place is [s, w], s metres along the grass (0: the left goal, LONG: the right one), w across
// (more: nearer to the stand of the home team); h is the height over the grass, t the seconds since the kick-off.
import { R } from '../play/soccer.js'
const { PI, abs, hypot, imul, max, min, sign } = Math
export const LONG = PI * R, SIDE = 9.6, BALL = 0.17, FOOT = 0.46, WIND = 14 / 60 // FOOT: so far before the body a foot meets the ball. WIND: so long before that the leg goes back
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), lerp = (a, b, k) => a + (b - a) * k, ease = x => { const t = clamp(x); return t * t * (3 - 2 * t) }
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], mul = (a, k) => [a[0] * k, a[1] * k], len = a => hypot(a[0], a[1]), mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], left = a => [-a[1], a[0]], unit = (a, or = [1, 0]) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l] : or }
// numbers that look like luck and are the same for everybody
export const dice = seed => { let n = seed >>> 0; return () => { n = n + 0x6d2b79f5 >>> 0; let t = imul(n ^ n >>> 15, 1 | n); t = t + imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// before the kick-off the teams come in, so long; after the end they are glad, so long. BACK: so long after a goal, and TURN: so long after the
// whistle of half time, everybody stands somewhere else. Nobody sees them go: at that time the picture shows something better
export const ENTER = 14.5, AFTER = 26, BACK = 3.45, TURN = 1.5
const WISH = 5, HANDS = 1.5 // WISH: so fast somebody runs to a ball, on the average, at the most
const inside = ([s, w], edge = 1.3) => [clamp(s, edge, LONG - edge), clamp(w, -SIDE, SIDE)]

export class Story {
  constructor(match) {
    this.match = match; this.L = match.timeline ?? []; this.luck = dice((match.seed ?? 1) ^ 0x51a7); const { L } = this, first = l => [...l].sort((a, b) => (b.role === 'gk') - (a.role === 'gk'))
    this.men = [match.home, match.away].flatMap((t, T) => first(t.players).map((p, k) => ({ id: p.id, T, k, keeper: !k, spot: p.spot ?? [0.3, 0.5], speed: p.stats?.speed ?? 50 }))); this.index = new Map(this.men.map((m, i) => [m.id, i])); this.n = [0, 1].map(T => this.men.filter(m => m.T === T).length)
    // pins: at that second somebody is exactly there. acts: what he does. hops: his jumps. legs: the ball's way, one piece after the other. strays: other balls
    this.pins = this.men.map(() => []); this.acts = this.men.map(() => []); this.hops = this.men.map(() => []); this.legs = []; this.strays = []; this.events = []; this.phases = []; this.cuts = []; this.owns = []; this.shots = []
    this.half = L.find(o => o.kind === 'half_time')?.t ?? 1e9; this.end = L.at(-1)?.t ?? 0; this.from = -ENTER; this.to = this.end + AFTER; this.where = L.map(o => o.at ? this.on(o.at) : null); this.c = null
    this.enter(); L.forEach((m, i) => TELL[m.kind]?.call(this, m, i)); this.tidy()
  }
  // ---- the pitch
  on([x, y]) { return [x * LONG, (y - 0.5) * 2 * SIDE] }
  // which way a team plays at that time: 1 to the right, -1 to the left; and where its own goal is
  way(T, t) { return (T === 0) === (t < this.half + TURN) ? 1 : -1 }
  own(T, t) { return this.way(T, t) > 0 ? 0 : LONG }
  who(id) { return this.index.get(id) ?? 0 }
  T(i) { return this.men[i].T }
  keeper(T) { return T ? this.n[0] : 0 }
  mates(i, all = false) { return this.men.map((q, k) => k).filter(k => k !== i && this.T(k) === this.T(i) && (all || !this.men[k].keeper)) }
  // where a shot crosses the line of the goal. Our goals are wider than the mouth in the plan; a ball that misses goes over, past, or against the post
  aimAt(m, i) {
    if (this.shots[i]) return this.shots[i]; const s = m.end[0] < 0.5 ? 0 : LONG, q = m.end[1] - 0.5, k = abs(q), a = sign(q) || 1, r = this.luck(), r2 = this.luck(); let w, h, how = 'in'
    if (m.result !== 'wide') { w = q / 0.06 * 2.85; h = lerp(0.35, 1.95 - 0.5 * (abs(w) / 2.85) ** 3, r) } else if (k < 0.1 && r < 0.55) { how = 'post'; w = a * 3.52; h = 0.5 + r2 * 0.9 } else if (r < 0.62) { how = 'over'; w = a * (0.4 + r2 * 2.2); h = 3.3 + (k - 0.06) * 9 } else { how = 'by'; w = a * (4.3 + (k - 0.075) * 24); h = 0.4 + r2 * 1.7 }
    return this.shots[i] = { at: [s, w], h, how }
  }
  // ---- what is written down
  pin(i, t, p, v = [0, 0], more = {}) { this.pins[i].push({ t, p, v, ...more }) }
  act(i, t, kind, long, more = {}) { this.acts[i].push({ t, to: t + long, kind, ...more }) }
  hop(i, t, long, top) { this.hops[i].push({ t, to: t + long, top }) }
  say(t, type, who = -1, more = {}) { this.events.push({ t, type, who, ...more }) }
  leg(t, to, how, more = {}) { const l = this.legs.at(-1); if (l && l.to > t) l.to = t; this.legs.push({ t, to, how, ...more }) }
  fly(t, to, a, ha, b, hb, how, more = {}) { this.leg(t, to, how, { a, ha, b, hb, ...more }) }
  phase(kind, t, more = {}) { const l = this.phases.at(-1); if (l) l.to = t; this.phases.push({ kind, t, to: 1e9, ...more }) }
  owner(t, who) { this.owns.push({ t, who, T: who < 0 ? -1 : this.T(who) }) }
  swing(i, t, aim, kind, power, K, more = {}) { this.act(i, t - WIND, 'swing', WIND + 0.3, { aim, way: kind, ...more }); this.say(t, 'kick', i, { kind, power, at: K, h: more.h ?? BALL }) }

  // ---- a ball from foot to foot
  // which way it leaves, and when, at the moment j, for whoever has it then at the place A
  aim(j, A, i) { const m = this.L[j]; if (m?.by && this.who(m.by) === i) { if (m.kind === 'shot') return unit(sub(this.aimAt(m, j).at, A)); if (m.end) return unit(sub(this.on(m.end), A)) } return [this.way(this.T(i), m?.t ?? 0), 0] }
  when(j, A) {
    const m = this.L[j], n = this.L[j + 1]; if (m.kind === 'shot') { const far = len(sub(this.aimAt(m, j).at, A)); return m.t + 0.9 - min(0.84, far / clamp(15 + 0.7 * far, 18, 28)) }
    if (m.kind === 'pass' && !m.to && n) { const far = len(sub(this.on(m.end), A)); return m.t + clamp(n.t - m.t - far / clamp(7 + 0.45 * far, 8, 14), 0, 0.5) } return m.t
  }
  // how long a ball is on its way: on the grass it gets slower, in the air it takes its time
  long(far, how) { return how === 'lob' ? 0.6 + 0.042 * far : how === 'throw' ? 0.25 + far / 15 : far / (0.8 * clamp(8 + 0.5 * far, 9, 19)) }
  // nobody gets there in time: the place comes nearer to him
  nearer(i, A, B, t) { const l = this.pins[i].at(-1); if (!l) return A; const d = sub(B, l.p), need = len(d) / max(0.15, t - l.t); return need > WISH ? add(A, d, WISH / need - 1) : A }
  // The pass i leaves K at tk. `to` takes it on the run, a little before the place where he has to do the next thing with it
  take(i, to, K, tk, how) {
    const { L } = this, j = i + 1, m = L[j], ahead = [this.way(this.T(to), L[i].t) * 0.85, (this.luck() - 0.5) * 0.8]; let A = this.where[j] ?? this.on(L[i].end), tr = tk + 1, B, f, u, ball
    for (let k = 0; k < 5; k++) {
      const out = this.aim(j, A, to), te = m.by && this.who(m.by) === to ? this.when(j, A) : m.t; u = unit(add(ahead, out, 0.55)); B = add(add(A, out, -FOOT), u, -clamp(2.6 * max(0, te - tr) - 0.3, 0, 3.6)); B[1] = clamp(B[1], -SIDE - 0.3, SIDE + 0.3)
      f = unit(add(mul(u, 0.9), unit(sub(B, K)), -0.72)); ball = add(B, f, FOOT); tr = max(tk + 0.12, min(tk + this.long(len(sub(ball, K)), how), te - 0.14)); if (k < 4) A = inside(this.nearer(to, A, B, tr))
    }
    this.where[j] = A; this.pin(to, tr, B, mul(u, 2.7), { look: f }); this.say(tr, 'touch', to, { v: how === 'lob' ? 9 : 6 }); this.act(to, tr - 0.16, 'foot', 0.34, { side: this.luck() < 0.5 ? 0 : 1 }); this.owner(tr, to); return this.c = { who: to, t: tr, b: B, u, ball, h: how === 'lob' ? 0.42 : BALL }
  }
  // Whoever has the ball brings it to the moment j: to its place, at the second when it leaves the foot. Answers { K, t, out }
  bring(j) {
    const { c } = this, m = this.L[j], A = this.where[j], i = c.who, t = m.by && this.who(m.by) === i ? this.when(j, A) : m.t, out = this.aim(j, A, i), B = add(A, out, -FOOT); if (c.hold) return this.release(j, t, A, out); if (t - c.t > 0.05) { this.leg(c.t, t, 'foot', { who: i, a: c.ball, ha: c.h, from: c.b, b: A, end: B }); this.pin(i, t, B, mul(unit(add(out, c.u, 0.6)), m.kind === 'shot' ? 3.6 : 2.5), { tied: true, look: out }) } return { K: A, t, out }
  }
  // out of the hands: a throw to somebody near, a high kick to somebody far
  release(j, t, A, out) {
    const { c } = this, i = c.who, kind = len(sub(this.on(this.L[j].end), A)) > 13 ? 'punt' : 'throw', high = kind === 'punt' ? 0.62 : HANDS, B = add(A, out, -0.5), K = add(B, out, 0.4); this.leg(c.t, t - 0.16, 'hands', { who: i, a: c.ball, ha: c.h }); this.leg(t - 0.16, t, 'raise', { who: i, b: K, hb: high }); this.pin(i, t, B, mul(out, 1.4), { look: out }); const hold = this.acts[i].findLast(a => a.kind === 'hold'); if (hold) hold.to = t - WIND
    this.swing(i, t, kind === 'punt' ? 0.6 : -1, kind, kind === 'punt' ? 0.7 : 0.2, K, { early: 9, h: high }); return { K, t, out, throws: kind, h: high }
  }
  // Somebody won the ball. It does not lie where it was won: he takes it a few steps along, and the next thing happens there
  along(i) { const { L, c } = this, n = L[i + 1]; if (!n?.at || this.who(n.by) !== c.who && this.who(n.from) !== c.who) return; this.where[i + 1] = inside(add(c.ball, c.u, clamp(1.9 * (n.t - c.t) - 0.5, 0, 2.6)), 1.5) }
  // whoever has the ball by the plan has it, also when the plan jumps
  give(i, j) { if (this.c?.who === i) return; const m = this.L[j], A = this.where[j], u = [this.way(this.T(i), m.t), 0], t = m.t - 0.5; this.pin(i, t, add(A, u, -1.6), mul(u, 2.5), { look: u }); this.owner(t, i); this.c = { who: i, t, b: add(A, u, -1.6), u, ball: add(A, u, FOOT - 1.6), h: BALL } }
  // the plan needs him again in a moment: he has no time to roll about
  soon(i, who, long) { const { L } = this, { id } = this.men[who]; return L.some((m, j) => j > i && m.t < L[i].t + long && (m.by === id || m.to === id)) }
  moan(i, t, long = 1.5) { this.act(i, t, 'clip', long, { clip: 'complain', mien: 'oops' }) }

  // ---- the moments
  kickoff(m, i) {
    const by = this.who(m.by), to = this.who(m.to), C = [LONG / 2, 0], t = m.t + 0.05, out = unit(sub(this.on(m.end), C)); this.phase('play', m.t)
    // the great barrel in the middle of the wheel throws the ball down onto the spot
    this.owner(m.t - 2, by); this.say(m.t - 1.75, 'cannon'); this.leg(m.t - 1.75, m.t - 0.35, 'drop', { b: C }); this.leg(m.t - 0.35, t, 'lie', { a: C, ha: BALL }); this.say(m.t - 0.83, 'bounce', -1, { at: C, h: BALL, v: 12 }); this.say(m.t - 0.35, 'bounce', -1, { at: C, h: BALL, v: 3 })
    this.pin(by, m.t - 0.9, add(C, out, -0.62), [0, 0], { look: out }); this.pin(by, t, add(C, out, -FOOT), mul(out, 0.9), { tied: true, look: out }); this.say(m.t, 'whistle', -1, { n: 1 }); this.swing(by, t, -1, 'pass', 0.2, C)
    const k = this.take(i, to, C, t, 'roll'); this.fly(t, k.t, C, BALL, k.ball, k.h, 'roll')
  }
  pass(m, i) {
    const by = this.who(m.by); this.give(by, i); const { K, t, throws, h = BALL } = this.bring(i), far = len(sub(this.on(m.end), K)); if (m.to === undefined) return this.lost(m, i, K, t, far, throws, h)
    const to = this.who(m.to); if (!throws && this.cross(m, i, K, t, to, by)) return
    const how = throws === 'throw' ? 'throw' : throws || this.men[by].keeper && far > 9 || far > 19 || far > 12 && this.luck() < 0.4 ? 'lob' : 'roll'; if (!throws) this.swing(by, t, how === 'lob' ? 0.4 : -1, 'pass', how === 'lob' ? 0.45 : 0.2, K)
    const k = this.take(i, to, K, t, how); this.fly(t, k.t, K, h, k.ball, k.h, how === 'roll' ? 'roll' : 'lob')
  }
  // From the wing, high into the middle, and there somebody is in the air already
  cross(m, i, K, t, to, by) {
    const s = this.L[i + 1]; if (s?.kind !== 'shot' || this.who(s.by) !== to || abs(K[1]) < 4.2 || this.luck() > 0.72) return false; let A = this.where[i + 1]; const g = this.aimAt(s, i + 1).at; if (len(sub(g, A)) > 14 || len(sub(A, K)) < 5) return false
    A = this.where[i + 1] = inside(this.nearer(to, A, A, this.when(i + 1, A))); const te = this.when(i + 1, A), wait = clamp(te - t - 1.35, 0, 0.8), l = this.pins[to].at(-1)
    // whoever crosses goes a few steps further first
    if (wait > 0.15) { const u = unit([this.way(this.T(by), t), sign(K[1]) * 0.2]), K2 = inside(add(K, u, wait * 3.4)), o = unit(sub(A, K2)), B = add(K2, o, -FOOT); this.leg(t, t + wait, 'foot', { who: by, a: K, ha: BALL, from: add(K, unit(sub(A, K)), -FOOT), b: K2, end: B }); t += wait; this.pin(by, t, B, add(mul(o, 2), u, 2), { tied: true, look: o }); K = K2 }
    const head = this.luck() < 0.62, h = head ? 2.25 : 1.05, out = unit(sub(g, A)), v = unit(sub(A, l?.p ?? K)), up = head ? 0.36 : 0.2; this.swing(by, t, 0.4, 'pass', 0.5, K); this.fly(t, te, K, BALL, A, h, 'lob'); this.pin(to, te, add(A, out, head ? -0.2 : -0.5), add(mul(v, 2.6), out, 1.6), { look: out }); this.hop(to, te - up, head ? 0.76 : 0.5, head ? 0.95 : 0.34); this.say(te - up, 'jump', to); this.owner(te, to)
    this.c = { who: to, t: te, b: A, u: out, ball: A, h, air: head ? 'header' : 'volley' }; return true
  }
  // a pass that does not arrive: somebody reads it and steps in
  lost(m, i, K, t, far, throws, h) {
    const j = i + 1, n = this.L[j], by = this.who(m.by), i2 = this.who(n.by), fwd = this.way(this.T(i2), n.t), E = this.where[j] = inside(this.nearer(i2, this.where[j], this.where[j], n.t)), go = unit(sub(E, K)), u = unit([fwd, clamp(-E[1] / 9, -0.4, 0.4) + (this.luck() - 0.5) * 0.6]), f = unit(add(mul(u, 0.8), go, -0.8)), B = add(E, f, -FOOT), lob = throws || far > 15, hb = lob ? 0.42 : BALL
    if (!throws) this.swing(by, t, lob ? 0.4 : -1, 'pass', 0.2, K); this.fly(t, n.t, K, h, E, hb, lob ? 'lob' : 'roll'); this.pin(i2, n.t, B, mul(u, 3), { look: f }); this.act(i2, n.t - 0.14, 'foot', 0.3, { side: 1 }); this.owner(n.t, i2)
    // a friend had run for it
    const goal = inside(add(E, go, 2.6)), d = k => { const l = this.pins[k].at(-1); return l ? len(sub(l.p, goal)) + (n.t - l.t < 1.6 ? 20 : 0) : len(sub(this.spots(k, m.t), goal)) }, mate = this.mates(by).sort((a, b) => d(a) - d(b))[0]; if (mate !== undefined) this.pin(mate, n.t + 0.35, goal, mul(go, -1), { soft: true, look: mul(go, -1) })
    this.c = { who: i2, t: n.t, b: B, u, ball: E, h: hb }; this.along(j)
  }
  // round somebody, over his leg, or once about oneself
  dribble(m, i) {
    const by = this.who(m.by); this.give(by, i); const { K } = this.bring(i), E = this.where[i + 1] ?? this.on(m.end), long = (this.L[i + 1]?.t ?? m.t + 2) - m.t, t = m.t + long / 2, d = sub(E, K), u = unit(d), fast = min(6.4, 1.9 * len(d) / long), r = this.luck(), how = r < 0.34 && !(m.past && this.soon(i, this.who(m.past), 2.6)) ? 'over' : r < 0.6 ? 'spin' : 'cut', side = (K[1] > 0 ? -1 : 1) * u[0] * (this.luck() < 0.65 ? 1 : -1) || 1, l = mul(left(u), sign(side)), over = how === 'over'
    const P = add(mix(K, E, 0.5), l, over ? 0.15 : 0.62), B = add(P, u, -FOOT), foe = m.past === undefined ? -1 : this.who(m.past), at = add(mix(K, E, 0.54), l, over ? -0.1 : -0.62), last = this.pins[foe]?.at(-1), can = foe >= 0 && (!last || len(sub(at, last.p)) / max(0.1, t - last.t) < WISH + 0.6)
    this.leg(m.t, t, 'foot', { who: by, a: K, ha: BALL, from: add(K, this.aim(i, K, by), -FOOT), b: P, end: B }); this.pin(by, t, B, mul(u, fast), { tied: true, look: u }); this.c = { who: by, t, b: B, u, ball: P, h: BALL }; this.say(t, 'skill', by, { how, past: can ? foe : -1 }); if (how === 'spin') this.act(by, t - 0.24, 'spin', 0.5, { side: sign(side) }); if (!can) return
    this.pin(foe, t - 0.05, at, over ? mul(l, 3.4) : mul(u, -1.2), { look: over ? l : mul(u, -1) }); if (!over) return this.act(foe, t + 0.02, 'thud', 22 / 60)
    this.act(foe, t - 0.26, 'slide', 34 / 60, { look: l }); this.say(t - 0.26, 'slide', foe); this.pin(foe, t + 0.42, add(at, l, 1.3), [0, 0], { tied: true, look: l }); this.hop(by, t - 0.27, 0.56, 0.62); this.say(t - 0.27, 'jump', by); this.leg(t - 0.24, t + 0.26, 'flick', { who: by, u, top: 0.66 }); this.c.t = t + 0.26
  }
  tackle(m, i) {
    const w = this.who(m.by); if (!this.c) this.give(this.who(m.from), i); if (this.c.who === w) return this.say(m.t, 'steal', w) // read and cut out: that is told already
    const { luck } = this, { who, u: run } = this.c, { K } = this.bring(i), { t } = m, u = unit(add([this.way(this.T(who), t), 0], run, 0.6)), last = this.pins[w].at(-1), fwd = this.way(this.T(w), t), s = luck() < 0.5 ? 1 : -1, f = unit(add(add(mul(u, -0.6), last ? unit(sub(K, last.p)) : mul(u, -1), 0.8), left(u), s * 0.45)), slide = luck() < 0.5 && !this.men[w].keeper && (!last || t - last.t > 1.2), { p } = this.pins[who].at(-1)
    this.owner(t, w); this.say(t, 'tackle', w, { from: who, at: K, h: BALL }); if (luck() < (slide ? 0.75 : 0.22) && !this.soon(i, who, 2.4)) { this.act(who, t + 0.03, 'tumble', 66 / 60); this.say(t + 0.03, 'tumble', who, { v: 6 }); this.pin(who, t + 0.6, add(p, u, 1.5), mul(u, 0.5), { tied: true, look: u }); this.pin(who, t + 1.15, add(p, u, 1.62), [0, 0], { tied: true, look: u }) } else this.act(who, t + 0.04, 'thud', 22 / 60)
    if (slide) { // along the grass; the ball springs away; up again and after it
      const Q = inside(add(add(K, f, 1.7), [fwd * 0.7, 0])), go = unit(add([fwd, -Q[1] * 0.04], f, 0.4)), B = add(Q, go, -FOOT); this.act(w, t - 0.24, 'slide', 34 / 60, { look: f }); this.say(t - 0.24, 'slide', w); this.pin(w, t, add(K, f, -0.55), mul(f, 4.6), { look: f }); this.pin(w, t + 0.36, add(K, f, 0.55), mul(f, 1.6), { tied: true, look: f }); this.pin(w, t + 0.72, B, mul(go, 2.6), { tied: true, look: go }); this.fly(t, t + 0.72, K, BALL, Q, BALL, 'roll'); this.say(t + 0.72, 'touch', w, { v: 4 }); this.c = { who: w, t: t + 0.72, b: B, u: go, ball: Q, h: BALL }
    } else { const go = unit([fwd, clamp(-K[1] / 8, -0.6, 0.6) + s * 0.3]), B = add(K, f, -FOOT); this.pin(w, t, B, add(mul(f, 1.6), go), { look: f }); this.act(w, t - 0.14, 'foot', 0.3, { side: 1 }); this.c = { who: w, t, b: B, u: go, ball: K, h: BALL } } this.along(i)
  }
  shot(m, i) {
    const by = this.who(m.by); this.give(by, i); const { air, h = BALL } = this.c, { K, t, out } = this.bring(i), g = this.aimAt(m, i), line = m.t + 0.9, k = this.keeper(1 - this.T(by)), far = len(sub(g.at, K)), dir = sign(g.at[0] - K[0]) || 1, r = this.luck(), at = this.pins[by].at(-1).p
    this.swing(by, t, 0.9, air ?? 'shot', air ? 0.75 : clamp(0.45 + far / 26, 0.5, 1), K, { h: air ? h : BALL }); this.pin(by, t + 0.45, add(at, out, 1.5), mul(out, 1.2), { tied: true, look: out }); this.fly(t, line, K, air ? h : BALL, g.at, g.h, 'shot', { bend: (this.luck() - 0.5) * min(1.8, far * 0.09), arc: clamp(far * 0.035, 0.1, 0.8) }); this.owner(line, -1)
    // the keeper stands where the ball comes from, sees it leave, takes the steps that he has time for, and flies: two metres, not more
    const s0 = g.at[0] - dir * 0.75, w0 = clamp(K[1] * 0.22 + (r - 0.5) * 0.5, -1.7, 1.7), d = sign(g.at[1] - w0) || 1, near = abs(g.at[1] - w0) < 0.75, front = { tied: true, look: [-dir, 0] }, last = this.pins[k].at(-1), t0 = max(t - 0.05, (last?.t ?? -9) + 0.2), goes = max(0.05, line - 0.3 - t0) * 3.2, set = w => this.pin(k, t0, [s0 - dir * 0.35, w], [0, 0], { look: [-dir, 0] })
    const falls = (tc, e, body, high) => { const a = clamp(w0, body[1] - 1.9, body[1] + 1.9), aside = front; set(clamp(w0, a - goes, a + goes)); this.act(k, tc - 0.26, 'dive', 46 / 60, { look: [0, e] }); this.say(tc - 0.26, 'dive', k); this.hop(k, tc - 0.26, 0.56, high); this.pin(k, tc - 0.26, [s0 - dir * 0.35, a], [0, e * 3], aside); this.pin(k, tc, body, [0, e * 4], aside); this.pin(k, tc + 0.38, add(body, [0, e * 0.8]), [0, e * 0.4], aside) }
    if (m.result === 'save') {
      const tc = line - 0.04, P = [g.at[0] - dir * 0.62, g.at[1]], body = near ? [P[0] + dir * 0.36, P[1]] : [P[0], P[1] - d * 0.78]; Object.assign(this.legs.at(-1), { to: tc, b: P }); if (near) { set(clamp(w0, body[1] - goes, body[1] + goes)); this.pin(k, tc, body, [dir * 0.8, 0], front); this.act(k, tc - 0.12, 'catch', 0.5) } else falls(tc, d, body, clamp(g.h - 0.72, 0.05, 1.15))
      this.c = { who: k, t: tc, b: body, u: [-dir, 0], ball: P, h: g.h, hold: true, dive: near ? 0 : d }; return
    }
    if (g.how === 'over' || g.how === 'by') { set(w0); this.pin(k, line, [s0, clamp(g.at[1] * 0.5, w0 - 1.6, w0 + 1.6)], [0, d], front) }
    else { const wrong = r < 0.2 && far < 14, e = wrong ? -d : d; falls(line, e, [s0, wrong ? w0 + e * 1.1 : near ? w0 + e * 0.9 : clamp(g.at[1] - e * 1.35, -2.9, 2.9)], clamp(g.h - 0.6, 0.1, 0.9)) } // beaten: on the wrong foot, or too short by the length of a hand
    this.c = null; if (m.result === 'wide') this.wide(m, i, g, line, dir, by, k)
  }
  wide(m, i, g, line, dir, by, k) {
    const n = this.L[i + 1]; this.moan(by, line + 0.12); this.say(line, g.how === 'post' ? 'post' : 'wide', by, { at: g.at, h: g.h })
    // off the post, high up, and down into the arms of the keeper
    if (g.how === 'post') { const t = line + 1.18, b = [g.at[0] - dir * 1.7, this.pins[k].at(-1).p[1] * 0.7], P = add(b, [-dir * 0.4, 0]); this.fly(line, t, g.at, g.h, P, 1.15, 'lob', { top: 2.9 }); this.pin(k, t, b, [0, 0], { look: [-dir, 0] }); this.act(k, t - 0.12, 'catch', 0.4); this.act(k, t + 0.2, 'hold', 3); this.owner(t, k); this.say(t, 'catch', k); this.c = { who: k, t, b, u: [-dir, 0], ball: P, h: 1.15, hold: true }; if (n) this.where[i + 1] = add(P, [-dir * 0.5, 0]); return }
    // past the goal: the ball is gone to the other half of the wheel, and from the side somebody rolls in a new one
    const out = [g.at[0] + dir * 8.7, g.at[1] * 1.12]; this.strays.push({ t: line, to: line + 0.62, how: 'lob', a: g.at, ha: g.h, b: out, hb: BALL, top: max(0.3, g.h * 0.12) }, { t: line + 0.62, to: line + 4.2, how: 'roll', a: out, ha: BALL, b: [g.at[0] + dir * 24, clamp(g.at[1] * 1.6, -9.4, 9.4)], hb: BALL }); this.leg(line, this.to, 'gone'); if (n?.kind !== 'pass') return
    const A = this.where[i + 1], f = this.aim(i + 1, A, k), t = n.t - 0.4, te = this.when(i + 1, A); this.fly(line + 0.1, t, [A[0] + dir * 0.4, (sign(g.at[1]) || 1) * (SIDE + 1.1)], BALL, A, BALL, 'roll'); this.leg(t, te, 'lie', { a: A, ha: BALL }); this.pin(k, t, add(A, f, -0.7), [0, 0], { look: f }); this.pin(k, te, add(A, f, -FOOT), mul(f, 1.4), { tied: true, look: f }); this.owner(t, k); this.c = { who: k, t: te, b: add(A, f, -FOOT), u: f, ball: A, h: BALL }
  }
  save(m, i) {
    const k = this.who(m.by), { c } = this; if (c?.who !== k) return this.give(k, i); const { t, dive } = c, up = t + (dive ? 0.98 : 0.3), s = this.L[i - 1]; this.say(t, 'save', k, { at: c.ball, h: c.h }); this.owner(t, k); this.leg(t, up, 'hands', { who: k, a: c.ball, ha: c.h, dive }); if (dive) this.pin(k, up, add(c.b, [0, dive * 0.95]), [0, 0], { tied: true, look: c.u })
    this.act(k, dive ? t + 0.5 : up - 0.1, 'hold', 3); if (s?.by) this.moan(this.who(s.by), m.t + 0.25, 1.4); Object.assign(c, { t: up, b: this.pins[k].at(-1).p, ball: null, dive: 0 }) // whoever shot cannot believe it
  }

  // ---- six seconds for a goal: into the net, a run with open arms to the own people, the friends come; then it is shown once more, and everybody is back
  scored(m, i) {
    const { men, L } = this, by = this.who(m.by), T = this.T(by), { t } = m, n = L[i + 1], shot = L[i - 1], g = shot?.kind === 'shot' ? this.aimAt(shot, i - 1) : { at: this.where[i], h: 1 }, dir = this.way(T, t), S = T ? -1 : 1, lies = [g.at[0] + dir * 0.2, g.at[1]], gone = (n?.t ?? this.to) - 1.75, stay = t + BACK, p = this.pins[by].at(-1).p
    this.say(t, 'goal', by, { T, at: g.at, h: g.h, dir, score: m.score, kind: this.events.findLast(e => e.type === 'kick')?.kind ?? 'shot', far: len(sub(g.at, p)) }); this.leg(t, t + 1.5, 'net', { a: g.at, ha: g.h, dir }); this.leg(t + 1.5, gone, 'lie', { a: lies, ha: BALL }); this.strays.push({ t: gone, to: (n?.t ?? this.to) + 2.5, how: 'lie', a: lies, ha: BALL }); this.c = null; this.phase('goal', t, { T, by })
    const spot = inside([p[0] + dir * 3.2, clamp(S * 8.4, p[1] - 9, p[1] + 9)], 3), way = sub(spot, p), u = unit(way), ts = t + 0.35 + clamp(len(way) / 5.4, 0.7, 1.75), calm = unit([dir, -S * 0.7]), joy = { mien: 'joy' }; this.pin(by, ts, spot, mul(u, 1.2), { look: u }); this.pin(by, ts + 0.3, add(spot, u, 0.25), [0, 0], { tied: true, look: calm }); this.act(by, t + 0.1, 'clip', ts - t - 0.1, { clip: 'airplane', arms: true, ...joy }); this.act(by, ts, 'move', stay + 6 - ts, { look: calm, ...joy })
    // the nearest two come running, the others throw up their arms; the ones it was scored against look at the grass
    const d = k => len(sub(this.guess(k, t), spot)); this.mates(by).sort((a, b) => d(a) - d(b)).forEach((k, j) => { const o = inside(add(spot, [dir * (j ? -1.5 : -0.75), S * (j ? 0.7 : -1.45)]), 0.6), go = max(ts + 0.1 * j, t + 0.4 + d(k) / 5.6); this.act(k, t + 0.15 + 0.12 * j, 'clip', j < 2 ? 0.8 : 2.4, { clip: 'cheer', arms: true, ...joy }); if (j < 2 && go < stay - 0.4) { this.pin(k, go, o, [0, 0], { look: unit(sub(spot, o)) }); this.act(k, go - 0.1, 'clip', stay + 6 - go, { clip: j ? 'highfive' : 'cheer', look: unit(sub(spot, o)), ...joy }) } })
    if (!men[by].keeper) this.act(this.keeper(T), t + 0.35, 'clip', 2.6, { clip: 'cheer', ...joy }); men.forEach((q, k) => { if (q.T !== T) this.moan(k, t + (q.keeper ? 0.75 : 0.25 + 0.3 * this.luck()), 2.6) })
    if (n) { this.phase('restart', stay); this.cuts.push({ t: stay }) }
  }
  // roughly where somebody is who has nothing to do with the ball
  guess(k, t) { const l = this.pins[k].at(-1), q = this.men[k], own = this.shape(k, t, [LONG / 2 + this.way(q.T, t) * 9, 0], 1); return l && t - l.t < 3 ? mix(l.p, own, clamp((t - l.t) / 3)) : own }
  // the place in the team: everything goes with the ball, a little forwards when one has it
  shape(i, t, ball, has) {
    const { spot: [x, y], keeper, T } = this.men[i], d = this.way(T, t), at = d > 0 ? ball[0] / LONG : 1 - ball[0] / LONG; if (keeper) return [this.own(T, t) + d * (1.1 + 2.6 * ease((at - 0.35) / 0.5)), clamp(ball[1] * 0.2, -1.7, 1.7)]
    const u = clamp(0.07 + (x - 0.04) * 1.75 + (at - 0.5) * 0.46 + has * 0.05, 0.07, 0.93); return [d > 0 ? u * LONG : (1 - u) * LONG, clamp(d * (y - 0.5) * 2 * SIDE * (has > 0 ? 1.18 : 0.86) + ball[1] * 0.24, -SIDE, SIDE)]
  }
  // where everybody stands when the ball is about to be kicked off
  spots(i, t) { const { spot: [x, y], keeper, T } = this.men[i], d = this.way(T, t), u = keeper ? 0.03 : clamp(x, 0.06, 0.44); return [d > 0 ? u * LONG : (1 - u) * LONG, clamp(d * (y - 0.5) * 2 * SIDE, -SIDE, SIDE)] }

  // ---- in, half time, out
  // First the guests, then the home team: over the bridge of glass between the stands, over the boards with a leap, into one line in the
  // middle for everybody to see, and to the places
  line(T, k) { return [LONG / 2 + (T ? 1 : -1) * (0.95 + k * min(1.3, 7 / this.n[T])), 0.4] }
  enter() {
    this.phase('enter', this.from); this.leg(this.from, -1.75, 'gone'); const T0 = this.from
    this.men.forEach((q, i) => { const S = q.T ? -1 : 1, many = this.n[q.T], step = min(0.36, 1.6 / max(1, many - 1)), t = T0 + (q.T ? 0.9 : 3.9) + q.k * step, x = LONG / 2 + ((q.k % 3) - 1) * 0.95, line = this.line(q.T, q.k), to = t + 1.1 + max(1.5, len(sub(line, [x, S * 8.2])) / 5), look = { look: [0, -S] }
      this.pin(i, T0, [x, S * 18.6], [0, 0], look); this.pin(i, t - 0.95, [x, S * 18.5], [0, -S * 3], look); this.pin(i, t, [x, S * 14.2], [0, -S * 5.4], { tied: true, ...look }); this.pin(i, t + 1.1, [x, S * 8.2], [0, -S * 5.2], { tied: true, ...look }); this.hop(i, t, 1.1, 2.05); this.say(t, 'jump', i); this.say(t + 1.1, 'land', i, { v: 9 }); if (q.k % 2) this.act(i, t + 0.08, 'flip', 0.95); else this.act(i, t + 0.05, 'clip', 1, { clip: 'airplane', loose: true, mien: 'joy' }); this.say(t + 1.1, 'name', i)
      this.pin(i, to, line, [0, 0], { look: [0, 1] }); this.act(i, to + 0.1, 'clip', 1.9, { clip: q.k % 3 === 1 ? 'cheer' : 'wave', look: [0, 1], mien: 'happy' }); this.act(i, to - 0.05, 'stand', -3.6 - to, { look: [0, 1] }); this.pin(i, -3.6, line, [0, 0], { tied: true, look: [0, 1] }) })
  }
  rest(m) { this.stop(m.t); this.leg(m.t + TURN, this.to, 'gone'); this.say(m.t, 'whistle', -1, { n: 2 }); this.say(m.t, 'half', -1, { score: m.score }); this.phase('half', m.t); this.phase('restart', m.t + TURN); this.cuts.push({ t: m.t + TURN }) }
  // the whistle: whoever has the ball puts a foot on it
  stop(t) { const { c } = this; this.c = null; if (!c) return; if (c.hold) return this.leg(c.t, this.to, 'hands', { who: c.who, a: c.ball, ha: c.h }); const from = max(c.t, t), B = inside(add(c.b, c.u, 1.1)), A = add(B, c.u, FOOT); this.leg(c.t, from + 0.7, 'foot', { who: c.who, a: c.ball, ha: c.h, from: c.b, b: A, end: B }); this.pin(c.who, from + 0.7, B, [0, 0], { tied: true, look: c.u }); this.leg(from + 0.7, this.to, 'lie', { a: A, ha: BALL }) }
  // The end. Whoever won comes together in the middle, the best one in front; whoever lost claps. A draw: they all do
  last(m) {
    const { t } = m, [a, b] = m.score ?? [0, 0], T = a === b ? -1 : a > b ? 0 : 1, goals = i => this.L.filter(o => o.kind === 'goal' && this.who(o.by) === i).length; this.stop(t); this.say(t, 'whistle', -1, { n: 3 }); this.say(t, 'end', -1, { T, score: m.score }); this.phase('end', t, { T })
    const glad = this.men.map((q, k) => k).filter(k => T < 0 || this.T(k) === T), best = this.index.get(this.match.best), hero = this.hero = glad.includes(best) ? best : [...glad].sort((x, y) => goals(y) - goals(x))[0], row = [hero, ...glad.filter(k => k !== hero)], w = T === 0 ? 3.6 : T === 1 ? -3.6 : 0, F = T === 0 ? -1 : 1 // they stand before their own fans and look the other way: there is the camera
    row.forEach((k, j) => { const x = (j % 2 ? 1 : -1) * Math.ceil(j / 2), many = min(row.length, 7), P = [LONG / 2 + (x % many) * 1.25, w - F * ((j ? 0.7 + 0.35 * (j % 2) : 0) + (j >= many ? 1.2 : 0))], l = this.pins[k].at(-1), go = t + 0.9 + max(1.9, len(sub(P, l && t - l.t < 3 ? l.p : this.guess(k, t))) / 5.6) + 0.15 * j; this.act(k, t + 0.15 + 0.1 * j, 'clip', go - t - 0.3, { clip: j % 2 ? 'cheer' : 'airplane', arms: true, mien: 'joy' }); this.pin(k, go, P, [0, 0], { look: [0, F] }); this.act(k, go, j ? 'clip' : 'move', 1e3, { clip: ['cheer', 'dance', 'highfive'][j % 3], look: [0, F], mien: 'joy' }); for (let q = 0; j && q < 4; q++) this.act(k, go + 2.2 + ((j - 1) * 1.7 + q * row.length * 1.7), 'move', 3, { look: [0, F], mien: 'joy' }) }); this.won = { T, row, F, at: [LONG / 2, w] }
    // the others come to the two ends of the row, each from his own side, and not through the picture; there they clap
    const ends = [0, 0]; this.men.forEach((q, k) => { if (glad.includes(k)) return; this.moan(k, t + 0.3 + this.luck() * 0.5, 2.2); let e = this.guess(k, t)[0] < LONG / 2 ? 0 : 1; if (ends[e] > ends[1 - e] + 1) e = 1 - e; const j = e ? 1 : -1, n = ends[e]++, look = unit([-j * 0.5, F]), at = t + 6.4 + this.luck() * 0.8; this.pin(k, at - 1.8, inside([LONG / 2 + j * (8 + n), w - F * 2.4]), [-j * 1.6, 0], { soft: true }); this.pin(k, at, inside([LONG / 2 + j * (4.3 + 1.3 * n), w - F * (2.6 - 0.4 * n)]), [0, 0], { look }); this.act(k, at + 0.2, 'clip', 1e3, { clip: 'highfive', look, mien: 'happy' }) })
  }
  // everything in its order. Two places that nobody can run to one after the other: the one that was only a wish goes
  tidy() { for (const l of [...this.pins, ...this.acts, this.events, this.strays]) l.sort((a, b) => a.t - b.t); for (const l of this.pins) for (let k = l.length - 1; k >= 0; k--) { const p = l[k], a = l[k - 1], b = l[k + 1]; if (p.soft && (a && len(sub(p.p, a.p)) > 6 * (p.t - a.t) || b && (len(sub(b.p, p.p)) > 5 * (b.t - p.t) || b.tied))) l.splice(k, 1) } }
}
const P = Story.prototype, TELL = { kickoff: P.kickoff, pass: P.pass, dribble: P.dribble, tackle: P.tackle, shot: P.shot, save: P.save, goal: P.scored, half_time: P.rest, end: P.last }
