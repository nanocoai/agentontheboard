// SPDX-License-Identifier: Apache-2.0
// Shirts. A shirt is made from the skin of whoever wears it: the body from just above its lower edge up to the shoulders, a short way
// down the arms; pushed out a little, so it fits every body and bends with it. It runs on under the plate that the face lies on, so its
// edge there is the edge of the plate, and a white border of the same width goes all around. What is on it (pattern, colours, number) is
// a few numbers that the shader reads (things-paint.js), so another team is no new shirt.
//   sew(body, model, few) → { pos, nrm, joints, weights, kind, tone, order: [fine, middle, far] }
//   look({ pattern, colours: [main, second, number], number, crest }, seed, body) → [Vector4 × 5]     seed: 0, or 1 to 4 a small quiet pattern
import * as T from 'three/webgpu'
import { TAU, clamp, mix } from './things-body.js'
import { player } from './things-fit.js'
const { abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt } = Math, OFF = 0.0065, COLLAR = 0.027, SLEEVE = 0.12, CUFF = 0.024, FINE = [0.017, 0.05] // (how small triangles get where the line around the face runs: seen from near, from farther away)
export const PATTERNS = { plain: 0, stripes: 1, hoops: 2, sash: 3, halves: 4 }
// where the shirt is on this body
export const measure = body => body.keep('shirt', () => {
  if (player(body.id)) return { hem: 0.296, top: 0.632, big: 0.452, small: 0.52, chest: 0.075, tall: 0.15, little: 0.052 }
  const arm = body.at.armS[1] + 0.066, hem = body.low + 0.035, high = min(arm + 0.075, { 'bot-gold': 1.0 }[body.id] ?? 1.02), { box, at } = body.shells(), low = clamp((at ?? body.face).lo[1] - COLLAR - 0.004, hem + 0.1, high)
  // the number in front and the sign of the club go where there is most room below the face: beside lamps, and not across a belt
  const all = [...box.values()].filter(b => b !== at && b.lo[1] > hem && b.lo[1] < low), belts = all.filter(b => b.size(0) > 0.5 && b.size(1) < 0.1).sort((a, b) => a.lo[1] - b.lo[1]), roomy = to => { const ends = [hem, ...belts.flatMap(b => [b.lo[1], b.hi[1]]), to]; return ends.flatMap((y, i) => i % 2 ? [] : [[y, ends[i + 1]]]).sort((a, b) => b[1] - b[0] - a[1] + a[0])[0] }, room = roomy(low), back = roomy(high - COLLAR)
  const lamp = max(0, ...all.filter(b => b.size(0) < 0.2 && b.lo[2] > 0.1 && b.hi[1] > room[0] + 0.02 && b.lo[1] < room[1] - 0.02).map(b => b.hi[0]))
  return { hem, top: high, big: (back[0] + back[1]) / 2, small: (room[0] + room[1]) / 2, chest: max(0.13, lamp + 0.08), tall: clamp(0.4 * (high - hem), 0.16, (back[1] - back[0]) * 0.8), little: clamp((room[1] - room[0]) * 0.55, 0.05, 0.085) }
})
// ---- where the plate of the face comes out of the cloth: a closed line around its middle. Both are drawn from the front as two pictures of
// heights, and along each of N directions one looks where the cloth gets higher than the plate
const N = 120, CELL = 0.004
function rim(body, N3) {
  const { pos, order, part } = body, { of, plate, at: b } = body.shells(); if (plate < 0) return null
  const x0 = b.lo[0] - 0.03, y0 = b.lo[1] - 0.03, W = ceil((b.hi[0] + 0.03 - x0) / CELL) + 1, H = ceil((b.hi[1] + 0.03 - y0) / CELL) + 1, front = new Float32Array(W * H), cloth = new Float32Array(W * H)
  for (let t = 0; t < order.length; t += 3) {
    const i = order[t] * 3, j = order[t + 1] * 3, k = order[t + 2] * 3; if (part[order[t]] || pos[i + 2] < 0.02 || pos[j + 2] < 0.02 || pos[k + 2] < 0.02) continue; const own = of[order[t]] === plate, h = own ? 0 : OFF, to = own ? front : cloth
    const px = pos[i] + N3[i] * h, py = pos[i + 1] + N3[i + 1] * h, pz = pos[i + 2] + N3[i + 2] * h, qx = pos[j] + N3[j] * h, qy = pos[j + 1] + N3[j + 1] * h, qz = pos[j + 2] + N3[j + 2] * h, rx = pos[k] + N3[k] * h, ry = pos[k + 1] + N3[k + 1] * h, rz = pos[k + 2] + N3[k + 2] * h
    const d = (qy - ry) * (px - rx) + (rx - qx) * (py - ry); if (abs(d) < 1e-9) continue; const left = max(0, ceil((min(px, qx, rx) - x0) / CELL)), right = min(W - 1, floor((max(px, qx, rx) - x0) / CELL)), low = max(0, ceil((min(py, qy, ry) - y0) / CELL)), high = min(H - 1, floor((max(py, qy, ry) - y0) / CELL))
    for (let v = low; v <= high; v++) for (let u = left; u <= right; u++) { const x = x0 + u * CELL - rx, y = y0 + v * CELL - ry, f = ((qy - ry) * x + (rx - qx) * y) / d, g = ((ry - py) * x + (px - rx) * y) / d; if (f < -1e-6 || g < -1e-6 || f + g > 1.000001) continue; const o = v * W + u, z = f * pz + g * qz + (1 - f - g) * rz; if (z > to[o]) to[o] = z }
  }
  const see = (map, x, y) => { const u = clamp((x - x0) / CELL, 0, W - 1.001), v = clamp((y - y0) / CELL, 0, H - 1.001), i = floor(u), j = floor(v), o = j * W + i; return mix(mix(map[o], map[o + 1], u - i), mix(map[o + W], map[o + W + 1], u - i), v - j) }, cx = b.mid(0), cy = b.mid(1)
  let far = Array.from({ length: N }, (_, k) => { const a = k / N * TAU, over = r => see(front, cx + sin(a) * r, cy + cos(a) * r) - see(cloth, cx + sin(a) * r, cy + cos(a) * r); let r = min(b.size(0), b.size(1)) * 0.36; while (r < 0.6 && over(r) > 0) r += CELL; let lo = r - CELL; for (let i = 0; i < 10; i++) { const m = (lo + r) / 2; if (over(m) > 0) lo = m; else r = m } return r }); for (let i = 0; i < 2; i++) far = far.map((r, k) => (far[(k + N - 1) % N] + r * 2 + far[(k + 1) % N]) / 4)
  const line = new Float32Array(N * 3); far.forEach((r, k) => { const x = cx + sin(k / N * TAU) * r, y = cy + cos(k / N * TAU) * r; line.set([x, y, see(cloth, x, y)], k * 3) }); const deep = b.lo[2] - 0.1
  // how far a place on the cloth is from that line; less than 0: under the plate. (Far away it is enough to know about how far)
  return (x, y, z) => {
    const box = max(b.lo[0] - x, x - b.hi[0], b.lo[1] - y, y - b.hi[1], deep - z); if (box > 0.06) return box; const f = ((atan2(x - cx, y - cy) / TAU % 1) + 1) % 1 * N, k = floor(f), inside = z > 0 && hypot(x - cx, y - cy) < mix(far[k % N], far[(k + 1) % N], f - k); let d = 9
    for (let i = k - 9; i <= k + 9; i++) { const p = (i + N) % N * 3, q = (i + 1 + N) % N * 3, a = line[q] - line[p], c = line[q + 1] - line[p + 1], e = line[q + 2] - line[p + 2], u = x - line[p], v = y - line[p + 1], w = z - line[p + 2], t = clamp((a * u + c * v + e * w) / (a * a + c * c + e * e), 0, 1), l = (u - a * t) ** 2 + (v - c * t) ** 2 + (w - e * t) ** 2; if (l < d) d = l } return inside ? -sqrt(d) : sqrt(d)
  }
}
export function sew(body, model, few) {
  const m = measure(body), { pos, part, side, joints, weights } = body, look = model.g.attributes.normal.array, tint = model.g.attributes.tint.array, small = player(body.id), n = part.length, sum = new Float32Array(32), out = { pos: [], nrm: [], joints: [], weights: [], kind: [], tone: [], order: [[], [], []] }
  // ---- places on the skin, by number: first the corners of the body, behind them those that lie between two others. (All of it in long
  // rows of numbers: a shirt has ten thousand triangles, and it is made while somebody looks.) P: where, N3: the way it looks, D: how far
  // from the line around the face, AS: which corner of the shirt it is, once for each kind of cloth. of: for a place between others, the
  // corners of the body it lies between and how much of each it is: [corner, share, corner, share …]
  let room = n + 6000, P = new Float32Array(room * 3), N3 = new Float32Array(room * 3), D = new Float32Array(room).fill(NaN), AS = new Int32Array(room * 4).fill(-1), ids = n; const of = [], between = new Map(), hems = new Map()
  P.set(pos); for (let i = 0; i < n; i++) { const x = look[i * 4], y = look[i * 4 + 1], z = look[i * 4 + 2], l = sqrt(x * x + y * y + z * z) || 1; N3[i * 3] = x / l; N3[i * 3 + 1] = y / l; N3[i * 3 + 2] = z / l } const plate = small ? null : rim(body, N3), shell = small ? null : body.shells()
  const more = () => { room *= 2; const long = (a, k, v) => { const b = new a.constructor(room * k); if (v !== undefined) b.fill(v); b.set(a); return b }; P = long(P, 3); N3 = long(N3, 3); D = long(D, 1, NaN); AS = long(AS, 4, -1) }
  const add = (l, i, k) => { if (i < n) { const j = l.indexOf(i); if (j >= 0 && !(j & 1)) l[j + 1] += k; else l.push(i, k) } else { const o = of[i - n]; for (let e = 0; e < o.length; e += 2) add(l, o[e], o[e + 1] * k) } }
  // the place at t between a and b, made once for each reason to be there (why)
  const middle = (a, b, t, why) => { if (a > b) { const c = a; a = b; b = c; t = 1 - t } const key = (a * 65536 + b) * 8 + why, kept = between.get(key); if (kept !== undefined) return kept; if (ids === room) more(); const i = ids++, l = []; for (let k = 0; k < 3; k++) { P[i * 3 + k] = mix(P[a * 3 + k], P[b * 3 + k], t); N3[i * 3 + k] = mix(N3[a * 3 + k], N3[b * 3 + k], t) } add(l, a, 1 - t); add(l, b, t); of.push(l); between.set(key, i); return i }
  const away = i => { let d = D[i]; if (d !== d) D[i] = d = plate ? plate(P[i * 3] + N3[i * 3] * OFF, P[i * 3 + 1] + N3[i * 3 + 1] * OFF, P[i * 3 + 2] + N3[i * 3 + 2] * OFF) : 9; return d }
  // … as a corner of the shirt
  const corner = (i, kind, tone, way, h) => {
    const k = out.kind.length, x = N3[i * 3], y = N3[i * 3 + 1], z = N3[i * 3 + 2]; out.pos.push(P[i * 3] + x * h, P[i * 3 + 1] + y * h, P[i * 3 + 2] + z * h); if (way) out.nrm.push(way[0], way[1], way[2]); else { const s = 1 / (sqrt(x * x + y * y + z * z) || 1); out.nrm.push(x * s, y * s, z * s) } out.kind.push(kind); out.tone.push(tone)
    if (i < n) { for (let a = i * 4; a < i * 4 + 4; a++) { out.joints.push(joints[a]); out.weights.push(weights[a]) } return k } const o = of[i - n]; sum.fill(0); for (let e = 0; e < o.length; e += 2) for (let a = 0; a < 4; a++) sum[joints[o[e] * 4 + a]] += weights[o[e] * 4 + a] * o[e + 1]
    let left = 255; const first = k * 4; out.joints.push(0, 0, 0, 0); out.weights.push(0, 0, 0, 0); for (let a = 0; a < 4; a++) { let b = 0; for (let e = 1; e < sum.length; e++) if (sum[e] > sum[b]) b = e; if (!sum[b]) break; out.joints[first + a] = b; left -= out.weights[first + a] = min(left, round(sum[b])); sum[b] = 0 } out.weights[first] += left; return k
  }
  const put = (i, kind, tone, l) => { const a = i * 4 + kind * 2 + tone; let k = AS[a]; if (k < 0) k = AS[a] = corner(i, kind, tone, null, OFF); out.order[l].push(k) }
  // … and where the cloth ends one sees how thick it is: a narrow band that looks the way the edge looks. low: the side that touches the skin
  const rand = (i, edge, low, l) => { const a = i * 8 + edge.no * 2 + (low ? 1 : 0); let k = hems.get(a); if (k === undefined) hems.set(a, k = corner(i, edge.kind, edge.tone, edge.way, low ? -0.001 : OFF)); out.order[l].push(k) }
  const fan = (poly, kind, tone, l) => { for (let i = 1; i < poly.length - 1; i++) { put(poly[0], kind, tone, l); put(poly[i], kind, tone, l); put(poly[i + 1], kind, tone, l) } }
  // the lines along which it is cut. A shirt is where all of these are above 0; near the face, the neck and the hand it has a border
  const arms = small ? 0 : max(...[0, 0.05, -0.05].map(d => body.wide(body.at.armS[1] + d).w)), end = arms + SLEEVE; let s = 1
  const [HEM, NECK, EDGE, HOLE, END, CUFFS] = [1, 2, 3, 4, 5, 6], above = (line, i) => line === HEM ? P[i * 3 + 1] - m.hem : line === NECK ? m.top - P[i * 3 + 1] : line === EDGE ? min(m.top - P[i * 3 + 1], away(i)) - COLLAR : line === HOLE ? P[i * 3] * s - arms + 0.03 : line === END ? end - P[i * 3] * s : P[i * 3] * s - end + CUFF
  const hem = { no: 0, way: [0, -1, 0], kind: 0, tone: 1 }, top = { no: 1, way: [0, 1, 0], kind: 1, tone: 0 }, cuffs = { 1: { no: 2, way: [1, 0, 0], kind: 1, tone: 0 }, '-1': { no: 3, way: [-1, 0, 0], kind: 1, tone: 0 } }
  // cut a piece along a line → what is above it (null: nothing); what is below lies in `rest`. edge: here the cloth ends
  let rest = null
  const cut = (poly, line, edge = null, l = 0) => {
    let low = false, high = false; for (const i of poly) { const v = above(line, i); if (v < 0) low = true; if (v > 0) high = true } rest = null; if (!low) return poly; if (!high) { rest = poly; return null }
    const lo = [], hi = [], on = []; for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], x = above(line, a), y = above(line, b); if (x <= 0) lo.push(a); if (x >= 0) hi.push(a); if (x === 0) on.push(a); if (x * y < 0) { const c = middle(a, b, x / (x - y), line); lo.push(c); hi.push(c); on.push(c) } }
    if (edge && on.length === 2 && hi.length > 2) { const [a, b] = on, [u, v] = [a * 3, b * 3], x = P[v] - P[u], y = P[v + 1] - P[u + 1], z = P[v + 2] - P[u + 2], nx = N3[u], ny = N3[u + 1], nz = N3[u + 2], [p, q] = (y * nz - z * ny) * edge.way[0] + (z * nx - x * nz) * edge.way[1] + (x * ny - y * nx) * edge.way[2] > 0 ? [a, b] : [b, a]; rand(p, edge, true, l); rand(q, edge, true, l); rand(q, edge, false, l); rand(p, edge, true, l); rand(q, edge, false, l); rand(p, edge, false, l) }
    rest = lo.length > 2 ? lo : null; return hi.length > 2 ? hi : null
  }
  // a triangle of the trunk. Most of them are cloth and nothing else
  const trunk = (a, b, c, l) => {
    const x = P[a * 3 + 1], y = P[b * 3 + 1], z = P[c * 3 + 1]; if (min(x, y, z) >= m.hem && max(x, y, z) <= m.top - COLLAR && away(a) >= COLLAR && away(b) >= COLLAR && away(c) >= COLLAR) { put(a, 0, 1, l); put(b, 0, 1, l); put(c, 0, 1, l); return }
    let poly = cut([a, b, c], HEM, hem, l); poly = poly && cut(poly, NECK, top, l); if (!poly) return; const cloth = cut(poly, EDGE), border = rest; if (border) fan(border, 1, 0, l); if (cloth) fan(cloth, 0, 1, l)
  }
  // smaller triangles where the line around the face may run. Each side decides for itself, so two neighbours always agree and no gap opens
  const long = (a, b, limit) => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2], l = sqrt(x * x + y * y + z * z); return l > limit && min(abs(away(a) - COLLAR), abs(away(b) - COLLAR)) < l * 0.55 }
  const finer = (a, b, c, l) => {
    if (away(a) < -0.02 && away(b) < -0.02 && away(c) < -0.02) return // (under the plate nobody sees it)
    const A = long(a, b, FINE[l]), B = long(b, c, FINE[l]), C = long(c, a, FINE[l]); if (!A && !B && !C) return trunk(a, b, c, l); const ab = A ? middle(a, b, 0.5, 0) : 0, bc = B ? middle(b, c, 0.5, 0) : 0, ca = C ? middle(c, a, 0.5, 0) : 0
    if (A && B && C) { finer(a, ab, ca, l); finer(ab, b, bc, l); finer(ca, bc, c, l); finer(ab, bc, ca, l) } else if (A && B) { finer(ab, b, bc, l); finer(a, ab, bc, l); finer(a, bc, c, l) } else if (B && C) { finer(bc, c, ca, l); finer(b, bc, ca, l); finer(b, ca, a, l) } else if (C && A) { finer(ca, a, ab, l); finer(c, ca, ab, l); finer(c, ab, b, l) }
    else if (A) { finer(a, ab, c, l); finer(ab, b, c, l) } else if (B) { finer(b, bc, a, l); finer(bc, c, a, l) } else { finer(c, ca, b, l); finer(ca, a, b, l) }
  }
  // two of the player's paints are cloth: its shirt and the edges of it
  const paintOf = i => { const r = tint[i * 4], g = tint[i * 4 + 1], b = tint[i * 4 + 2]; return abs(r - 0x2f) + abs(g - 0x6f) + abs(b - 0xd6) < 9 ? 1 : abs(r - 0xf4) + abs(g - 0xf4) + abs(b - 0xf2) < 7 ? 2 : 0 }
  // (an arm is always drawn as it is, however far away: so a robot's sleeves are never coarser than it, else it would come through them)
  const sleeves = [], triangles = (order, l) => {
    for (let t = 0; t < order.length; t += 3) {
      const a = order[t], b = order[t + 1], c = order[t + 2], p = part[a]; if (p !== part[b] || p !== part[c] || p === 1 || p > 3) continue; const y0 = pos[a * 3 + 1], y1 = pos[b * 3 + 1], y2 = pos[c * 3 + 1]
      if (small) { const q = paintOf(a), sleeve = p === 2, white = q === 2; if (!q || p === 3 || white && y0 < 0.44 || !sleeve && max(y0, y1, y2) < 0.29) continue; fan([a, b, c], sleeve || white ? 1 : 0, white ? 0 : 1, l); continue }
      if (p === 0) { if (max(y0, y1, y2) >= m.hem && min(y0, y1, y2) <= m.top && shell.of[a] !== shell.plate) finer(a, b, c, l); continue }
      if (l) continue; const from = out.order[0].length; s = side[a]; const x0 = pos[a * 3] * s, x1 = pos[b * 3] * s, x2 = pos[c * 3] * s; if (max(x0, x1, x2) < arms - 0.03 || min(x0, x1, x2) > end) continue
      let poly = cut([a, b, c], HOLE); poly = poly && cut(poly, END, cuffs[s], l); if (!poly) continue; const cuff = cut(poly, CUFFS), sleeve = rest; if (sleeve) fan(sleeve, 1, 1, l); if (cuff) fan(cuff, 1, 0, l); for (let i = from; i < out.order[0].length; i++) sleeves.push(out.order[0][i])
    }
  }
  triangles(body.order, 0); triangles(few, 1); out.order[1].push(...sleeves); out.order[2] = out.order[1].slice(); return out
}
// ---- colours
const lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b] }, light = h => { const [r, g, b] = lin(h); return r * 0.2126 + g * 0.7152 + b * 0.0722 }
export const readable = main => light(main) > 0.32 ? '#1d2433' : '#ffffff'
// a clearly lighter or darker one of the same colour: away from the number, so that this is easy to read on both
export const beside = main => { const [r, g, b] = lin(main), up = light(main) > 0.32, c = new T.Color().setRGB(...[r, g, b].map(v => up ? mix(v, 1, 0.36) : v * 0.36)); return '#' + c.getHexString() }
export function look(shirt, seed, body, to = Array.from({ length: 5 }, () => new T.Vector4())) {
  const { pattern = 'plain', colours, number = 0, crest = 0 } = shirt, m = measure(body), [a, b, c = b] = colours; to[0].set(...lin(a), PATTERNS[pattern] ?? 0); to[1].set(...lin(b), number); to[2].set(...lin(c), seed); to[3].set(m.hem, m.top - m.hem, m.tall, m.big); to[4].set(m.small, m.chest, m.little, crest); return to
}
