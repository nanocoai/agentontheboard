// SPDX-License-Identifier: Apache-2.0
// A leaf is told by few numbers: where it begins, how it is turned, how long and how wide it is, its colour and its light. Here
// it gets its shape: from far away two triangles folded along the middle, from close by twelve that bend. Pure numbers: the
// packer (tools/house/pack.mjs) uses the same file to look at what it wrote.
export const LENGTH = 1 / 250, WIDTH = 1 / 500 // metres in a step of the two bytes
const { sin, hypot, round, max, min } = Math
// how wide a leaf is at u (0 where it hangs, 1 its tip), and how far it bends up between the two
const wide = u => Math.pow(sin(Math.PI * Math.pow(u, 0.62)), 0.85) * (1 - 0.25 * u), bend = u => 0.42 * u * (1 - u)
const SHAPES = {
  few: { rows: [0.42], fold: 0.3 },
  near: { rows: [0.18, 0.45, 0.76], fold: 0.3 }
}
/** o: { n, pos (Float32: 3 a leaf), turn (Int8 ×4), size (Uint8 ×2), dye (Uint8 ×4), light (Uint8 × own), own, still: { velvet, thin, tile } }. mark(x, y, z): the number of the leaf that hangs there */
export function grow(o, rich, mark = () => 0) {
  const { rows, fold } = SHAPES[rich ? 'near' : 'few'], R = rows.length, mid = rich, per = 2 + R * (mid ? 3 : 2), tris = mid ? 4 + (R - 1) * 4 : 2, { n, own } = o, W = 8 + own, pos = new Float32Array(n * per * 3), nrm = new Int8Array(n * per * 4), all = new Uint8Array(n * per * W), idx = new Uint32Array(n * tris * 3), uv = rich ? new Float32Array(n * per * 2) : null, foot = rich ? new Float32Array(n * per * 4) : null
  let c = 0, t = 0; for (let i = 0; i < n; i++) { const mine = mark(o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2])
    let [x, y, z, w] = o.turn.subarray(i * 4, i * 4 + 4); const l = hypot(x, y, z, w) || 1; x /= l; y /= l; z /= l; w /= l
    // the leaf's own three directions: along, across, up
    const D = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], T = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], N = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)], L = o.size[i * 2] * LENGTH, B = o.size[i * 2 + 1] * WIDTH, first = c
    const put = (u, v) => {
      const a = u * L, b = v * wide(u) * B, h = Math.abs(v) * wide(u) * B * fold + bend(u) * L, lean = v * fold, along = -0.42 * (1 - 2 * u); for (let k = 0; k < 3; k++) { pos[c * 3 + k] = o.pos[i * 3 + k] + D[k] * a + T[k] * b + N[k] * h; nrm[c * 4 + k] = 0 }
      const q = [0, 1, 2].map(k => N[k] - T[k] * lean + D[k] * along), m = hypot(...q); for (let k = 0; k < 3; k++) nrm[c * 4 + k] = round(q[k] / m * 127); nrm[c * 4 + 3] = mine; const p = c * W; for (let k = 0; k < 4; k++) all[p + k] = o.dye[i * 4 + k]; if (rich && v === 0) for (let k = 0; k < 3; k++) all[p + k] = min(255, round(all[p + k] * 1.14 + 4)); all[p + 4] = o.still.thin; all[p + 5] = o.still.tile; all[p + 6] = o.still.velvet; all[p + 7] = 0; for (let k = 0; k < own; k++) all[p + 8 + k] = o.light[i * own + k]
      if (rich) { uv[c * 2] = u; uv[c * 2 + 1] = v * 0.5 + 0.5; foot[c * 4] = o.pos[i * 3]; foot[c * 4 + 1] = o.pos[i * 3 + 1]; foot[c * 4 + 2] = o.pos[i * 3 + 2] } return c++
    }, tri = (a, b, d) => { idx[t++] = a; idx[t++] = b; idx[t++] = d }
    put(0, 0); if (!mid) { put(rows[0], -1); put(rows[0], 1); put(1, 0); tri(first, first + 1, first + 3); tri(first, first + 3, first + 2); continue }
    for (const u of rows) { put(u, -1); put(u, 0); put(u, 1) } put(1, 0); const at = r => first + 1 + r * 3, end = first + per - 1; tri(first, at(0), at(0) + 1); tri(first, at(0) + 1, at(0) + 2)
    for (let r = 1; r < R; r++) for (let k = 0; k < 2; k++) { const p = at(r - 1) + k, q = at(r) + k; tri(p, q, p + 1); tri(p + 1, q, q + 1) } tri(at(R - 1), end, at(R - 1) + 1); tri(at(R - 1) + 1, end, at(R - 1) + 2)
  }
  return { n: n * per, pos, nrm, all, uv, foot, idx }
}
/** The numbers of one leaf from where it hangs, its tip and the point farthest to one side: { turn (4), long, wide }. up: which side is its face. */
export function told(from, tip, side, up) {
  const d = tip.map((v, k) => v - from[k]), L = hypot(...d) || 1e-6, D = d.map(v => v / L), s = side.map((v, k) => v - from[k]), along = s[0] * D[0] + s[1] * D[1] + s[2] * D[2]; let T = s.map((v, k) => v - D[k] * along), n = up.map((v, k) => v), b = hypot(...T); if (b < 1e-6) T = [D[1], D[2], D[0]]; const nd = n[0] * D[0] + n[1] * D[1] + n[2] * D[2]; n = n.map((v, k) => v - D[k] * nd); const m = hypot(...n) || 1; n = n.map(v => v / m)
  T = [n[1] * D[2] - n[2] * D[1], n[2] * D[0] - n[0] * D[2], n[0] * D[1] - n[1] * D[0]] // up × along
  const M = [D, T, n], tr = M[0][0] + M[1][1] + M[2][2]; let x, y, z, w; const at = (r, c) => M[c][r]
  if (tr > 0) { const q = Math.sqrt(tr + 1) * 2; w = q / 4; x = (at(2, 1) - at(1, 2)) / q; y = (at(0, 2) - at(2, 0)) / q; z = (at(1, 0) - at(0, 1)) / q } else if (at(0, 0) > at(1, 1) && at(0, 0) > at(2, 2)) { const q = Math.sqrt(1 + at(0, 0) - at(1, 1) - at(2, 2)) * 2; w = (at(2, 1) - at(1, 2)) / q; x = q / 4; y = (at(0, 1) + at(1, 0)) / q; z = (at(0, 2) + at(2, 0)) / q } else if (at(1, 1) > at(2, 2)) { const q = Math.sqrt(1 + at(1, 1) - at(0, 0) - at(2, 2)) * 2; w = (at(0, 2) - at(2, 0)) / q; x = (at(0, 1) + at(1, 0)) / q; y = q / 4; z = (at(1, 2) + at(2, 1)) / q } else { const q = Math.sqrt(1 + at(2, 2) - at(0, 0) - at(1, 1)) * 2; w = (at(1, 0) - at(0, 1)) / q; x = (at(0, 2) + at(2, 0)) / q; y = (at(1, 2) + at(2, 1)) / q; z = q / 4 }
  if (w < 0) { x = -x; y = -y; z = -z; w = -w } return { turn: [x, y, z, w], long: L, wide: max(0, b) }
}
export { wide as widthAt }
