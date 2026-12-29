// SPDX-License-Identifier: Apache-2.0
// What is to be seen of the club's match at any second: where the ten are and what each of them does, and where the ball is. Forwards,
// backwards, twice as fast, once more: it is always the same. story.js knows what happens, runs.js how they move.
import { HIP, R } from '../play/soccer.js'
import { Runs } from './runs.js'
import { BALL, FOOT, LONG, Story, add, clamp, ease, left, len, lerp, mix, sub, unit } from './story.js'
const { PI, abs, cos, exp, max, min, sin, sinh, sqrt } = Math, G = 13, K = sqrt(G / R), FALL = 0.92, part = x => x - Math.floor(x)
// what has the whole body, the strongest last; the others are done on top of whatever it does
const BODY = { stand: 1, clip: 2, move: 3, hold: 4, catch: 5, foot: 0, spin: 0, thud: 6, swing: 7, slide: 8, dive: 9, tumble: 9, flip: 9 }
const man = () => ({ s: 0, w: 0, h: 0, vs: 0, vw: 0, vh: 0, yaw: 0, leg: 0, air: false, act: null, foot: null, spin: null })
export class Plan {
  constructor(match) { this.story = new Story(match); this.runs = new Runs(this.story); const { men, events, from, to, end, phases } = this.story; Object.assign(this, { men, events, from, to, end, phases, start: 0 }); this.now = { t: 0, men: men.map(man), ball: { on: false, s: LONG / 2, w: 0, h: BALL, net: false, who: -1, how: 'gone' }, others: [0, 1].map(() => ({ on: false, s: 0, w: 0, h: BALL })), who: -1, phase: null } }
  // the last one of a list that has begun at t
  find(l, t) { let a = 0, b = l.length - 1, k = -1; while (a <= b) { const m = a + b >> 1; if (l[m].t <= t) { k = m; a = m + 1 } else b = m - 1 } return k }
  phase(t) { return this.phases[max(0, this.find(this.phases, t))] }
  // who has it, or had it last
  who(t) { const l = this.story.owns; for (let k = this.find(l, t); k >= 0; k--) if (l[k].who >= 0) return l[k].who; return -1 }
  at(t, out = this.now) {
    t = clamp(t, this.from, this.to); out.t = t; out.phase = this.phase(t); out.who = this.who(t); this.men.forEach((q, i) => this.body(i, t, out.men[i])); this.ball(t, out.ball, out.men); const { strays } = this.story; out.others.forEach(o => { o.on = false }); let k = 0; for (const l of strays) if (l.t <= t && t < l.to && k < 2) { const o = out.others[k++]; o.on = true; this.fly(l, t, o) } return out
  }
  body(i, t, m) {
    const { story, runs } = this; runs.at(i, t, m); m.h = m.vh = 0; m.air = false; m.act = m.foot = m.spin = null; for (const h of story.hops[i]) if (h.t <= t && t < h.to) { const T = h.to - h.t, u = (t - h.t) / T; m.h = 4 * h.top * u * (1 - u); m.vh = 4 * h.top * (1 - 2 * u) / T; m.air = true }
    let most = 0; for (const a of story.acts[i]) { if (a.t > t) break; if (t >= a.to) continue; if (a.kind === 'foot') m.foot = a; else if (a.kind === 'spin') m.spin = a; else if (BODY[a.kind] >= most) { most = BODY[a.kind]; m.act = a } } return m
  }
  // ---- the ball
  ball(t, b, men = null) { const { legs } = this.story, l = legs[this.find(legs, t)]; b.on = !!l && l.how !== 'gone'; b.net = false; b.how = l?.how ?? 'gone'; b.who = -1; if (b.on) this.fly(l, t, b, men); return b }
  // where on its piece of the way it is
  fly(l, t, b, men = null) {
    const T = max(1e-3, l.to - l.t), u = clamp((t - l.t) / T), { a, ha = BALL, hb = BALL } = l, z = l.b ?? a, at = (p, h) => { b.s = p[0]; b.w = p[1]; b.h = h }
    switch (l.how) {
      case 'lie': return at(a, ha)
      case 'roll': return at(mix(a, z, (u - 0.2 * u * u) / 0.8), lerp(ha, hb, u) + min(0.13, len(sub(z, a)) * 0.012) * abs(sin(u * PI * 3)) * (1 - u))
      case 'lob': return at(mix(a, z, u), lerp(ha, hb, u) + 4 * (l.top ?? min(6.5, G * T * T / 8)) * u * (1 - u))
      case 'shot': { const q = (u - 0.08 * u * u) / 0.92, c = 4 * u * (1 - u); return at(add(mix(a, z, q), left(unit(sub(z, a))), l.bend * c), lerp(ha, hb, u) + l.arc * c) }
      // out of the barrel in the middle of the wheel, down onto the spot, and once up again
      case 'drop': { const s = t - l.t, r = s < FALL ? (R - BALL) * sinh(K * s) / sinh(K * FALL) : 0, v = clamp((s - FALL) / (T - FALL)); return at(z, s < FALL ? R - r : BALL + 4 * 0.36 * v * (1 - v)) }
      // the net takes it, swings back and lets it fall
      case 'net': { const s = t - l.t, deep = s < 0.16 ? 0.95 * sin(s / 0.16 * PI / 2) : 0.2 + 0.75 * exp(-(s - 0.16) * 4.2) * cos((s - 0.16) * 3), f = max(0, s - 0.1), land = sqrt(max(0, ha - BALL) / 4.6), v = f - land; b.net = s < 1.15; return at([a[0] + l.dir * deep, a[1]], f < land ? ha - 4.6 * f * f : BALL + 0.22 * exp(-v * 5) * abs(sin(v * 9))) }
      // before the feet: a step, a touch, a step
      case 'foot': { const m = men?.[l.who] ?? this.body(l.who, t, this.one ??= man()), f = [cos(m.yaw), sin(m.yaw)], q = part(m.leg), out = FOOT + 0.06 + min(1.2, Math.hypot(m.vs, m.vw) / 7) * 0.52 * 4 * q * (1 - q), at0 = sub(a, l.from), at1 = sub(l.b, l.end); let o = [f[0] * out, f[1] * out]; o = mix(at0, o, ease((t - l.t) / min(0.26, T / 2))); o = mix(o, at1, ease(1 - (l.to - t) / min(0.2, T / 2))); b.who = l.who; return at([m.s + o[0], m.w + o[1]], lerp(ha, BALL, ease((t - l.t) / 0.16))) }
      case 'flick': { const m = men?.[l.who] ?? this.body(l.who, t, this.one ??= man()); b.who = l.who; return at(add([m.s, m.w], l.u, FOOT + 0.14 * sin(u * PI)), BALL + 4 * l.top * u * (1 - u)) }
      case 'hands': case 'raise': {
        const m = men?.[l.who] ?? this.body(l.who, t, this.one ??= man()), f = [cos(m.yaw), sin(m.yaw)], s = t - l.t, lies = l.dive ? 1 - ease((s - 0.55) / 0.35) : 0, p = [m.s + lerp(f[0] * 0.42, 0, lies), m.w + lerp(f[1] * 0.42, (l.dive || 0) * 0.72, lies)], h = lerp(HIP + 0.22, 0.24, lies) + m.h * (l.dive ? 1.1 : 1); b.who = l.who
        if (l.how === 'raise') return at(mix(p, z, ease(u)), lerp(h, hb, ease(u))); if (!a) return at(p, h); const k = ease(s / 0.2); return at(mix(a, p, k), lerp(ha, h, k)) }
    }
  }
}
