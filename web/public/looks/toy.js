// SPDX-License-Identifier: Apache-2.0
// How a thing without arms and legs lives here: it hops when it walks, nods while it types, tilts while it talks. Every move of the robots
// (engine/robots.js) by the same name and just as long, so a teapot can do all that we do. Only its body moves; the arms are nobody's, but
// what it holds (a cup, a rubber chicken) is where it would be in ours.
//   toyMoves(all, names)              the moves of all toys. all: those of the robots, names: their bones
//   humanMoves(all, names, bones, under)   for a model with long legs: the turns of ours, and hips so high that the feet are on the ground
const { abs, cos, floor, max, min, PI, sin, sqrt } = Math, HOME = 0.3432 /* where a toy turns: as high as the hips of ours */, SEAT = 0.25 /* ours sit with their hips here, and a chair is made for that (house/plan.js) */
const wave = (u, n = 1, at = 0) => sin((u * n + at) * 2 * PI), bump = (u, a, b) => u <= a || u >= b ? 0 : sin(PI * (u - a) / (b - a)) ** 2, ramp = (u, a, b) => { const t = max(0, min(1, (u - a) / (b - a))); return t * t * (3 - 2 * t) }
// n hops: it bends, jumps, and lands again. high: metres
const hops = (u, n, high, { rest = 0.16, soft = 0.15 } = {}) => { const v = u * n % 1, t = max(0, min(1, (v - rest) / (1 - 2 * rest))), g = v < rest ? cos(v / rest * PI / 2) : v > 1 - rest ? cos((1 - v) / rest * PI / 2) : 0, low = v < rest ? sin(v / rest * PI) : 0; return { y: high * 4 * t * (1 - t), press: 1 - soft * max(g * 0.7, low) + soft * 0.5 * sin(PI * t) * (1 - t), v, side: floor(u * n) % 2 ? 1 : -1 } }
// y: how high over the ground, nod: forward, turn: around itself, lean: to the side, press: how tall it is just now (1: as it is)
const idle = u => ({ press: 1 + 0.016 * wave(u), lean: 0.022 * wave(u, 1, 0.25) }), walk = (u, high = 0.12, nod = 0.07) => { const h = hops(u, 2, high); return { ...h, nod: nod * cos(PI * h.v), lean: h.side * 0.075 * sin(PI * h.v) } }, seat = o => ({ ...o, y: (o.y ?? 0) + SEAT }), nods = u => ({ nod: 0.05 + 0.05 * abs(wave(u)), press: 1 - 0.03 * abs(wave(u, 1, 0.1)), lean: 0.02 * wave(u) }), strike = (u, hit, back = 0.34, front = 0.6) => ({ nod: -back * bump(u, 0, hit) + front * (u < hit ? ramp(u, hit * 0.72, hit) : 1 - ramp(u, hit + 0.12, min(0.98, hit + 0.42))), press: 1 - 0.1 * bump(u, hit - 0.08, hit + 0.16) })
export const MOVES = {
  idle, hold: idle, walk, carry: u => walk(u, 0.06, 0.03), smackwalk: walk, run: u => walk(u, 0.2, 0.12), sit: u => seat(idle(u)), type: u => seat(nods(u)), stype: nods,
  talk: u => ({ lean: 0.07 * wave(u), nod: 0.04 * wave(u, 2, 0.2), press: 1 + 0.025 * wave(u, 2) }), sip: u => ({ nod: -0.24 * bump(u, 0.18, 0.78), press: 1 + 0.02 * bump(u, 0.3, 0.7) }), wave: u => ({ lean: 0.2 * wave(u, 2), press: 1 + 0.02 * abs(wave(u, 2)) }),
  cheer: u => { const h = hops(u, 2, 0.34, { rest: 0.14, soft: 0.22 }); return { ...h, turn: u > 0.5 ? 2 * PI * ramp(h.v, 0.12, 0.88) : 0 } }, dance: u => { const h = hops(u, 4, 0.06); return { ...h, lean: 0.17 * wave(u), turn: 0.4 * wave(u, 1, 0.25) } }, complain: u => ({ turn: 0.2 * wave(u, 5) * bump(u, 0, 1), nod: 0.05 * wave(u, 2), press: 1 - 0.04 * bump(u, 0.2, 0.8) }),
  highfive: u => ({ y: 0.26 * bump(u, 0.18, 0.62), nod: 0.24 * bump(u, 0.28, 0.66), press: 1 - 0.1 * bump(u, 0.02, 0.24) - 0.1 * bump(u, 0.58, 0.8) }), smack: u => strike(u, 0.343), throw: u => strike(u, 0.45, 0.3, 0.4), kick: u => strike(u, 0.4, 0.25, -0.35), shoot: u => strike(u, 0.42, 0.25, -0.4), punt: u => strike(u, 0.45, 0.2, -0.35), poke: u => strike(u, 0.4, 0.1, 0.3), lunge: u => strike(u, 0.42, 0.1, 0.4), tackle: u => strike(u, 0.35, 0.1, 0.7),
  pong: u => ({ nod: 0.2 * bump(u, 0, 1), turn: -0.35 * bump(u, 0, 1) }), pongready: u => ({ ...hops(u, 4, 0.02, { soft: 0.05 }), lean: 0.05 * wave(u) }), hug: u => ({ nod: 0.2 * bump(u, 0.05, 0.95), press: 1 - 0.05 * bump(u, 0.2, 0.8) }), smoke: u => ({ nod: -0.1 * bump(u, 0.2, 0.7) }), smokeH: u => MOVES.smoke(u), dribble: u => hops(u, 1, 0.05, { soft: 0.08 }), keeper: u => ({ lean: 0.1 * wave(u), press: 0.97 }), catch: u => ({ y: 0.12 * bump(u, 0.2, 0.6), nod: 0.1 * bump(u, 0.3, 0.9) }),
  dive: u => ({ lean: -1.25 * ramp(u, 0.1, 0.32) * (1 - ramp(u, 0.72, 0.95)), y: 0.2 * bump(u, 0.08, 0.4) }), fall: u => ({ nod: -1.45 * ramp(u, 0.08, 0.3) * (1 - ramp(u, 0.68, 0.94)), press: 1 - 0.08 * bump(u, 0.26, 0.4) }), airplane: u => ({ nod: 0.42, lean: 0.14 * wave(u), y: 0.05 + 0.03 * wave(u, 1, 0.25) }), kneeslide: u => ({ nod: -0.3 * bump(u, 0.05, 0.95) })
}
const quat = ({ turn = 0, nod = 0, lean = 0 }) => { const [a, b, c] = [turn / 2, nod / 2, lean / 2], [cy, sy, cx, sx, cz, sz] = [cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)]; return [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz] /* first to the side, then forward, then around */ }
const turned = ([x, y, z, w], [a, b, c]) => { const p = 2 * (y * c - z * b), q = 2 * (z * a - x * c), r = 2 * (x * b - y * a); return [a + w * p + y * r - z * q, b + w * q + z * p - x * r, c + w * r + x * q - y * p] }, times = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g]
export function toyMoves(all, names) {
  const n = names.length, body = names.indexOf('body'), still = names.map((b, i) => ['root', 'pelvis', 'hipL', 'kneeL', 'hipR', 'kneeR'].includes(b) ? i : -1).filter(i => i >= 0), out = {}
  for (const [name, m] of Object.entries(all)) {
    const turn = m.turn.slice(), pelvis = new Float32Array(m.frames * 3), press = new Float32Array(m.frames), of = MOVES[name] ?? idle
    for (let f = 0; f < m.frames; f++) { const o = of(f / (m.frames - 1)), q = quat(o), s = o.press ?? 1, tip = 0.26 * (abs(sin(o.lean ?? 0)) + abs(sin(o.nod ?? 0))), at = turned(q, [0, HOME * s, 0]); for (const i of still) turn.set([0, 0, 0, 32767], (f * n + i) * 4); turn.set(q.map(v => Math.round(v * 32767)), (f * n + body) * 4); pelvis.set([at[0], at[1] + (o.y ?? 0) + tip, at[2]], f * 3); press[f] = s }
    out[name] = { ...m, turn, pelvis, press }
  }
  return out
}
// how far the lowest foot (or knee) is under the hips in a frame
function reach(m, f, n, at, [hl, kl, hr, kr, pelvis]) {
  const q = i => { const o = (f * n + i) * 4, v = [m.turn[o], m.turn[o + 1], m.turn[o + 2], m.turn[o + 3]], l = Math.hypot(...v) || 1; return v.map(x => x / l) }, P = q(pelvis); let low = 0
  for (const [h, k, hip, thigh, shin] of [[hl, kl, at.hipL, at.thigh, at.shin], [hr, kr, at.hipR, at.thigh, at.shin]]) { const a = times(P, q(h)), b = times(a, q(k)), s = turned(P, hip), knee = turned(a, [0, -thigh, 0]), foot = turned(b, [0, -shin, 0]); low = min(low, s[1] + knee[1], s[1] + knee[1] + foot[1]) } return low
}
/** at: { hipL, hipR (from the hips), thigh, shin (how long) }, under: how much of it is under its hips when it sits */
export function humanMoves(all, names, at, under) {
  const n = names.length, i = ['hipL', 'kneeL', 'hipR', 'kneeR', 'pelvis'].map(b => names.indexOf(b)), ours = { hipL: [-0.14, 0, 0], hipR: [0.14, 0, 0], thigh: 0.172, shin: HOME - 0.172 }, k = min(1.6, sqrt((at.thigh + at.shin) / HOME)), out = {}
  for (const [name, m] of Object.entries(all)) { const pelvis = m.pelvis.slice(), sits = name === 'sit' || name === 'type'; for (let f = 0; f < m.frames; f++) { const o = f * 3; pelvis[o] *= k; pelvis[o + 2] *= k; pelvis[o + 1] = sits ? m.pelvis[o + 1] + under : m.pelvis[o + 1] + reach(m, f, n, ours, i) - reach(m, f, n, at, i) } out[name] = { ...m, pelvis } } return out
}
