// SPDX-License-Identifier: Apache-2.0
// What is printed in the shops: price plates of enamel, round badges, the paper of the printer. One picture holds everything that is
// written on them, one mesh draws all of them, and they stand in the light of their room like everything else.
//   prints.put('plate', { at, q, size, room, glow, key, draw }, camera)     in every frame in which it should be seen
//   key: what is written on it (things with the same key share a cell)      draw(g, w, h): paints it, once
import * as T from 'three/webgpu'
import { Fn, attribute, float, floor, mix, normalize, positionGeometry, positionWorld, step, texture, varying, vec2, vec4 } from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { Herd, Stock } from './herd.js'
import { bench } from './kit.js'
import { loop, paints } from './pieces.js'
import { FONT } from './sheets.js'
import { MIRROR, corners } from './tower.js'
const { sin, cos, PI, abs, sqrt } = Math, TAU = PI * 2
// a cell of the picture is 8 x 3; on a phone half as fine
const CW = phone ? 128 : 256, CH = CW * 3 / 8, COLS = 4, ROWS = 40, MOST = COLS * ROWS, V = new T.Vector3()
// the face of a print: the kind of paint that means "take it from the picture" (a number the rooms use for lamps of machines, never here)
const face = k => k.P('leds', '#ffffff', { rough: 0.32, coat: 0.7 }), page = k => k.P('leds', '#ffffff', { rough: 0.8, soft: 0.3 })
// a flat board with round corners, w x h, its picture upright on it
const card = (k, w, h, r, z, paint, back = false) => k.sheet((u, v) => { const x = (u - 0.5) * w, e = abs(x) - (w / 2 - r), y = h / 2 - (e > 0 ? r - sqrt(Math.max(0, r * r - e * e)) : 0); return [x, (v - 0.5) * 2 * y, z] }, 20, 2, paint, { back, keep: true, uv: p => [back ? 0.5 - p[0] / w : p[0] / w + 0.5, 0.5 - p[1] / h] })
const SHAPES = {
  // a plate of enamel in a frame of brass, on two small feet
  plate: (k, p) => { const w = 0.172, h = 0.0645; k.at({ rx: PI / 2 }, () => k.plate(k.outline(w + 0.012, h + 0.012, 0.015), 0.007, p.brass, { soft: 0.002, rings: 1 })); card(k, w, h, 0.012, 0.0012, face(k)); for (const e of [-1, 1]) k.at({ p: [e * 0.05, -0.028, -0.012] }, () => k.board(0.007, 0.022, 0.02, p.brass, { soft: 0.002, keep: true })) },
  // the same without feet, for walls
  sign: (k, p) => { const w = 0.172, h = 0.0645; k.at({ rx: PI / 2 }, () => k.plate(k.outline(w + 0.012, h + 0.012, 0.015), 0.012, p.brass, { soft: 0.002, rings: 1 })); card(k, w, h, 0.012, 0.0012, face(k)); for (const e of [-1, 1]) k.at({ p: [e * 0.078, 0, 0.0015] }, () => k.ball(0.0036, p.brass, { sides: 6, rows: 4, keep: true })) },
  // a round badge: the picture of the shop in the middle of a cell
  badge: (k, p) => { const r = 0.05; k.sheet((u, v) => { const a = v * TAU; return [cos(a) * r * u, sin(a) * r * u, 0.004 * (1 - u * u)] }, 3, 28, face(k), { keep: true, wrapV: true, uv: q => [0.5 + q[0] / r * 0.1875, 0.5 - q[1] / r * 0.5] }); k.at({ rx: PI / 2 }, () => k.tube(loop(r, 28), 0.0045, p.brass, { sides: 6, keep: true })) },
  // a lit panel in a wall or a machine, without a frame of its own
  panel: k => { card(k, 0.5, 0.1875, 0.01, 0.002, page(k)) },
  // two boards that lean against each other, for a counter: its foot is at 0, it looks to +z
  tent: (k, p) => { const w = 0.44, h = 0.165, a = 0.24; for (const e of [1, -1]) k.at({ ry: e > 0 ? 0 : PI, p: [0, 0, e * 0.052] }, () => k.at({ rx: -a }, () => { k.at({ p: [0, h / 2 + 0.012, 0] }, () => { k.board(w + 0.034, h + 0.034, 0.014, p.walnut, { soft: 0.005, keep: true }); if (e > 0) { card(k, w, h, 0.012, 0.0085, face(k)); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.at({ p: [x * (w / 2 - 0.009), y * (h / 2 - 0.009), 0.009] }, () => k.ball(0.0045, p.brass, { sides: 6, rows: 4, keep: true })) } }) })); k.at({ p: [0, h + 0.036, 0], rz: PI / 2 }, () => k.turned([[0, -w / 2 - 0.025], [0.008, -w / 2 - 0.025], [0.008, w / 2 + 0.025], [0, w / 2 + 0.025]], p.brass, { sides: 8, per: 1, keep: true })) },
  // one piece of the paper that comes out of the printer, a little curled; as long as one line needs
  strip: k => { for (const back of [false, true]) k.sheet((u, v) => [(v - 0.5) * 0.24, (0.5 - u) * 0.0901, 0], 3, 2, page(k), { back, keep: true, uv: p => back ? [0.012, 0.5] : [p[0] / 0.24 + 0.5, 0.5 - p[1] / 0.0901] }) }
}
export class Prints {
  constructor(stage) {
    this.stage = stage; const { tower, picture: { renderer } } = stage, levels = phone ? [1, 2] : [0, 1, 2], stock = new Stock(); for (const [name, make] of Object.entries(SHAPES)) for (const l of levels) { const k = bench({ level: l, seed: 3 }); make(k, paints(k)); stock.add(`${name} ${l}`, corners(k.S, null, 1, 0)) } stock.seal()
    const c = this.big = document.createElement('canvas'); c.width = CW * COLS; c.height = CH * ROWS; const s = this.sheet = new T.CanvasTexture(c); Object.assign(s, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 10, flipY: false }); this.g = c.getContext('2d'); this.g.fillStyle = '#e9e2d2'; this.g.fillRect(0, 0, c.width, c.height)
    const one = this.one = document.createElement('canvas'); one.width = CW; one.height = CH; this.pen = one.getContext('2d'); this.small = Object.assign(new T.CanvasTexture(one), { colorSpace: T.SRGBColorSpace, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, flipY: false }); this.cells = new Map(); this.free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i); this.wait = []; this.now = 0
    this.levels = levels; this.herd = new Herd(renderer, stock, this.paint(), phone ? 170 : 420, 'prints').set(m => { m.castShadow = true; m.layers.enable(MOVES); m.layers.enable(MIRROR) }); tower.group.add(this.herd.group); this.parts = Object.fromEntries(Object.keys(SHAPES).map(n => [n, levels.map(l => this.herd.part(`${n} ${l}`))])); this.pool = []; this.used = 0; this.herd.begin()
  }
  paint() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(); m.shadowSide = T.DoubleSide; const W = tower.set(positionGeometry, attribute('normal', 'vec4').xyz), v = tower.common(m, null, 'thing', { ...W, i1: vec4(1) }), how = attribute('at2', 'vec4'), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), at = varying(attribute('uv', 'vec2').mul(vec2(1 / COLS, 1 / ROWS)).add(how.xy)), shine = varying(how.z), E = v.E(0)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, V = v.V(), N = normalize(v.N), kind = floor(surf.x.mul(63).add(0.5)).mod(16), on = step(8.5, kind).mul(step(kind, 9.5)), c = texture(this.sheet, at).bias(float(-0.4)).rgb, near = light.blobShade(P, N), see = (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone), own = mix(tint.rgb.mul(tint.rgb), c, on)
      return tower.finish(tower.shade({ N, V, albedo: own.mul(0.96).add(0.008), rough: tint.a, metal: surf.y, held: float(1.5), coat: surf.z, coatRough: float(0.1), light: E.mul(near), sun: tower.sunSeen(Q, v.w, N, true).mul(near.mul(0.62).add(0.38)), shine: float(1), see }).add(c.mul(on).mul(shine)), P)
    })(); return m
  }
  // ---- what is written: the cell of a text; painted at once while the page opens, later a few in each frame
  cell(key, draw) {
    let c = this.cells.get(key); if (c) { c.used = this.now; return c }
    if (!this.free.length) { let old = null; for (const q of this.cells.values()) if (q.used < this.now - 1 && (!old || q.used < old.used)) old = q; if (!old) return null; this.cells.delete(old.key); this.free.push(old.i) }
    const i = this.free.pop(); c = { key, draw, i, used: this.now, u: (i % COLS) / COLS, v: Math.floor(i / COLS) / ROWS, ready: false }; this.cells.set(key, c); this.wait.push(c); return c
  }
  // everything that waits, into the picture that has not been to the card yet
  all() { const { g } = this; for (const c of this.wait) { g.save(); g.translate((c.i % COLS) * CW, Math.floor(c.i / COLS) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); g.scale(CW / 256, CW / 256); c.draw(g, 256, 96); g.restore(); c.ready = true } this.wait.length = 0; this.sheet.needsUpdate = true }
  put(name, { at, q, size = 1, room, glow = 0, key, draw }, camera = this.stage.camera) {
    const { tower } = this.stage, d = V.copy(at).distanceTo(camera.position); if (d > (phone ? 9 : 16) * size || tower.frustum && !tower.frustum.containsPoint(at) && d > 1) return; const c = this.cell(key, draw); if (!c?.ready) return; const R = this.pool[this.used++] ??= new Float32Array(16), l = Math.max(0, this.levels.indexOf(d < 3 * size ? 0 : d < 7 * size ? 1 : 2))
    R[0] = at.x; R[1] = at.y; R[2] = at.z; R[3] = size; R[4] = q.x; R[5] = q.y; R[6] = q.z; R[7] = q.w; R[8] = c.u; R[9] = c.v; R[10] = glow; R[11] = 0; R[12] = room[0]; R[13] = room[1]; R[14] = room[2]; R[15] = room[3]; this.parts[name][l].add(R, this.used)
  }
  draw() {
    const { renderer } = this.stage.picture; for (let k = 0; k < 3 && this.wait.length; k++) { const c = this.wait.shift(), g = this.pen; if (this.cells.get(c.key) !== c) continue; g.save(); g.scale(CW / 256, CW / 256); g.clearRect(0, 0, 256, 96); c.draw(g, 256, 96); g.restore(); this.small.needsUpdate = true; renderer.copyTextureToTexture(this.small, this.sheet, null, new T.Vector2((c.i % COLS) * CW, Math.floor(c.i / COLS) * CH)); c.ready = true }
    this.herd.end(true); this.herd.begin(); this.used = 0; this.now++
  }
}
// ---- how the plates are painted
const RARE = { common: '#b9c0cc', rare: '#3f9bf2', epic: '#a565f2', legendary: '#f5a623', unique: '#f2609f' }
const star = (g, x, y, r, dent = 0.46) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, q = i & 1 ? r * dent : r; g.lineTo(x + sin(a) * q, y - cos(a) * q) } g.closePath() }
export const coin = (g, x, y, r) => { const s = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); s.addColorStop(0, '#ffe58a'); s.addColorStop(0.7, '#f7b62e'); s.addColorStop(1, '#d98a12'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = r * 0.13; g.strokeStyle = '#b96f0a'; g.stroke(); g.beginPath(); g.arc(x, y, r * 0.74, 0, 7); g.lineWidth = r * 0.08; g.strokeStyle = 'rgba(150,84,4,.55)'; g.stroke(); star(g, x, y + r * 0.03, r * 0.52); g.fillStyle = '#b96f0a'; g.fill() }
const lock = (g, x, y, s, c) => { g.strokeStyle = c; g.lineWidth = s * 0.16; g.beginPath(); g.arc(x, y - s * 0.16, s * 0.26, PI, 0); g.lineTo(x + s * 0.26, y + s * 0.1); g.moveTo(x - s * 0.26, y - s * 0.16); g.lineTo(x - s * 0.26, y + s * 0.1); g.stroke(); g.fillStyle = c; g.beginPath(); g.roundRect(x - s * 0.42, y - s * 0.02, s * 0.84, s * 0.6, s * 0.12); g.fill() }
const check = (g, x, y, s, c) => { g.strokeStyle = c; g.lineWidth = s * 0.2; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s * 0.36, y + s * 0.02); g.lineTo(x - s * 0.08, y + s * 0.3); g.lineTo(x + s * 0.4, y - s * 0.3); g.stroke() }
const ground = (g, w, h, c, rare) => { g.fillStyle = c; g.fillRect(0, 0, w, h); if (rare) { g.fillStyle = RARE[rare] ?? RARE.common; g.fillRect(0, h - 11, w, 11) } }
const line = (g, text, x, y, size, c, { weight = 900, align = 'left', most = 230 } = {}) => { g.textBaseline = 'middle'; g.textAlign = align; g.fillStyle = c; g.font = `${weight} ${size}px ${FONT}`; const l = g.measureText(text).width; if (l > most) { g.font = `${weight} ${size * most / l}px ${FONT}` } g.fillText(text, x, y); return Math.min(l, most) }
const middle = (g, text, size, sign, w) => { g.font = `900 ${size}px ${FONT}`; const l = Math.min(150, g.measureText(text).width), all = l + sign + 12, x = (w - all) / 2; return [x + sign / 2, x + sign + 12] }
export const PLATES = {
  price: (n, rare) => (g, w, h) => { ground(g, w, h, '#fbf3e0', rare); const t = n ? String(n) : 'free'; if (!n) return line(g, t, w / 2, 43, 50, '#2f7d55', { align: 'center' }); const [a, b] = middle(g, t, 58, 54, w); coin(g, a, 42, 26); line(g, t, b, 45, 58, '#2c1d13', { most: 150 }) },
  mine: rare => (g, w, h) => { ground(g, w, h, '#2f8a5d', rare); const [a, b] = middle(g, 'yours', 46, 40, w); check(g, a, 42, 40, '#ffffff'); line(g, 'yours', b, 43, 46, '#ffffff', { most: 150 }) },
  level: (n, rare) => (g, w, h) => { ground(g, w, h, '#33293f', rare); const t = `level ${n}`, [a, b] = middle(g, t, 40, 38, w); lock(g, a, 39, 42, '#ffd98a'); line(g, t, b, 43, 40, '#fff2d8', { most: 165 }) },
  shut: rare => (g, w, h) => { ground(g, w, h, '#33293f', rare); lock(g, w / 2, 39, 54, '#ffd98a') },
  part: (have, goal) => (g, w, h) => { ground(g, w, h, '#1d2c33'); const t = `${have} / ${goal}`, [a, b] = middle(g, t, 38, 36, w); coin(g, a, 33, 18); line(g, t, b, 35, 38, '#ffe9b8', { most: 170 }); g.fillStyle = '#0d1519'; g.beginPath(); g.roundRect(18, 64, w - 36, 18, 9); g.fill(); g.fillStyle = '#ffc23d'; const l = Math.max(have ? 18 : 0, (w - 36) * Math.min(1, have / goal)); if (l) { g.beginPath(); g.roundRect(18, 64, l, 18, 9); g.fill() } },
  // how many coins there are, in lamps
  count: n => (g, w, h) => { g.fillStyle = '#120c08'; g.fillRect(0, 0, w, h); coin(g, 40, h / 2, 25); g.shadowColor = '#ff9a2e'; g.shadowBlur = 10; line(g, String(n).replace(/\B(?=(\d{3})+$)/g, ' '), 78, h / 2 + 3, 60, '#ffc163', { most: 166 }); g.shadowBlur = 0 },
  // whose pile of coins it is
  best: (name, n) => (g, w, h) => { ground(g, w, h, '#f7ecd2'); line(g, name, w / 2, 32, 32, '#3a2618', { align: 'center', weight: 800, most: 226 }); const t = String(n), [a, b] = middle(g, t, 34, 30, w); coin(g, a, 69, 15); line(g, t, b, 70, 34, '#a5621a', { most: 130 }) },
  closed: () => (g, w, h) => { ground(g, w, h, '#7a2a2b'); g.strokeStyle = '#f6e3bd'; g.lineWidth = 3; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 9); g.stroke(); line(g, 'CLOSED', w / 2, h / 2 + 2, 54, '#fbeccb', { align: 'center', most: 206 }) },
  done: () => (g, w, h) => { ground(g, w, h, '#2f8a5d'); const [a, b] = middle(g, 'built!', 46, 40, w); check(g, a, 46, 40, '#ffffff'); line(g, 'built!', b, 48, 46, '#ffffff', { most: 150 }) }
}
// a badge has 96 x 96 in the middle of its cell. The signs of the shops
const SIGNS = {
  hats: g => { g.beginPath(); g.ellipse(0, 20, 34, 8, 0, 0, 7); g.fill(); g.fillRect(-19, -24, 38, 42); }, wings: g => { for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * 3, -4); g.bezierCurveTo(q * 14, -30, q * 34, -26, q * 38, -18); g.bezierCurveTo(q * 34, -2, q * 26, 12, q * 5, 16); g.fill() } },
  petshop: g => { g.beginPath(); g.ellipse(0, 12, 18, 15, 0, 0, 7); g.fill(); for (const [x, y] of [[-24, -4], [-9, -19], [9, -19], [24, -4]]) { g.beginPath(); g.ellipse(x, y, 7, 9.5, 0, 0, 7); g.fill() } }, depot: g => { g.beginPath(); g.roundRect(-25, -22, 50, 46, 5); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-6, -22, 12, 20); g.fillRect(-25, -4, 50, 3) },
  smackbar: g => { g.beginPath(); g.roundRect(-20, -26, 40, 36, 15); g.fill(); g.beginPath(); g.ellipse(-20, -4, 9, 12, 0.3, 0, 7); g.fill(); g.fillRect(-14, 14, 28, 12) }, workshop: g => { g.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, r = i % 4 < 2 ? 31 : 22; g.lineTo(cos(a) * r, sin(a) * r) } g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill() },
  gallery: g => { g.beginPath(); g.roundRect(-18, -27, 36, 54, 6); g.fill(); g.fillStyle = 'rgba(0,0,0,.45)'; star(g, 0, 0, 13); g.fill() }, scoredesk: g => coin(g, 0, 0, 30)
}
export const badge = (id, paper, ink) => (g, w, h) => { g.fillStyle = paper; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.fillStyle = ink; SIGNS[id]?.(g); g.restore() }
// one line of the receipt
export const receipt = (left, right, o = {}) => (g, w, h) => { g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, w, h); if (o.cut) { g.strokeStyle = '#b8b0a0'; g.lineWidth = 3; g.setLineDash([9, 9]); g.beginPath(); g.moveTo(0, 3); g.lineTo(w, 3); g.stroke(); g.setLineDash([]) } if (!right) return line(g, left, w / 2, h / 2, o.size ?? 40, o.ink ?? '#33302b', { align: 'center', weight: o.weight ?? 800 }); line(g, left, 12, h / 2, 32, '#4a463f', { weight: 700, most: 160 }); line(g, right, w - 12, h / 2, 38, right[0] === '-' ? '#b23a2c' : '#1f7a4c', { align: 'right', most: 80 }) }
