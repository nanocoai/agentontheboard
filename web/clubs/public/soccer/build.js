// SPDX-License-Identifier: Apache-2.0
// The station: a wheel in space with a pitch on the inside of its rim. Steps like mother of pearl with cushions in the colours of
// two teams, a roof of glass on white ribs with the floodlights at its edge, windows in the floor beside the goals, planters full
// of green on the rims, a hull of white plates outside. Numbers in, numbers out (engine/craft.js), so the page and the light
// tracer build the same place.
//   a: the angle round the ring, h: height over the grass (towards the axis), w: across. See rules.js.
import { TAU, craft, curve, hex, mix, unit } from '../engine/craft.js'
import { R as RING, W as HALF } from '../play/soccer.js'
const { PI, abs, cos, max, min, pow, sin, sqrt, hypot, round, floor } = Math
export { RING, HALF }
export const DEG = PI / 180, place = (a, h, w) => [(RING - h) * sin(a), (h - RING) * cos(a), w]
// The steps of the stands: eight rows. Ahead of you is always floor, so the windows are in the floor: a big one on both sides
// of each goal, a smaller one on the lines in the middle; and the circle in the middle is a round window itself: EYE metres wide.
export const ROWS = 8, STEP = [12, 0.8, 0.75, 0.58], rowW = k => STEP[0] + STEP[1] * k, rowH = k => STEP[2] + STEP[3] * k, RIM = [18.4, 19.2, 5.72]
export const WINDOW = 16 * DEG, GATE = 8 * DEG, EYE = 4.36
// the pieces of the stands: [from, to], the same on both sides; the aisles inside of each
export const BLOCKS = [0, 1, 2, 3].map(q => q % 2 ? [q * PI / 2 + GATE, (q + 1) * PI / 2 - WINDOW] : [q * PI / 2 + WINDOW, (q + 1) * PI / 2 - GATE]), AISLES = BLOCKS.flatMap(([a, b]) => [1, 2].map(i => mix(a, b, i / 3))), AISLE = 0.03
// the bench of a row: how far behind the edge it begins, how high it is, how thick its cushion
export const BENCH = [0.4, 0.09, 0.09]
export const RIBS = 20, ribAt = i => (i + 0.5) / RIBS * TAU
// a rib of the roof in its own plane: [across, height]
export const RIB = curve([[18.98, 5.3], [19.2, 6.4], [18.86, 7.6], [17.9, 8.5], [16.6, 9.0], [15.5, 9.12]], 6)
export const TIP = [15.5, 9.12], GLASS = [0.81, 1.75]
// The floodlights: at every second rib, left and right in turn, each aimed over the middle at the grass of the other half.
export const FLOODS = [1, -1].flatMap(s => Array.from({ length: RIBS }, (_, i) => i).filter(i => (i + (s > 0 ? 0 : 1)) % 2 === 0).map(i => ({ a: ribAt(i), s, from: place(ribAt(i), TIP[1] - 0.34, s * (TIP[0] - 0.1)), to: place(ribAt(i), 0, -s * 2.4) })))
// The sun stands over the open side. It was traced for one place; the station turns under it, slowly and always.
export const LOW = 33 * DEG, SUNS = [PI + 0.3], sunTo = a => [-sin(a) * sin(LOW), cos(a) * sin(LOW), cos(LOW)], SUN = [5.6, 3.45, 1.7]
// the colours of the cushions, from the first row to the last, one line for each side. The page gives those of the club's two teams
export const ROWHUE = [['#ff4b38', '#ff5b31', '#ff6e2a', '#ff8426', '#ff9a26', '#ffaf2b', '#ffc236', '#ffd248'], ['#4fe0b6', '#35c9c4', '#2f9fe0', '#3b74ea', '#4a55e2', '#5f42d6', '#7a40d4', '#9a4ad8']]
// the pitch as a grid of corners; its light goes into a picture (along the ring, across)
export const GRID = f => f < 1 ? [180, 36] : [320, 64]
// people who watch: [angle, height, across, side, row, number]
export function seats(apart = 0.52) {
  const out = []; let n = 0
  for (const s of [1, -1]) for (let k = 0; k < ROWS; k++) for (const [a0, a1] of BLOCKS) { const r = RING - rowH(k), many = floor((a1 - a0) * r / apart); for (let i = 0; i < many; i++) { const a = mix(a0, a1, (i + 0.5 + (k % 2) * 0.35) / (many + 0.35)); n++; if (AISLES.some(x => abs(x - a) * r < 0.56) || a * r - a0 * r < 0.34 || a1 * r - a * r < 0.34) continue; out.push([a, rowH(k), s * (rowW(k) + 0.2), s, k, n]) } }
  return out
}

// the edge of the white wall at the ends of the steps: [across, height]
export const CHEEK = curve([[STEP[0] - 0.42, 1.25], [STEP[0] + 0.3, 1.95], [15, 4.3], [18.4, 6.25], [19.2, 6.35]], 5)

export function build({ fine = 1, hues: cushions = ROWHUE } = {}) {
  const k = craft({ fine, seed: 3, cut: 0.6 }), { S, R, rnd, pick, P, vary, at, sheet, board, turned, tube, ball } = k, hull = craft({ fine, seed: 9, cut: 0.9 }), low = fine < 1, warm = []
  const shell = { ...P('plain', '#f0ece4', { rough: 0.36, coat: 0.45 }), kind: 11 }, shellCool = { ...P('plain', '#e4e7ec', { rough: 0.34, coat: 0.45 }), kind: 11 }, mural = { ...P('plain', '#f0ece4', { rough: 0.4, coat: 0.5 }), kind: 12 }, dark = P('plain', '#24282d', { rough: 0.46, metal: 0.5, coat: 0.25 }), steel = P('plain', '#b9bec3', { rough: 0.3, metal: 1 }), brass = P('plain', '#cfa055', { rough: 0.28, metal: 1 }), rubber = P('plaster', '#3b4046', { rough: 0.9, tile: 1.2 })
  const larch = ['#c08f58', '#b7844d', '#c99a63', '#ad7a45', '#d0a46d', '#bd8a52'], wood = (c, o = {}) => P('oak', c, { rough: 0.5, coat: 0.35, tile: 1.1, ...o }), glows = (c, s) => P('glow', c.map(sqrt), { rough: s / 12 })
  const on = (a, h, w, make, turn = 0, K = k) => K.at({ p: place(a, h, w), rz: a }, () => K.at({ ry: turn }, make)) // stands on the ring: x along, y up, z across
  const many = (a0, a1, r = 16) => max(1, Math.ceil(abs(a1 - a0) * r / (low ? 1 : 0.55)))
  // Two points close together at every corner of a line keep an edge sharp and still give it a fine shine.
  const edges = (line, b = 0.012) => line.flatMap((p, i) => { if (!i || i === line.length - 1) return [p]; const q = line[i - 1], r = line[i + 1], l = hypot(q[0] - p[0], q[1] - p[1]), m = hypot(r[0] - p[0], r[1] - p[1]), x = min(b, l * 0.4), y = min(b, m * 0.4); return [[mix(p[0], q[0], x / l), mix(p[1], q[1], x / l)], [mix(p[0], r[0], y / m), mix(p[1], r[1], y / m)]] })
  // A line [across, height] from the grass outwards and up, drawn along the ring. flip: its other side is the one that is seen.
  const along = (line, a0, a1, s, paint, { flip = false, K = k, sharp = 0.012, steps = 0 } = {}) => { const l = sharp ? edges(line, sharp) : line, m = l.length - 1; K.sheet((u, v) => { const [w, h] = l[round(v * m)]; return place(mix(a0, a1, u), h, s * w) }, steps || many(a0, a1), m, paint, { back: (s > 0) !== flip }) }
  // a bar along the ring with a closed outline; line runs so that its outside is on the left
  const bar = (line, a0, a1, s, paint, o) => along([...line, line[0]], a0, a1, s, paint, o)
  const box = (w0, w1, h0, h1) => [[w0, h0], [w0, h1], [w1, h1], [w1, h0]]
  // a flat wall across the ring at the angle a, under a line [across, height]; face: 1 looks along +a
  const wall = (line, base, a, s, paint, face) => { const m = line.length - 1; sheet((u, v) => { const [w, h] = line[round(u * m)]; return place(a, mix(base(w), h, v), s * w) }, m, 3, paint, { back: (s * face > 0) }) }

  // A floor of the whole ring with the two round holes in it: corners near the rim of a hole move onto it. h: how deep it lies
  const floorOf = (put, n, m, half, h, eye) => { const step = min(TAU * RING / n, 2 * half / m), out = [], hole = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { let a = i / n * TAU, w = (j / m * 2 - 1) * half; const c = a < PI ? PI / 2 : PI * 1.5, x = (a - c) * RING, r = hypot(x, w); hole.push(r < eye - step * 0.71); if (abs(r - eye) <= step * 0.71) { a = c + x / r * eye / RING; w = w / r * eye } out.push([a, w]); put(a, typeof h === 'function' ? h(w) : h, w, i / n) } const idx = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + m + 1; for (const t of [[p, p + 1, q], [p + 1, q + 1, q]]) if (!t.some(v => hole[v])) idx.push(...t) } return idx }
  // ==== the ground: only corners here, the page draws grass on it
  const pitch = { pos: [], nrm: [], col: [], uv: [], surf: [], idx: [], shadow: false }
  { const [n, m] = GRID(fine), c = hex('#5a7f33').map(x => x * 0.7); pitch.idx = floorOf((a, h, w, u) => { pitch.pos.push(...place(a, h, w)); pitch.nrm.push(-sin(a), cos(a), 0); pitch.col.push(...c, 0.9); pitch.uv.push(a * RING, w); pitch.surf.push(0, 0, 0, 0) }, n, m, HALF + 0.03, 0, EYE) }
  // ==== the eyes: a white rim that is the line of the circle, a shaft that opens outwards, and under the glass the seams of a ball
  for (const c of [PI / 2, PI * 1.5]) { const seam = P('plain', '#e9ebec', { rough: 0.35, coat: 0.5 }), sides = low ? 48 : 96, turn = (line, paint, back = false) => { const e = edges(line, 0.008), m = e.length - 1; sheet((u, v) => { const [r, h] = e[round(v * m)], q = u * TAU; return place(c + sin(q) * r / RING, h, cos(q) * r) }, sides, m, paint, { back }) }
    turn([[EYE + 0.1, -0.05], [EYE + 0.1, 0.02], [EYE - 0.09, 0.02], [EYE - 0.09, -0.12]], seam); turn([[EYE - 0.09, -0.12], [EYE + 0.02, -0.14], [EYE + 0.95, -2.1]], shell)
    const beam = (x0, w0, x1, w1, wide, h0, h1) => { const l = hypot(x1 - x0, w1 - w0), nx = -(w1 - w0) / l * wide / 2, nw = (x1 - x0) / l * wide / 2, sec = [[-1, h0], [-1, h1 - 0.012], [-0.86, h1], [0.86, h1], [1, h1 - 0.012], [1, h0]]; sheet((u, v) => { const [e, h] = sec[round(v * 5)]; return place(c + (mix(x0, x1, u) + nx * e) / RING, h, mix(w0, w1, u) + nw * e) }, max(2, round(l / 0.4)), 5, seam, { back: true }) }
    const five = Array.from({ length: 5 }, (_, i) => { const q = i / 5 * TAU; return [cos(q), sin(q)] }), six = [1.42, 2.75, 4.34]; five.forEach(([x, w], i) => { const [y, v] = five[(i + 1) % 5]; beam(x * six[0], w * six[0], y * six[0], v * six[0], 0.13, -0.5, -0.1); beam(x * six[0], w * six[0], x * six[1], w * six[1], 0.13, -0.5, -0.1); const q = [(x + y) / 2 / cos(PI / 5), (w + v) / 2 / cos(PI / 5)], far = (a, b) => [a[0] * six[1] + (b[0] - a[0]) * 0.72, a[1] * six[1] + (b[1] - a[1]) * 0.72]; for (const s of [1, -1]) { const t = (i / 5 + s * 0.052) * TAU, e = [cos(t) * six[2], sin(t) * six[2]]; beam(x * six[1], w * six[1], e[0], e[1], 0.13, -0.5, -0.1) } }) }

  // a cushion on a bench: round at its ends, a little fuller in the middle
  const pad = (a0, a1, w0, w1, h, s, paint) => { const U = low ? [0, 0.04, 0.96, 1] : [0, 0.015, 0.06, 0.5, 0.94, 0.985, 1], H = low ? [0.1, 1, 1, 0.1] : [0.05, 0.7, 1, 1.05, 1, 0.7, 0.05], d = w1 - w0, L = low ? [[0, 0], [0.02, 0.7], [0.2, 1], [0.95, 0.9]] : [[0.01, 0], [-0.03, 0.38], [0.0, 0.76], [0.1, 0.97], [0.3, 1.04], [0.65, 1.0], [0.9, 0.92], [1, 0.7]]; sheet((u, v) => { const i = round(u * (U.length - 1)), [x, y] = L[round(v * (L.length - 1))]; return place(mix(a0, a1, U[i]), h + y * BENCH[2] * H[i], s * (w0 + x * d)) }, U.length - 1, L.length - 1, paint, { back: s > 0 }) }
  for (const s of [1, -1]) {
    const hues = cushions[s > 0 ? 0 : 1], larchwood = o => wood(vary(pick(['#d9ab74', '#cf9f66', '#e0b582', '#c9975c']), 0.08), o)
    // ==== round the pitch: a low wall for the boards of light, a white edge, over it glass without a frame (drawn by the page)
    along([[11.045, -0.06], [11.045, 0.775]], 0, TAU, s, dark, { sharp: 0 }); along([[11.03, 0.762], [11.03, 0.812], [11.21, 0.812], [11.21, 0.1]], 0, TAU, s, shell)
    // ==== the walk behind it, boards of larch all the way round
    for (const [a0, a1] of BLOCKS) { const n = low ? 3 : 7; for (let j = 0; j < 3; j++) for (let e = 0; e < n; e++) { const w = 11.21 + j * 0.262, g = 0.003; along([[w, 0.09], [w, 0.142], [w + 0.254, 0.142], [w + 0.254, 0.09]], mix(a0, a1, (e + (j % 2) * 0.4) / (n + 0.4)) + g / 17, mix(a0, a1, (e + 1 + (j % 2) * 0.4) / (n + 0.4)) - g / 17, s, larchwood(), { sharp: 0.007 }) } }
    // ==== the steps: mother of pearl, on each a low bench with cushions; a line of light under every edge (drawn by the page)
    for (const [a0, a1] of BLOCKS) {
      const line = [[STEP[0], 0.1]]; for (let i = 0; i < ROWS; i++) line.push([rowW(i), rowH(i)], [rowW(i + 1), rowH(i)]); along(line, a0, a1, s, shell, { sharp: 0.018 })
      const cuts = [a0, ...AISLES.filter(a => a > a0 && a < a1), a1], [far, high] = BENCH
      for (let i = 0; i < ROWS; i++) { const r = RING - rowH(i), W0 = rowW(i), H0 = rowH(i)
        for (let c = 0; c + 1 < cuts.length; c++) {
          const from = cuts[c] + (c ? AISLE : 0.02), to = cuts[c + 1] - (c + 2 < cuts.length ? AISLE : 0.02), n = max(1, round((to - from) * r / (low ? 2.4 : 1.14))); along([[W0 + far, H0 - 0.01], [W0 + far, H0 + high], [W0 + 0.8, H0 + high]], from, to, s, shellCool, { sharp: 0.014 })
          for (const [a, f] of [[from, -1], [to, 1]]) wall([[W0 + far, H0 + high], [W0 + 0.8, H0 + high]], () => H0 - 0.01, a, s, shellCool, f)
          for (let e = 0; e < n; e++) { const g = 0.008 / r; pad(mix(from, to, e / n) + g, mix(from, to, (e + 1) / n) - g, W0 + far + 0.012, W0 + 0.775, H0 + high, s, P('linen', vary(hues[i], 0.09), { rough: 0.72, soft: 0.6, tile: 0.4 })) } }
        // the stairs in the aisles: one more step between two rows
        for (const a of cuts.slice(1, -1)) if (i + 1 < ROWS) { const d = 0.42 / r; along([[rowW(i + 1) - 0.32, H0 - 0.01], [rowW(i + 1) - 0.32, H0 + STEP[3] / 2], [rowW(i + 1) + 0.01, H0 + STEP[3] / 2]], a - d, a + d, s, shellCool, { steps: 2, sharp: 0.014 }); for (const f of [1, -1]) wall([[rowW(i + 1) - 0.32, H0 + STEP[3] / 2], [rowW(i + 1), H0 + STEP[3] / 2]], () => H0, a + f * d, s, shellCool, f) } }
      // the cheeks: a white wall at both ends that follows the steps, with a rail of larch
      for (const [a, f] of [[a0, -1], [a1, 1]]) { const top = CHEEK, d = 0.09 / 15, m = top.length - 1; wall(top, () => 0.1, a + f * d * 2, s, mural, f); wall(top.map(([w, h]) => [w, h]), w => max(0.1, rowH(min(ROWS - 1, max(0, floor((w - STEP[0]) / STEP[1])))) - 0.05), a, s, shell, -f)
        k.sheet((u, v) => { const [w, h] = top[round(u * m)], i = round(v * 5), [x, y] = [[0, -0.02], [-0.1, 0.02], [-0.1, 0.075], [2.1, 0.075], [2.1, 0.02], [2, -0.02]][i]; return place(a + f * d * x, h + y, s * w) }, m, 5, larchwood({ coat: 0.6, rough: 0.4 }), { back: f * s < 0 })
        for (const [w, h] of [[12.6, 0.5], [15, 0.5], [17.4, 0.5]]) warm.push({ at: place(a + f * 0.6 / 16.5, h, s * w), colour: [1, 0.74, 0.44], power: 0.9, size: 0.1 }) }
    }
    // ==== the rim: a wall behind the last row, a trough of earth, and the outer edge
    for (const [a0, a1] of BLOCKS) { along([[RIM[0], rowH(ROWS - 1)], [RIM[0], RIM[2]], [RIM[0] + 0.1, RIM[2]], [RIM[0] + 0.1, RIM[2] - 0.16]], a0, a1, s, shell); along([[RIM[0] + 0.1, RIM[2] - 0.12], [RIM[1] - 0.1, RIM[2] - 0.12]], a0, a1, s, P('stone', '#33291f', { rough: 0.98, tile: 0.9 }), { sharp: 0 }) }
    along([[RIM[1] - 0.1, RIM[2] - 0.16], [RIM[1] - 0.1, RIM[2]], [RIM[1], RIM[2]], [RIM[1] + 0.06, RIM[2] - 0.1]], 0, TAU, s, shell)
    // ==== the windows in the floor: a frame, a few slim bars, a rail at the outer edge, tubs for trees at the corners
    for (let g = 0; g < 4; g++) { const c = g * PI / 2, half = g % 2 ? GATE : WINDOW, bars = g % 2 ? 1 : 3
      for (const w of [11.27, 18.98]) along([[w - 0.06, -0.16], [w - 0.06, 0.06], [w + 0.06, 0.06], [w + 0.06, -0.16]], c - half, c + half, s, shell); along([[15.09, -0.12], [15.09, 0.035], [15.14, 0.035], [15.14, -0.12]], c - half, c + half, s, shellCool)
      for (let i = 0; i <= bars; i++) { const a = mix(c - half, c + half, i / bars), edge = i === 0 || i === bars, d = (edge ? 0.11 : 0.03) / RING; k.sheet((u, v) => { const [x, y] = [[-1, -0.16], [-1, 0.045], [-0.8, 0.06], [0.8, 0.06], [1, 0.045], [1, -0.16]][round(v * 5)]; return place(a + x * d, y, s * mix(11.2, 19.02, u)) }, 6, 5, edge ? shell : shellCool, { back: s < 0 }) }
      { const line = Array.from({ length: 9 }, (_, i) => [19.02 - cos(i / 8 * TAU) * 0.03, 1.12 + sin(i / 8 * TAU) * 0.03]); along(line, c - half, c + half, s, larchwood({ coat: 0.6, rough: 0.4 }), { sharp: 0 }) } for (let i = 0; i <= bars + 1; i++) on(mix(c - half + 0.012, c + half - 0.012, i / (bars + 1)), 0.06, s * 19.02, () => at({ p: [0, 0.52, 0] }, () => board(0.035, 1.04, 0.035, shellCool, { soft: 0.008 })))
      if (g % 2 === 0) for (const f of [1, -1]) for (const [da, w, r] of TUBS) on(c + f * da, 0.06, s * w, () => turned([[0, 0], [r * 0.72, 0], [r * 0.8, 0.03], [r * 0.98, 0.34], [r, 0.56], [r * 1.05, 0.6], [r * 1.03, 0.64], [r * 0.93, 0.62], [r * 0.9, 0.52], [0, 0.5]], shell, { sides: 28, per: 3 })) }
    // ==== the roof: slim white ribs that bend over the last rows, a ring at their tips that carries the light; glass between them (the page)
    const L = RIB.length - 1, tan = i => { const a = RIB[max(0, i - 1)], b = RIB[min(L, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
    for (let i = 0; i < RIBS; i++) { const a = ribAt(i), n = low ? 8 : 12, sec = Array.from({ length: n }, (_, j) => { const q = j / n * TAU, e = 0.72, p = x => Math.sign(x) * pow(abs(x), e); return [p(cos(q)), p(-sin(q))] })
      k.sheet((u, v) => { const j = round(u * L), [w, h] = RIB[j], [tw, th] = tan(j), [x, y] = sec[round(v * n) % n], thick = mix(0.17, 0.05, pow(u, 1.1)), wide = mix(0.075, 0.04, u), r = RING - h; return place(a + x * wide / r, h + y * thick * -tw, s * (w + y * thick * th)) }, L, n, shell, { wrapV: true, back: s > 0 })
      on(a, 5.62, s * 18.9, () => { board(0.24, 0.42, 0.42, shellCool, { soft: 0.05 }); for (const x of [-1, 1]) for (const y of [-0.1, 0.1]) at({ p: [x * 0.122, y, 0] }, () => ball([0.014, 0.026, 0.026], steel, { sides: 8, rows: 5 })) }) }
    along(Array.from({ length: 9 }, (_, i) => [TIP[0] - cos(i / 8 * TAU) * 0.06, TIP[1] + 0.03 + sin(i / 8 * TAU) * 0.06]), 0, TAU, s, shell, { sharp: 0 })
    // the floodlights: a white head with ten eyes, turned to the grass of the other half
    for (const f of FLOODS) if (f.s === s) on(f.a, TIP[1] - 0.3, s * (TIP[0] - 0.05), () => { at({ p: [0, 0.17, 0] }, () => board(0.07, 0.3, 0.07, shellCool, { soft: 0.015 })); at({ rx: s * 1.1 }, () => { board(1.16, 0.13, 0.46, shell, { soft: 0.05 }); for (let x = 0; x < 5; x++) for (const z of [-0.1, 0.1]) at({ p: [(x - 2) * 0.215, -0.062, z] }, () => ball([0.086, 0.022, 0.082], glows([0.94, 0.97, 1], 11), { sides: low ? 8 : 12, rows: 5 })) }) })
    // small warm lamps: behind the glass at the feet of the first row, under the rail of the rim, where they light the ribs from below
    for (let i = 0; i < 44; i++) { const a = i / 44 * TAU; warm.push({ at: place(a, 0.95, s * 11.7), colour: [1, 0.62, 0.3], power: 0.22, size: 0.1 }); warm.push({ at: place(a, 6.0, s * 18.45), colour: [1, 0.7, 0.42], power: 0.8, size: 0.1 }) }
  }
  // ==== the hull: white plates round everything, dark ribs in the gaps
  { const { sheet, board, at, P } = hull, white = P('plain', '#dfe2e4', { rough: 0.45, coat: 0.3 }), n = low ? 90 : 180, line = curve([[19.26, RIM[2] - 0.1], [19.42, 4.6], [19.3, 2.4], [18.3, 0.2], [16, -1.15], [13, -1.65], [11.2, -1.8], [6, -2.0], [0, -2.05], [-6, -2.0], [-11.2, -1.8], [-13, -1.65], [-16, -1.15], [-18.3, 0.2], [-19.3, 2.4], [-19.42, 4.6], [-19.26, RIM[2] - 0.1]], low ? 3 : 6), m = line.length - 1
    // over the windows it is open; there it ends in a white edge
    const mids = []; line.forEach((q, i) => { if (abs(q[0]) <= 11.21) mids.push(i) }); const plate = (a0, a1, i0, i1) => { const j = i1 - i0, c = max(1, round((a1 - a0) / TAU * n)); sheet((u, v) => { const [w, h] = line[i0 + round(v * j)]; return place(mix(a0, a1, u), h, w) }, c, j, white, { back: true, uv: (p, u, v) => [mix(a0, a1, u) / TAU, (i0 + v * j) / m] }) }
    const lo = mids[0], hi = mids.at(-1); for (const [a0, a1] of BLOCKS) { plate(a0, a1, 0, lo); plate(a0, a1, hi, m) }
    { const deep = w => -1.8 - 0.25 * (1 - (w / 11.2) ** 2), base = hull.S.pos.length / 3; hull.S.idx.push(...floorOf((a, h, w, u) => hull.corner(place(a, h, w), [sin(a), -cos(a), 0], hex('#dfe2e4'), white, u, 0.35 + 0.3 * (w / 22.4 + 0.5)), low ? 120 : 240, low ? 26 : 50, 11.2, deep, EYE + 0.86).map((_, i, l) => base + l[i - i % 3 + 2 - i % 3])) }
    for (const s of [1, -1]) { const w = s * 11.2, h0 = line[lo][1]; for (let g = 0; g < 4; g++) { const c = g * PI / 2, half = g % 2 ? GATE : WINDOW; sheet((u, v) => place(mix(c - half, c + half, u), mix(h0, 0, v), w), 8, 2, white, { back: s < 0, uv: (p, u, v) => [u * 0.1, 0.5 + v * 0.02] }) }
      for (const [a0, a1] of BLOCKS) for (const [a, f] of [[a0, -1], [a1, 1]]) { const part = line.filter(([x]) => s * x >= 11.2).sort((p, q) => abs(p[0]) - abs(q[0]) || p[1] - q[1]).filter(([, h]) => h < 0.1), e = part.length - 1; if (e > 0) sheet((u, v) => { const [x, h] = part[round(u * e)]; return place(a, mix(h, 0.12, v), x) }, e, 2, white, { back: s * f > 0, uv: (p, u, v) => [u * 0.06, 0.3 + v * 0.03] }) } }
    // the pitch rests on this: a dark floor under the grass, so that no light comes through
    { const tar = P('plain', '#1c1f22', { rough: 0.9 }), base = hull.S.pos.length / 3; hull.S.idx.push(...floorOf((a, h, w, u) => hull.corner(place(a, h, w), [-sin(a), cos(a), 0], hex('#1c1f22'), tar, u, 0.1), low ? 120 : 240, low ? 26 : 50, 11.2, -0.2, EYE + 0.05).map(i => i + base)) }
  }
  const sky = `let p = max(-d.z, 0.0); let q = max(d.z, 0.0); return vec3f(0.30, 0.46, 0.62) * (pow(p, 3.0) * 1.15 + 0.035) + vec3f(0.42, 0.2, 0.34) * pow(p, 1.5) * 0.35 + vec3f(1.0, 0.55, 0.3) * pow(q, 6.0) * 0.25;`
  // the light in the axis: whatever floats there shines on everybody. Its colour is the page's business (a goal, a storm, a feast)
  const heart = Array.from({ length: 24 }, (_, i) => { const a = i * 2.399963, w = (i + 0.5) / 24 * 18 - 9; return { at: [sin(a) * 1.4, -cos(a) * 1.4, w], colour: [1, 1, 1], power: 20, size: 0.6 } })
  // every floodlight is two lamps: a narrow one that puts a pool of light on the grass, and a wide one round it
  const floods = FLOODS.flatMap(f => { const aim = unit(f.to.map((x, i) => x - f.from[i])); return [{ at: f.from, aim, tight: 80, colour: [0.93, 0.97, 1], power: 700, size: 0.3 }, { at: f.from, aim, tight: 6, colour: [0.86, 0.94, 1], power: 84, size: 0.3 }] })
  return {
    sets: { solid: S, pitch, hull: hull.S },
    light: { open: 4, calm: 2, parts: [{ name: 'sky', sky, cap: 0.6 }, { name: 'sun', sun: sunTo(SUNS[0]), colour: SUN, disc: 0.012 }, { name: 'floods', lamps: floods, cap: 3.2 }, { name: 'warm', lamps: warm, cap: 3 }, { name: 'heart', lamps: heart, cap: 5 }],
      grid: low ? { n: [49, 8, 18], h: [0.2, 2.05], w: [-18.7, 2.2] } : { n: [73, 11, 27], h: [0.15, 1.5], w: [-18.85, 1.45] } }
  }
}
// tubs for trees on a terrace: [angle from the middle, across, radius]
export const TUBS = [[0.236, 12.1, 0.4], [0.226, 17.9, 0.56]]
