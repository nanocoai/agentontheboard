// SPDX-License-Identifier: Apache-2.0
// The building site: a crane with its driver in a yellow helmet, the frame and the ropes a whole floor hangs on, four drones that
// carry the garden away for a moment, and birds. All of it is made here from bars and boxes, nothing is fetched. What they do and
// when is in grow.js; in here is only how they look, and how a rope lies between two places.
//   const site = new Site(stage); await site.ready()          its shaders are made: call it before the show
//   site.stand(top)                                           the crane is there, for a roof that is so high
//   site.turn(a, r, { sag })                                  its arm points to a (0: to the front), its trolley is r metres out
//   site.foundation()                                         (before ready) the plate on the bare land for the first floor of all
import * as T from 'three/webgpu'
import { texture, uv } from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { Shape, painted } from './bench.js'
import { X0, X1, Z0, Z1 } from './plan.js'
const { sin, cos, PI, hypot, max, min, round } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0)
const YELLOW = '#e39a10', DARK = '#33363d', STEEL = '#8d949c', WHITE = '#d9d0c1', CORAL = '#cf5435', STONE = '#c4bbad'
// Where it stands: behind the house at the right. MID is the middle of a floor: the arm reaches so far
export const FOOT = { x: 25.5, z: -15.5 }, MID = { x: (X0 + X1) / 2, z: (Z0 + Z1) / 2 }, REACH = hypot(MID.x - FOOT.x, MID.z - FOOT.z), HOME = Math.atan2(MID.x - FOOT.x, MID.z - FOOT.z)
// so high over the old roof is the arm; so high over the boards of a floor is the frame that carries it, and the hook over the frame
export const ARM = 25, FRAME = 6.05, HOOK = 5.6
// a mast or an arm of bars, along y: four posts, rungs, and a slanted bar in each field
const lattice = (s, y0, y1, wide, step, thick, thin, colour) => { const w = wide / 2, n = max(1, round((y1 - y0) / step)), P = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (const [x, z] of P) s.bar([x, y0, z], [x, y1, z], thick, colour, [0.42]); for (let i = 0; i < n; i++) { const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n; P.forEach(([x, z], k) => { const [X, Z] = P[(k + 1) % 4]; s.bar([x, b, z], [X, b, Z], thin, colour, [0.42]); s.bar(...((i + k) % 2 ? [[x, a, z], [X, b, Z]] : [[X, a, Z], [x, b, z]]), thin, colour, [0.42]) }) } }
/** The yellow helmet: its rim is at 0. */
export const helmet = (r = 0.33) => new Shape().turned([[r * 1.2, -0.01], [r * 1.22, 0.015], [r * 1.02, 0.03], [r, 0.1], [r * 0.88, 0.2], [r * 0.62, 0.285], [r * 0.3, 0.325], [0, 0.335]], '#f5ae12', [0.3], 28).box(0, 0.21, 0, 0.055, 0.29, r * 1.72, '#f8bd35', [0.35]).at(0, 0.004, r * 1.18, [0.16, 0, 0], s => s.box(0, 0, 0, r * 1.5, 0.026, r * 0.72, '#f5ae12', [0.3])).done()
// ---- the crane. Its arm is along z: turned by a it points to (sin a, cos a)
function arm() {
  const s = new Shape(), L = REACH + 7, B = -13.5, y = 0.9, field = 2.1
  // two bars below, one above, and the slanted ones between them
  for (const x of [-0.62, 0.62]) s.bar([x, 0, B], [x, 0, L], 0.19, YELLOW, [0.42]); s.bar([0, 1.35, 0.6], [0, 1.35, L - 1.2], 0.19, YELLOW, [0.42]); for (let z = 0.6, i = 0; z < L - 1.4; z += field, i++) { for (const x of [-0.62, 0.62]) { s.bar([x, 0, z], [0, 1.35, z + field / 2], 0.1, YELLOW, [0.42]); s.bar([0, 1.35, z + field / 2], [x, 0, min(L - 0.3, z + field)], 0.1, YELLOW, [0.42]) } s.bar([-0.62, 0, z], [0.62, 0, z], 0.1, YELLOW, [0.42]) }
  s.bar([-0.62, 0, L], [0.62, 0, L], 0.19, CORAL, [0.4]); s.box(0, 0.22, L, 0.36, 0.36, 0.2, '#ff5a36', [0.4, 0, 0.7])
  // the head over the mast, the stays, the short arm with its weight
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) s.bar([x, 0, z], [x * 0.18, 5.4, z * 0.18 - 0.3], 0.17, YELLOW, [0.42]); s.box(0, 5.5, -0.3, 0.6, 0.34, 0.6, DARK, [0.5]); s.box(0, 5.86, -0.3, 0.26, 0.34, 0.26, '#ff5a36', [0.4, 0, 0.9])
  for (const x of [-0.3, 0.3]) { s.bar([x * 0.4, 5.4, -0.2], [x * 0.6, 1.4, L * 0.62], 0.075, DARK, [0.5]); s.bar([x * 0.4, 5.4, -0.4], [x * 1.8, 0.1, B + 1.2], 0.075, DARK, [0.5]) } for (let z = B; z < -0.8; z += 1.6) s.bar([-0.62, 0, z], [0.62, 0, z], 0.1, YELLOW, [0.42]); void y
  for (const x of [-0.66, 0.66]) { s.bar([x, 1.05, B], [x, 1.05, -1.2], 0.06, YELLOW, [0.42]); for (let z = B; z < -1; z += 2.45) s.bar([x, 0, z], [x, 1.05, z], 0.06, YELLOW, [0.42]) }
  // the ring it turns on
  s.turned([[1.25, -0.95], [1.4, -0.8], [1.4, -0.35], [1.15, -0.16], [0, -0.16]], DARK, [0.45, 0.3], 26); return s.done()
}
const WEIGHT = { x: 0, y: -1.35, z: -11.4, w: 2.5, h: 3.3, d: 3.9 }
// what everything here is afraid of: the heaviest thing a developer knows
function weight() { const s = new Shape(), { w, h, d } = WEIGHT; for (const k of [-1, 0, 1]) s.box(0, 0, k * d / 3, w, h, d / 3 - 0.07, k ? STONE : '#d8d0c3', [0.9]); for (const x of [-0.5, 0.5]) s.bar([x, h / 2, 0], [x, h / 2 + 0.6, 0], 0.16, DARK, [0.5]); return s.done() }
// what is written on something: [text, size in points, colour, how high] on a plate of a colour
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
function words(back, w, h, lines) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; g.fillStyle = back; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [text, size, colour, y] of lines) { g.font = `700 ${size}px ${MONO}`; g.fillStyle = colour; g.fillText(text, w / 2, y, w * 0.92) } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
// the cab: a dark frame, open at the front, so that one sees who drives
export const CAB = { x: 2.15, y: -1.35, z: 1.5, w: 2.5, h: 2.75, d: 2.5 }
function cab() {
  const s = new Shape(), { w, h, d } = CAB, [a, b, e] = [w / 2, h / 2, d / 2], INSIDE = '#8f9aa0'; s.box(0, -b, 0, w + 0.06, 0.16, d + 0.06, DARK, [0.5]); s.box(0, b, 0, w + 0.3, 0.14, d + 0.34, YELLOW, [0.42]); s.box(0, b + 0.1, -0.2, w * 0.6, 0.12, d * 0.5, DARK, [0.5]); for (const x of [-a, a]) for (const z of [-e, e]) s.box(x, 0, z, 0.12, h, 0.12, DARK, [0.45]); for (const z of [-e, e]) s.box(0, b - 0.12, z, w, 0.1, 0.1, DARK, [0.45]); for (const x of [-a, a]) s.box(x, b - 0.12, 0, 0.1, 0.1, d, DARK, [0.45])
  s.box(0, -b + 0.42, e, w - 0.1, 0.74, 0.1, YELLOW, [0.42]); for (const x of [-a, a]) s.box(x, -b + 0.42, 0, 0.1, 0.74, d - 0.1, YELLOW, [0.42]); s.box(0, 0, -e, w - 0.1, h - 0.1, 0.08, INSIDE, [0.8]); s.box(0, -b + 0.82, e, w - 0.1, 0.07, 0.13, DARK, [0.45]); for (const x of [-a, a]) s.box(x, -b + 0.82, 0, 0.13, 0.07, d - 0.1, DARK, [0.45])
  // a chair, a lamp for the evening, the desk with a small screen, a mug, and a note that somebody stuck there long ago
  s.box(0, -0.25, -e + 0.32, 1.15, 1.5, 0.2, '#6b4a35', [0.7]); s.box(0, b - 0.17, 0.2, 0.7, 0.06, 0.3, '#ffe9bd', [0.4, 0, 0.5]); s.box(0, -b + 0.72, e - 0.42, w * 0.86, 0.1, 0.5, DARK, [0.5]); s.box(0.76, -b + 1.0, e - 0.36, 0.5, 0.38, 0.06, '#22262c', [0.3]); s.box(0.76, -b + 1.0, e - 0.4, 0.42, 0.3, 0.012, '#58e0a0', [0.4, 0, 0.8]); s.at(-0.92, -b + 0.77, e - 0.3, [0, 0, 0], q => q.turned([[0.085, 0], [0.1, 0.02], [0.1, 0.2], [0.082, 0.2]], CORAL, [0.4], 12)); s.at(-1.0, 0.62, e + 0.07, [0, 0, 0.12], q => q.box(0, 0, 0, 0.3, 0.3, 0.012, '#ffe27a', [0.8]))
  s.bar([-a - 0.5, b + 0.1, 0], [-0.7, 0.95, -0.2], 0.12, YELLOW, [0.42]); s.bar([0.1 - a, b + 0.2, 0], [-1.5, 1.7, 0], 0.16, YELLOW, [0.42]); return s.done()
}
const lever = () => new Shape().bar([0, 0, 0], [0, 0.26, 0], 0.045, STEEL, [0.3, 0.8]).turned([[0.055, 0.25], [0.078, 0.3], [0.078, 0.34], [0.05, 0.4], [0, 0.41]], CORAL, [0.3], 12).done()
const trolley = () => { const s = new Shape(); s.box(0, -0.26, 0, 1.5, 0.3, 1.7, DARK, [0.45]); for (const x of [-0.66, 0.66]) for (const z of [-0.6, 0.6]) s.at(x, -0.02, z, [0, 0, PI / 2], q => q.turned([[0, -0.07], [0.19, -0.07], [0.19, 0.07], [0, 0.07]], STEEL, [0.3, 0.7], 14)); return s.done() }
const hook = () => { const s = new Shape(); s.box(0, 0.75, 0, 0.7, 1.0, 0.42, YELLOW, [0.4]); for (const y of [0.48, 0.92]) s.box(0, y, 0, 0.72, 0.17, 0.44, DARK, [0.5]); s.bar([0, 0.3, 0], [0, 0.02, 0], 0.16, STEEL, [0.3, 0.8]); const l = []; for (let i = 0; i <= 9; i++) { const a = -0.4 + i / 9 * 4.1; l.push([sin(a) * 0.26 + 0.02, -0.24 + cos(a) * 0.26, 0]) } for (let i = 1; i < l.length; i++) s.bar(l[i - 1], l[i], 0.13 - i * 0.006, STEEL, [0.3, 0.8]); return s.done() }
// the frame a floor hangs on. Its corners are over those of the floor
const [FW, FD] = [X1 - X0 + 0.5, Z1 - Z0 + 0.4], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * FW / 2, z * FD / 2])
function frame() { const s = new Shape(); CORNERS.forEach(([x, z], i) => { const [X, Z] = CORNERS[(i + 1) % 4], n = 9; for (let k = 0; k < n; k++) { const p = t => [x + (X - x) * t, 0, z + (Z - z) * t]; s.bar(p(k / n), p((k + 1) / n), 0.34, k === 0 || k === n - 1 ? DARK : YELLOW, [0.42]) } s.box(x, 0, z, 0.62, 0.62, 0.62, DARK, [0.5]) }); s.bar([0, 0, -FD / 2], [0, 0, FD / 2], 0.24, YELLOW, [0.42]); return s.done() }
// a drone: a small worried face, four propellers
function drone() { const s = new Shape(); s.turned([[0, -0.36], [0.62, -0.3], [0.86, 0], [0.62, 0.3], [0, 0.38]], WHITE, [0.3], 22); s.box(0, -0.02, 0.72, 0.92, 0.36, 0.26, '#20242b', [0.2]); for (const x of [-0.2, 0.2]) s.box(x, 0, 0.86, 0.13, 0.17, 0.02, '#7df5cf', [0.4, 0, 1]); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; s.bar([sin(a) * 0.7, 0.1, cos(a) * 0.7], [sin(a) * 1.6, 0.22, cos(a) * 1.6], 0.13, DARK, [0.5]); s.at(sin(a) * 1.6, 0.2, cos(a) * 1.6, [0, 0, 0], q => q.turned([[0.13, -0.08], [0.13, 0.16], [0, 0.18]], CORAL, [0.4], 12)) } return s.done() }
const blades = () => { const s = new Shape(); for (let i = 0; i < 3; i++) s.at(0, 0, 0, [0, i / 3 * PI * 2, 0], q => q.at(0, 0, 0.45, [0, 0, 0.2], w => w.box(0, 0, 0, 0.17, 0.02, 0.86, DARK, [0.5]))); return s.done() }
// a bird, far away: a body and two wings that fold
const bird = () => new Shape().at(0, 0, 0, [PI / 2, 0, 0], s => s.turned([[0, -0.34], [0.07, -0.2], [0.1, 0], [0.07, 0.22], [0, 0.32]], '#4a4f59', [0.7], 8)).box(0, 0.02, 0.33, 0.03, 0.03, 0.1, '#e9a13b', [0.6]).done(), wing = () => new Shape().box(0.27, 0, 0, 0.54, 0.018, 0.2, '#5b616c', [0.7]).box(0.55, 0, -0.04, 0.16, 0.016, 0.12, '#40444d', [0.7]).done()
export class Site {
  constructor(stage) {
    this.stage = stage; const { light, scene } = stage, m = this.paint = painted(light), g = this.group = new T.Group(); g.name = 'the site'; g.visible = false; scene.add(g); this.all = []
    const make = (shape, to = g, material = m) => { const o = new T.Mesh(shape, material); o.frustumCulled = false; o.castShadow = true; o.layers.enable(MOVES); to.add(o); this.all.push(o); return o }; this.make = make
    // the crane: the mast is as long as the house is high (stand), its arm turns, bends a little under what it carries, and has everything else on it
    this.mast = make(new T.BufferGeometry()); const top = this.top = new T.Group(); g.add(top); this.arm = make(arm(), top); const w = make(weight(), top); w.position.set(WEIGHT.x, WEIGHT.y, WEIGHT.z)
    const told = map => light.mover(new T.NodeMaterial(), ({ N }) => ({ albedo: texture(map, uv()).rgb, normal: N, rough: uv().x.mul(0).add(0.8) })), plate = (paint, wide, high, x, y, z, turn, to = top) => { const o = make(new T.PlaneGeometry(wide, high), to, paint); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = false; o.layers.disable(MOVES); return o }; Object.assign(this, { told, plate })
    const heavy = told(words('#d3cabb', 768, 512, [['node_modules', 92, '#2d3036', 226], ['max. 1 per crane', 56, '#8a5a3c', 340]])); plate(heavy, 3.7, 2.47, WEIGHT.w / 2 + 0.02, WEIGHT.y, WEIGHT.z, PI / 2); plate(heavy, 3.7, 2.47, -WEIGHT.w / 2 - 0.02, WEIGHT.y, WEIGHT.z, -PI / 2); this.back = plate(heavy, 2.44, 1.63, 0, WEIGHT.y, WEIGHT.z + WEIGHT.d / 2 + 0.02, 0)
    this.cab = new T.Group(); this.cab.position.set(CAB.x, CAB.y, CAB.z); top.add(this.cab); make(cab(), this.cab); plate(told(words('#e39a10', 1024, 256, [['it fit in staging', 88, '#2d3036', 132]])), 2.24, 0.56, 0, -CAB.h / 2 + 0.43, CAB.d / 2 + 0.056, 0, this.cab); this.levers = [-0.66, 0.36].map(x => { const o = make(lever(), this.cab); o.position.set(x, -CAB.h / 2 + 0.76, CAB.d / 2 - 0.42); return o }); this.trolley = make(trolley(), top); this.hook = make(hook())
    this.frame = make(frame()); const line = new Shape().box(0, 0.5, 0, 1, 1, 1, '#3b3e45', [0.55]).done(); this.ropes = Array.from({ length: 10 }, () => make(line)); this.slings = Array.from({ length: 4 }, () => make(line))
    const D = drone(), B = blades(); this.drones = Array.from({ length: 4 }, () => { const o = make(D); o.fans = [0, 1, 2, 3].map(i => { const a = PI / 4 + i * PI / 2, b = make(B, o); b.position.set(sin(a) * 1.6, 0.4, cos(a) * 1.6); b.castShadow = false; return b }); return o })
    const F = bird(), W = wing(); this.birds = Array.from({ length: 7 }, () => { const o = make(F); o.wings = [0, 1].map(k => { const w = make(W, o); w.position.set(0, 0.04, 0.02); if (k) w.scale.x = -1; return w }); o.visible = false; return o })
  }
  /** What the very first floor is set down on: a plate of concrete with a dashed line round it, and what a developer would write there. (Under a house the land is painted dark: without the plate that would be a hole.) */
  foundation() {
    if (this.base) return; const w = X1 - X0, d = Z1 - Z0, wide = 1024, high = round(wide * d / w), map = words('#cfc6b8', wide, high, [['deploy here', 136, '#81786b', high * 0.6]]), g = map.image.getContext('2d'); g.strokeStyle = '#d5562f'; g.lineWidth = 9; g.setLineDash([34, 22]); g.strokeRect(46, 46, wide - 92, high - 92); map.needsUpdate = true
    const slab = this.base = this.make(new Shape().box(MID.x, -0.76, MID.z, w, 0.26, d, STONE, [0.92]).done()); slab.castShadow = false; slab.layers.disable(MOVES); this.plate(this.told(map), w, d, MID.x, -0.6, MID.z, 0, slab).rotation.x = -PI / 2
  }
  /** The driver: a robot of the house in a helmet, as big as the cab lets it be. */
  driver(id = 'bot-mint') { const r = this.man = this.stage.kit.make(id), b = r.model.bones; r.group.scale.setScalar(1.25); let at = 0; for (let i = b.findIndex(q => q.name === 'body'); i >= 0; i = b[i].up) at += b[i].at[1]; const h = this.hat = new T.Mesh(helmet(), this.paint); h.castShadow = true; h.layers.enable(MOVES); h.position.set(0, 1.3 - at, 0.01); h.rotation.x = -0.1; r.bone.body.add(h); this.group.add(r.group); this.all.push(r.mesh, r.face, h); return r }
  // (out of sight: the renderer gets the parts one by one, and does not ask whether the crane is shown)
  async ready() { if (!this.man) this.driver(); await this.stage.house.prepare(this.all) }
  stand(top) { if (this.tall !== top) { this.tall = top; this.mast.geometry.dispose(); const s = new Shape(); s.box(0, 0.35, 0, 5.4, 0.7, 5.4, STONE, [0.9]); lattice(s, 0.6, top + ARM - 1, 1.9, 2.3, 0.22, 0.11, YELLOW); this.mast.geometry = s.done() } this.mast.position.set(FOOT.x, 0, FOOT.z); this.top.position.set(FOOT.x, top + ARM, FOOT.z) }
  show(on) { this.group.visible = on }
  /** The arm: where it points, how far out the trolley is, how much it bends (radians), and the crane trembling. */
  turn(a, r, { sag = 0, lean = 0 } = {}) { this.top.rotation.set(sag, a, lean, 'YXZ'); this.trolley.position.set(0, 0, r); this.top.updateMatrixWorld(true) }
  /** Where the ropes leave the trolley. */
  eyelet(out = V()) { return out.set(0, -0.4, 0).applyMatrix4(this.trolley.matrixWorld) }
  // a bar of one metre is laid between two places
  lay(o, a, b, thick = 0.075) { const d = this.d ??= V(), l = d.copy(b).sub(a).length(); o.visible = l > 0.02; if (!o.visible) return; o.position.copy(a); o.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); o.scale.set(thick, l, thick) }
  /** Hook, frame and ropes for a floor whose own matrix is `floor` (null: the empty frame hangs from the hook at `at`). hook: where it is. */
  carry(floor, hookAt, tight = 1) {
    const { frame, ropes, hook } = this, e = this.eyelet(this.a ??= V()), q = this.b ??= V(), p = this.c ??= V(); hook.position.copy(hookAt); if (floor) { frame.position.set(MID.x, FRAME, MID.z).applyMatrix4(floor); frame.quaternion.setFromRotationMatrix(floor) } frame.updateMatrixWorld()
    for (const [i, s] of [[0, -0.42], [1, 0.42]]) this.lay(ropes[i], p.set(s, -0.4, 0).applyMatrix4(this.trolley.matrixWorld), q.set(hookAt.x + s * 0.7, hookAt.y + 1.2, hookAt.z)); void e
    CORNERS.forEach(([x, z], i) => { p.set(x, 0, z).applyMatrix4(frame.matrixWorld); this.lay(ropes[2 + i], p, q.copy(hookAt).setY(hookAt.y - 0.3)); if (floor) this.lay(ropes[6 + i], q.set(MID.x + x, -0.35, MID.z + z).applyMatrix4(floor), p, 0.09); else ropes[6 + i].visible = false }); void tight
  }
  /** The four drones over the corners of the garden whose own matrix is `roof`. let: which of them have let go already (0 to 1). */
  haul(roof, t, let_ = [0, 0, 0, 0]) {
    const p = this.b ??= V(), q = this.c ??= V(); this.drones.forEach((o, i) => { const [x, z] = CORNERS[i], k = let_[i]; p.set(MID.x + x * 0.96, -0.2, MID.z + z * 0.96).applyMatrix4(roof); q.copy(p); q.y += 4.6 + 0.16 * sin(t * 5.1 + i * 2) + k * 16 * k; q.x += x * 0.05 + sin(t * 2.3 + i) * 0.14 + x * k * k * 2.4; q.z += k * k * 5; o.position.copy(q); o.rotation.set(0.08 * sin(t * 3 + i), 0.35 + 0.2 * sin(t * 0.8 + i), 0.1 * sin(t * 4.3 + i * 1.7) - k * 0.4 * Math.sign(x)); o.visible = k < 1; for (const f of o.fans) f.rotation.y = t * (31 + i) ; this.lay(this.slings[i], p, q, 0.075); if (k > 0) this.slings[i].visible = false })
  }
  /** Birds: from their place they fly up and away. t: seconds since something frightened them; back: they come home (0 to 1). */
  flock(seats, t, back = 0) { this.birds.forEach((o, i) => { const s = seats[i % seats.length], w = max(0, t - i * 0.05), a = i * 1.7 + 0.6, k = w * (1 - back), up = min(1, w * 1.4) * (1 - back); o.visible = back < 1 && w >= 0; o.position.set(s.x + sin(a) * k * 5.5 + (i - 3) * 0.7, s.y + 0.1 + up * (1.2 + (i % 3) * 0.6) + k * (2.6 + (i % 4) * 0.5) + 0.25 * sin(w * 9 + i), s.z + cos(a) * k * 3 - k * 2); o.rotation.set(-0.25 * up, a + 0.3 * sin(w * 2 + i), 0); const flap = up > 0.02 ? sin(w * 19 + i * 2) * 0.85 : 1.15; o.wings[0].rotation.z = flap; o.wings[1].rotation.z = -flap; o.scale.setScalar(1.5) }) }
  free() { this.stage.scene.remove(this.group); for (const o of this.all) if (o.geometry && o !== this.man?.mesh && o !== this.man?.face) o.geometry.dispose() }
}
