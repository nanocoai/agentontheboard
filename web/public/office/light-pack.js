// The worked out light as small as it gets. Light lies calmly on a room, so a corner is told by how it differs from the corner
// before it, one channel after the other: the green of the first part, then how much more red and blue than green there is, then
// the next part. A difference that no eye sees is told as none (the writer decides, by all the light that falls there). What comes
// out is nearly all zeros, and the ordinary packing of the web (brotli) makes a fifth of it. Its bytes are 0 to 63 and 128 to
// 135: never a letter, so no check for words that do not belong in a file finds one by chance.
//   corners: for every corner `sides` times `parts` colours of 4 bytes (square roots; the fourth byte of the first is how much of
//   the sky and the room is open to it, the others mean nothing)
const put = (out, at, r) => { const z = r < 0 ? -2 * r - 1 : 2 * r; if (z < 64) { out[at++] = z; return at } out[at++] = 128 + (z >> 6); out[at++] = z & 63; return at }
const byte = v => v < 0 ? 0 : v > 255 ? 255 : v
// red and blue are told in coarser steps where there is much light
const STEP = Uint8Array.from({ length: 256 }, (_, g) => g < 72 ? 1 : g < 150 ? 2 : 3)
/** weights: for each part how much its red, green and blue count in a room (linear). share: which part of all the light at a
 *  corner may be wrong in one of its parts; own: which part of that part itself; open: the steps of the fourth byte */
export function packCorners(light, n, sides, parts, { weights, share = 0.012, own = 0.05, open = 6 }) {
  const J = sides * parts * 4, out = new Uint8Array(n * J * 2 + 16), all = new Float32Array(n * sides * 3); let at = 0
  for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) for (let k = 0; k < parts; k++) for (let c = 0; c < 3; c++) all[(i * sides + s) * 3 + c] += light[(i * sides + s) * parts * 4 + k * 4 + c] ** 2 * weights[k][c]
  for (let s = 0; s < sides; s++) for (let k = 0; k < parts; k++) {
    const o = (s * parts + k) * 4, G = new Uint8Array(n), free = (i, c) => { const v = Math.max(1, light[i * J + o + c]); return Math.min(share * all[(i * sides + s) * 3 + c] / (2 * v * weights[k][c]), own * v + 0.3) }; let v = 0
    for (let i = 0; i < n; i++) { let r = light[i * J + o + 1] - v; if (Math.abs(r) <= free(i, 1)) r = 0; v += r; G[i] = v; at = put(out, at, r) }
    // (against the green as it will be read, not as it was)
    for (const c of [0, 2]) { v = 0; for (let i = 0; i < n; i++) { const e = light[i * J + o + c] - G[i] - v; let r = 0; if (Math.abs(e) > free(i, c)) r = Math.round(e / STEP[G[i]]); v += r * STEP[G[i]]; at = put(out, at, r) } }
  }
  let v = 0; for (let i = 0; i < n; i++) { const r = Math.round(light[i * J + 3] / open) - v; v += r; at = put(out, at, r) } return out.slice(0, at)
}
/** Writes the colours into `to`: corner i begins at from + i * wide. Gives where in `src` the next one begins. */
export function readCorners(src, at, n, sides, parts, { open = 6 }, to, from = 0, wide = sides * parts * 4) {
  const end = from + n * wide; let v = 0, z = 0
  for (let c = 0; c < sides * parts; c++) {
    const o = from + c * 4, stop = end + c * 4; v = 0
    for (let i = o; i < stop; i += wide) { z = src[at++]; if (z > 63) z = (z - 128 << 6) + src[at++]; v += z & 1 ? -(z + 1 >> 1) : z >> 1; to[i + 1] = v; to[i + 3] = 255 }
    for (let k = 0; k < 3; k += 2) { v = 0; for (let i = o; i < stop; i += wide) { const g = to[i + 1]; z = src[at++]; if (z > 63) z = (z - 128 << 6) + src[at++]; if (z) v += (z & 1 ? -(z + 1 >> 1) : z >> 1) * STEP[g]; to[i + k] = byte(g + v) } }
  }
  v = 0; for (let i = from + 3; i < end; i += wide) { z = src[at++]; if (z > 63) z = (z - 128 << 6) + src[at++]; v += z & 1 ? -(z + 1 >> 1) : z >> 1; to[i] = byte(v * open) } return at
}
// The points in the air: pictures of w x h x d with 4 bytes a point (the fourth means nothing). `X`, `Y`: the size of one zone and one
// direction in it: a point is told by its neighbours before it in x, y and z, within the same zone and direction
const guess = (a, b, c) => { const hi = a > b ? a : b, lo = a > b ? b : a; return c >= hi ? lo : c <= lo ? hi : a + b - c }
const before = (V, i, x, y, z, w, wh) => { if (!z) return x ? y ? guess(V[i - 1], V[i - w], V[i - w - 1]) : V[i - 1] : y ? V[i - w] : 0; const d = V[i - wh]; if (!x && !y) return d; const s = x ? y ? guess(V[i - 1], V[i - w], V[i - w - 1]) : V[i - 1] : V[i - w], t = x ? y ? guess(V[i - wh - 1], V[i - wh - w], V[i - wh - w - 1]) : V[i - wh - 1] : V[i - wh - w]; return byte(d + s - t) }
export function packAir(light, w, h, d, X, Y, { weights, share = 0.03, own = 0.08, colour = 2 }) {
  const n = w * h * d, parts = light.length, G = new Int16Array(n), V = new Int16Array(n), all = new Float32Array(n * 3), told = []
  for (let k = 0; k < parts; k++) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) all[i * 3 + c] += light[k][i * 4 + c] ** 2 * weights[k][c]
  for (let k = 0; k < parts; k++) {
    const l = light[k], out = new Uint8Array(n * 6 + 16), free = (i, c) => { const v = Math.max(1, l[i * 4 + c]); return Math.min(share * all[i * 3 + c] / (2 * v * weights[k][c]), own * v + 0.5) }; let at = 0
    for (const c of [1, 0, 2]) for (let z = 0, i = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const A = c === 1 ? G : V, want = c === 1 ? l[i * 4 + 1] : (l[i * 4 + c] - G[i]) / colour + 128, g = before(A, i, x % X, y % Y, z, w, w * h), e = want - g, r = Math.abs(e) <= free(i, c) / (c === 1 ? 1 : colour) ? 0 : Math.round(e); A[i] = g + r; at = put(out, at, r) }
    told.push(out.slice(0, at))
  } return told
}
export function readAir(src, at, w, h, d, X, Y, { colour = 2 }) {
  const n = w * h * d, to = new Uint8Array(n * 4), G = new Int16Array(n), V = new Int16Array(n)
  for (const k of [1, 0, 2]) { const A = k === 1 ? G : V; for (let z = 0, i = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let q = src[at++]; if (q > 63) q = (q - 128 << 6) + src[at++]; const v = A[i] = before(A, i, x % X, y % Y, z, w, w * h) + (q & 1 ? -(q + 1 >> 1) : q >> 1); if (k === 1) { to[i * 4 + 1] = v; to[i * 4 + 3] = 255 } else to[i * 4 + k] = byte(G[i] + (v - 128) * colour) } } return [to, at]
}
