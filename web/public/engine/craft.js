// craft.js: the workshop for rooms and furniture. Numbers in, numbers out, no browser needed: the page runs it when it
// opens and the light tracer (tools/world-bake.sh) runs the very same code, so every corner finds its own light again.
// One unit is one metre; a child is 1 tall. Paints are colours as seen on a screen ('#rrggbb') or linear [r, g, b];
// the picture of a kind (oak, linen, ...) only adds its pattern, so the paint is the real mean colour.
const { sin, cos, PI, sqrt, abs, min, max, pow, hypot, floor, ceil, sign } = Math
export const TAU = PI * 2
export const KIND = { plain: 0, oak: 1, parquet: 2, ply: 3, plaster: 4, linen: 5, wool: 6, stone: 7, bark: 8, glow: 15 }
export const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], clamp = (x, a = 0, b = 1) => max(a, min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const hex = s => Array.isArray(s) ? s : [1, 3, 5].map(i => pow(parseInt(s.slice(i, i + 2), 16) / 255, 2.2))
const h1 = (x, y, z = 0) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
// smooth noise, -1 to 1, the same everywhere
export const wave = (x, y, z = 0) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(h1(i, j, z), h1(i + 1, j, z), u), mix(h1(i, j + 1, z), h1(i + 1, j + 1, z), u), v) * 2 - 1 }
// A smooth line through points (any number of coordinates). Two equal points make a sharp corner.
export const curve = (pts, per = 6) => { const out = [], n = pts.length; for (let i = 0; i < n - 1; i++) { const a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(n - 1, i + 2)]; if (b.every((x, k) => abs(x - c[k]) < 1e-9)) { out.push(b); continue } for (let s = 0; s < per; s++) { const t = s / per; out.push(b.map((_, k) => { const m = (c[k] - a[k]) * 0.42, q = (d[k] - b[k]) * 0.42, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * q })) } } out.push(pts[n - 1]); return out }

export function craft({ fine = 1, seed = 1, cut = 0.17 } = {}) {
  let s = seed * 7919 + 20261227 | 0
  const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, R = (a, b) => a + (b - a) * rnd(), pick = a => a[floor(rnd() * a.length)]
  const S = { pos: [], nrm: [], col: [], uv: [], surf: [], idx: [] }, n = x => max(3, Math.round(x * (fine < 1 ? 0.62 : 1))); cut /= fine < 1 ? 0.72 : 1
  // ---- where we are working: at({ p, ry, rx, rz, s }, () => ...) moves the bench, may be nested
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], big = 1
  const put = p => [M[0] * p[0] + M[3] * p[1] + M[6] * p[2] + M[9], M[1] * p[0] + M[4] * p[1] + M[7] * p[2] + M[10], M[2] * p[0] + M[5] * p[1] + M[8] * p[2] + M[11]], way = d => unit([M[0] * d[0] + M[3] * d[1] + M[6] * d[2], M[1] * d[0] + M[4] * d[1] + M[7] * d[2], M[2] * d[0] + M[5] * d[1] + M[8] * d[2]])
  const at = ({ p = [0, 0, 0], ry = 0, rx = 0, rz = 0, s = 1 }, make) => {
    const was = M, wasBig = big, [a, b, c, d, e, f] = [cos(ry), sin(ry), cos(rx), sin(rx), cos(rz), sin(rz)] // Y, then X, then Z
    const L = [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c], o = put(p), Q = []
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) Q[k * 3 + i] = (M[i] * L[k * 3] + M[3 + i] * L[k * 3 + 1] + M[6 + i] * L[k * 3 + 2]) * s
    M = [...Q, ...o]; big *= s; try { return make?.() ?? o } finally { M = was; big = wasBig }
  }
  // ---- a paint: P('oak', '#c98d4b', { rough, metal, coat, soft, tile, turn }). coat: varnish. soft: cloth that shines at its edge.
  // tile: metres one picture covers. rgb may be a function (place, normal, u, v) -> linear colour.
  const P = (kind, rgb = '#ffffff', o = {}) => ({ kind: KIND[kind] ?? 0, rgb: typeof rgb === 'function' ? rgb : hex(rgb), rough: 0.55, metal: 0, coat: 0, soft: 0, tile: { oak: 0.9, parquet: 1.5, ply: 1, plaster: 1.6, linen: 0.32, wool: 0.4, stone: 0.8, bark: 0.5 }[kind] ?? 1, ...o })
  const vary = (c, k = 0.1) => { const v = 1 + R(-k, k); return hex(c).map(x => min(0.95, x * v * (1 + R(-k, k) * 0.25))) }
  const gold = P('plain', '#e2b04f', { rough: 0.24, metal: 1 }), brass = P('plain', '#c9973f', { rough: 0.3, metal: 1 }), iron = P('plain', '#2c2f33', { rough: 0.45, metal: 0.6 })
  const corner = (p, N, c, paint, a, b) => { S.pos.push(p[0], p[1], p[2]); S.nrm.push(N[0], N[1], N[2]); S.col.push(c[0], c[1], c[2], paint.rough); S.uv.push(a / paint.tile, b / paint.tile); S.surf.push(paint.kind / 15, paint.metal, paint.coat, paint.soft) }
  // ---- a sheet: place(u, v) for a grid of a x b steps, u and v from 0 to 1. Its face looks along du x dv. The grain runs along u.
  const sheet = (place, a, b, paint, { wrapU = false, wrapV = false, uv = null, back = false } = {}) => {
    const base = S.pos.length / 3, G = [], w = b + 1, g = (i, j) => G[(wrapU ? (i + a) % a : clamp(i, 0, a)) * w + (wrapV ? (j + b) % b : clamp(j, 0, b))], off = uv ? [0, 0] : [rnd() * 3, rnd() * 3]
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) G.push(place(i / a, j / b))
    const U = [0], V = [0]; if (!uv) { for (let i = 1; i <= a; i++) { let l = 0; for (let j = 0; j <= b; j++) l += hypot(...add(G[i * w + j], G[(i - 1) * w + j], -1)); U.push(U[i - 1] + l / w * big) } for (let j = 1; j <= b; j++) { let l = 0; for (let i = 0; i <= a; i++) l = max(l, hypot(...add(G[i * w + j], G[i * w + j - 1], -1))); V.push(V[j - 1] + l * big) } }
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) {
      let du = add(g(i + 1, j), g(i - 1, j), -1), dv = add(g(i, j + 1), g(i, j - 1), -1); if (hypot(...dv) < 1e-7) { const k = i < a / 2 ? 1 : -1; dv = add(g(i + k, j + 1), g(i + k, j - 1), -1) } // the tip of something round
      let N = unit(cross(du, dv)); if (back) N = N.map(x => -x); const p = G[i * w + j], c = typeof paint.rgb === 'function' ? paint.rgb(p, N, i / a, j / b) : paint.rgb, t = uv ? uv(p, i / a, j / b) : [V[j] + off[0], U[i] + off[1]]; corner(put(p), way(N), c, paint, ...t)
    }
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = base + i * w + j, q = p + w; S.idx.push(...(back ? [p, p + 1, q, p + 1, q + 1, q] : [p, q, p + 1, p + 1, q, q + 1])) }
  }
  const steps = (l, most = 60) => clamp(ceil(l * big / cut), 1, most)
  // ---- a board with round edges, its middle here. The grain runs along its longest side.
  const board = (w, h, d, paint, { soft = 0.01, hide = '' } = {}) => {
    const half = [w / 2, h / 2, d / 2], b = min(soft, ...half.map(v => v * 0.98)), cuts = half.map(a => { const k = steps((a - b) * 2), l = [-a]; for (let i = 0; i <= k; i++) l.push(-a + b + (a - b) * 2 * i / k); l.push(a); return l }), long = w >= h && w >= d ? 0 : h >= d ? 1 : 2, off = [rnd() * 3, rnd() * 3]
    for (let k = 0; k < 3; k++) for (const q of [1, -1]) {
      if (hide.includes((q > 0 ? '+' : '-') + 'xyz'[k])) continue
      const u = (k + 1) % 3, v = (k + 2) % 3, A = cuts[u], B = cuts[v], base = S.pos.length / 3
      for (const y of B) for (const x of A) { const p = [0, 0, 0]; p[k] = q * half[k]; p[u] = x; p[v] = y; const I = p.map((t, i) => clamp(t, -half[i] + b, half[i] - b)), D = p.map((t, i) => t - I[i]), l = hypot(...D) || 1, N = D.map(t => t / l), at = I.map((t, i) => t + N[i] * b), c = typeof paint.rgb === 'function' ? paint.rgb(at, N, 0, 0) : paint.rgb, g = k === long ? p[u] : p[long], e = k === long ? p[v] : p[[0, 1, 2].find(i => i !== long && i !== k)]; corner(put(at), way(N), c, paint, ...(paint.turn ? [g * big + off[0], e * big + off[1]] : [e * big + k * 0.37 + off[0], g * big + off[1]])) }
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < A.length - 1; i++) { const a = base + j * A.length + i, c = a + A.length; S.idx.push(...(q > 0 ? [a, a + 1, c, a + 1, c + 1, c] : [a, c, a + 1, a + 1, c, c + 1])) }
    }
  }
  // ---- turned on a lathe: [[radius, height], ...] from below to above, smooth; two equal points make an edge
  const turned = (line, paint, { sides = 26, per = 5, flute = null } = {}) => { const C = curve(line, fine < 1 ? max(2, per >> 1) : per); sheet((u, v) => { const [r, y] = C[Math.round(u * (C.length - 1))], a = v * TAU, q = r * (flute ? flute(a, y) : 1); return [cos(a) * q, y, sin(a) * q] }, C.length - 1, n(sides), paint, { wrapV: true }) }
  // ---- a thick plate of any round outline, radius r(angle); its top is at height 0
  const slab = (r, thick, paint, { soft = 0.02, sides = 72, rings = 5, dent = null } = {}) => {
    const k = fine < 1 ? 3 : 5, f = typeof r === 'number' ? () => r : r, line = []; for (let i = 0; i <= rings; i++) line.push([i / rings, 0, -thick]); for (let i = 1; i <= k; i++) { const a = i / k * PI / 2; line.push([1, sin(a), -thick + soft - cos(a) * soft]) } for (let i = 0; i <= k; i++) { const a = i / k * PI / 2; line.push([1, cos(a), -soft + sin(a) * soft]) } for (let i = rings - 1; i >= 0; i--) line.push([i / rings, 0, 0])
    sheet((u, v) => { const [q, e, y] = line[Math.round(u * (line.length - 1))], a = v * TAU, w = f(a) - soft, l = w * q + e * soft; return [cos(a) * l, y + (dent && y === 0 ? dent(cos(a) * l, sin(a) * l) : 0), sin(a) * l] }, line.length - 1, n(sides), paint, { wrapV: true, uv: p => [p[0] * big, p[2] * big] })
  }
  const frames = pts => { const k = pts.length - 1, F = pts.map((_, i) => { const A = unit(add(pts[min(k, i + 1)], pts[max(0, i - 1)], -1)), X = unit(cross(abs(A[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], A)); return [X, A, cross(X, A)] }); for (let i = 1; i <= k; i++) { const X = unit(add(F[i - 1][0], F[i][1], -dot(F[i - 1][0], F[i][1]))); F[i] = [X, F[i][1], cross(X, F[i][1])] } return F }
  // ---- a tube along points; r: a number or r(u, angle)
  const tube = (pts, r, paint, { sides = 10, smoothBy = 0, loop = false } = {}) => { if (smoothBy) pts = curve(pts, fine < 1 ? max(2, smoothBy >> 1) : smoothBy); const F = frames(pts), k = pts.length - 1; sheet((u, v) => { const i = Math.round(u * k), a = v * TAU, q = typeof r === 'number' ? r : r(u, a), [X, , Z] = F[i]; return add(add(pts[i], X, cos(a) * q), Z, sin(a) * q) }, k, n(sides), paint, { wrapV: true }) }
  const ball = (r, paint, { sides = 20, rows = 14, shape = null } = {}) => { const q = Array.isArray(r) ? r : [r, r, r]; sheet((u, v) => { const t = (1 - u) * PI, a = v * TAU, p = [sin(t) * cos(a), cos(t), sin(t) * sin(a)], k = shape ? shape(p) : 1; return [p[0] * q[0] * k, p[1] * q[1] * k, p[2] * q[2] * k] }, n(rows), n(sides), paint, { wrapV: true }) }
  // ---- a stuffed cushion with a seam all round: w wide, h thick, d deep, its middle here
  const cushion = (w, h, d, paint, { round = 4, cuts: c = 12, seam = null, dent = 0 } = {}) => { const k = n(c), f = q => (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, X = x * (1 - 0.07 * z * z), Z = z * (1 - 0.07 * x * x), y = pow(max(0, (1 - pow(abs(x), round)) * (1 - pow(abs(z), round))), 0.42); return [X * w / 2, q * y * h / 2 * (1 + 0.05 * wave(x * 2 + w * 9, z * 2)) - (q > 0 ? dent * (1 - x * x) * (1 - z * z) * h : 0), Z * d / 2] }; sheet(f(1), k, k, paint, { back: true }); sheet(f(-1), k, k, paint); if (seam) { const e = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, m = max(abs(cos(a)), abs(sin(a))), x = cos(a) / m, z = sin(a) / m; e.push([x * (1 - 0.07 * z * z) * w / 2, 0, z * (1 - 0.07 * x * x) * d / 2]) } tube(e, 0.006, seam, { sides: 6 }) } }

  // ---- things every class has
  const cloth = ['#b5473c', '#2f6e8f', '#d99a34', '#4f8a5b', '#7a4f8c', '#c7657d', '#33506e', '#8c5a38', '#3f8f86', '#e0c08a']
  // A book lying flat (h high is its thickness), its spine to the left, front edge towards +z.
  const book = (w, h, d, colour = pick(cloth), { marks = true } = {}) => { const c = P('linen', vary(colour), { rough: 0.62, soft: 0.25, coat: 0.12 }), page = P('plain', (p, N) => { const k = 0.8 + 0.12 * wave(p[1] * 900, 3); return abs(N[1]) > 0.8 ? hex('#f3e9d2') : [0.86 * k, 0.78 * k, 0.6 * k] }, { rough: 0.9 }), t = 0.0035; at({ p: [0, t / 2, 0] }, () => board(w, t, d, c, { soft: 0.0015 })); at({ p: [0, h - t / 2, 0] }, () => board(w, t, d, c, { soft: 0.0015 })); at({ p: [0.004, h / 2, 0] }, () => board(w - 0.012, h - t * 2, d - 0.01, page, { soft: 0.001 })); const e = []; sheet((u, v) => { const a = PI * v; return [-w / 2 - sin(a) * h * 0.22 + 0.001, h / 2 - cos(a) * h / 2, (u - 0.5) * d] }, 2, 6, c, { back: false }); if (marks) for (const z of [-0.36, 0.36, 0.28]) sheet((u, v) => { const a = PI * v; return [-w / 2 - sin(a) * h * 0.225 + 0.0002, h / 2 - cos(a) * h * 0.502, (z + (u - 0.5) * 0.02) * d] }, 1, 6, gold) }
  // A row of books on a shelf: from here to the right (+x), backs to the wall (-z), spines to the room (+z).
  const books = (long, { high = 0.24, deep = 0.17, colours = cloth, loose = 0.12 } = {}) => { let x = 0; while (x < long - 0.02) { const t = R(0.018, 0.045), h = high * R(0.72, 1), d = deep * R(0.8, 1); if (x + t > long) break; const lean = rnd() < loose ? R(0.05, 0.2) : 0; at({ p: [x + t / 2 + lean * h * 0.5, 0, 0], rz: -lean }, () => at({ p: [t / 2, h / 2, deep / 2 - d / 2], rz: PI / 2, rx: 0 }, () => at({ ry: PI / 2 }, () => book(d, t, h, pick(colours))))); x += t + 0.001 + lean * h; if (rnd() < 0.05) x += R(0.02, 0.09) } }
  const pencil = (long = 0.15, colour = pick(['#e8b23a', '#d6453d', '#3f7fc4', '#3f9b62', '#e27fa0', '#7a55b0']), r = 0.0045) => { const wood = P('plain', '#d9ae78', { rough: 0.7 }), hue = P('plain', colour, { rough: 0.32, coat: 0.6 }); tube([[0, r, 0], [0, r, long * 0.82]], (u, a) => r * (1 + 0.06 * cos(a * 6)), hue, { sides: 6 }); tube([[0, r, long * 0.82], [0, r, long * 0.95]], u => r * mix(1, 0.32, u), wood, { sides: 8 }); tube([[0, r, long * 0.95], [0, r, long]], u => r * mix(0.32, 0.04, u), hue, { sides: 6 }); tube([[0, r, -0.012], [0, r, 0]], r * 1.05, brass, { sides: 8 }); at({ p: [0, r, -0.018] }, () => ball([r, r, 0.009], P('plain', '#e7909b', { rough: 0.8 }), { sides: 8, rows: 6 })) }
  const kit = { S, fine, rnd, R, pick, n, P, vary, gold, brass, iron, at, put, way, sheet, board, turned, slab, tube, ball, cushion, book, books, pencil, corner, frames, get big() { return big } }
  return kit
}
