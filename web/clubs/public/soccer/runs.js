// SPDX-License-Identifier: Apache-2.0
// How the ten move between the places where the story needs them. Whoever has nothing to do keeps the shape of the team, closes the way
// to the goal, offers himself; whoever will get the ball runs to it before it is played. Worked out once, twenty times for each second.
import { LONG, SIDE, add, clamp, dice, ease, len, lerp, mix, mul, sub, unit } from './story.js'
const { PI, abs, atan2, ceil, cos, exp, floor, max, min, sin } = Math, TAU = PI * 2, wrap = a => a - TAU * floor(a / TAU + 0.5)
export const STEP = 0.05, FAST = 7.6
// a way from here to there that leaves and arrives with these speeds
class Way {
  constructor(t0, p0, v0, t1, p1, v1) { Object.assign(this, { t0, t1, p0, p1, v0, v1 }); this.d = max(1e-3, t1 - t0) }
  at(t) { const { d, p0, p1, v0, v1 } = this, u = clamp((t - this.t0) / d), a = u * u, b = a * u, h0 = 2 * b - 3 * a + 1, h1 = b - 2 * a + u, h2 = 3 * a - 2 * b, h3 = b - a; return [0, 1].map(k => h0 * p0[k] + h1 * d * v0[k] + h2 * p1[k] + h3 * d * v1[k]) }
  speed(t) { const { d, p0, p1, v0, v1 } = this, u = clamp((t - this.t0) / d), a = u * u, h0 = (6 * a - 6 * u) / d, h1 = 3 * a - 4 * u + 1, h3 = 3 * a - 2 * u; return [0, 1].map(k => h0 * (p0[k] - p1[k]) + h1 * v0[k] + h3 * v1[k]) }
}
export class Runs {
  constructor(story) {
    this.story = story; const { men, from, to } = story, n = this.n = ceil((to - from) / STEP) + 2, luck = dice(77 + men.length); this.from = from; for (const k of ['s', 'w', 'yaw', 'leg']) this[k] = men.map(() => new Float32Array(n)); this.torn = new Float64Array(n) // torn: between this step and the next one everybody was put somewhere else, at that second
    this.now = men.map((m, i) => ({ i, p: story.pins[i][0]?.p ?? story.spots(i, 0), v: [0, 0], t: from, next: 0, way: null, a: luck() * 9, b: luck() * 9, fast: 5.2 + m.speed / 60, mark: -1 })); this.press = [-1, -1]
    for (let k = 0, own = 0, phase = 0, cut = 0; k < n; k++) {
      const t = from + k * STEP, { owns, phases, cuts } = story; while (owns[own + 1]?.t <= t) own++; while (phases[phase + 1]?.t <= t) phase++; const at = { t, k, ball: this.ball(t), has: owns[own]?.t <= t ? owns[own].T : -1, phase: phases[phase] }; if (cuts[cut]?.t <= t) { this.jump(cuts[cut].t); this.torn[k - 1] = cuts[cut++].t } if (k % 10 === 0) this.marks(at)
      for (const m of this.now) { this.move(m, at); this.s[m.i][k] = m.p[0]; this.w[m.i][k] = m.p[1] }
    }
    this.apart(); this.looks(); this.steps()
  }
  // where the ball is, roughly: enough for those who keep the shape
  ball(t) { const { legs } = this.story, l = legs[this.leg0 = this.find(legs, t, this.leg0 ?? 0)], C = [LONG / 2, 0]; if (!l) return C; const u = clamp((t - l.t) / max(0.01, min(l.to, l.t + 6) - l.t)), a = l.a ?? this.last ?? C, b = l.b ?? a; if (l.how === 'gone' || l.how === 'drop') return this.last ??= C; return this.last = mix(a, b, u) }
  find(list, t, from) { let k = list[from]?.t <= t ? from : 0; while (list[k + 1]?.t <= t) k++; return k }
  // nobody has seen how they came here (a goal was shown once more): everybody stands where he belongs, or is on his last steps there
  jump(t) { const { story } = this; for (const m of this.now) { const l = story.pins[m.i]; while (l[m.next]?.t <= t) m.next++; const p = l[m.next], soon = p && p.t < t + 3.4, to = soon ? p.p : story.spots(m.i, t + 0.1), d = story.way(story.T(m.i), t + 0.1), k = story.men[m.i].keeper ? 0.7 : 1.6 + sin(m.a) * 0.9; m.p = add(to, [d * k * (soon ? 0.7 : 1), sin(m.b * 3) * (soon ? 0.5 : 1.4)]); m.v = [0, 0]; m.t = t; m.way = null } }
  // whoever defends takes the nearest one who might get the ball, and one goes to the ball itself
  marks({ ball, has }) {
    const { story, now } = this; for (const T of [0, 1]) { let best = -1, d = 1e9; for (const m of now) { const q = story.men[m.i]; if (q.T !== T || q.keeper) continue; const l = len(sub(m.p, ball)) - (m.i === this.press[T] ? 1.5 : 0); if (l < d) { d = l; best = m.i } } this.press[T] = best }
    if (has < 0) return; const free = now.filter(m => story.men[m.i].T === has && !story.men[m.i].keeper && len(sub(m.p, ball)) > 2.5), foes = now.filter(m => story.men[m.i].T !== has && !story.men[m.i].keeper && m.i !== this.press[1 - has]); for (const m of now) m.mark = -1; for (const f of foes) { let best = -1, d = 9; for (const o of free) { const l = len(sub(f.p, o.p)); if (l < d && !foes.some(x => x.mark === o.i)) { d = l; best = o.i } } f.mark = best }
  }
  // where somebody wants to be who is not needed, and how fast he goes there
  wish(m, { t, ball, has, phase }) {
    const { story, now } = this, { T, keeper, k } = story.men[m.i], own = [story.own(T, t), 0], calm = 2.1; switch (phase.kind) {
      case 'enter': return [story.spots(m.i, 1), 4.2]
      case 'restart': return [story.spots(m.i, t), 2.6]
      case 'half': return [[LONG / 2 + story.way(T, t) * (k - 1.5) * 1.5, (T ? -1 : 1) * 7], 2.4]
      case 'end': return [m.p, calm]
      case 'goal': if (T !== phase.T) return [mix(m.p, story.spots(m.i, t), 0.5), 1.5]; return [m.p, calm]
    }
    const drift = [sin(t * 0.37 + m.a) * 1.1, sin(t * 0.29 + m.b) * 1.3], mine = has === T ? 1 : has < 0 ? 0 : -1; if (keeper) return [add(story.shape(m.i, t, ball, mine), [0, drift[1] * 0.2]), 3.6]; let to = add(story.shape(m.i, t, ball, mine), drift)
    if (mine < 0 && this.press[T] === m.i) to = add(ball, unit(sub(own, ball)), 1.9); else if (mine < 0 && m.mark >= 0) { const o = now[m.mark].p; to = mix(to, add(add(o, unit(sub(own, o)), 1.7), unit(sub(ball, o)), 0.5), 0.55) }
    // nobody hides behind the one with the ball, and nobody stands on his feet
    if (mine > 0) { const d = sub(to, ball), l = len(d); if (l < 5) to = add(ball, unit(d, [1, 0]), 5) } const l = len(sub(to, m.p)); return [to, l > 9 ? m.fast * 0.92 : clamp(0.9 + l * 0.62, 0.8, m.fast)]
  }
  move(m, at) {
    const { story } = this, { t } = at, l = story.pins[m.i]; for (let p; (p = l[m.next]) && p.t <= t;) { m.next++; m.p = [...p.p]; m.v = [...p.v]; m.t = p.t; const n = l[m.next]; m.way = n?.tied ? new Way(p.t, p.p, p.v, n.t, n.p, n.v) : null }
    const p = l[m.next]; if (!m.way && p) { const far = len(sub(p.p, m.p)), left = p.t - m.t; if (left <= max(0.75, 0.35 + far / (m.fast * 0.86))) m.way = new Way(m.t, m.p, m.v, p.t, p.p, p.v) }
    if (m.way) { m.p = m.way.at(t); m.v = m.way.speed(t); m.t = t; return }
    const dt = t - m.t; m.t = t; if (dt <= 0) return; let [to, cap] = this.wish(m, at); if (p && p.t - t < 5) to = mix(to, p.p, ease(1 - (p.t - t) / 5) * 0.8)
    let d = sub(to, m.p), far = len(d), v = far < 0.45 && len(m.v) < 0.9 ? [0, 0] : mul(unit(d), min(cap, far * 1.35)); for (const o of this.now) { if (o === m) continue; const q = sub(m.p, o.p), g = len(q); if (g < 1.5) v = add(v, unit(q, [sin(m.a), cos(m.a)]), (1.5 - g) * 2.6) }
    const dv = sub(v, m.v), most = (at.phase.kind === 'play' ? 8 : 5.5) * dt, g = len(dv); m.v = g > most ? add(m.v, dv, most / g) : v; if (len(m.v) < 0.12 && len(v) < 0.12) m.v = [0, 0]; m.p = add(m.p, m.v, dt); m.p = [m.p[0], at.phase.kind === 'enter' ? m.p[1] : clamp(m.p[1], -SIDE - 0.6, SIDE + 0.6)]
  }
  // Two on the same spot: whoever has nothing to do there just now goes round the other one
  apart() {
    const { story, n, from } = this, N = story.men.length, O = story.men.map(() => [0, 0]), V = story.men.map(() => [0, 0]), next = story.men.map(() => 0), free = new Float32Array(N), P = story.men.map(() => [0, 0]), fade = 1 - exp(-STEP * 3), MOST = 2.2 * STEP
    for (let k = max(0, floor(-from / STEP)); k < n; k++) {
      const t = from + k * STEP; if (k && this.torn[k - 1]) for (const o of O) o[0] = o[1] = 0; for (let i = 0; i < N; i++) { const l = story.pins[i]; while (l[next[i] + 1]?.t <= t) next[i]++; const a = l[next[i]], b = l[next[i] + 1], tied = b?.tied && a?.t <= t; free[i] = tied ? 0 : ease(min(a ? abs(t - a.t) : 9, b ? b.t - t : 9) / 0.45); P[i][0] = this.s[i][k]; P[i][1] = this.w[i][k]; V[i][0] = V[i][1] = 0 }
      for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const d = [P[i][0] + O[i][0] - P[j][0] - O[j][0], P[i][1] + O[i][1] - P[j][1] - O[j][1]], l = len(d), all = free[i] + free[j]; if (l > 0.95 || all < 0.05) continue; const u = l > 0.05 ? mul(d, 1 / l) : [0, 1], g = 0.95 - l; V[i] = add(V[i], u, g * free[i] / all); V[j] = add(V[j], u, -g * free[j] / all) }
      for (let i = 0; i < N; i++) { const o = O[i]; const push = V[i][0] || V[i][1]; for (const c of [0, 1]) { const to = push ? clamp(o[c] + V[i][c], -1.1, 1.1) : 0; o[c] += clamp((to - o[c]) * (push ? 0.5 : fade), -MOST, MOST) } this.s[i][k] += o[0] * free[i]; this.w[i][k] += o[1] * free[i] }
    }
  }
  // Which way everybody looks. Running: where he runs; slowly, or standing: to the ball. Before a kick he has turned already
  looks() {
    const { story, n, from } = this; story.men.forEach((q, i) => {
      const S = this.s[i], W = this.w[i], Y = this.yaw[i], pins = story.pins[i].filter(p => p.look), acts = story.acts[i].filter(a => a.look && a.kind !== 'dive'); let y = null, turn = 0, a = 0, b = 0, leg = 0, last = [LONG / 2, 0]
      for (let k = 0; k < n; k++) {
        const t = from + k * STEP, o = min(n - 1, k + 1), torn = this.torn[k] || k && this.torn[k - 1], v = torn ? [0, 0] : [(S[o] - S[max(0, k - 1)]) / STEP / 2, (W[o] - W[max(0, k - 1)]) / STEP / 2], fast = len(v); leg = this.find(story.legs, t, leg); { const l = story.legs[leg]; if (l?.a && l.how !== 'gone') last = mix(l.a, l.b ?? l.a, clamp((t - l.t) / max(0.01, min(l.to, l.t + 5) - l.t))) }
        const to = sub(last, [S[k], W[k]]), eye = atan2(to[1], to[0]), run = atan2(v[1], v[0]), away = abs(wrap(run - eye)); let want = q.keeper || fast < 1.4 || fast < 3.4 && away > 1.2 && away < 2.6 ? eye : run, quick = 7
        while (acts[a] && acts[a].to < t) a++; while (pins[b] && pins[b].t < t - 0.14) b++; const c = acts[a], p = pins[b]; if (c && c.t - 0.25 <= t) { want = atan2(c.look[1], c.look[0]); quick = 13 } else if (p && p.t - 0.26 <= t) { want = atan2(p.look[1], p.look[0]); quick = 14 }
        if (y === null || torn) { y = want; turn = 0 } else { const d = wrap(want - y), f = clamp(d * quick, -11, 11); turn += (f - turn) * (1 - exp(-STEP * 16)); y += abs(turn * STEP) > abs(d) && turn * d > 0 ? d : turn * STEP } Y[k] = wrap(y)
      }
    })
  }
  // how far the legs are in their round: it goes on with the way that somebody has run
  steps() { const { n } = this; this.s.forEach((S, i) => { const W = this.w[i], L = this.leg[i]; let q = i * 0.37; for (let k = 0; k < n; k++) { L[k] = q; if (k + 1 < n && !this.torn[k]) { const v = Math.hypot(S[k + 1] - S[k], W[k + 1] - W[k]) / STEP; q += v * STEP / (0.9 + 0.33 * v) } } }) }
  // somebody at the second t: { s, w, vs, vw, yaw, leg }
  at(i, t, o) {
    const { from, n, torn } = this, x = clamp((t - from) / STEP, 0, n - 1.001), k = floor(x), S = this.s[i], W = this.w[i], Y = this.yaw[i], L = this.leg[i]; let u = x - k; if (torn[k]) { const e = t < torn[k] ? k : k + 1; return Object.assign(o, { s: S[e], w: W[e], vs: 0, vw: 0, yaw: Y[e], leg: L[e] }) }
    const a = k && !torn[k - 1] ? k - 1 : k, d = k + 2 < n && !torn[k + 1] ? k + 2 : k + 1, soft = A => { const p0 = A[a], p1 = A[k], p2 = A[k + 1], p3 = A[d], m1 = a < k ? (p2 - p0) / 2 : p2 - p1, m2 = d > k + 1 ? (p3 - p1) / 2 : p2 - p1, q = u * u, c = q * u; return [(2 * c - 3 * q + 1) * p1 + (c - 2 * q + u) * m1 + (3 * q - 2 * c) * p2 + (c - q) * m2, ((6 * q - 6 * u) * (p1 - p2) + (3 * q - 4 * u + 1) * m1 + (3 * q - 2 * u) * m2) / STEP] }, [s, vs] = soft(S), [w, vw] = soft(W); return Object.assign(o, { s, w, vs, vw, yaw: Y[k] + wrap(Y[k + 1] - Y[k]) * u, leg: lerp(L[k], L[k + 1], u) })
  }
}
