// SPDX-License-Identifier: Apache-2.0
// The workshop for what stands in a room of one's own: the one of the house (../house/kit.js), and what those things need besides.
//   part('lid', [x, y, z], make)   what is made in there moves by itself, around that place (public/home/play.js moves it)
//   clear(make)                    glass, water, flames: drawn last, one looks through it
//   lamp([x, y, z], colour, power, { size, to, wide, own })   it lights the room (public/home/trace.js)
//   seat([x, y, z], turn, how, { from })   where a robot sits, lies, slides…; from: where it stands before
//   top([x0, z0, x1, z1], y)       small things can stand up there
//   path('slide', points)          a way along it: the middle of a chute, where one sits
// Everything in metres; a thing stands on [0, 0, 0] and looks to +z. Pure numbers: no browser.
import { TAU, bench, clamp, curve, hex, mix, mix3, smooth, unit, wave } from '../house/kit.js'
import { K } from '../../public/home/kinds.js'
import { CELLS, uvOf } from '../../public/home/prints.js'
export { CELLS, K, TAU, clamp, curve, hex, mix, mix3, smooth, unit, uvOf, wave }
const { abs, cos, hypot, max, min, PI, sin } = Math
export function workshop({ fine = 1, seed = 1, cut = 0.24 } = {}) {
  const k = bench({ fine, seed, cut }), { S, at, put, way, P, sheet, board, tube, turned, ball, outline } = k, info = { parts: [], lamps: [], seats: [], tops: [], paths: {} }, tags = []; let now = { part: 0, clear: 0 }
  // every corner carries the number of its part, and whether one looks through it
  const flush = () => { const n = S.pos.length / 3, t = now.part | now.clear << 8; while (tags.length < n) tags.push(t) }, within = (more, make) => { flush(); const was = now; now = { ...now, ...more }; try { return make() } finally { flush(); now = was } }
  const round3 = p => p.map(v => +v.toFixed(4)), turnOf = () => { const z = way([0, 0, 1]); return Math.atan2(z[0], z[2]) }
  const part = (name, p, make) => { let i = info.parts.findIndex(q => q.name === name); if (i < 0) { info.parts.push({ name, at: round3(put(p)) }); i = info.parts.length - 1 } return within({ part: i + 1 }, make) }, clear = make => within({ clear: 1 }, make)
  const lamp = (p, colour, power, { to = null, wide = 0.5, size = 0.12, own = 0.35, name } = {}) => info.lamps.push({ at: round3(put(p)), rgb: round3(hex(colour).map(v => v * power)), size, own, ...(to && { to: round3(way(unit(to))), wide }), ...(name && { name }) })
  const seat = (p, turn, how, { from = null, ...more } = {}) => info.seats.push({ at: round3(put(p)), turn: +(turnOf() + turn).toFixed(3), how, ...(from && { from: round3(put(from)) }), ...more }), top = ([x0, z0, x1, z1], y) => info.tops.push(round3([x0, z0, x1, z1, y])), path = (name, pts) => { info.paths[name] = pts.map(q => round3(put(q))) }
  // ---- paints
  const cloudy = (c, more, size = 3) => { const a = hex(c); return q => { const w = 1 + more * wave(q[0] * size + q[1] * size * 0.4, q[2] * size * 1.1 + q[1] * size * 0.7, 3) + more * 0.5 * wave(q[0] * size * 3.1 + 7, (q[1] + q[2]) * size * 2.7, 5); return a.map(v => v * w) } }
  const paint = (c, o = {}) => P('plain', c, { rough: 0.42, coat: 0.45, ...o }), glow = (c, power = 1, o = {}) => P('glow', c, { rough: min(1, power / 12), soft: 1, ...o })
  const p = {
    oak: P('oak', '#c1986a', { rough: 0.5, coat: 0.2 }), pale: P('oak', '#d6b98f', { rough: 0.55, coat: 0.12 }), walnut: P('oak', '#7c553b', { rough: 0.45, coat: 0.25 }), dark: P('oak', '#4d3628', { rough: 0.48, coat: 0.22 }), ply: P('ply', '#d2b083', { rough: 0.62, coat: 0.08 }),
    cream: paint('#efe4d0'), white: paint('#f3eee4', { rough: 0.35 }), ink: paint('#2a2c31', { rough: 0.4 }), black: P('plain', '#232427', { rough: 0.45, metal: 0.45 }), rubber: P('plain', '#26262a', { rough: 0.8 }),
    red: paint('#c8432f'), rust: paint('#bf5b38'), orange: paint('#e07b34'), mustard: paint('#dda338'), yellow: paint('#f4c12c', { rough: 0.34, coat: 0.8 }), green: paint('#5f8a5b'), sage: paint('#8ba083'), teal: paint('#2f7d78'), sky: paint('#8db7cf'), blue: paint('#3d6f9e'), navy: paint('#2b425c'), blush: paint('#e3a894'), violet: paint('#7d6aa8'),
    steel: P('plain', '#c3c6ca', { rough: 0.32, metal: 1 }), brushed: P('plain', '#b4b7ba', { rough: 0.44, metal: 0.85 }), dull: P('plain', '#8f9498', { rough: 0.55, metal: 0.6 }), brass: P('plain', '#cf9f52', { rough: 0.26, metal: 1 }), copper: P('plain', '#c77f58', { rough: 0.24, metal: 1 }), gold: P('plain', '#e8b64e', { rough: 0.2, metal: 1 }),
    linen: P('linen', '#ece1cc', { rough: 0.9, soft: 0.4 }), cloth: c => P('linen', c, { rough: 0.86, soft: 0.5, tile: 0.26 }), wool: c => P('wool', c, { rough: 0.95, soft: 0.5, tile: 0.34 }), stone: P('stone', cloudy('#b3aea6', 0.05), { rough: 0.85 }), leather: P('plain', cloudy('#7d4a2d', 0.14, 5), { rough: 0.42, coat: 0.3 }),
    card: P('plain', cloudy('#c49a68', 0.05, 2), { rough: 0.93 }), paper: P('plain', '#f6f0e2', { rough: 0.92 }), soil: P('plain', '#35261c', { rough: 1 }), clay: P('plaster', '#bd7250', { rough: 0.85, tile: 0.6 }), coffee: P('plain', '#2a150b', { rough: 0.08, coat: 1, kind: K.liquid }), glass: P('plain', '#dfeeee', { rough: 0.04, coat: 1 }), dye: P('plain', '#ffffff', { rough: 0.4, coat: 0.5, kind: K.dye })
  }
  const leaf = (c, o = {}) => P('plain', c, { rough: 0.55, kind: K.leaf, ...o })
  // ---- what is written on it: a flat piece that looks to +z, its middle here. on: the paint under the letters
  const print = (cell, w, h, on = p.paper, { a = 1, b = 1, bow = null } = {}) => sheet((u, v) => [(u - 0.5) * w, (v - 0.5) * h, bow ? bow((u - 0.5) * w, (v - 0.5) * h) : 0], a, b, { ...on, kind: K.print, tile: 1 }, { uv: (_, u, v) => uvOf(cell, u, v) })
  // a screen: lines of code run over it. rows: how many lines, tone: the colour of the light
  const screen = (w, h, { rows = 16, tone = '#bfe3d0', power = 1.1, cols = rows * w / h } = {}) => sheet((u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0], 1, 1, P('plain', tone, { kind: K.screen, rough: power / 12, tile: 1 }), { uv: (_, u, v) => [u * cols, v * rows] })
  // small lights in rows: each blinks when it wants to
  const leds = (w, h, cols, rows, colours, { r = 0.012, power = 2.4, mode = 0.6 } = {}) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const c = Array.isArray(colours) ? k.pick(colours) : colours; at({ p: [cols > 1 ? (i / (cols - 1) - 0.5) * w : 0, rows > 1 ? (j / (rows - 1) - 0.5) * h : 0, 0] }, () => ball([r, r, r * 0.7], glow(c, power, { metal: mode, coat: k.rnd(), soft: 1 }), { sides: 6, rows: 4 })) } }
  // ---- shapes
  // one outline after the other from below to above: [[w, d, r, y], …] with round corners, closed above and below
  const loft = (list, paint, { closed = true, straight = 5, bend = 5, dish = 0, turn = 0 } = {}) => {
    const rings = list.map(([w, d, r, y]) => outline(w, d, min(r, w / 2 - 1e-3, d / 2 - 1e-3), straight, bend).map(q => [q[0], y, q[1]])), end = (ring, y, deep, up) => [0.66, 0.33, 0].map(t => ring.map(q => [q[0] * t, y - deep * (1 - t * t), q[2] * t])).slice(0).reverse()[up ? 'reverse' : 'slice'](), all = closed ? [...end(rings[0], list[0][3], 0, false), ...rings, ...end(rings.at(-1), list.at(-1)[3], dish, true)] : rings; void turn
    sheet((u, v) => all[Math.round(u * (all.length - 1))][Math.round(v * rings[0].length) % rings[0].length], all.length - 1, rings[0].length, paint, { wrapV: true, uv: q => [q[0] * k.big, (q[2] + q[1]) * k.big] })
  }
  // the cap of a key, its middle on the ground: broad below, a little smaller above, with a hollow for the finger
  const keycap = (w, d, h, paint, label = null, { size = 0.5, on = paint, slim = 0.8 } = {}) => {
    const e = min(w, d) * (1 - slim) / 2, r = min(w, d) * 0.13, W = w - e * 2, D = d - e * 2, dish = h * 0.09; loft([[w, d, r, 0], [w, d, r, h * 0.05], [mix(w, W, 0.55), mix(d, D, 0.55), r, h * 0.5], [W + 0.02, D + 0.02, r, h * 0.9], [W, D, r, h * 0.965], [W * 0.97, D * 0.97, r * 0.95, h]], paint, { dish, straight: 6 })
    if (label) { const [, , cw, ch] = CELLS[label], lw = min(W * 0.86, D * 0.86 * cw / ch) * size * 1.4, lh = lw * ch / cw; at({ p: [0, h + 0.001, 0], rx: -PI / 2 }, () => print(label, lw, lh, on, { a: 5, b: 4, bow: (x, y) => { const q = max(abs(x) / (W / 2), abs(y) / (D / 2)); return -dish * (1 - q * q) + 0.0035 } })) }
  }
  // a ring of small round heads
  const rivets = (n, r, y, size, paint, { from = 0, to = TAU } = {}) => { for (let i = 0; i < n; i++) { const a = mix(from, to, i / n); at({ p: [cos(a) * r, y, sin(a) * r] }, () => ball(size, paint, { sides: 7, rows: 5 })) } }
  // a pipe with a collar at both ends
  const pipe = (pts, r, paint, { smoothBy = 5, collar = 1.45, sides = 12 } = {}) => { tube(pts, r, paint, { sides, smoothBy }); if (collar) for (const [a, b] of [[pts[0], pts[1]], [pts.at(-1), pts.at(-2)]]) { const d = unit(b.map((v, i) => v - a[i])); tube([a, a.map((v, i) => v + d[i] * r * 0.9)], r * collar, paint, { sides }) } }
  // an instrument with a hand: it looks to +z
  const gauge = (r, name, rim = p.brass) => { at({ rx: PI / 2 }, () => turned([[0, 0], [r, 0], [r * 1.08, 0.012], [r * 1.08, 0.03], [r * 0.96, 0.034], [r * 0.95, 0.02], [0, 0.02]], rim, { sides: 26, per: 2 })); at({ p: [0, 0, 0.0215] }, () => print('gauge', r * 1.86, r * 1.86, p.paper)); part(name, [0, 0, 0.026], () => { at({ p: [0, r * 0.32, 0.027] }, () => board(r * 0.07, r * 0.86, 0.004, p.red, { soft: 0.001 })); at({ p: [0, 0, 0.027] }, () => ball([r * 0.1, r * 0.1, 0.008], p.ink, { sides: 10, rows: 6 })) }) }
  // cups and small things that one finds on every desk of a developer
  const mug = (c = '#e9e2d6', full = true) => { const m = paint(c, { rough: 0.24, coat: 0.8 }); turned([[0, 0], [0.04, 0], [0.046, 0.006], [0.05, 0.06], [0.05, 0.112], [0.047, 0.116], [0.044, 0.11], [0.043, 0.02], [0, 0.016]], m, { sides: 20, per: 2 }); tube([[0.048, 0.092, 0], [0.08, 0.09, 0], [0.085, 0.05, 0], [0.048, 0.032, 0]], 0.007, m, { sides: 7, smoothBy: 4 }); if (full) turned([[0.0445, 0.096], [0, 0.097]], p.coffee, { sides: 16, per: 1 }) }
  const laptop = (o = {}) => { board(0.36, 0.016, 0.25, p.brushed, { soft: 0.007 }); at({ p: [0, 0.0085, -0.02] }, () => board(0.31, 0.003, 0.12, p.ink, { soft: 0.001 })); at({ p: [0, 0.01, -0.12], rx: -0.32 }, () => { at({ p: [0, 0.122, 0] }, () => board(0.36, 0.24, 0.01, p.brushed, { soft: 0.004 })); at({ p: [0, 0.125, 0.0058] }, () => screen(0.33, 0.205, { rows: 13, ...o })) }) }
  const monitor = (w, h, o = {}) => { board(w, h, 0.03, p.ink, { soft: 0.012 }); at({ p: [0, 0, 0.0165] }, () => screen(w - 0.035, h - 0.035, { rows: Math.round(h * 44), ...o })); at({ p: [0, 0, -0.03] }, () => board(w * 0.45, h * 0.5, 0.04, p.ink, { soft: 0.015 })) }
  const end = () => { flush(); return { S, tags, info } }
  return Object.assign(k, { paints: p, paint, glow, leaf, cloudy, part, clear, lamp, seat, top, path, print, screen, leds, loft, keycap, rivets, pipe, gauge, mug, laptop, monitor, info, end })
}
