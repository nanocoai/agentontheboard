// SPDX-License-Identifier: Apache-2.0
// What is cut for one body and stands in no model: the two straps of whatever is carried on a back, and the small gold ring in a hat
// where a feeler comes through it. things.js sews them on together with the thing they belong to.
//   more(body, id, e, laid) → [{ pos, nrm, order: [near, middle, far], paint: [r, g, b, rough, metal, coat, glow, kind], air(i), bone }]
import { TAU, clamp, mix, smooth as ease } from './things-body.js'
import { FEELERS, SHOULDER, backOf, player, skin } from './things-fit.js'
const { PI, atan2, cos, floor, hypot, max, min, sin } = Math
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// a smooth line through points, t from 0 to 1
const curve = (P, t) => { const f = clamp(t, 0, 1) * (P.length - 1), i = min(P.length - 2, floor(f)), u = f - i, p = j => P[clamp(j, 0, P.length - 1)]; return P[0].map((_, a) => { const [q, r, s, v] = [p(i - 1)[a], p(i)[a], p(i + 1)[a], p(i + 2)[a]]; return 0.5 * (2 * r + (s - q) * u + (2 * q - 5 * r + 4 * s - v) * u * u + (3 * r - q - 3 * s + v) * u * u * u) }) }
// ---- straps: [which way round (0: in front), height] …, from the upper end of the pack over the shoulder, down in front of the arm and under it back
const ROOT = { jetpack: 0.11 }
function way(body, id) {
  const [y0, k] = SHOULDER[body.id], root = (ROOT[id] ?? 0.13) * k; if (id === 'flag-pole') { // (the holder is small: both ends run to its corners)
    return player(body.id) ? [[2.95, 0.375], [2.72, 0.47], [2.35, 0.565], [1.85, 0.61], [1.35, 0.612], [0.95, 0.588], [0.7, 0.54], [0.62, 0.48], [0.7, 0.42], [1.0, 0.36], [1.5, 0.318], [2.1, 0.285], [2.95, 0.25]] : [[0.11, y0 - 0.29], [0.45, mix(y0 - 0.29, 0.94, 0.42)], [0.8, mix(y0 - 0.29, 0.94, 0.78)], [1.18, 0.938], [PI / 2, 0.922], [1.92, 0.88], [2.09, 0.8], [2.09, 0.71], [1.93, 0.635], [PI / 2, 0.59], [1.05, mix(0.59, y0 - 0.5, 0.45)], [0.6, mix(0.59, y0 - 0.5, 0.8)], [0.11, y0 - 0.5]].map(([a, y]) => [PI - a, y])
  }
  if (player(body.id)) return [[PI - atan2(root * 0.8, 0.125), 0.545], [2.3, 0.588], [1.85, 0.612], [1.35, 0.612], [0.95, 0.588], [0.7, 0.54], [0.62, 0.48], [0.7, 0.42], [1.0, 0.372], [1.5, 0.346], [2.0, 0.332], [PI - atan2(root * 0.85, 0.125), 0.325]]
  const low = y0 - 0.4 * k; return [[atan2(root, skin(body, y0, PI)), y0 - 0.02], [0.62, y0 - 0.035], [1.05, 0.955], [PI / 2, 0.922], [1.92, 0.88], [2.09, 0.8], [2.09, 0.71], [1.93, 0.635], [PI / 2, 0.6], [1.05, mix(0.6, low, 0.5)], [atan2(root * 1.15, skin(body, low, PI)), low]].map(([a, y]) => [PI - a, y])
}
// a line of places in as few straight pieces as go: none of the places between two ends is further than `far` from the straight way
const straight = (at, i, j, far) => { for (let k = i + 1; k < j; k++) if (hypot(...at[k].map((v, a) => v - mix(at[i][a], at[j][a], (k - i) / (j - i)))) > far) return false; return true }
const pieces = (at, far, most = 4) => { const out = []; for (let i = 0, j; i < at.length - 1; i = j) { j = min(at.length - 1, i + most); while (j > i + 1 && !straight(at, i, j, far)) j--; out.push([i, j]) } return out }
// the outline of a band: flat on the body, soft edges outside: [across, out, which way it looks there …]
const EDGE = [[-1, 0, -0.9, 0.1], [-0.94, 0.7, -0.8, 0.6], [-0.7, 1, -0.2, 1], [0.7, 1, 0.2, 1], [0.94, 0.7, 0.8, 0.6], [1, 0, 0.9, 0.1]]
function straps(body, id) {
  const small = player(body.id), P = way(body, id), N = 40, W = small ? 0.021 : 0.034, H = small ? 0.009 : 0.013, off = small ? 0.008 : 0.006, Z = backOf(body, id) - 0.03 * SHOULDER[body.id][1],
    // (both ends leave the back, which may be round, and run into what is carried)
    on = (a, y, w) => { const r0 = skin(body, y, a) + off, r = w ? mix(r0, max(r0, Z / min(cos(a), -0.4)), w) : r0; return [sin(a) * r, y, cos(a) * r] }, end = t => max(ease(1 - t / 0.1), ease(1 - (1 - t) / 0.14)), line = t => on(...curve(P, t), end(t)), pos = [], nrm = [], order = [[], [], []], R = EDGE.length, middle = Array.from({ length: N + 1 }, (_, i) => line(i / N)),
    // from further away: long pieces where it runs straight, short ones where it bends, or it would go through a body
    FAR = [[1, pieces(middle, 0.002), [[0, 2], [2, 3], [3, 5]]], [2, pieces(middle, 0.004), [[1, 4]]]]
  for (const s of [1, -1]) {
    const from = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, [a, y] = curve(P, t), w = end(t), p = middle[i], e = 0.02, up = sub(on(a, y + e, w), on(a, y - e, w)), round = sub(on(a + e, y, w), on(a - e, y, w)); let n = unit(cross(up, round)); if (n[0] * p[0] + n[2] * p[2] < 0) n = n.map(v => -v); const d = unit(sub(line(min(1, t + 0.012)), line(max(0, t - 0.012)))), b = unit(cross(n, d)); for (const [x, h, nx, nh] of EDGE) { const q = p.map((v, k) => v + b[k] * x * W + n[k] * h * H), m = unit(n.map((v, k) => v * nh + b[k] * nx)); pos.push(q[0] * s, q[1], q[2]); nrm.push(m[0] * s, m[1], m[2]) } }
    const quad = (l, i, j, a, b) => { const p = from + i * R + a, q = from + i * R + b, r = from + j * R + a, u = from + j * R + b; if (s > 0) l.push(p, r, q, q, r, u); else l.push(p, q, r, q, u, r) }
    for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) quad(order[0], i, i + 1, j, j + 1)
    for (const [l, list, edges] of FAR) for (const [i, j] of list) for (const [a, b] of edges) quad(order[l], i, j, a, b)
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), order, bone: 'body', air: i => [0.45, 0.7, 1, 1, 0.7, 0.45][i % R] }
}
// ---- rings. A feeler is a line; the last place where it goes through the hat is where the hat has a hole
const LINES = { ...FEELERS, 'player-bot': [[[0, 1.19, -0.024], [0, 1.25, -0.024], [0, 1.345, -0.024]]], 'bot-mint': [[[0, 1.44, 0], [0, 1.5, 0], [0, 1.61, 0]]] }
function through(P, tri, a, b) { // where the way from a to b meets the triangles for the last time: { at, n }
  const d = sub(b, a), l = hypot(...d); let far = -1, hit = null; for (let t = 0; t < tri.length; t += 3) { const o = [P[tri[t] * 3], P[tri[t] * 3 + 1], P[tri[t] * 3 + 2]], e = [P[tri[t + 1] * 3] - o[0], P[tri[t + 1] * 3 + 1] - o[1], P[tri[t + 1] * 3 + 2] - o[2]], f = [P[tri[t + 2] * 3] - o[0], P[tri[t + 2] * 3 + 1] - o[1], P[tri[t + 2] * 3 + 2] - o[2]], h = cross(d, f), q = dot(e, h); if (Math.abs(q) < 1e-12) continue; const s = sub(a, o), u = dot(s, h) / q; if (u < 0 || u > 1) continue; const g = cross(s, e), v = dot(d, g) / q; if (v < 0 || u + v > 1) continue; const w = dot(f, g) / q; if (w > far && w >= 0 && w <= 1) { far = w; let n = unit(cross(e, f)); if (dot(n, d) < 0) n = n.map(x => -x); hit = { at: a.map((x, i) => x + d[i] * w), n, left: (1 - w) * l } } } return hit
}
function rings(body, laid) {
  const list = LINES[body.id]; if (!list) return null; const pos = [], nrm = [], order = [[], [], []], big = player(body.id) ? 0.0215 : body.id === 'bot-violet' ? 0.019 : 0.021, thin = 0.0058, A = 16, B = 6
  for (const line of list) {
    let hit = null; for (let i = 1; i < line.length; i++) { const h = through(laid.pos, laid.order[1], line[i - 1], line[i]); if (h) hit = { ...h, left: h.left + line.slice(i).reduce((s, p, k, l) => k ? s + hypot(...sub(p, l[k - 1])) : s, 0) } } if (!hit || hit.left < 0.04) continue
    const { at, n } = hit, u = unit(cross(n, Math.abs(n[0]) < 0.7 ? [1, 0, 0] : [0, 0, 1])), v = cross(n, u), from = pos.length / 3; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i / A * TAU, b = j / B * TAU, r = u.map((x, k) => x * cos(a) + v[k] * sin(a)), m = r.map((x, k) => x * cos(b) + n[k] * sin(b)); pos.push(...at.map((x, k) => x + r[k] * big + m[k] * thin + n[k] * 0.001)); nrm.push(...m) }
    for (const [l, si, sj] of [[0, 1, 1], [1, 2, 2]]) for (let i = 0; i < A; i += si) for (let j = 0; j < B; j += sj) { const p = from + i * B + j, q = from + i * B + (j + sj) % B, r = from + (i + si) % A * B + j, s = from + (i + si) % A * B + (j + sj) % B; order[l].push(p, r, q, q, r, s) }
  }
  if (!pos.length) return null; const [a, b, c] = [0, 1, 2].map(k => order[0][k] * 3), w = cross(sub(pos.slice(b, b + 3), pos.slice(a, a + 3)), sub(pos.slice(c, c + 3), pos.slice(a, a + 3))); if (dot(w, nrm.slice(a, a + 3)) < 0) for (const l of order) for (let t = 0; t < l.length; t += 3) [l[t + 1], l[t + 2]] = [l[t + 2], l[t + 1]]
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), order, bone: 'hat', air: () => 0.9, paint: [0.98, 0.87, 0.52, 0.22, 1, 0, 0, 'plain'] }
}
const FLAT = new Set(['headphones', 'shades', 'sport-shades', 'headband'])
export function more(body, id, e, laid) {
  const out = []; if (e.slot === 'hat' && !FLAT.has(id)) { const r = rings(body, laid); if (r) out.push(r) }
  if (e.slot === 'back') { const own = e.paints.find(p => p[8] === 'strap') ?? e.paints.find(p => p[8] === 'plate'); if (own) out.push({ ...straps(body, id), paint: own }) } return out
}
