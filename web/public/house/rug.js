// SPDX-License-Identifier: Apache-2.0
// The two woven rugs of a floor: 200 by 370 knots, every knot one colour, so slanted lines go in steps, as in real ones.
// There are a few patterns, and each floor has its own dyes (plan.js, styles.js). So a pattern is told as how much of the field's wool, of
// the cream one and of the dots is in a knot: a mix of these three stays right however small the rug is on the screen.
const { abs, floor, hypot, max, min, round, imul } = Math
export const NX = 200, NZ = 370
const FIELD = [1, 0, 0], DEEP = [0.7, 0, 0], LINE = [0.325, 0, 0], MID = [0.65, 0.35, 0], CREAM = [0, 1, 0], DOT = [0, 0, 1]
const WOOL = { cream: '#e8dfcb' }
const mod = (a, b) => ((a % b) + b) % b
export const PATTERNS = {
  kilim,
  // navy and cream, as on the shirts of sailors; one stripe is red
  stripes(i, j) { const e = min(i, NX - 1 - i, j, NZ - 1 - j); if (e < 5) return FIELD; const s = floor((j - 5) / 20); return (j - 5) % 20 < 9 ? (s === 9 ? DOT : FIELD) : CREAM },
  // one large shape in each square
  shapes(i, j) {
    const S = 62, x = (i - 7) / S, y = (j - 0) / S, a = floor(x), b = floor(y); if (i < 7 || a > 2) return DEEP; const u = x - a, v = y - b, q = (a * 5 + b * 3 + (b >> 1)) % 7, r = hypot(u - 0.5, v - 0.5), dark = (a + b) % 2, G = dark ? FIELD : CREAM, F = dark ? CREAM : FIELD
    return q === 0 ? r < 0.4 ? DOT : G : q === 1 ? hypot(u, v) < 0.94 ? F : G : q === 2 ? u + v < 1 ? DOT : G : q === 3 ? r < 0.42 ? v < 0.5 ? F : DEEP : G : q === 4 ? floor(u * 6) % 2 ? F : G : q === 5 ? hypot(1 - u, v) < 0.94 ? hypot(1 - u, v) < 0.46 ? G : DOT : G : r < 0.44 && r > 0.2 ? F : G
  },
  // the moon, night after night, and some stars
  moons(i, j) {
    const e = min(i, NX - 1 - i, j, NZ - 1 - j); if (e < 4) return DEEP; if (e < 7) return DOT; const w = 62, h = 60, a = floor((i - 7) / w), b = floor((j - 5) / h), u = (i - 7) - (a + 0.5) * w, v = (j - 5) - (b + 0.5) * h, r = hypot(u, v), n = a + b * 3, p = n / 17 * 2 - 1 /* new, full, new */
    if (r < 21) { const edge = (1 - 2 * (1 - abs(p))) * Math.sqrt(max(0, 441 - v * v)); return (p < 0 ? u > edge : u < -edge) ? CREAM : DEEP } if (r < 22.5) return DOT
    return mod(i * 7919 + j * 104729 + (i * j) % 97, 211) === 0 ? CREAM : FIELD
  },
  // squares, as on the floor of a laboratory
  checks(i, j) { const e = min(i, NX - 1 - i, j, NZ - 1 - j); if (e < 4) return DEEP; if (e < 8) return CREAM; return (floor((i - 8) / 23) + floor((j - 8) / 23.6)) % 2 ? CREAM : FIELD },
  // fans over fans
  fans(i, j) {
    const e = min(i, NX - 1 - i, j, NZ - 1 - j); if (e < 4) return DOT; if (e < 8) return DEEP; const R = 24, y = j - 8, row = floor(y / (R / 2)); for (let k = row + 2; k >= row - 1; k--) { const cy = k * R / 2, cx = (k % 2 ? R : 0) + round((i - 8 - (k % 2 ? R : 0)) / (2 * R)) * 2 * R, d = hypot(i - 8 - cx, y - cy); if (y <= cy && d < R) return d > R - 2 ? DOT : d > R - 9 ? FIELD : d > R - 11 ? DOT : d > R - 17 ? DEEP : d > 4 ? FIELD : DOT } return DEEP
  },
  // an old one from far away: borders, a large star in the middle, a quarter of it in every corner
  star(i, j) {
    const x = min(i, NX - 1 - i), z = min(j, NZ - 1 - j), e = min(x, z); if (e < 3) return DEEP; if (e < 6) return DOT; if (e < 20) { const t = mod(x < z ? j : i, 16) - 8, s = abs(t) + abs(e - 13); return s < 3 ? DOT : s < 6.5 ? CREAM : DEEP } if (e < 22) return CREAM; if (e < 25) return DOT
    const q = (cx, cz, w, h) => { const a = abs(i - cx) / w, b = abs(j - cz) / h; return max(a + b, max(a, b) * 1.32) }, m = q(NX / 2 - 0.5, NZ / 2 - 0.5, 72, 130), c = min(q(25, 25, 46, 62), q(NX - 26, 25, 46, 62), q(25, NZ - 26, 46, 62), q(NX - 26, NZ - 26, 46, 62)), ring = r => r < 0.16 ? DOT : r < 0.24 ? DEEP : r < 0.5 ? CREAM : r < 0.56 ? DOT : r < 0.9 ? DEEP : CREAM
    if (m < 1) return ring(m); if (c < 1) return ring(c); const f = abs(mod(i, 18) - 9) + abs(mod(j + (floor(i / 18) % 2) * 9, 18) - 9); return f < 2.5 ? DOT : FIELD
  }
}
function kilim(i, j) {
  const x = min(i, NX - 1 - i), z = min(j, NZ - 1 - j), e = min(x, z)
  if (e < 3) return DEEP
  if (e < 5) return LINE
  if (e < 15) { const t = x < z ? j : i, s = abs(((t % 12) + 12) % 12 - 6); return e - 5 < s * 1.55 ? CREAM : FIELD } // a band of small triangles
  if (e < 17) return LINE
  if (e < 23) return CREAM
  if (e < 25) return DEEP
  // the field: three columns of diamonds with steps, the middle one half a step further
  const w = NX - 50, col = floor((i - 25) / (w / 3)), cx = 25 + (col + 0.5) * w / 3, pz = 53.4, off = col === 1 ? pz / 2 : 0, cz = 25 + off + round((j - 25 - off) / pz) * pz, a = abs(i - cx), b = abs(j - cz), q = floor(a / 2) * 2 / 21 + floor(b / 3) * 3 / 24
  if (cz < 25 + 14 || cz > NZ - 25 - 14) return FIELD
  return q < 0.2 ? DOT : q < 0.36 ? LINE : q < 0.68 ? CREAM : q < 0.8 ? FIELD : q < 0.98 ? MID : FIELD
}
/** A pattern as a picture of NX by NZ points, 4 bytes each: field, cream, dots, and a wool that is never dyed quite evenly. */
export function woven(pattern = 'kilim') {
  const knot = PATTERNS[pattern]
  const out = new Uint8Array(NX * NZ * 4); let s = 7, shade = 0; const rnd = () => { s = imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 | 0; const t = imul(s ^ s >>> 14, 61 | s); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  for (let j = 0; j < NZ; j++) { if (j % 7 === 0) shade = shade * 0.55 + (rnd() - 0.5) * 0.09; for (let i = 0; i < NX; i++) { const k = knot(i, j), o = ((NZ - 1 - j) * NX + i) * 4; for (let c = 0; c < 3; c++) out[o + c] = round(k[c] * 255); out[o + 3] = max(0, min(255, round(128 * (1 + shade + (rnd() - 0.5) * 0.1)))) } }
  return out
}
// ---- what the light oven sees: the colours of one floor stand for all
const hex = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)
export const seen = (name, dye = name === 'rugA' ? '#a98468' : '#96957f', dot = '#cfa662') => { const c = [dye, WOOL.cream, dot].map(hex); return (u, v) => { const k = kilim(min(NX - 1, floor(u * NX)), min(NZ - 1, floor((1 - v) * NZ))); return [0, 1, 2].map(q => k[0] * c[0][q] + k[1] * c[1][q] + k[2] * c[2][q]) } }
export const plaidSeen = (u, v) => hex((floor(u * 7) + floor(v * 5)) % 2 ? '#7c7a5d' : '#a59a76')
