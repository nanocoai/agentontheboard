// SPDX-License-Identifier: Apache-2.0
// What one can put into a room of one's own, each piece a function of its own: it gets the workshop (kit.js) and makes one thing, in metres,
// on the floor at [0, 0, 0], looking to +z. What hangs on a wall has the wall at z = 0 and its own height. Prices and texts: things.json.
import { K, TAU, clamp, curve, hex, mix, mix3, smooth, uvOf, wave } from './kit.js'
import { BIG } from './things-big.js'
import { MORE } from './things-more.js'
const { abs, cos, hypot, max, min, PI, sin, sqrt } = Math
const own = {
  // ---- free: what everybody has
  'box-desk': k => {
    const { at, board, paints: p, print, paint } = k, tape = paint('#d8b777', { rough: 0.32, coat: 0.5 }), fold = k.P('plain', k.cloudy('#b98d5c', 0.06, 3), { rough: 0.95 })
    at({ p: [0, 0.32, 0], ry: 0.02 }, () => {
      board(0.9, 0.64, 0.6, p.card, { soft: 0.012 }); at({ p: [0, 0.3212, 0] }, () => board(0.075, 0.003, 0.604, tape, { soft: 0.001 })); for (const s of [-1, 1]) at({ p: [0, 0.235, s * 0.3012] }, () => board(0.075, 0.172, 0.003, tape, { soft: 0.001 }))
      at({ p: [0.02, -0.05, 0.3008], rz: PI + 0.02 }, () => print('sideup', 0.46, 0.23, p.card)); at({ p: [0.4508, -0.02, 0], ry: PI / 2, rz: PI }, () => print('sideup', 0.42, 0.21, p.card))
      for (const s of [-1, 1]) at({ p: [s * 0.45, -0.312, 0], rz: s * 0.05 }, () => at({ p: [s * 0.13, 0, 0] }, () => board(0.26, 0.007, 0.58, fold, { soft: 0.003 }))) // the flaps lie on the floor
    })
    at({ p: [-0.06, 0.65, 0.02], ry: PI + 0.12 }, () => k.laptop()); at({ p: [0.33, 0.643, -0.1], ry: 2.1 }, () => k.mug('#c8553d')); k.top([-0.42, -0.28, 0.42, 0.28], 0.643); k.seat([0, 0, -0.62], 0, 'work')
  },
  'folding-chair': k => {
    const { at, board, tube, paints: p, paint } = k, c = paint('#4f7d96', { rough: 0.38 }), r = 0.0125
    for (const s of [-1, 1]) { tube([[s * 0.205, 0.012, 0.215], [s * 0.205, 0.45, 0.0], [s * 0.205, 0.86, -0.2]], r, p.brushed, { sides: 9, smoothBy: 4 }); tube([[s * 0.18, 0.012, -0.24], [s * 0.18, 0.43, 0.14]], r, p.brushed, { sides: 9 }); for (const [z, x] of [[0.215, 0.205], [-0.24, 0.18]]) at({ p: [s * x, 0.012, z] }, () => k.ball([0.02, 0.016, 0.02], p.rubber, { sides: 9, rows: 6 })) }
    tube([[-0.18, 0.1, -0.16], [0.18, 0.1, -0.16]], r * 0.8, p.brushed, { sides: 8 }); tube([[-0.205, 0.1, 0.17], [0.205, 0.1, 0.17]], r * 0.8, p.brushed, { sides: 8 })
    at({ p: [0, 0.455, 0.0], rx: -0.03 }, () => k.plate(k.outline(0.4, 0.38, 0.05), 0.022, c, { soft: 0.01, rings: 5, dent: (x, z) => -0.012 * (1 - clamp(hypot(x, z) / 0.19) ** 2) })); at({ p: [0, 0.75, -0.146], rx: -0.44 }, () => at({ rx: PI / 2 }, () => k.plate(k.outline(0.4, 0.19, 0.05), 0.018, c, { soft: 0.008 })))
    k.seat([0, 0.45, 0.02], 0, 'sit', { from: [0, 0, 0.55] })
  },
  todo: k => {
    const { at, board, paints: p } = k, tape = k.paint('#dcc38c', { rough: 0.4, coat: 0.3 })
    at({ p: [0, 1.5, 0.012], rz: -0.025 }, () => { k.sheet((u, v) => { const x = u - 0.5, y = v - 0.5; return [x * 0.42, y * 0.56, 0.004 + 0.03 * max(0, -y - 0.2) * max(0, x + 0.1) * 6] }, 6, 8, { ...p.paper, kind: K.print, tile: 1 }, { uv: (_, u, v) => uvOf('todo', u, v) }); for (const [x, y, a] of [[-0.2, 0.27, 0.7], [0.2, 0.27, -0.7], [-0.2, -0.27, -0.75]]) at({ p: [x, y, 0.008], rz: a }, () => board(0.1, 0.032, 0.002, tape, { soft: 0.0008 })) })
  },
  // ---- a few coins
  paper: k => { const c = k.paints.paper; k.at({ p: [0, 0.052, 0] }, () => k.ball(0.055, c, { sides: 16, rows: 12, shape: q => 1 + 0.14 * wave(q[0] * 5 + 3, q[1] * 5 + q[2] * 4) + 0.08 * wave(q[0] * 11, q[2] * 11 + q[1] * 9) })) },
  cone: k => {
    const o = k.paint('#e8612c', { rough: 0.5, coat: 0.25 }), w = k.paint('#f4f1ea', { rough: 0.5 }); k.loft([[0.42, 0.42, 0.05, 0], [0.42, 0.42, 0.05, 0.03], [0.39, 0.39, 0.05, 0.042]], o)
    const R = y => mix(0.15, 0.028, (y - 0.04) / 0.58), ring = (a, b, c) => k.turned([[R(a) + 0.002, a], [R(b) + 0.002, b]], c, { sides: 26, per: 2 }); ring(0.04, 0.2, o); ring(0.2, 0.31, w); ring(0.31, 0.42, o); ring(0.42, 0.51, w); k.turned([[R(0.51) + 0.002, 0.51], [0.031, 0.61], [0.026, 0.622], [0.018, 0.618], [0.014, 0.5]], o, { sides: 26, per: 2 })
  },
  'pizza-box': k => {
    const { at, board, paints: p } = k, white = k.paint('#efe6d6', { rough: 0.8, coat: 0 }); at({ p: [0, 0.024, 0.02] }, () => { board(0.44, 0.006, 0.44, p.card, { soft: 0.002 }); for (const [x, z, w, d] of [[-0.218, 0, 0.005, 0.44], [0.218, 0, 0.005, 0.44], [0, 0.218, 0.44, 0.005]]) at({ p: [x, 0.02, z] }, () => board(w, 0.045, d, white, { soft: 0.002 })) }); at({ p: [0, 0.05, -0.2], rx: -1.85 }, () => { at({ p: [0, 0, 0.22] }, () => board(0.44, 0.006, 0.44, white, { soft: 0.002 })); at({ p: [0, -0.0036, 0.22], rx: PI / 2 }, () => k.print('pizza', 0.26, 0.26, white)) })
    // the last slice
    at({ p: [0.02, 0.03, 0.03], ry: 0.4 }, () => { const cheese = k.paint(q => mix3(hex('#e9b84e'), hex('#d98c35'), smooth(-0.2, 0.6, wave(q[0] * 40, q[2] * 40))), { rough: 0.35, coat: 0.4 }), a = 0.42; k.sheet((u, v) => { const r = 0.19 * u, t = (v - 0.5) * a * 2; return [sin(t) * r, 0.012 + 0.003 * wave(r * 60, t * 9), cos(t) * r - 0.1] }, 8, 8, cheese); k.tube(Array.from({ length: 7 }, (_, i) => { const t = (i / 6 - 0.5) * a * 2; return [sin(t) * 0.193, 0.014, cos(t) * 0.193 - 0.1] }), 0.014, k.paint('#c98f4d', { rough: 0.7, coat: 0.1 }), { sides: 9 }); for (const [x, z] of [[0.02, 0.05], [-0.03, 0.0], [0.035, -0.005], [0, -0.04]]) at({ p: [x, 0.0135, z] }, () => k.turned([[0, 0.004], [0.017, 0.003], [0.019, 0]], k.paint('#a8321f', { rough: 0.3, coat: 0.5 }), { sides: 12, per: 1 })) })
  },
  cactus: k => {
    const { at, paints: p } = k, g = k.P('plain', q => mix3(hex('#4d7d4c'), hex('#6f9f5f'), 0.5 + 0.5 * wave(q[1] * 9, q[0] * 9)), { rough: 0.6, soft: 0.35 }), rib = n => (u, a) => 1 + 0.09 * cos(a * n)
    k.turned([[0, 0], [0.1, 0], [0.105, 0.008], [0.135, 0.17], [0.15, 0.175], [0.15, 0.21], [0.128, 0.212], [0.122, 0.185]], p.clay, { sides: 26, per: 2 }); k.turned([[0.125, 0.19], [0, 0.196]], p.soil, { sides: 18, per: 1 })
    const arm = (pts, r) => { k.tube(pts, (u, a) => r * rib(9)(u, a) * sqrt(max(0.02, 1 - max(0, (u - 0.86) / 0.14) ** 2)), g, { sides: 36, smoothBy: 7 }) }; arm([[0, 0.17, 0], [0, 0.4, 0], [0.004, 0.72, 0]], 0.075); k.part('left', [-0.07, 0.38, 0], () => arm([[-0.05, 0.36, 0], [-0.15, 0.37, 0], [-0.18, 0.45, 0], [-0.18, 0.56, 0]], 0.042)); k.part('right', [0.07, 0.47, 0], () => arm([[0.05, 0.45, 0], [0.15, 0.46, 0], [0.18, 0.54, 0], [0.18, 0.66, 0]], 0.038))
    at({ p: [0.01, 0.725, 0.02] }, () => { for (let i = 0; i < 8; i++) at({ ry: i / 8 * TAU, rx: 0.5 }, () => at({ p: [0, 0.02, 0.03] }, () => k.ball([0.012, 0.005, 0.032], k.leaf('#e8647f'), { sides: 7, rows: 6 }))); k.ball([0.018, 0.014, 0.018], p.yellow, { sides: 9, rows: 6 }) })
  },
  plant: k => {
    const { paints: p } = k; k.turned([[0, 0], [0.2, 0], [0.21, 0.01], [0.27, 0.36], [0.285, 0.37], [0.285, 0.4], [0.25, 0.4], [0.245, 0.36]], k.paint('#e5ddcd', { rough: 0.5, coat: 0.25 }), { sides: 34, per: 2 }); k.turned([[0.247, 0.365], [0, 0.375]], p.soil, { sides: 20, per: 1 }); const green = ['#3f6f45', '#4d8150', '#35633f', '#5b8d55']
    for (let i = 0; i < 17; i++) { // big leaves with a fold in the middle, each on a bow of its own
      const a = i * 2.4 + 0.3, long = k.R(0.55, 1.0), up = k.R(0.85, 1.55) * (1 - i * 0.012), out = k.R(0.32, 0.72), x = cos(a), z = sin(a), top = [x * out, 0.38 + up, z * out], stem = curve([[x * 0.04, 0.36, z * 0.04], [x * out * 0.35, 0.38 + up * 0.62, z * out * 0.35], top], 5), c = k.leaf(k.vary(k.pick(green), 0.12), { rough: 0.42, coat: 0.25 }); k.tube(stem, u => mix(0.011, 0.006, u), k.leaf('#5f8a4d'), { sides: 6 })
      const w = long * 0.34, fall = k.R(0.45, 0.9); k.sheet((u, v) => { const s = v * 2 - 1, half = w * (sin(PI * min(1, u * 1.02)) ** 0.62) * (1 - 0.22 * u) * (1 + 0.05 * sin(u * 26 + s * 2)), l = u * long, d = sin(l * fall * 1.5) * 0.9, q = l * cos(l * fall * 0.6), y = -d * l * 0.55 + 0.06 * l + 0.1 * abs(s) * half * 2; return [top[0] + x * q - z * s * half, top[1] + y, top[2] + z * q + x * s * half] }, 9, 6, c, { back: false })
    }
  },
  enter: k => {
    const c = k.paint('#d9683f', { rough: 0.5, coat: 0.2 }); k.part('key', [0, 0, 0], () => { k.keycap(0.92, 0.92, 0.42, c, 'enter', { size: 0.62 }) }); k.seat([0, 0.41, 0.02], 0, 'sit', { from: [0, 0, 0.75] })
  },
  'not-found': k => {
    const { at, paints: p } = k, w = 1.3, h = 0.95; at({ p: [0, 1.62, 0.03] }, () => { frame(k, w, h, 0.085, p.gold); at({ p: [0, 0, -0.022] }, () => k.board(w - 0.1, h - 0.1, 0.004, k.P('plain', '#cfc7b8', { rough: 0.95 }), { soft: 0.001 })); k.tube([[-0.02, h * 0.36, -0.018], [0.0, h * 0.4, -0.012], [0.02, h * 0.36, -0.018]], 0.004, p.steel, { sides: 6 }) }) // a nail, and nothing on it
    at({ p: [0, 0.98, 0.012] }, () => { k.board(0.4, 0.105, 0.012, p.brass, { soft: 0.004 }); at({ p: [0, 0, 0.0068] }, () => k.print('notfound', 0.38, 0.095, p.brass)) })
  },
  'my-machine': k => {
    const { at, paints: p } = k, w = 1.36, h = 1.0; at({ p: [0, 1.62, 0.03] }, () => { frame(k, w, h, 0.1, p.gold, true); at({ p: [0, 0, -0.012] }, () => k.board(w - 0.12, h - 0.12, 0.01, p.linen, { soft: 0.002 })); at({ p: [0, 0, -0.005] }, () => k.print('works', 1.06, 0.742, p.paper)) }); k.lamp([0, 2.32, 0.32], '#ffd9a0', 0.32, { to: [0, -1, -0.32], wide: 0.35, own: 0.3 })
    // the small lamp that good pictures have
    k.tube([[0, 2.2, 0.01], [0, 2.32, 0.08], [0, 2.34, 0.24]], 0.009, p.brass, { sides: 8, smoothBy: 5 }); at({ p: [0, 2.33, 0.25], rz: PI / 2 }, () => { k.tube([[0, -0.24, 0], [0, 0.24, 0]], 0.03, p.brass, { sides: 14 }) }); at({ p: [0, 2.304, 0.246] }, () => k.board(0.44, 0.01, 0.022, k.glow('#ffe2b4', 3.2), { soft: 0.003 }))
  },
  floppy: k => {
    const { at, board, paints: p, print } = k, c = k.paint('#34465c', { rough: 0.45, coat: 0.3 }), y = 0.42
    // the disk itself lies flat; one corner is cut off, as it was
    const o = [[-0.56, -0.56], [0.48, -0.56], [0.56, -0.48], [0.56, 0.56], [-0.56, 0.56]].flatMap(([x, z], i, l) => { const [a, b] = l[(i + 1) % l.length]; return Array.from({ length: 10 }, (_, j) => { const X = mix(x, a, j / 10), Z = mix(z, b, j / 10), n = hypot(b - z, a - x); return [X, Z, (b - z) / n * 1, -(a - x) / n] }) }); k.at({ p: [0, y, 0] }, () => k.plate(o, 0.075, c, { soft: 0.014, rings: 6 }))
    at({ p: [0.02, y + 0.004, -0.33] }, () => { board(0.6, 0.012, 0.42, p.steel, { soft: 0.005 }); at({ p: [0.13, 0.0065, 0.01] }, () => board(0.14, 0.004, 0.3, c, { soft: 0.001 })) }); at({ p: [0, y + 0.003, 0.24], rx: -PI / 2 }, () => print('floppy', 0.84, 0.56, p.paper))
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.tube([[x * 0.4, y - 0.07, z * 0.4], [x * 0.47, 0, z * 0.47]], u => mix(0.026, 0.015, u), p.oak, { sides: 10 }) } k.top([-0.52, -0.52, 0.52, 0.52], y + 0.012)
  },
  bulb: k => {
    const { paints: p } = k; k.turned([[0, 0], [0.24, 0], [0.25, 0.012], [0.25, 0.04], [0.2, 0.055], [0.16, 0.06]], p.dark, { sides: 34, per: 2 }); k.turned(Array.from({ length: 23 }, (_, i) => [0.155 + 0.012 * cos(i * PI), 0.06 + i * 0.013]), p.brass, { sides: 30, per: 3 }); k.turned([[0.16, 0.34], [0.15, 0.37], [0.12, 0.38], [0, 0.38]], p.brass, { sides: 24, per: 2 })
    k.clear(() => k.turned([[0.145, 0.355], [0.15, 0.44], [0.22, 0.58], [0.335, 0.78], [0.375, 0.98], [0.335, 1.18], [0.2, 1.32], [0, 1.365]], p.glass, { sides: 34, per: 4 })); for (const s of [-1, 1]) k.tube([[s * 0.03, 0.37, 0], [s * 0.04, 0.62, 0], [s * 0.13, 0.86, 0]], 0.006, p.steel, { sides: 7, smoothBy: 4 })
    k.part('light', [0, 0.9, 0], () => k.tube(Array.from({ length: 41 }, (_, i) => { const t = i / 40; return [mix(-0.13, 0.13, t), 0.86 + 0.1 * abs(sin(t * PI * 3)), 0.035 * sin(t * PI * 6)] }), 0.009, k.glow('#ffb45c', 11, { soft: 0 }), { sides: 7 })); k.lamp([0, 0.95, 0], '#ffc27a', 1.5, { size: 0.3, own: 0.45, name: 'light' })
  },
  'bug-jar': k => {
    const { at, paints: p } = k; k.clear(() => k.turned([[0, 0.004], [0.095, 0.004], [0.11, 0.02], [0.112, 0.17], [0.1, 0.2], [0.082, 0.215], [0.082, 0.235]], p.glass, { sides: 28, per: 3 })); k.turned([[0, 0.012], [0.1, 0.012], [0.1, 0.03], [0, 0.034]], k.P('plain', k.cloudy('#6d8a4d', 0.3, 40), { rough: 1 }), { sides: 20, per: 1 }); k.tube([[-0.05, 0.03, 0.01], [-0.02, 0.09, 0], [0.04, 0.14, 0.02], [0.05, 0.18, 0]], 0.004, p.walnut, { sides: 6, smoothBy: 4 }); k.tube([[-0.01, 0.1, 0.003], [-0.045, 0.14, -0.02]], 0.003, p.walnut, { sides: 5 })
    k.part('lid', [0, 0.235, 0], () => { k.turned([[0.09, 0.228], [0.093, 0.23], [0.093, 0.258], [0.086, 0.264], [0, 0.265]], p.brass, { sides: 28, per: 2 }) }); at({ p: [0, 0.1, 0.1125] }, () => k.sheet((u, v) => { const a = (u - 0.5) * 1.1; return [sin(a) * 0.114, (v - 0.5) * 0.047, cos(a) * 0.114 - 0.1125] }, 8, 1, { ...p.paper, kind: K.print, tile: 1 }, { uv: (_, u, v) => uvOf('bugs', u, v) })); k.lamp([0, 0.13, 0], '#b8ff7a', 0.09, { size: 0.1, own: 0.2 })
    for (let i = 0; i < 6; i++) { const q = [k.R(-0.06, 0.06), k.R(0.06, 0.18), k.R(-0.06, 0.06)]; k.part('bug' + i, q, () => at({ p: q }, () => { k.ball([0.0075, 0.0065, 0.01], k.glow('#c6ff6b', 7, { metal: 0.2, coat: i / 6 }), { sides: 8, rows: 6 }); at({ p: [0, 0.002, 0.009] }, () => k.ball(0.005, p.ink, { sides: 7, rows: 5 })); for (const s of [-1, 1]) at({ p: [s * 0.007, 0.007, 0], rz: s * 0.5 }, () => k.ball([0.009, 0.001, 0.006], p.white, { sides: 7, rows: 4 })) })) }
  },
  collector: k => {
    const { at, paints: p } = k, c = k.paint('#f0ece2', { rough: 0.3, coat: 0.7 }), a = k.paint('#2f7d78'); k.turned([[0, 0.02], [0.2, 0.02], [0.225, 0.035], [0.228, 0.08], [0.215, 0.105], [0.18, 0.115], [0, 0.117]], c, { sides: 38, per: 3 }); k.turned([[0.2285, 0.05], [0.232, 0.058], [0.232, 0.072], [0.2285, 0.08]], p.ink, { sides: 38, per: 1 })
    // the bin it carries, with its lid
    k.turned([[0, 0.116], [0.105, 0.116], [0.125, 0.28], [0.13, 0.285], [0.122, 0.288], [0.1, 0.14], [0, 0.135]], a, { sides: 24, per: 2, flute: t => 1 + 0.018 * cos(t * 16) }); k.part('lid', [0, 0.29, -0.12], () => { k.turned([[0.135, 0.284], [0.137, 0.297], [0.1, 0.318], [0, 0.326]], a, { sides: 24, per: 3 }); k.tube([[-0.03, 0.322, 0], [-0.025, 0.342, 0], [0.025, 0.342, 0], [0.03, 0.322, 0]], 0.006, p.steel, { sides: 7, smoothBy: 3 }) })
    for (const s of [-1, 1]) { at({ p: [s * 0.06, 0.092, 0.202], rx: -0.45 }, () => { k.ball([0.034, 0.034, 0.018], p.white, { sides: 14, rows: 9 }); at({ p: [s * -0.006, 0.004, 0.0125] }, () => k.ball([0.016, 0.016, 0.008], p.ink, { sides: 10, rows: 7 })) }) } at({ p: [0, 0.055, 0.226] }, () => k.leds(0.06, 0, 3, 1, ['#7be0a6'], { r: 0.006 })); for (const s of [-1, 1]) at({ p: [s * 0.17, 0.028, 0.02], rz: PI / 2 }, () => k.turned([[0, -0.012], [0.028, -0.012], [0.028, 0.012], [0, 0.012]], p.rubber, { sides: 16, per: 1 }))
    k.part('brush', [0.17, 0.02, 0.17], () => { for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; k.tube([[0.17, 0.02, 0.17], [0.17 + cos(t) * 0.07, 0.004, 0.17 + sin(t) * 0.07]], 0.003, p.orange, { sides: 4 }) } at({ p: [0.17, 0.022, 0.17] }, () => k.ball([0.018, 0.01, 0.018], p.ink, { sides: 9, rows: 6 })) }); at({ p: [0, 0.2, 0.121], rx: 0.12 }, () => k.sheet((u, v) => { const t = (u - 0.5) * 0.7; return [sin(t) * 0.12, (v - 0.5) * 0.075, cos(t) * 0.12 - 0.1195] }, 6, 1, { ...a, kind: K.print, tile: 1 }, { uv: (_, u, v) => uvOf('gc', u, v) }))
  },
  sudo: k => {
    const { at, paints: p } = k; at({ p: [0, 1.72, 0.03] }, () => { k.board(1.66, 0.74, 0.03, k.paint('#2b2d33', { rough: 0.5, coat: 0.3 }), { soft: 0.012 }) }); for (const [x, y] of [[-0.74, 2.02], [0.74, 2.02], [-0.74, 1.42], [0.74, 1.42]]) at({ p: [x, y, 0.05] }, () => k.ball([0.016, 0.016, 0.01], p.brass, { sides: 9, rows: 6 }))
    // letters bent from one glass tube, as the glass blowers do it
    const c = k.glow('#ff5a78', 6.5), r = 0.021, z = 0.085, line = (pts, by = 7) => k.tube(curve(pts.map(([x, y]) => [x, y, z]), by), r, c, { sides: 9 }), arc = (cx, cy, rx, ry, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [cx + cos(t) * rx, cy + sin(t) * ry] }), Y = 1.58
    k.part('light', [0, 1.7, 0.08], () => { line([...arc(-0.52, Y + 0.225, 0.1, 0.075, 0.35, PI * 1.5, 10), ...arc(-0.52, Y + 0.075, 0.1, 0.075, PI / 2, -PI + 0.35, 10)], 2); line([[-0.32, Y + 0.3], [-0.32, Y + 0.12], ...arc(-0.205, Y + 0.115, 0.115, 0.115, PI, TAU, 8), [-0.09, Y + 0.3]], 3); line([[-0.09, Y + 0.12], [-0.09, Y]], 2); line([...arc(0.15, Y + 0.15, 0.125, 0.15, 0, TAU, 20)], 2); line([[0.275, Y + 0.5], [0.275, Y]], 3); line([...arc(0.54, Y + 0.15, 0.135, 0.15, 0, TAU, 20)], 2) }); k.lamp([0, 1.72, 0.3], '#ff5a78', 0.85, { size: 0.45, own: 0.3, name: 'light' })
    k.tube([[0.7, 1.4, 0.04], [0.74, 0.9, 0.03], [0.7, 0.3, 0.03], [0.76, 0.02, 0.05]], 0.008, p.rubber, { sides: 6, smoothBy: 5 }); at({ p: [0.5, 1.45, 0.05] }, () => k.board(0.05, 0.05, 0.012, p.cream, { soft: 0.005 }))
  },
  swing: k => {
    const { at, paints: p } = k, rope = k.P('linen', '#c9a878', { rough: 0.95, tile: 0.08 }), Y = 2.72; k.part('swing', [0, Y, 0], () => {
      for (const s of [-1, 1]) { k.tube(Array.from({ length: 40 }, (_, i) => [s * 0.34, mix(0.5, Y, i / 39), 0.002 * sin(i)]), (u, a) => 0.0165 * (1 + 0.16 * cos(a * 3 + u * 120)) * (u > 0.97 ? 1.25 : 1), rope, { sides: 9 }); at({ p: [s * 0.34, 0.468, 0] }, () => k.ball([0.034, 0.034, 0.034], rope, { sides: 10, rows: 7 })); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.tube([[s * 0.34, Y - 0.005, 0], [s * 0.34 + cos(a) * 0.016, Y + 0.04, sin(a) * 0.016], [s * 0.34 + cos(a) * 0.034, Y + 0.075 + 0.02 * (i % 3), sin(a) * 0.034]], 0.0035, rope, { sides: 4, smoothBy: 3 }) } }
      at({ p: [0, 0.515, 0] }, () => k.board(0.86, 0.042, 0.3, p.oak, { soft: 0.014 }))
    }); k.seat([0, 0.52, 0], 0, 'swing', { from: [0, 0, 0.7], part: 'swing' })
  },
  'lamp-xl': k => {
    const { at, paints: p } = k, c = k.paint('#c8432f', { rough: 0.34, coat: 0.6 }), a = [0, 0.16, -0.35], b = [0, 1.42, -0.95], d = [0, 2.12, 0.05]; at({ p: [0, 0, -0.35] }, () => k.turned([[0, 0], [0.5, 0], [0.53, 0.02], [0.52, 0.075], [0.42, 0.1], [0.11, 0.115], [0.07, 0.15], [0.05, 0.17], [0, 0.17]], c, { sides: 46, per: 3 }))
    for (const s of [-1, 1]) { k.tube([[s * 0.055, a[1], a[2]], [s * 0.055, b[1], b[2]]], 0.02, p.brushed, { sides: 10 }); k.tube([[s * 0.055, b[1], b[2]], [s * 0.055, d[1], d[2]]], 0.02, p.brushed, { sides: 10 }) } for (const q of [a, b, d]) at({ p: q, rz: PI / 2 }, () => k.turned([[0, -0.085], [0.05, -0.085], [0.05, 0.085], [0, 0.085]], c, { sides: 18, per: 1 }))
    // the springs
    for (const [f, t, n] of [[[0, 0.32, -0.38], [0, 1.02, -0.76], 26], [[0, 1.5, -0.8], [0, 1.88, -0.26], 22]]) k.tube(Array.from({ length: n * 8 + 1 }, (_, i) => { const u = i / (n * 8), w = i / 8 * TAU; return [cos(w) * 0.032 + mix(f[0], t[0], u), mix(f[1], t[1], u) + sin(w) * 0.022, mix(f[2], t[2], u) + sin(w) * 0.022] }), 0.006, p.steel, { sides: 5 })
    k.part('head', d, () => at({ p: d, rx: 0.5 }, () => { k.turned([[0.42, -0.62], [0.435, -0.615], [0.4, -0.36], [0.25, -0.09], [0.14, 0.02], [0.12, 0.16], [0.08, 0.19], [0, 0.195]], c, { sides: 46, per: 4 }); k.turned([[0.415, -0.612], [0.38, -0.36], [0.2, -0.1], [0, -0.05]], k.paint('#fbf1dc', { rough: 0.5 }), { sides: 40, per: 3 }); at({ p: [0, -0.36, 0] }, () => k.ball(0.15, k.glow('#ffdca4', 5.5), { sides: 20, rows: 14 })) }))
    k.lamp([0, 1.72, 0.27], '#ffd6a0', 2.6, { to: [0, -0.86, 0.5], wide: 0.42, size: 0.25, own: 0.55, name: 'head' }); k.top([-0.3, -0.62, 0.3, -0.1], 0.1)
  },
  rug: k => { const r = 1.36; k.sheet((u, v) => { const a = v * TAU, q = r * (1 - u); return [cos(a) * q, 0.012 - (u === 0 ? 0.01 : 0), sin(a) * q] }, 10, 64, { ...k.paints.wool('#e8dcc6'), kind: K.print, tile: 1 }, { wrapV: true, uv: (_, u, v) => uvOf('rug', 0.5 + cos(v * TAU) * 0.497 * (1 - u), 0.5 - sin(v * TAU) * 0.497 * (1 - u)) }) },
  'duck-xl': k => duck(k, { glasses: true })
}
// ---- parts that more than one thing has
// a frame round a picture that is w wide and h high, its middle here
export function frame(k, w, h, b, paint, rich = false) {
  const prof = rich ? [[0, 0], [0, 0.018], [0.18, 0.03], [0.3, 0.052], [0.45, 0.05], [0.6, 0.03], [0.75, 0.034], [0.92, 0.055], [1, 0.05], [1, 0]] : [[0, 0], [0, 0.02], [0.2, 0.026], [0.75, 0.046], [0.95, 0.044], [1, 0.03], [1, 0]]
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const A = C[i], B = C[(i + 1) % 4], n = Math.ceil(hypot((B[0] - A[0]) * w, (B[1] - A[1]) * h) / 2 / 0.1); k.sheet((u, v) => { const [t, z] = prof[Math.round(v * (prof.length - 1))], x = mix(A[0], B[0], u), y = mix(A[1], B[1], u); return [x * (w / 2 - b + t * b), y * (h / 2 - b + t * b), z - 0.028] }, n, prof.length - 1, { ...paint, tile: 0.6 }, { back: true }) }
}
// the duck: sits on [0, 0, 0] and is about 2.1 high
export function duck(k, { glasses = false, yellow = '#f6c42b' } = {}) {
  const { at, paints: p, part } = k, y = k.P('plain', yellow, { rough: 0.33, coat: 0.85 }), o = k.P('plain', '#ea7a25', { rough: 0.35, coat: 0.8 })
  part('duck', [0, 0, 0], () => {
    at({ p: [0, 0.6, -0.08] }, () => k.ball([0.84, 0.68, 1.0], y, { sides: 52, rows: 34, shape: ([, b, c]) => { const back = smooth(0.25, 0.98, -c), up = smooth(-0.25, 0.75, b); return 1 + 0.34 * back * up - 0.1 * smooth(0.5, 1, -b) - 0.08 * smooth(0.55, 1, c) * smooth(0.4, -0.4, b) } }))
    at({ p: [0, 1.52, 0.42] }, () => k.ball([0.53, 0.52, 0.52], y, { sides: 44, rows: 30, shape: ([a, b, c]) => 1 + 0.05 * smooth(0.2, 1, -b) + 0.04 * smooth(0.5, 0, abs(b + 0.2)) * smooth(0.3, 0.9, abs(a)) * (c > -2) }))
    // a small tuft, wings, the beak
    for (const [x, r, l] of [[0, 0, 0.16], [-0.05, 0.35, 0.12], [0.05, -0.35, 0.12]]) at({ p: [x, 2.0, 0.36], rz: r, rx: -0.5 }, () => k.ball([0.035, l, 0.035], y, { sides: 10, rows: 9 })); for (const s of [-1, 1]) at({ p: [s * 0.8, 0.74, -0.2], rz: s * -0.16, rx: 0.3, ry: s * 0.12 }, () => k.ball([0.13, 0.33, 0.52], y, { sides: 26, rows: 20, shape: ([, b, c]) => 1 + 0.25 * smooth(0.2, 1, -c) * smooth(-0.4, 0.6, b) }))
    at({ p: [0, 1.42, 0.92], rx: -0.16 }, () => k.ball([0.27, 0.075, 0.27], o, { sides: 28, rows: 16, shape: ([, , c]) => 1 + 0.1 * smooth(0.2, 1, c) })); at({ p: [0, 1.345, 0.87], rx: 0.16 }, () => k.ball([0.2, 0.055, 0.2], o, { sides: 24, rows: 14 }))
    for (const s of [-1, 1]) at({ p: [s * 0.225, 1.66, 0.85], ry: s * 0.45, rx: -0.2 }, () => { k.ball([0.075, 0.095, 0.035], p.ink, { sides: 18, rows: 12 }); at({ p: [-0.02, 0.035, 0.028] }, () => k.ball([0.022, 0.026, 0.012], p.white, { sides: 9, rows: 7 })) })
    if (glasses) { // it is a senior
      const r = 0.165, m = k.P('plain', '#3a3330', { rough: 0.3, coat: 0.8 }); for (const s of [-1, 1]) { const M = [s * 0.225, 1.645, 0.945]; at({ p: M, ry: s * 0.3, rx: -0.12 }, () => { k.tube(Array.from({ length: 33 }, (_, i) => [cos(i / 32 * TAU) * r, sin(i / 32 * TAU) * r, 0]), 0.0175, m, { sides: 9 }) }); k.clear(() => at({ p: M, ry: s * 0.3, rx: -0.12 }, () => k.sheet((u, v) => [cos(v * TAU) * r * (1 - u), sin(v * TAU) * r * (1 - u), 0.012 * u], 2, 24, p.glass, { wrapV: true, back: true }))); k.tube([[s * 0.38, 1.68, 0.88], [s * 0.5, 1.68, 0.66], [s * 0.54, 1.62, 0.4]], 0.014, m, { sides: 7, smoothBy: 5 }) } k.tube([[-0.07, 1.68, 0.99], [0, 1.705, 1.0], [0.07, 1.68, 0.99]], 0.0155, m, { sides: 8, smoothBy: 4 })
      // and it has a tie
      const t = k.P('linen', '#7a2f35', { rough: 0.6, soft: 0.4, tile: 0.2 }), at_ = q => { const y_ = mix(1.02, 0.44, q); return [y_, 0.9 + 0.075 * sin(q * 2.2)] }; at({ p: [0, 1.08, 0.885], rx: 0.2 }, () => k.loft([[0.1, 0.06, 0.02, -0.05], [0.15, 0.08, 0.02, 0.05]], t)); k.sheet((u, v) => { const [Y, Z] = at_(u), w = mix(0.045, 0.115, smooth(0, 0.85, u)) * (u > 0.86 ? 1 - (u - 0.86) / 0.14 * 0.98 : 1), x = (v - 0.5) * 2; return [x * w, Y, Z + 0.03 - abs(x) * 0.012] }, 14, 4, t)
    }
  })
  k.seat([0, 0, 1.75], PI, 'floor', {}); return k
}
export const THINGS = { ...own, ...BIG, ...MORE }
