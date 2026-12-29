// SPDX-License-Identifier: Apache-2.0
// How much does a simple shape look like the fine one? Both are drawn here by numbers, from 13 sides and under one lamp, as small as they are
// on a good screen when the simple one takes over; then the pictures are compared point by point. A test asks it for every thing.
//   alike({ pos, nrm, rgb }, fine, few) → { diff, cover, side }      fine, few: triangles (three corners each). rgb: roots of linear light, 0 to 1
//      diff    how far apart the colours are, 0 to 1, the mean of all points that one of them has. Over 0.06 somebody sees it change
//      cover   how much of the outline is the same, 0 to 1
//      side    from which side it is worst, [turn, tip]: how much there
const { PI, abs, ceil, cos, floor, hypot, max, min, sin, sqrt } = Math, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// (the far shapes begin where somebody of 1.7 m is 85 points tall, which are 170 dots of a good screen)
export const DOT = 1.7 / 170, SIDES = [...Array.from({ length: 8 }, (_, i) => [i * PI / 4 + 0.2, 0.15]), ...Array.from({ length: 4 }, (_, i) => [i * PI / 2 + 0.6, 0.6]), [0.3, 1.4]]
const FINE = 4, BACK = [0.05, 0.05, 0.075]
// one picture: → [how many dots wide and high, colours, how much of each dot is covered]
export function drawn({ pos, nrm, rgb }, list, [turn, tip], { mid, reach }, dot1 = DOT) {
  const step = dot1 / FINE, d = [sin(turn) * cos(tip), sin(tip), cos(turn) * cos(tip)], r = [cos(turn), 0, -sin(turn)], u = cross(d, r), lamp = d.map((v, i) => v * 0.55 + u[i] * 0.7 + r[i] * 0.45), long = hypot(...lamp), N = ceil(2 * reach / dot1), W = N * FINE, deep = new Float32Array(W * W).fill(-1e9), hue = new Float32Array(W * W * 3), hit = new Uint8Array(W * W)
  const at = i => { const p = [0, 1, 2].map(a => pos[i * 3 + a] - mid[a]); return [(dot(p, r) + reach) / step, (dot(p, u) + reach) / step, dot(p, d)] }, light = i => { const n = [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]; return 0.35 + 0.65 * max(0, dot(n, lamp) / long / (hypot(...n) || 1)) }
  for (let t = 0; t < list.length; t += 3) {
    const [i, j, k] = [list[t], list[t + 1], list[t + 2]], a = at(i), b = at(j), c = at(k), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (area <= 1e-9) continue; const [la, lb, lc] = [light(i), light(j), light(k)], x0 = max(0, floor(min(a[0], b[0], c[0]) - 0.5)), x1 = min(W - 1, ceil(max(a[0], b[0], c[0]))), y0 = max(0, floor(min(a[1], b[1], c[1]) - 0.5)), y1 = min(W - 1, ceil(max(a[1], b[1], c[1])))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5, Y = y + 0.5, wa = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / area, wb = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / area, wc = 1 - wa - wb, o = y * W + x; if (wa < 0 || wb < 0 || wc < 0) continue; const z = a[2] * wa + b[2] * wb + c[2] * wc; if (z <= deep[o]) continue; deep[o] = z; hit[o] = 1; const l = la * wa + lb * wb + lc * wc; for (let q = 0; q < 3; q++) hue[o * 3 + q] = rgb[i * 3 + q] ** 2 * l }
  }
  const out = new Float32Array(N * N * 3), cover = new Float32Array(N * N), one = 1 / FINE ** 2; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = floor(y / FINE) * N + floor(x / FINE), p = y * W + x; cover[o] += hit[p] * one; for (let q = 0; q < 3; q++) out[o * 3 + q] += (hit[p] ? hue[p * 3 + q] : BACK[q]) * one } return [N, out.map(sqrt), cover]
}
export function frame({ pos }, lists, dot1 = DOT) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const l of lists) for (const i of l) for (let a = 0; a < 3; a++) { lo[a] = min(lo[a], pos[i * 3 + a]); hi[a] = max(hi[a], pos[i * 3 + a]) } return { mid: lo.map((v, a) => (v + hi[a]) / 2), reach: hypot(...lo.map((v, a) => hi[a] - v)) / 2 + dot1 } }
export function alike(shape, fine, few, dot1 = DOT) {
  const box = frame(shape, [fine, few], dot1); let sum = 0, dots = 0, same = 0, any = 0, worst = [0, null]
  for (const side of SIDES) { const [N, a, ca] = drawn(shape, fine, side, box, dot1), [, b, cb] = drawn(shape, few, side, box, dot1); let s = 0, n = 0; for (let o = 0; o < N * N; o++) { if (!ca[o] && !cb[o]) continue; n++; same += min(ca[o], cb[o]); any += max(ca[o], cb[o]); for (let q = 0; q < 3; q++) s += abs(a[o * 3 + q] - b[o * 3 + q]) / 3 } sum += s; dots += n; if (n && s / n > worst[0]) worst = [s / n, side] }
  return { diff: dots ? sum / dots : 0, cover: any ? same / any : 1, side: worst[1], worst: worst[0] }
}
