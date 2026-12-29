// SPDX-License-Identifier: Apache-2.0
// The two woven rugs of every floor: 200 by 370 knots, every knot one colour, so slanted lines go in steps, as in real ones.
// All floors have the same pattern, each has its own dyes (plan.js). So the pattern is told as how much of the field's wool, of
// the cream one and of the dots is in a knot: a mix of these three stays right however small the rug is on the screen.
const { abs, floor, max, min, round, imul } = Math
export const NX = 200, NZ = 370
const FIELD = [1, 0, 0], DEEP = [0.7, 0, 0], LINE = [0.325, 0, 0], MID = [0.65, 0.35, 0], CREAM = [0, 1, 0], DOT = [0, 0, 1]
const WOOL = { cream: '#e8dfcb' }
export function knot(i, j) {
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
/** The pattern as a picture of NX by NZ points, 4 bytes each: field, cream, dots, and a wool that is never dyed quite evenly. */
export function woven() {
  const out = new Uint8Array(NX * NZ * 4); let s = 7, shade = 0; const rnd = () => { s = imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 | 0; const t = imul(s ^ s >>> 14, 61 | s); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  for (let j = 0; j < NZ; j++) { if (j % 7 === 0) shade = shade * 0.55 + (rnd() - 0.5) * 0.09; for (let i = 0; i < NX; i++) { const k = knot(i, j), o = ((NZ - 1 - j) * NX + i) * 4; for (let c = 0; c < 3; c++) out[o + c] = round(k[c] * 255); out[o + 3] = max(0, min(255, round(128 * (1 + shade + (rnd() - 0.5) * 0.1)))) } }
  return out
}
// ---- what the light oven sees: the colours of one floor stand for all
const hex = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)
export const seen = (name, dye = name === 'rugA' ? '#a98468' : '#96957f', dot = '#cfa662') => { const c = [dye, WOOL.cream, dot].map(hex); return (u, v) => { const k = knot(min(NX - 1, floor(u * NX)), min(NZ - 1, floor((1 - v) * NZ))); return [0, 1, 2].map(q => k[0] * c[0][q] + k[1] * c[1][q] + k[2] * c[2][q]) } }
export const plaidSeen = (u, v) => hex((floor(u * 7) + floor(v * 5)) % 2 ? '#7c7a5d' : '#a59a76')
