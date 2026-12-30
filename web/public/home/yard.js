// SPDX-License-Identifier: Apache-2.0
// The containers of everybody, in the garden beside the house: closed, one on the other, each in the colour of its owner's robot and with their name on it. The one with the
// most stars stands on top, or whoever moved in today. A tap on one is a visit. A new one comes down from above, and lands.
// All of it is made here, nothing is fetched: one mesh for all of them, with its light worked out once (the sun and the sky that each corner sees), and the soft dark spot
// on the ground below. Whoever has none yet sees where it could stand. The house loads this file (house/main.js).
import * as T from 'three/webgpu'
import { Fn, attribute, float, mix, normalize, positionGeometry, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { uniform } from '../engine/uniform.js'
import { calm } from '../house/game.js'
import { SUN } from '../house/measures.js'
import { MyRoom, enter } from '../screens/home.js'
import { aside } from '../screens/looks.js'
import { dyeOf } from './dye.js'
import { LONG, ROW, stack } from './plan.js'
const { PI, abs, cos, floor, hypot, max, min, round, sin, sqrt, tan } = Math, lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b] }, unit = v => { const l = hypot(...v); return v.map(x => x / l) }
const V = new T.Vector3(), W = 2.5, H = 2.6, STEP = H + 0.03, TO = unit(SUN), DROP = 9, LAND = -0.88
// Where they stand, the first place that is free: one on the other to the right of the lawn, at the corner before it, farther back, to the left of the other lawn, or in one low
// row before the house, so that nothing hides a floor. ground: the piece of ground around them that gets darker, step: how finely
const STACK = { x: [-6.5, 23.5], z: [-9.5, 5.5], step: 0.34 }, SPOTS = [[36.4, 9.4], [28.6, 16.4], [36.4, -10], [-34.6, 0, 5]].map(([x, z, most]) => ({ x, z, most, ground: STACK })), LOW = { x: 2.4, z: 22.3, ground: { x: [-20, 34], z: [-4, 4], step: 0.45 } }
const DARK = lin('#1f2226'), STEEL = lin('#8d949c'), WIRE = lin('#2b2622'), BULB = lin('#ffc77a')
const turned = (x, z, t) => { const c = cos(t), s = sin(t); return [x * c + z * s, z * c - x * s] }
// who moved in today stands on top, whatever the stars say
const born = home => { const t = Date.parse(home.since); return Date.now() - t < 864e5 ? t : 0 }
// ---- the shape of one: a list of corners. Each one knows on which side of the box it is, for the light
class Steel {
  constructor() { this.v = []; this.i = [] }
  // dye: null is the owner's colour. o: { rough, metal, glow, tag: 1 the name is on it, 2 the same on white }
  quad(ps, n, { dye = null, rough = 0.42, metal = 0, glow = 0, tag = 0, side = n, deep = 0 } = {}) { const o = this.v.length; for (const p of ps) this.v.push({ p, n, dye, rough, metal, glow, tag, side, deep }); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  box(x, y, z, w, h, d, o, but = '') { const [a, b, c] = [w / 2, h / 2, d / 2], f = (k, n, l) => { if (!but.includes(k)) this.quad(l.map(([i, j, q]) => [x + i * a, y + j * b, z + q * c]), n, o) }; f('f', [0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]); f('b', [0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]); f('r', [1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]); f('l', [-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]); f('t', [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]) }
  // steel that goes to and fro along u; put(u, v, out) → a place, dir(a, b) → which way it looks (a along u, b out)
  folds(long, pitch, cuts, put, dir, deep, o) {
    const n = round(long / pitch), w = long / n, line = [[0, 0]]; for (let i = 0; i < n; i++) for (const [q, d] of [[0.18, 0], [0.34, 1], [0.68, 1], [0.84, 0]]) line.push([(i + q) * w, d]); line.push([long, 0])
    for (let i = 1; i < line.length; i++) { const [u0, d0] = line[i - 1], [u1, d1] = line[i], l = hypot(u1 - u0, (d1 - d0) * deep), N = dir((d1 - d0) * deep / l, (u1 - u0) / l); for (let j = 1; j < cuts.length; j++) this.quad([put(u0, cuts[j - 1], -d0 * deep), put(u1, cuts[j - 1], -d1 * deep), put(u1, cuts[j], -d1 * deep), put(u0, cuts[j], -d0 * deep)], N, { ...o, side: dir(0, 1), deep: (d0 + d1) / 2 }) }
  }
  ball(x, y, z, r, o) { const rows = 3, sides = 6, at = (i, j) => { const a = i / sides * PI * 2, b = -PI / 2 + j / rows * PI; return [cos(b) * sin(a), sin(b), cos(b) * cos(a)] }; for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const l = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; this.quad(l.map(q => [x + q[0] * r, y + q[1] * r * 1.25, z + q[2] * r]), unit(l.reduce((s, q) => s.map((v, k) => v + q[k]), [0, 0, 0])), o) } }
}
const BULBS = [0, 1, 2, 3, 4, 5].map(i => { const x = -LONG / 2 + 0.42 + i * (LONG - 0.84) / 5, k = (i % 5) / 5; return [x, H - 0.34 - 0.22 * sin(PI * (i / 5)), W / 2 + 0.13] })
function container() {
  const s = new Steel(), post = 0.16, x0 = -LONG / 2 + post / 2, long = LONG - post, z = W / 2, cuts = [0.1, 0.5, H - 0.55, H - 0.06], rim = { rough: 0.4 }, rubber = { dye: DARK, rough: 0.8 }, bare = { dye: STEEL, rough: 0.34, metal: 0.85 }
  s.folds(long, 0.32, cuts, (u, v, d) => [x0 + u, v, z - 0.02 + d], (a, b) => [a, 0, b], 0.075, { tag: 1 }); s.quad([[-x0, 0.1, 0.02 - z], [x0, 0.1, 0.02 - z], [x0, H, 0.02 - z], [-x0, H, 0.02 - z]], [0, 0, -1]); s.quad([[0.02 - LONG / 2, 0.1, -z], [0.02 - LONG / 2, 0.1, z], [0.02 - LONG / 2, H, z], [0.02 - LONG / 2, H, -z]], [-1, 0, 0])
  s.folds(long, 0.42, [z - 0.05, 0.4, -0.4, 0.05 - z], (u, v, d) => [x0 + u, H - 0.02 + d, v], (a, b) => [a, b, 0], 0.045, {})
  // the frame, and in every corner the block that a crane takes hold of
  for (const x of [-1, 1]) for (const q of [-1, 1]) { s.box(x * (LONG / 2 - post / 2), H / 2, q * (z - post / 2), post, H, post, rim, x < 0 ? 'r' : 'l'); for (const y of [0.09, H - 0.05]) { s.box(x * (LONG / 2 - 0.1), y, q * (z - 0.09), 0.23, 0.18, 0.22, rim); if (q > 0) s.box(x * (LONG / 2 - 0.1), y, z + 0.021, 0.1, 0.07, 0.008, rubber, 'btlr'); if (x > 0) s.box(LONG / 2 + 0.017, y, q * (z - 0.09), 0.008, 0.07, 0.1, rubber, 'btfl') } }
  for (const [y, h] of [[0.08, 0.16], [H - 0.04, 0.12]]) { for (const q of [-1, 1]) s.box(0, y, q * (z - 0.05), long, h, 0.12, rim, 'lr'); for (const x of [-1, 1]) s.box(x * (LONG / 2 - 0.05), y, 0, 0.12, h, W - 0.2, rim, 'fb') }
  // the doors, with their bars
  const X = LONG / 2 - 0.03; for (const q of [-1, 1]) { s.box(X, H / 2 + 0.02, q * 0.56, 0.04, H - 0.3, 1.06, rim, 'l'); for (let i = 0; i < 4; i++) s.box(X + 0.03, 0.46 + i * 0.56, q * 0.56, 0.035, 0.34, 0.84, rim, 'l'); for (const [w, h] of [[0.3, 0], [0.82, 1]]) { s.box(X + 0.085, H / 2, q * w, 0.035, H - 0.18, 0.035, bare, 'l'); s.box(X + 0.1, 1.16 + h * 0.06, q * (w - 0.1), 0.03, 0.035, 0.26, bare, 'l') } } s.box(X + 0.03, H / 2 + 0.02, 0, 0.05, H - 0.3, 0.035, rubber, 'l')
  // small bulbs on a string, for the evening
  BULBS.forEach(([x, y, q], i) => { s.box(x, y + 0.085, q, 0.045, 0.06, 0.045, { dye: WIRE, rough: 0.7 }); s.ball(x, y, q, 0.062, { dye: BULB, rough: 0.3, glow: 1 }); const [a, b] = BULBS[i + 1] ?? []; if (a === undefined) return; const m = [(x + a) / 2, (y + b) / 2 - 0.07], ends = [[x, y + 0.11], [m[0], m[1] + 0.1], [a, b + 0.11]]; for (const k of [0, 1]) { const [p, o] = [ends[k], ends[k + 1]]; s.quad([[p[0], p[1] - 0.012, q], [o[0], o[1] - 0.012, q], [o[0], o[1] + 0.012, q], [p[0], p[1] + 0.012, q]], [0, 0, 1], { dye: WIRE, rough: 0.7 }) } })
  return s
}
// the one that is not there yet: a dashed line where mine could stand
function outline() {
  const s = new Steel(), [x, z, lo, hi] = [LONG / 2 - 0.05, W / 2 - 0.05, 0.06, H - 0.05], o = { rough: 0.6, glow: 0.1 }, line = (a, b) => { const l = hypot(...a.map((v, i) => b[i] - v)), n = round(l / 0.6); for (let i = 0; i < n; i++) { const at = a.map((v, k) => v + (b[k] - v) * (i + 0.5) / n), size = a.map((v, k) => abs(b[k] - v) / n * 0.58 + 0.085); s.box(...at, ...size, o) } }
  for (const y of [lo, hi]) { for (const q of [-z, z]) line([-x, y, q], [x, y, q]); for (const q of [-x, x]) line([q, y, -z], [q, y, z]) } for (const p of [-x, x]) for (const q of [-z, z]) line([p, lo, q], [p, hi, q]); s.box(0, 1.34, z, 4.66, 1.36, 0.08, { rough: 0.8, glow: 0.16, tag: 2 }); return s
}
// ---- the light: which part of the sky a place sees, and is the sun hidden behind a container
const hits = (b, o, d, far = 60) => { const c = b.c, s = b.s, x = o[0] - b.at[0], z = o[2] - b.at[2], O = [x * c - z * s, o[1] - b.at[1], x * s + z * c], D = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]; let near = 0; for (let i = 0; i < 3; i++) { const e = b.half[i]; if (abs(D[i]) < 1e-6) { if (abs(O[i]) > e) return false; continue } const u = (-e - O[i]) / D[i], v = (e - O[i]) / D[i]; near = max(near, min(u, v)); far = min(far, max(u, v)); if (near > far) return false } return true }
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = floor(i / b) } return r }
// so many directions round n, more of them where the light counts more
const around = (n, many) => { const t = unit(abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]]), b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; return Array.from({ length: many }, (_, i) => { const u = halton(i + 1, 2), a = halton(i + 1, 3) * PI * 2, r = sqrt(u), h = sqrt(1 - u); return [0, 1, 2].map(k => t[k] * cos(a) * r + b[k] * sin(a) * r + n[k] * h) }) }
const SUNS = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * PI * 2 + 0.2, r = i % 2 ? 0.05 : 0.022, [t, b] = [unit([TO[2], 0, -TO[0]]), [0, 1, 0]]; return unit(TO.map((v, k) => v + (t[k] * cos(a) + b[k] * sin(a)) * r)) })
/** What a place sees, of 1: [the sun, the sky, the ground]. */
const sees = (boxes, o, rays, sun = true) => { let s = 0, up = 0, low = 0; if (sun) for (const d of SUNS) if (!boxes.some(b => hits(b, o, d))) s++; for (const d of rays) if (!boxes.some(b => hits(b, o, d))) { if (d[1] > 0) up++; else low++ } return [s / SUNS.length, up / rays.length, low / rays.length] }
const rest = () => new Promise(ok => setTimeout(ok))
export class Yard {
  /** s: the house (stage.js). */
  constructor(s) {
    Object.assign(this, { s, list: [], sign: '', job: null, t: 0, y: 0, v: 0, up: calm() ? 1 : 0, fresh: null, over: -1, held: 0, asked: new Set() }); this.fall = uniform(0); this.grow = uniform(calm() ? 1 : 0); this.picked = uniform(-1); this.glow = uniform(0)
    this.canvas = document.createElement('canvas'); this.rows = 9; this.canvas.width = phone ? 384 : 512; this.canvas.height = this.rows * (this.band = phone ? 105 : 140); this.names = new T.CanvasTexture(this.canvas); this.names.anisotropy = 8; this.names.flipY = false
    this.mesh = new T.Mesh(new T.BufferGeometry(), this.paint()); this.spot = new T.Mesh(new T.BufferGeometry(), this.shade()); Object.assign(this.spot, { renderOrder: -5 }); this.group = new T.Group(); this.group.name = 'yard'; this.group.add(this.spot, this.mesh); this.group.visible = false; for (const o of [this.mesh, this.spot]) o.frustumCulled = false; s.scene.add(this.group)
  }
  // ---- what it is made of
  paint() {
    const { light, house } = this.s, { weights: w } = house, m = new T.NodeMaterial(), dye = varying(attribute('dye', 'vec4')), how = varying(attribute('how', 'vec3')), lit = varying(attribute('lit', 'vec4')), tag = varying(attribute('tag', 'vec4')), one = attribute('one', 'vec2'), N0 = varying(attribute('normal', 'vec3')), on = varying(one.x)
    m.positionNode = positionGeometry.mul(vec3(1, this.grow, 1)).add(vec3(0, one.y.mul(this.fall), 0))
    m.fragmentNode = Fn(() => {
      const N = normalize(N0), in_ = step(0, tag.x).mul(step(tag.x, 1)).mul(step(0, tag.y)).mul(step(tag.y, 1)).mul(step(0.5, tag.w)), ink = texture(this.names, vec2(tag.x, tag.y.oneMinus().add(tag.z).div(this.rows))).r.mul(in_), hot = smoothstep(0.1, 0.6, on.sub(this.picked).abs()).oneMinus(), white = mix(ink, ink.oneMinus(), step(1.5, tag.w)), body = mix(dye.rgb, vec3(0.88, 0.85, 0.79), white.mul(0.94)).mul(hot.mul(0.6).add(1))
      // the open sky above, the pale ground below, and in the evening the small bulbs
      const sky = vec3(0.92, 1.0, 1.16).mul(w[0]).mul(lit.y), ground = vec3(0.98, 0.86, 0.72).mul(w[0].mul(0.32).add(w[1].mul(0.5))).mul(lit.z), bulbs = vec3(2.0, 1.22, 0.58).mul(this.glow).mul(lit.w)
      return light.finish(light.shade({ albedo: body, normal: N, rough: how.x.add(ink.mul(0.2)), metal: how.y, light: sky.add(ground).add(bulbs), sun: lit.x, shine: float(0.8), glow: body.mul(how.z).mul(this.glow.mul(3.4).add(0.35)) }))
    })(); return m
  }
  // what the ground loses of its light: the sun where a shadow falls, a part of the sky close by
  shade() {
    const m = new T.NodeMaterial(), { weights: w } = this.s.house; Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); this.dark = new T.DataTexture(new Uint8Array(4).fill(255), 1, 1); this.dim = texture(this.dark, vec2(uv().x, uv().y.oneMinus()))
    m.fragmentNode = Fn(() => { const d = this.dim, sun = mix(vec3(1), vec3(0.74, 0.83, 0.99), d.r.oneMinus().mul(w[1].x)), sky = mix(vec3(0.42, 0.42, 0.46), vec3(1), d.g); return vec4(mix(vec3(1), sun.mul(sky), this.grow.min(1)), 1) })(); return m
  }
  land({ x: [x0, x1], z: [z0, z1] }) { const g = new T.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-PI / 2); g.translate((x0 + x1) / 2, 0.13, (z0 + z1) / 2); return g }
  // ---- who is there
  // where they stand: in the picture of the whole house as it is at first, before anybody turned it and with no panel open; and also in the very first one, which the name of the
  // office moves to the side (opening.js): in neither of them one is cut. n: so many floors
  spot_(n = this.s.house.n) {
    const w = innerWidth, h = innerHeight, tall = w < h, by = aside(), pictures = [[0, 0], by].map(by => {
      const eye = Object.create(this.s.eye, Object.fromEntries(Object.entries({ part: { w: 1, h: 1 }, zoom: 1, a: 0.27, b: 0.24, s: { view: { aside: by } }, house: { n } }).map(([k, value]) => [k, { value }]))), v = eye.view('house'), [c, s, C, S] = [cos(v.a), sin(v.a), cos(v.b), sin(v.b)], one = h / 2 / v.r / tan(v.lens * PI / 360)
      return (x, y, z) => { const X = x - v.to.x, Y = y - v.to.y, Z = z - v.to.z, k = one / (1 - (X * s * C + Y * S + Z * c * C) / v.r); return [w * (0.5 - by[0]) + (X * c - Z * s) * k, h * (0.5 - by[1]) - (Y * C - (X * s + Z * c) * S) * k] }
    })
    // what lies over the picture: the round buttons, the line above them on a phone, the card of the demo, the name of the office
    const bars = [[w / 2 - 128, h - 70, w / 2 + 128, h]]; if (tall && w < 700) bars.push([w / 2 - 84, h - 112, w / 2 + 84, h]); else if (document.getElementById('madeup')) bars.push([w - 330, h - (w <= 1240 && h >= 520 ? 134 : 72), w, h])
    const name = w >= 700 && h >= 520 ? [0, h / 2 - 88, max(w * 0.044, 22) + min(w * 0.27, 460), h / 2 + 90] : null
    // (low ones have less choice: in the first picture, which is there for a moment, a bar may touch one of them, but the window cuts none)
    const free = (x, z, half, high, low) => pictures.every((at, first) => { const l = [-1, 1].flatMap(i => [0, high].flatMap(y => [-1, 1].map(j => at(x + i * half, LAND + y, z + j * W / 2)))), [x0, x1] = [min(...l.map(q => q[0])), max(...l.map(q => q[0]))], [y0, y1] = [min(...l.map(q => q[1])), max(...l.map(q => q[1]))]; return x0 > 3 && x1 < w - 3 && y1 < h - 6 && ![name, ...first && low ? [] : bars].some(b => b && x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]) })
    // (on a wide window the round buttons cover the middle of the row: there first all on the left of the path)
    const low = () => { const places = ROW.filter(([x]) => free(LOW.x + x, LOW.z, LONG / 2, H, true)); if (!tall) places.sort(([a], [b]) => (a > 0) - (b > 0) || abs(a) - abs(b)); return places.length > 1 ? { ...LOW, places } : null }; return tall && low() || SPOTS.find(q => free(q.x, q.z, LONG + 0.3, STEP * (q.most ? 3 : 2))) || low()
  }
  who({ places, most: high }) {
    const { link, house } = this.s, most = min(places?.length ?? high ?? this.rows, house.n * 2 + 1), all = Object.entries(link.feed.homes ?? {}).filter(([id]) => link.person(id)).sort(([, a], [, b]) => born(b) - born(a) || b.stars - a.stars || (a.at < b.at ? 1 : -1)), mine = all.find(([id]) => id === link.me), free = !!link.me && !mine && !this.s.game.tv?.on /* (nobody presses anything on a screen on the wall) */, l = all.slice(0, free ? most - 1 : most); if (mine && !l.includes(mine)) l[l.length - 1] = mine // (one's own is always in it)
    return [...free ? [{ id: '', free, stars: 0, dye: '#97340f', name: 'Yours?' }] : [], ...l.map(([id, home]) => ({ id, stars: home.stars, dye: dyeOf(link.person(id)), name: this.name(id) }))]
  }
  name(id) { const { link, office } = this.s, p = link.person(id); return office?.screens?.folk?.name?.(p) ?? p?.name ?? id }
  // ---- it is made anew when somebody moves in, or when another one has the most stars
  async make(list, spot) {
    const at = spot.places?.slice(0, list.length) ?? stack(list.length), full = this.full ??= container(), none = this.none ??= outline(), shapes = list.map(q => q.free ? none : full), N = shapes.reduce((s, q) => s + q.v.length, 0), out = { position: new Float32Array(N * 3), normal: new Float32Array(N * 3), dye: new Float32Array(N * 4), how: new Float32Array(N * 3), lit: new Float32Array(N * 4), tag: new Float32Array(N * 4), one: new Float32Array(N * 2) }, index = new Uint32Array(shapes.reduce((s, q) => s + q.i.length, 0)); let v0 = 0, i0 = 0
    const boxes = at.map(([x, y, z, t]) => ({ at: [x, y * STEP + H / 2, z], half: [LONG / 2 - 0.01, H / 2 - 0.02, W / 2 - 0.01], c: cos(t), s: sin(t), t })), old = this.list.map(q => q.id), fresh = old.length && !calm() ? list.findIndex(q => !q.free && !old.includes(q.id)) : -1, still = boxes.filter((_, i) => i !== fresh && !list[i].free) // (what comes from above throws no shadow yet)
    if (fresh >= 0) this.flies = list[fresh].id
    for (const [i, q] of list.entries()) {
      const [x, y, z, t] = at[i], shape = shapes[i], from = v0, own = lin(q.dye), kept = new Map(), rays = new Map(), ways = side => { const k = side.map(v => round(v * 2)).join(); if (!rays.has(k)) { const [a, b] = turned(side[0], side[2], t); rays.set(k, around([a, side[1], b], phone ? 14 : 22)) } return rays.get(k) }
      shape.v.forEach((c, k) => {
        const o = from + k, [px, pz] = turned(c.p[0], c.p[2], t), [nx, nz] = turned(c.n[0], c.n[2], t), P = [px + x, c.p[1] + y * STEP, pz + z], main = c.side, key = `${main.map(v => round(v * 2))} ${c.p.map(v => round(v / 0.13))}`; out.position.set(P, o * 3); out.normal.set([nx, c.n[1], nz], o * 3); out.dye.set([...c.dye ?? own, 1], o * 4); out.how.set([c.rough, c.metal, c.glow], o * 3); out.one.set([i, q.id === this.flies ? 1 : 0], o * 2)
        // the name, big on the side
        out.tag.set([(c.p[0] + 2.2) / 4.4, (c.p[1] - (c.tag > 1 ? 0.72 : 0.42)) / (4.4 * this.band / this.canvas.width), i, c.tag], o * 4)
        let l = kept.get(key); if (!l) { const [sx, sz] = turned(main[0], main[2], t), before = [P[0] + sx * 0.13, P[1] + main[1] * 0.13, P[2] + sz * 0.13]; l = sees(i === fresh ? boxes : still, before, ways(main)); kept.set(key, l) }
        // the bulbs of this one
        let warm = 0; if (!c.glow) for (const b of BULBS) { const d = b.map((v, j) => v - c.p[j]), r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 0.05; warm += max(0, (d[0] * c.n[0] + d[1] * c.n[1] + d[2] * c.n[2]) / sqrt(r2)) / r2 }
        const deep = 1 - c.deep * 0.24; out.lit.set([l[0], l[1] * deep, l[2] * deep, min(6, warm * 0.09)], o * 4)
      }); shape.i.forEach(v => { index[i0++] = v + from }); v0 += shape.v.length; await rest()
    }
    const g = new T.BufferGeometry(); for (const [k, a] of Object.entries(out)) g.setAttribute(k, new T.BufferAttribute(a, a.length / N)); g.setIndex(new T.BufferAttribute(index, 1)); const dark = await this.below(still, spot.ground)
    this.mesh.geometry.dispose(); this.mesh.geometry = g; const was = this.dark; this.dark = dark; this.dim.value = dark; was.dispose(); this.boxes = boxes; this.list = list; this.group.position.set(spot.x, LAND, spot.z); this.spot.geometry.dispose(); this.spot.geometry = this.land(spot.ground); this.write(list); if (fresh >= 0) { this.y = DROP; this.v = 0; this.fresh = 0; this.fall.value = DROP }
    if (!this.warm) { this.warm = true; await this.s.house.prepare([this.spot, this.mesh]) }
  }
  // how dark the ground is, as a small picture
  async below(boxes, { x: [x0, x1], z: [z0, z1], step }) {
    const d = phone ? max(0.5, step) : step, w = round((x1 - x0) / d), h = round((z1 - z0) / d), data = new Uint8Array(w * h * 4), rays = around([0, 1, 0], 24); let from = performance.now()
    for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) { const X = x0 + (i + 0.5) * d, Z = z0 + (j + 0.5) * d, edge = min(1, min(X - x0, x1 - X, Z - z0, z1 - Z) / 2), [sun, sky] = sees(boxes, [X, 0.02, Z], rays), k = (j * w + i) * 4; data[k] = 255 * (1 - (1 - sun) * edge); data[k + 1] = 255 * (1 - (1 - sky) * edge); data[k + 3] = 255 } if (performance.now() - from > 6) { await rest(); from = performance.now() } }
    const t = new T.DataTexture(data, w, h); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, flipY: false, needsUpdate: true }); return t
  }
  // the names, as with a stencil, and the stars
  write(list) {
    const { canvas: e, band } = this, c = e.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, e.width, e.height); c.fillStyle = '#fff'; c.textBaseline = 'middle'; const font = getComputedStyle(document.body).fontFamily
    list.forEach(({ name, stars }, i) => { const y = (i + 0.54) * band, tail = stars ? `\u2605 ${stars}` : ''; c.font = `800 ${band * 0.44}px ${font}`; const t = tail ? c.measureText(tail).width + band * 0.35 : 0; c.textAlign = 'right'; if (tail) c.fillText(tail, e.width - 6, y + band * 0.05); c.textAlign = 'left'; c.letterSpacing = `${band * 0.02}px`; const text = name.toUpperCase(); let size = band * 0.84; do c.font = `850 ${size}px ${font}`; while (c.measureText(text).width > e.width - 8 - t && (size *= 0.94) > 20); c.fillText(text, 4, y); c.letterSpacing = '0px' }); this.names.needsUpdate = true
  }
  look() { const spot = this.spot_(), list = spot ? this.who(spot) : []; if (!list.length) { this.sign = ''; this.list = []; return } /* (no place for them, or nobody has one and nobody is signed in) */ const sign = `${spot.x} ${spot.places?.map(q => q[0])} ${list.map(q => q.id + q.dye)}`, text = list.map(q => q.name + q.stars).join(); if (sign !== this.sign) { this.sign = sign; this.text = text; this.job = (this.job ?? Promise.resolve()).then(() => sign === this.sign && this.make(list, spot)).catch(e => console.warn('the stack:', e)) } else if (text !== this.text && this.list.length) { this.text = text; this.list = list; this.write(list) } }
  // ---- which one is under the pointer
  under(p) {
    const { game } = this.s, { position: at } = this.group, { origin: o, direction: d } = game.ray(p), O = [o.x - at.x, o.y - at.y, o.z - at.z], D = [d.x, d.y, d.z], best = (more, far) => this.boxes.reduce((s, b, i) => { if (!hits({ ...b, half: b.half.map(v => v + more) }, O, D, 1e4)) return s; const q = far(b.at.map((v, k) => v - O[k])); return q < s[1] ? [i, q] : s }, [-1, 1e9])[0], i = best(0, v => hypot(...v)); if (i >= 0 || !p.touch) return i
    // (a thumb is less exact: also the one right beside it, when no floor is there)
    return game.over(p) === null ? best(0.8, v => { const t = v[0] * D[0] + v[1] * D[1] + v[2] * D[2]; return hypot(...v.map((q, k) => q - D[k] * t)) }) : -1
  }
  // whoever points at one will likely go in: what stands in there is on its way
  soon({ id, free }) { if (free || this.asked.has(id)) return; this.asked.add(id); Promise.all([import('./things.js').then(m => m.fetchAll(this.s.link.feed.homes[id].things.map(t => t[0]))), import('./ui.js')]).catch(() => this.asked.delete(id)) }
  update(dt) {
    const { s } = this, { eye, game, house, office } = s; const size = `${innerWidth} ${innerHeight} ${house.n} ${!!game.tv?.on}`; if (s.link.feed.homes !== this.homes || size !== this.size) { this.homes = s.link.feed.homes; this.size = size; this.look() }
    const open = this.list.length > 0 && this.warm && (eye.mode !== 'floor' || eye.k < 1); this.group.visible = open; if (!open) { this.over = -1; return } this.glow.value = document.body.dataset.hour === 'evening' ? 1 : 0.12
    // at first they come up out of the ground, all together
    if (this.up < 1) { this.up = min(1, this.up + dt / 0.8); const k = this.up - 1; this.grow.value = 1 + 2.4 * k ** 3 + 1.4 * k ** 2 }
    // the new one lands, but not while the doors of a room are shut before it: whoever bought it sees it on the way back
    if (this.fresh !== null && eye.mode === 'house' && eye.k >= 0.95 && (office?.screens?.ui?.doors.hidden ?? true)) { this.fresh += dt; if (this.fresh > 0.25) { this.v -= 24 * dt; this.y += this.v * dt; if (this.y <= 0) { this.y = 0; if (this.v < -9) { s.noise?.thump_?.(0.5); this.job = this.make(this.list, this.spot_()) /* with its shadow */ } this.v = this.v < -2 ? -this.v * 0.24 : 0; if (!this.v) this.fresh = null } this.fall.value = this.y } }
    this.point(game, office)
  }
  point(game, office) {
    const { input } = game, screens = office?.screens; let on = -1; if (game.mode === 'tower' && input && !this.s.launch?.film && !office?.busy) { const m = input.pointers.find(p => !p.touch && !p.down && !p.ended); if (m && input.by === 'mouse') on = this.under(m); const tap = input.pointers.find(p => p.ended && p.far < 0.035 && (p.touch || p.button === 0)); if (tap) { const i = this.under(tap); if (i >= 0 && screens) { const { id, free } = this.list[i]; if (free) MyRoom.open(screens); else enter(screens, id) } } }
    this.held = on === this.over ? this.held + 1 : 0; this.over = on; this.picked.value = on; if (on < 0) return; if (this.held === 14) this.soon(this.list[on])
    this.s.picture.renderer.domElement.style.cursor = 'pointer'; const q = this.list[on], e = document.getElementById('tag'), b = this.boxes[on].at, { position: at } = this.group; game.words('tag', q.free ? 'Get your container' : q.id === this.s.link.me ? 'My room' : `Visit ${q.name}`)
    if (e) { V.set(at.x + b[0], at.y + b[1] + H / 2 + 0.7, at.z + b[2]).project(this.s.camera); e.style.left = `${min(94, (V.x + 1) * 50)}%`; e.style.top = `${(1 - V.y) * 50}%` }
  }
}
