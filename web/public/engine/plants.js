// plants.js: roses, wisteria, vines, big flowers for a room. Numbers only, like craft.js, and every leaf and petal knows
// where it hangs (grow: the point it opens from, and when), so a whole room can come into bloom while one watches.
// more: how thin it is, the picture it wears (TILES), its soft hair, its zone (0 to 7, each zone blooms on its own).
import { TAU, add, clamp, cross, curve, dot, hex, mix, mix3, smooth, unit, wave } from './craft.js'
const { sin, cos, PI, sqrt, abs, min, max, pow, hypot, floor } = Math
export const TILES = { smooth: 0, silk: 1, ray: 2, grass: 3, leaf: 4, core: 5 }
export function garden({ fine = 1, seed = 5, dry = false } = {}) {
  let s = seed * 104729 | 0; const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, R = (a, b) => a + (b - a) * rnd(), pick = a => a[floor(rnd() * a.length)]
  const S = { pos: [], nrm: [], col: [], uv: [], grow: [], more: [], idx: [], two: true }, n = (x, low = 2) => max(low, Math.round(x * (fine < 1 ? 0.6 : 1)))
  let foot = [0, 0, 0], when = 0, zone = 0
  const from = (p, order = when, z = zone) => { foot = p; when = order; zone = z }
  // place(u, v): u 0 to 1 along, v -1 to 1 across. Its face looks along dv x du. when may be a function of u.
  const sheet = (place, a, b, paint, { thin = 1, tile = 0, velvet = 0.3, rough = 0.5, closed = false, along = null } = {}) => {
    if (dry) return; const base = S.pos.length / 3, G = [], w = b + 1, g = (i, j) => G[clamp(i, 0, a) * w + (closed ? (j + b) % b : clamp(j, 0, b))]
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) G.push(place(i / a, j / b * 2 - 1))
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { let du = add(g(i + 1, j), g(i - 1, j), -1), dv = add(g(i, j + 1), g(i, j - 1), -1); if (hypot(...dv) < 1e-8) dv = add(g(i ? i - 1 : 1, j + 1), g(i ? i - 1 : 1, j - 1), -1); const N = unit(cross(dv, du)), p = G[i * w + j], c = typeof paint === 'function' ? paint(i / a, j / b * 2 - 1) : paint, f = along ? along(i / a) : null; S.pos.push(...p); S.nrm.push(...N); S.col.push(c[0], c[1], c[2], c[3] ?? rough); S.uv.push(i / a, j / b); S.more.push(thin, tile, velvet, zone); S.grow.push(...(f ? f[0] : foot), f ? f[1] : when) }
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = base + i * w + j, q = p + w; S.idx.push(p, p + 1, q, p + 1, q + 1, q) }
  }
  const frame = up => { const A = unit(up), X = unit(cross(abs(A[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], A)); return [X, A, cross(X, A)] }
  // A stem along points that grows from its first point to its last, in the time a to b.
  const stem = (pts, r, paint, { sides = 6, a = when, b = when, thin = 0.1 } = {}) => { const k = pts.length - 1, F = pts.map((p, i) => frame(add(pts[min(k, i + 1)], pts[max(0, i - 1)], -1))); for (let i = 1; i <= k; i++) { const X = unit(add(F[i - 1][0], F[i][1], -dot(F[i - 1][0], F[i][1]))); F[i] = [X, F[i][1], cross(X, F[i][1])] } sheet((u, v) => { const i = Math.round(u * k), t = v * PI, q = typeof r === 'number' ? r : r(u), [X, , Z] = F[i]; return add(add(pts[i], X, cos(t) * q), Z, -sin(t) * q) }, k, n(sides, 4), paint, { thin, tile: TILES.grass, velvet: 0.1, closed: true, along: u => [pts[Math.round(u * k)], mix(a, b, u)] }) }
  const ball = (c, r, paint, { a = 6, b = 9, up = [0, 1, 0], tile = TILES.core, thin = 0 } = {}) => { const [X, A, Z] = frame(up), q = Array.isArray(r) ? r : [r, r, r]; sheet((u, v) => { const t = u * PI, w = v * PI; return add(add(add(c, X, sin(t) * cos(w) * q[0]), A, cos(t) * q[1]), Z, sin(t) * sin(w) * q[2]) }, n(a, 3), n(b, 5), paint, { thin, tile, closed: true }) }
  // One petal. O its foot, X out from the middle, A up along the flower, L long, W half as wide. tilt: how far it leans at the
  // foot (0 up, PI/2 flat), curl: how much more at the end, cup: how much its sides rise.
  const petal = o => {
    const { O, X, A, L, W, tilt, curl, cup = 0.5, narrow = 0.25, wide = 0.55, round = 0.2, pleat = 0, pleats = 9, ruffle = 0, teeth = 0, r0 = 0.02, a = 8, b = 8, paint, tile = TILES.silk, velvet = 0.5, thin = 1, rough = 0.5, roll = 0 } = o, Tn = cross(A, X), na = n(a, 3), nb = n(b, 3), line = [], sd = rnd() * 99
    let r = 0, y = 0; for (let i = 0; i <= na * 4; i++) { const u = i / (na * 4), f = tilt + curl * u + roll * pow(u, 5); line.push([r, y, f]); r += sin(f) / (na * 4); y += cos(f) / (na * 4) }
    const at = (u, v) => { const e = 1 - round * pow(abs(v), 2.6) + teeth * (cos(v * PI * 3) * 0.5 - 0.5) * smooth(0.75, 1, u), q = clamp(u * e) * na * 4, i = min(na * 4 - 1, floor(q)), k = q - i, c = line[i], d = line[i + 1], rr = r0 + mix(c[0], d[0], k) * L, yy = mix(c[1], d[1], k) * L, f = mix(c[2], d[2], k), w = W * mix(narrow, 1, pow(smooth(0, wide, u), 0.8)) * (1 - 0.1 * smooth(0.8, 1, u)), be = max(1e-3, cup * (0.35 + 0.65 * u)), lat = sin(be * v) / be * w, lift = (1 - cos(be * v)) / be * w
      const ru = ruffle * u * u * (wave(u * 3 + sd, v * 2.6 + sd) + 0.55 * wave(u * 6 + sd * 2, v * 6.5) * abs(v)) * L * 0.2, pl = pleat * u * cos(v * PI * pleats * 0.5 + wave(u * 2, sd) * 1.2), off = lift + ru + pl, N = [-cos(f), sin(f)]; return add(add(add(O, X, rr + N[0] * off), A, yy + N[1] * off), Tn, lat) }
    sheet((u, v) => at(u, -v), na, nb, paint, { thin, tile, velvet, rough }); return at
  }
  const ringOf = up => { const [X, A, Z] = frame(up); return [A, a => unit(add(add([0, 0, 0], X, cos(a)), Z, sin(a)))] }
  const green = (k = rnd()) => mix3([0.055, 0.17, 0.028], [0.16, 0.33, 0.06], k)
  // ---- a leaf: from O along D, its face up along U. fold: like an open book; droop: hangs down at its end
  const leaf = (O, D, U, L, W, { hue = green(), fold = 0.35, droop = 0.4, a = 6, b = 4, wavy = 0.06, light = 0.35, tip = 1.1, cut = 0 } = {}) => { const d = unit(D), T = unit(cross(d, U)), N = cross(T, d), sd = rnd() * 50; sheet((u, v) => { const w = W * pow(sin(PI * pow(u, 0.62)), 0.85) * (1 - 0.25 * u) * (cut ? 1 - cut * pow(0.5 + 0.5 * cos(u * 34 + abs(v) * 2), 3) * smooth(0.25, 0.5, abs(v)) * smooth(0.02, 0.2, u) : 1), x = v * w, y = abs(v) * w * fold - droop * L * u * u + wavy * L * wave(u * 4 + sd, v * 2) * abs(v); return add(add(add(O, d, u * L * (1 - 0.12 * droop * u)), T, -x), N, y) }, n(a, 4), n(b, 2), (u, v) => mix3(mix3(hue, [hue[0] * 1.9 + 0.03, hue[1] * 1.5 + 0.05, hue[2] * 1.4], light * smooth(0.12, 0, abs(v))), [0.32, 0.34, 0.08], 0.12 * smooth(0.6, 1, u) * tip), { tile: TILES.leaf, thin: 0.72, velvet: 0.18, rough: 0.42 }) }
  // ---- a rose: petals in shells, tight inside, open outside. open: 0.3 (bud) to 1 (wide)
  const rose = (O, up, size, [deep, lit], { open = 0.9, rich = 1 } = {}) => {
    const [A, ring] = ringOf(up), N = rich >= 1 ? 19 : rich > 0.6 ? 12 : 8, off = rnd() * TAU, a = rich >= 1 ? 8 : 5, b = rich >= 1 ? 8 : 5
    for (let i = 0; i < N; i++) { const f = i / (N - 1), t = off + i * 2.399963 + R(-0.12, 0.12), k = pow(f, 1.25) * open; petal({ O: add(O, A, 0.02 * size * (1 - f)), X: ring(t), A, L: size * mix(0.5, 0.62, f) * R(0.94, 1.06), W: size * mix(0.2, 0.44, pow(f, 0.7)), tilt: mix(0.04, 1.08, k), curl: mix(-0.35, 0.25, k), roll: mix(0.2, 1.5, f), cup: mix(2.6, 0.75, pow(f, 0.8)), narrow: 0.35, wide: 0.6, round: 0.13, ruffle: 0.35 * f, r0: size * 0.02, a, b, tile: TILES.silk, velvet: 0.7, thin: 0.95, rough: 0.52, paint: (u, v) => mix3(mix3(deep, lit, smooth(0.15, 0.95, u) * mix(0.55, 1, f)), [1, 0.9, 0.82], 0.18 * smooth(0.82, 1, u)) }) }
    for (let k = 0; k < (rich > 0.6 ? 5 : 3); k++) leaf(add(O, A, -0.03 * size), unit(add(ring(off + k / 5 * TAU), A, -0.25)), A, size * 0.36, size * 0.075, { a: 4, b: 2, fold: 0.5, droop: 0.5 })
  }
  // ---- small daisy-like flower with a round middle
  const daisy = (O, up, size, hue = [0.95, 0.93, 0.88], { count = 13, middle = [0.95, 0.55, 0.03], wide = 0.2 } = {}) => { const [A, ring] = ringOf(up), off = rnd() * TAU; for (let k = 0; k < count; k++) petal({ O: add(O, A, (k % 2) * 0.012 * size), X: ring(off + (k + R(-0.15, 0.15)) / count * TAU), A, L: size * R(0.42, 0.48), W: size * wide * 0.5, tilt: R(1.15, 1.35), curl: R(0.1, 0.5), cup: 0.6, narrow: 0.45, wide: 0.45, round: 0.1, r0: size * 0.09, a: 5, b: 3, tile: TILES.ray, velvet: 0.3, paint: u => mix3(hue.map(x => x * 0.75), hue, smooth(0, 0.4, u)) }); ball(add(O, A, 0.01 * size), [size * 0.13, size * 0.075, size * 0.13], u => mix3([1, 0.68, 0.08], middle, smooth(0, 0.6, u)), { up: A }) }
  // ---- wisteria: a hanging bunch, hundreds of small open mouths, pale above, dark buds at its end
  const wisteria = (O, long, wide, [deep, lit, pale], { rich = 1, lean = [0, 0] } = {}) => {
    const z0 = when, N = floor(long / 0.0105 * rich), at = t => [O[0] + lean[0] * t * t * long + 0.02 * wave(t * 3 + O[0] * 7, O[2]), O[1] - t * long, O[2] + lean[1] * t * t * long + 0.02 * wave(t * 3 + O[2] * 7, O[0])], line = Array.from({ length: 9 }, (_, i) => at(i / 8)); stem(line, u => 0.004 * (1.3 - u), [0.13, 0.2, 0.06], { sides: 4, a: z0, b: z0 + 0.12 })
    for (let i = 0; i < N; i++) { const t = pow((i + 0.5) / N, 0.92), a = i * 2.399963 + R(-0.3, 0.3), c = at(t), r = wide * (0.32 + 0.68 * pow(sin(PI * min(1, 0.2 + t * 0.86)), 0.8)) * (1 - 0.55 * smooth(0.6, 1, t)) * R(0.75, 1.05), d = [cos(a), 0, sin(a)], O2 = [c[0] + d[0] * r, c[1] + R(-0.01, 0.012), c[2] + d[2] * r], sz = 0.034 * mix(1, 0.42, smooth(0.45, 1, t)) * R(0.85, 1.15), hue = mix3(mix3(lit, pale, 0.65 * smooth(0.5, 0, t) * rnd()), deep, smooth(0.45, 1, t)); from(O2, z0 + 0.04 + t * 0.14); if (t > 0.86) { ball(O2, [sz * 0.45, sz * 0.7, sz * 0.45], hue, { a: 3, b: 5, up: [d[0] * 0.5, -1, d[2] * 0.5], thin: 0.5 }); continue }
      const out = unit([d[0], -0.35, d[2]]), T = [-d[2], 0, d[0]], up = cross(T, out)
      sheet((u, v) => { const w = sz * 0.62 * sin(PI * min(1, 0.12 + u * 0.8)), y = sz * (u * 1.05 - 0.1), b = sz * (0.35 * u * u + 0.25 * v * v); return add(add(add(O2, T, -v * w), up, y), out, -b + sz * 0.1) }, 3, 2, (u, v) => mix3(hue, abs(v) < 0.4 && u < 0.5 ? [1, 0.92, 0.6] : [0.94, 0.86, 1], abs(v) < 0.4 && u < 0.5 ? 0.35 : 0.22 * u), { tile: TILES.ray, thin: 1, velvet: 0.4, rough: 0.5 })
      sheet((u, v) => { const w = sz * 0.36 * sin(PI * min(1, 0.2 + u * 0.75)); return add(add(add(O2, T, -v * w), up, -sz * 0.12 - u * sz * 0.16 + abs(v) * sz * 0.16), out, u * sz * 0.75) }, 2, 2, mix3(hue, deep, 0.5), { tile: TILES.ray, thin: 1, velvet: 0.4 }) }
    from(O, z0)
  }
  // ---- a vine along points, with leaves; a to b: when it grows. each: called at places along it, for flowers
  const vine = (pts, { r = 0.012, leaves = 40, size = 0.075, a = 0, b = 0.7, spread = 0.05, bark = [0.16, 0.12, 0.07], hang = 0.5, each = null, every = 0, smoothBy = 4, side = null, tone = 0 } = {}) => {
    const line = curve(pts, smoothBy), k = line.length - 1, z = zone; stem(line, u => r * (1.15 - 0.75 * u), bark, { sides: 6, a, b, thin: 0 })
    const spot = t => { const f = t * k, i = min(k - 1, floor(f)), p = line[i].map((x, j) => mix(x, line[i + 1][j], f - i)); return [p, unit(add(line[i + 1], line[i], -1))] }
    for (let i = 0, N = floor(leaves * (fine < 1 ? 0.5 : 1)); i < N; i++) { const t = (i + rnd()) / N, [p, d] = spot(t), [X, , Z] = frame(d), q = rnd() * TAU, o = side ? unit(add(side, [R(-1, 1), R(-0.8, 0.6), R(-1, 1)], 0.8)) : unit(add(add([0, 0, 0], X, cos(q)), Z, sin(q))), O = add(p, o, r + spread * rnd()), L = size * R(0.7, 1.25) * (fine < 1 ? 1.25 : 1); from(O, mix(a, b, t) + 0.02 + rnd() * 0.05, z); leaf(O, unit(add(add(o, d, R(-0.3, 0.6)), [0, -hang, 0], R(0.3, 1))), unit(add(o, [0, 0.9, 0])), L, L * R(0.3, 0.42), { hue: mix3(green(), [0.3, 0.36, 0.1], tone * rnd()), a: 4, b: 2 }) }
    if (each) for (let i = 0; i < every; i++) { const t = (i + R(0.25, 0.75)) / every, [p, d] = spot(t); from(p, mix(a, b, t) + 0.08 + rnd() * 0.05, z); each(p, d, t, i) }
    from([0, 0, 0], 0, z)
  }
  return { S, fine, rnd, R, pick, n, from, sheet, stem, ball, petal, ringOf, leaf, rose, daisy, wisteria, vine, green, frame, get zone() { return zone }, set zone(z) { zone = z } }
}
