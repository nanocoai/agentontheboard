// SPDX-License-Identifier: Apache-2.0
// The three rooms one can buy, as they stand there: what one looks into (floor, back wall, left wall; front and right are open), what is around it, and
// the light of its day and of its evening. Three characters, not three sizes of one: The Container is painted steel with a work lamp; The Monolith is one block of dark
// concrete with a slit for the sun; The Cloud is a wooden platform over the clouds. Shapes are made by engine/craft.js, in metres:
// [0, 0, 0] is the corner at the back on the left, x goes to the right, z to the front.
import * as T from 'three/webgpu'
import { craft, mix } from '../engine/craft.js'
import { K } from './kinds.js'
const { abs, cos, max, min, PI, sin, hypot } = Math, TAU = PI * 2, RING = { x: 7.4, y: 4.15, z: 4.6, r: 1.9 }
// shapes of the workshop -> what the shaders of the furniture take (paint.js): one thing that stands there once
export function geometry(S, flat = false) {
  const n = S.pos.length / 3, more = new Uint8Array(n * 12), byte = v => Math.round(max(0, min(1, v)) * 255); for (let i = 0; i < n; i++) { const l = hypot(S.nrm[i * 3], S.nrm[i * 3 + 1], S.nrm[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) { more[i * 12 + a] = Math.round(S.nrm[i * 3 + a] / l * 126) + 127; more[i * 12 + 4 + a] = byte(Math.sqrt(max(0, S.col[i * 4 + a]))); more[i * 12 + 9 + a] = byte(S.surf[i * 4 + 1 + a]) } more[i * 12 + 3] = 255; more[i * 12 + 7] = byte(S.col[i * 4 + 3]); more[i * 12 + 8] = Math.round(S.surf[i * 4] * 15) * 17 }
  const g = new T.InstancedBufferGeometry(), rest = new T.InterleavedBuffer(more, 12); g.setAttribute('position', new T.BufferAttribute(new Float32Array(S.pos), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(S.uv), 2)); g.setAttribute('normal', new T.InterleavedBufferAttribute(rest, 4, 0, true)); g.setAttribute('tint', new T.InterleavedBufferAttribute(rest, 4, 4, true)); g.setAttribute('surf', new T.InterleavedBufferAttribute(rest, 4, 8, true)); g.setIndex(new T.BufferAttribute(n < 65535 ? Uint16Array.from(S.idx) : Uint32Array.from(S.idx), 1))
  if (!flat) { const one = new T.InstancedInterleavedBuffer(new Float32Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0]), 16); for (let i = 0; i < 4; i++) g.setAttribute('i' + i, new T.InterleavedBufferAttribute(one, 4, i * 4)) } g.instanceCount = 1; return g
}
// a piece of floor or wall: its corners say only where they are and which way they look; the rest is painted (paint.js: flat)
const plain = k => k.P('plain', '#ffffff')
const wallOf = (k, side, long, high, holes = []) => {
  // around the holes: columns of pieces
  const us = [...new Set([0, long, ...holes.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b), put = (u, v) => side === 'back' ? [u, v, 0] : [0, v, long - u]; for (let i = 0; i < us.length - 1; i++) { const a = us[i], b = us[i + 1], h = holes.find(q => q[0] <= a + 1e-6 && q[1] >= b - 1e-6), rows = h ? [[0, h[2]], [h[3], high]] : [[0, high]]; for (const [c, d] of rows) if (d - c > 1e-3) k.sheet((u, v) => put(side === 'back' ? mix(a, b, u) : long - mix(b, a, u), mix(c, d, v)), 1, 1, plain(k), { uv: () => [side === 'back' ? 1 : 2, 0] }) }
}
// painted steel, bent to and fro as every container is: the folds go away from the room
const folded = (k, side, long, high, { fold = 0.28, deep = 0.055 } = {}) => { const n = Math.round(long / fold), w = long / n, line = [0]; for (let i = 0; i < n; i++) line.push(...[0.18, 0.18, 0.34, 0.34, 0.68, 0.68, 0.84, 0.84].map(q => (i + q) * w), (i + 1) * w); const depth = u => { const q = (u / w) % 1; return q < 0.18 || q > 0.84 ? 0 : q < 0.34 ? (q - 0.18) / 0.16 : q > 0.68 ? (0.84 - q) / 0.16 : 1 }; for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1]; if (b - a < 1e-6) continue; const A = -deep * depth(a + 1e-6), B = -deep * depth(b - 1e-6); k.sheet((u, v) => side === 'back' ? [mix(a, b, u), v * high, mix(A, B, u)] : [mix(A, B, u), v * high, long - mix(a, b, u)], 1, 1, plain(k), { uv: () => [side === 'back' ? 1 : 2, 0] }) } }
export const PLACES = {
  container: {
    wide: 8, deep: 6, high: 3.1, walls: true, windows: [], outside: 'yard',
    flat(k) { k.sheet((u, v) => [v * 8, 0, u * 6], 1, 1, plain(k), { uv: () => [0, 0] }) },
    back(k, own) { own ? folded(k, 'back', 8, 3.1) : wallOf(k, 'back', 8, 3.1) }, left(k, own) { own ? folded(k, 'left', 6, 3.1) : wallOf(k, 'left', 6, 3.1) },
    // the frame: posts with their castings, beams, and one door that stands open
    build(k) {
      const { at, board, tube } = k, dye = k.P('plain', '#ffffff', { rough: 0.42, coat: 0.3, kind: K.dye }), dark = k.P('plain', '#2b2d30', { rough: 0.6, metal: 0.4 }), steel = k.P('plain', '#b9bcbf', { rough: 0.4, metal: 0.9 }), rubber = k.P('plain', '#1c1d1f', { rough: 0.8 }), post = 0.17, W = 8, D = 6, H = 3.1, F = 0.24, casting = (x, y, z) => at({ p: [x, y, z] }, () => { board(0.21, 0.15, 0.21, dye, { soft: 0.02 }); for (const [q, r] of [[[0, 0, 0.106], 0], [[0.106, 0, 0], PI / 2]]) at({ p: q, ry: r }, () => board(0.1, 0.06, 0.006, rubber, { soft: 0.002 })) })
      for (const [x, z, h] of [[-post / 2, -post / 2, H], [W + post / 2, -post / 2, H], [-post / 2, D + post / 2, H], [W + post / 2, D + post / 2, 0]]) { if (h) at({ p: [x, h / 2, z] }, () => board(post, h, post, dye, { soft: 0.02 })); casting(x, -F + 0.075, z); if (h) casting(x, H + 0.075, z) }
      // the beams under the floor and over the walls
      for (const [x, z, w, d] of [[W / 2, D + post / 2, W, post], [W / 2, -post / 2, W, post], [-post / 2, D / 2, post, D], [W + post / 2, D / 2, post, D]]) at({ p: [x, -F / 2 - 0.004, z] }, () => board(w, F, d, dye, { soft: 0.018 })); at({ p: [W / 2, H + 0.05, -post / 2] }, () => board(W, 0.12, post, dye, { soft: 0.018 })); at({ p: [-post / 2, H + 0.05, D / 2] }, () => board(post, 0.12, D, dye, { soft: 0.018 })); at({ p: [W / 2, -F / 2 - 0.03, D / 2] }, () => board(W, F - 0.08, D, dark, { soft: 0.01, hide: '+y' }))
      for (const x of [1.9, 2.9, 5.1, 6.1]) at({ p: [x, -F / 2, D + post - 0.002] }, () => board(0.34, 0.11, 0.012, rubber, { soft: 0.004 })) // where the fork of a truck goes in
      // the door: hinges, four bars, handles
      at({ p: [W + post, 0, -post * 0.6], ry: -0.22 }, () => { const w = 2.9; at({ p: [w / 2 + 0.05, H / 2, -0.02] }, () => { board(w, H - 0.04, 0.05, dye, { soft: 0.012 }); for (let i = 0; i < 5; i++) at({ p: [0, (i - 2) * 0.56, 0.032] }, () => board(w - 0.36, 0.3, 0.026, dye, { soft: 0.012 })); at({ p: [0, 0, 0.012] }, () => { for (const [x, y, a, b] of [[-w / 2 + 0.02, 0, 0.05, H - 0.02], [w / 2 - 0.02, 0, 0.05, H - 0.02], [0, H / 2 - 0.03, w, 0.05], [0, -H / 2 + 0.03, w, 0.05]]) at({ p: [x, y, 0] }, () => board(a, b, 0.07, rubber, { soft: 0.012 })) }) })
        for (const x of [0.75, 1.15, 1.95, 2.35]) { tube([[x, 0.03, 0.1], [x, H - 0.03, 0.1]], 0.017, steel, { sides: 10 }); for (const y of [0.16, 1.05, 2.05, H - 0.16]) at({ p: [x, y, 0.085] }, () => board(0.09, 0.06, 0.05, steel, { soft: 0.01 })); at({ p: [x, 1.35, 0.12], rz: x % 1 > 0.5 ? 0.06 : -0.06 }, () => { tube([[0, 0, 0], [0.13, 0, 0.012], [0.32, 0, 0.012]], 0.012, steel, { sides: 8, smoothBy: 3 }) }) } for (const y of [0.35, 1.2, 2, 2.75]) at({ p: [0, y, 0] }, () => tube([[0, -0.06, 0], [0, 0.06, 0]], 0.03, steel, { sides: 12 })) })
      // the lamp of a building site, on a hook, and its cable
      at({ p: [2.7, 0, 0.62] }, () => { const o = k.P('plain', '#e9772e', { rough: 0.45, coat: 0.4 }); tube([[0, H + 0.02, -0.62], [0, H + 0.16, -0.3], [0, H + 0.1, 0], [0, H - 0.08, 0]], 0.012, steel, { sides: 8, smoothBy: 5 }); k.turned([[0.012, H - 0.06], [0.03, H - 0.08], [0.035, H - 0.2], [0.05, H - 0.22]], o, { sides: 18, per: 2 }); at({ p: [0, H - 0.32, 0] }, () => k.ball([0.05, 0.075, 0.05], k.P('glow', '#ffd9a0', { rough: 0.95, soft: 1 }), { sides: 16, rows: 12 })); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; tube([[cos(a) * 0.05, H - 0.21, sin(a) * 0.05], [cos(a) * 0.095, H - 0.27, sin(a) * 0.095], [cos(a) * 0.09, H - 0.38, sin(a) * 0.09], [cos(a) * 0.02, H - 0.45, sin(a) * 0.02]], 0.0045, o, { sides: 5, smoothBy: 4 }) } for (const y of [0.29, 0.37]) tube(Array.from({ length: 21 }, (_, i) => [cos(i / 20 * TAU) * 0.096, H - y, sin(i / 20 * TAU) * 0.096]), 0.004, o, { sides: 5 }); tube([[0, H - 0.1, 0], [-0.4, H + 0.12, -0.5], [-1.4, H + 0.13, -0.6], [-2.4, H + 0.12, -0.62], [-2.62, H - 0.4, -0.6], [-2.62, 0.4, -0.6]], 0.01, rubber, { sides: 6, smoothBy: 8 }) })
    },
    lamps: evening => [{ at: [2.7, 2.72, 0.62], rgb: evening ? [6.4, 4.2, 2.25] : [0.7, 0.46, 0.25], size: 0.2, own: 0.18 }],
    day: { sky: { above: [0.78, 0.86, 1.0], side: [0.82, 0.8, 0.78], below: [0.4, 0.36, 0.32], glow: [0.3, 0.24, 0.16], open: [0.95, 0.95, 0.62] }, sun: { to: [0.62, 0.86, 0.72], colour: [2.5, 2.12, 1.62] }, exposure: 0.92, level: 0.6, top: '#cfdbe3', low: '#efe7da', ground: '#cfc6b8' },
    evening: { sky: { above: [0.05, 0.075, 0.15], side: [0.07, 0.08, 0.13], below: [0.03, 0.03, 0.045], glow: [0.02, 0.03, 0.05], open: [0.9, 0.9, 0.6] }, sun: { to: [0.66, 0.86, 0.62], colour: [0.1, 0.14, 0.24] }, exposure: 1.12, level: 0.28, top: '#1b2740', low: '#3a3f55', ground: '#5a5a62' }
  },
  monolith: {
    wide: 14, deep: 9, high: 6.4, walls: true, windows: [['left', 3.1, 3.62, 0.7, 5.7]], outside: 'plinth',
    flat(k) { k.sheet((u, v) => [v * 14, 0, u * 9], 1, 1, plain(k), { uv: () => [0, 0] }) }, back(k) { wallOf(k, 'back', 14, 6.4) }, left(k) { wallOf(k, 'left', 9, 6.4, [[3.1, 3.62, 0.7, 5.7]]) },
    build(k) {
      const { at, board } = k, c = k.P('stone', '#a89d8f', { rough: 0.85, tile: 2.4 }), brass = k.P('plain', '#c9973f', { rough: 0.28, metal: 1 }), W = 14, D = 9, H = 6.4, t = 0.62, z0 = 3.1, z1 = 3.62, y0 = 0.7, y1 = 5.7
      // one block: thick walls, their tops, the floor under it. (The faces one looks at are painted by themselves, a hair in front of these)
      at({ p: [W / 2 - t / 2, H / 2, -t / 2 - 0.004] }, () => board(W + t, H, t, c, { soft: 0.03 })); for (const [a, b, lo, hi] of [[-0.0, z0, 0, H], [z1, D, 0, H], [z0, z1, 0, y0], [z0, z1, y1, H]]) at({ p: [-t / 2 - 0.004, (lo + hi) / 2, (a + b) / 2] }, () => board(t, hi - lo, b - a, c, { soft: 0.004 })); at({ p: [W / 2 - t / 2, -0.35, D / 2 - t / 2] }, () => board(W + t, 0.692, D + t, c, { soft: 0.03 }))
      // brass around the slit, a line of it in the floor
      for (const z of [z0 + 0.008, z1 - 0.008]) at({ p: [-t / 2, (y0 + y1) / 2, z] }, () => board(t + 0.02, y1 - y0, 0.014, brass, { soft: 0.004 })); for (const y of [y0 + 0.008, y1 - 0.008]) at({ p: [-t / 2, y, (z0 + z1) / 2] }, () => board(t + 0.02, 0.014, z1 - z0, brass, { soft: 0.004 }))
      // a ring of light over the middle, on three wires that hang from nothing
      at({ p: [RING.x, RING.y, RING.z] }, () => { const R = RING.r, glow = k.P('glow', '#ffdcae', { rough: 0.55, soft: 1 }); k.sheet((u, v) => { const a = v * TAU, q = u * TAU; return [cos(a) * (R + 0.075 * cos(q)), 0.05 + 0.055 * sin(q), sin(a) * (R + 0.075 * cos(q))] }, 12, 96, brass, { wrapU: true, wrapV: true }); k.sheet((u, v) => { const a = v * TAU, q = -PI * u; return [cos(a) * (R + 0.062 * cos(q)), 0.012 + 0.05 * sin(q), sin(a) * (R + 0.062 * cos(q))] }, 8, 96, glow, { wrapV: true }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; k.tube([[cos(a) * R, 0.09, sin(a) * R], [cos(a) * R * 0.25, 6.4 - RING.y + 0.6, sin(a) * R * 0.25]], 0.006, brass, { sides: 5 }) } })
      // the small black one in the corner: nobody knows who put it there, or what it runs
      at({ p: [13.35, 0, 0.6], ry: -0.18 }, () => { const black = k.P('plain', '#0d0d0f', { rough: 0.2, coat: 0.9 }); at({ p: [0, 0.92, 0] }, () => board(0.82, 1.84, 0.2, black, { soft: 0.006 })); at({ p: [0.3, 0.12, 0.103] }, () => board(0.035, 0.035, 0.006, k.P('glow', '#ff6a3d', { rough: 0.7, metal: 0.8 }), { soft: 0.004 })) })
      // lamps that stand in the floor and wash the wall
      for (const x of [2.2, 7, 11.8]) at({ p: [x, 0.03, 0.34] }, () => { board(0.5, 0.06, 0.1, brass, { soft: 0.012 }); at({ p: [0, 0.031, 0] }, () => board(0.46, 0.006, 0.06, k.P('glow', '#ffd3a0', { rough: 0.6 }), { soft: 0.002 })) })
    },
    lamps: evening => [...[2.2, 7, 11.8].map(x => ({ at: [x, 0.12, 0.34], rgb: evening ? [3.2, 2.1, 1.15] : [1.1, 0.74, 0.42], to: [0, 0.97, -0.22], wide: 0.35, size: 0.2, own: 0.15 })), ...[0, 1, 2, 3].map(i => ({ at: [RING.x + cos(i * PI / 2 + 0.6) * RING.r, RING.y - 0.1, RING.z + sin(i * PI / 2 + 0.6) * RING.r], rgb: evening ? [2.3, 1.55, 0.88] : [1.25, 0.88, 0.52], size: 0.5, own: 0.25 }))],
    day: { sky: { above: [1.0, 0.92, 0.8], side: [0.92, 0.86, 0.78], below: [0.42, 0.38, 0.33], glow: [0.36, 0.28, 0.18], open: [0.95, 0.9, 0.6] }, sun: { to: [-0.8, 0.62, -0.34], colour: [6.2, 4.9, 3.2] }, exposure: 0.98, level: 0.52, top: '#cdd3d6', low: '#efe6d8', ground: '#c9c0b3' },
    evening: { sky: { above: [0.045, 0.06, 0.11], side: [0.07, 0.07, 0.1], below: [0.03, 0.03, 0.035], glow: [0.1, 0.05, 0.03], open: [0.7, 0.7, 0.5] }, sun: { to: [-0.8, 0.5, -0.34], colour: [0.5, 0.2, 0.12] }, exposure: 1.15, level: 0.22, top: '#1a1f2e', low: '#4b3f45', ground: '#3f3d40' }
  },
  cloud: {
    wide: 20, deep: 12, high: 5, walls: false, windows: [], outside: 'clouds',
    flat(k) { k.sheet((u, v) => [v * 20, 0, u * 12], 1, 1, plain(k), { uv: () => [0, 0] }) }, back() {}, left() {},
    build(k) {
      const { at, board, turned, tube } = k, white = k.P('plaster', '#efe7da', { rough: 0.7, tile: 1.4 }), wood = k.P('oak', '#a97f55', { rough: 0.6 }), W = 20, D = 12
      at({ p: [W / 2, -0.16, D / 2] }, () => board(W + 0.3, 0.312, D + 0.3, wood, { soft: 0.05 })); for (let i = 0; i < 9; i++) at({ p: [i / 8 * (W - 0.6) + 0.3, -0.44, D / 2] }, () => board(0.24, 0.26, D - 0.3, wood, { soft: 0.03 }))
      // columns along the back. The third one did not survive the last migration
      const C = [0.7, 5.35, 10, 14.65, 19.3]; C.forEach((x, i) => at({ p: [x, 0, 0.55] }, () => { const h = i === 2 ? 1.55 : 4.7, r = y => 0.34 - 0.05 * (y / 4.7) ** 1.6; at({ p: [0, 0.09, 0] }, () => board(1.02, 0.18, 1.02, white, { soft: 0.03 })); turned([[0.46, 0.18], [0.49, 0.24], [0.46, 0.31], [0.4, 0.34], [0.41, 0.4], [0.37, 0.44]], white, { sides: 40, per: 4 }); turned([[r(0), 0.44], [r(1.5), min(h, 1.5)], [r(3), min(h, 3.2)], [r(h), h]], white, { sides: 80, per: 4, flute: a => 1 - 0.035 * abs(sin(a * 10)) }); if (i === 2) k.sheet((u, v) => { const a = v * TAU, q = (1 - u) * r(h); return [cos(a) * q, h + 0.1 * sin(a * 3 + 1) * (1 - u) + 0.12 * u * sin(a), sin(a) * q] }, 3, 40, white, { wrapV: true, back: true }); else { turned([[0.31, h], [0.35, h + 0.05], [0.33, h + 0.1], [0.46, h + 0.22], [0.5, h + 0.26]], white, { sides: 40, per: 4 }); at({ p: [0, h + 0.34, 0] }, () => board(1.06, 0.16, 1.06, white, { soft: 0.03 })) } }))
      for (const [x, z, r] of [[9.2, 1.45, 0.24], [10.9, 1.25, 0.17], [10.35, 1.7, 0.11]]) at({ p: [x, r * 0.7, z], ry: x * 3, rz: 0.4 }, () => k.ball([r * 1.2, r, r], white, { sides: 12, rows: 8, shape: q => 1 + 0.16 * sin(q[0] * 7 + x) * cos(q[2] * 6) }))
      // small lamps on a wire, from column to column
      for (let i = 0; i < 4; i++) { if (i === 1 || i === 2) continue; const a = C[i], b = C[i + 1], P = t => [mix(a, b, t), 4.55 - 0.62 * 4 * t * (1 - t), 0.98]; tube(Array.from({ length: 17 }, (_, j) => P(j / 16)), 0.009, k.P('plain', '#4a443c', { rough: 0.8 }), { sides: 5 }); for (let j = 1; j < 8; j++) { const p = P(j / 8); at({ p: [p[0], p[1] - 0.075, p[2]] }, () => k.ball([0.042, 0.055, 0.042], k.P('glow', '#ffd59a', { rough: 0.75, soft: 1 }), { sides: 10, rows: 8 })) } } tube([[C[1], 4.55, 0.98], [7.4, 2.6, 0.9], [10, 1.68, 0.62], [12.6, 2.6, 0.9], [C[3], 4.55, 0.98]], 0.009, k.P('plain', '#4a443c', { rough: 0.8 }), { sides: 5, smoothBy: 8 })
      for (const [x, y] of [[6.3, 3.5], [7.4, 2.52], [8.7, 1.94], [11.3, 1.94], [12.6, 2.52], [13.7, 3.5]]) at({ p: [x, y, 0.88] }, () => k.ball([0.042, 0.055, 0.042], k.P('glow', '#ffd59a', { rough: 0.75, soft: 1 }), { sides: 10, rows: 8 }))
    },
    lamps: evening => [[3, 3.85], [7.4, 2.5], [12.6, 2.5], [17, 3.85]].map(([x, y]) => ({ at: [x, y, 0.95], rgb: evening ? [1.7, 1.1, 0.55] : [0.12, 0.08, 0.04], size: 0.5, own: 0.7 })),
    day: { sky: { above: [0.58, 0.72, 1.0], side: [0.96, 0.82, 0.76], below: [0.62, 0.62, 0.78], glow: [0.9, 0.56, 0.32], open: [1, 1, 1] }, sun: { to: [0.86, 0.6, 0.5], colour: [2.9, 2.1, 1.35] }, exposure: 0.86, level: 0.6, top: '#6f9fe0', low: '#ffd0b0', ground: '#fff0e2', shade: '#93a6d8' },
    evening: { sky: { above: [0.13, 0.13, 0.34], side: [0.42, 0.2, 0.28], below: [0.2, 0.13, 0.26], glow: [0.7, 0.26, 0.12], open: [1, 1, 1] }, sun: { to: [0.9, 0.24, 0.42], colour: [1.0, 0.36, 0.18] }, exposure: 1.1, level: 0.35, top: '#232350', low: '#e07a6a', ground: '#e39a8c', shade: '#3b3a78' }
  }
}
// everything of one place, ready to be drawn
export function shell(id) {
  const p = PLACES[id], made = f => { const k = craft({ cut: 0.4 }); f(k); return k.S.pos.length ? k.S : null }, S = { frame: made(k => p.build(k)), floor: made(k => p.flat(k)), backOwn: made(k => p.back(k, true)), back: made(k => p.back(k, false)), leftOwn: made(k => p.left(k, true)), left: made(k => p.left(k, false)) }
  return Object.fromEntries(Object.entries(S).map(([n, s]) => [n, s && geometry(s, n !== 'frame')]))
}
