// SPDX-License-Identifier: Apache-2.0
// What a victory move needs besides a body: the hearts that two open hands give away, and the grains that fly up from under two knees.
// They are there as long as the move is, and nothing has to be loaded for them.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
const { PI, cos, exp, max, min, sin } = Math, clamp = v => min(1, max(0, v)), soft = t => { t = clamp(t); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
export const props = { things: null } // the things, when they are loaded, say it here (things.js)
// ---- hearts: one that grows between the hands, beats and rises until it is over the head, and two small ones after it
const FOLLOW = [[0, 0, 1], [0.13, 0.17, 0.4], [0.21, -0.15, 0.32]] // [how much later, how far aside, how large]
export class Hearts {
  constructor(robot) {
    const { things } = props, small = robot.id === 'player-bot'; this.robot = robot; this.from = small ? [0.55, 0.34] : [0.56, 0.6]; this.to = [robot.model.tall + (small ? 0.16 : 0.12), small ? 0.12 : 0.2]; this.size = small ? 1.3 : 1.75; this.aside = small ? 0.27 : 0.36
    this.list = things?.ready ? FOLLOW.map(() => { const o = things.make('heart'); o.visible = false; robot.group.add(o); return o }) : []
  }
  // t: 0 when the hands open, 1 when all is over; w: less than 1 when the move is stopped early
  update(t, w, dt) {
    this.age = (this.age ?? 0) + dt; this.list.forEach((o, i) => {
      const [late, aside, large] = FOLLOW[i], u = (t - late) / (1 - late), k = soft((u - 0.16) / 0.62), gone = clamp((u - 0.88) / 0.12), beat = max(0, sin(this.age * 8.5 + i)) ** 3 * 0.13, s = this.size * large * (1 - exp(-13 * max(0, u)) * cos(17 * max(0, u))) * (1 + beat) * (1 + gone * 0.45) * (1 - gone ** 3) * w; o.visible = u > 0 && s > 0.01; if (!o.visible) return
      const y = mix(this.from[0], this.to[0], k), z = mix(this.from[1], this.to[1], k) + sin(k * PI) * 0.12; o.position.set((aside + sin(this.age * 2.6 + i * 2) * 0.05) * k * this.size + sin(k * PI) * this.aside, y, z); // (it goes past the face, not over it)
       o.rotation.set(0, sin(this.age * 2.1 + i) * 0.4, sin(this.age * 3 + i) * 0.09); o.scale.setScalar(s); o.mesh.layers.mask = this.robot.mesh.layers.mask
    })
  }
  off() { for (const o of this.list) { o.removeFromParent(); o.mesh.geometry.dispose() } this.list = [] }
}
// ---- grains: a handful of crumbs that fly in an arc and get small. One small mesh, its corners are set in every frame
const N = 26, CORNERS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], SIDES = [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2]
export class Grains {
  constructor(parent, colour = '#e6dcc4') {
    const { things } = props; this.list = Array.from({ length: N }, () => ({ t: 9, p: new T.Vector3(), v: new T.Vector3(), s: 0 })); this.next = 0; this.due = 0; if (!things?.ready || !parent) return
    const g = new T.BufferGeometry(), n = N * 12, tint = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), nrm = new Int8Array(n * 4), c = new T.Color(colour), idx = new Uint16Array(n).map((_, i) => i); for (let i = 0; i < n; i++) { const k = 0.82 + (i / 12 | 0) * 7 % 5 / 14; tint.set([Math.sqrt(c.r) * 255 * k, Math.sqrt(c.g) * 255 * k, Math.sqrt(c.b) * 255 * k, 255].map(v => min(255, v)), i * 4); surf[i * 4 + 1] = 210; const f = (i % 12) / 3 | 0, [a, b, d] = [0, 1, 2].map(q => CORNERS[SIDES[f * 3 + q]]); for (let q = 0; q < 3; q++) nrm[i * 4 + q] = (a[q] + b[q] + d[q]) / Math.sqrt(3) * 127 }
    this.pos = new Float32Array(n * 3); const at = new T.BufferAttribute(this.pos, 3); at.setUsage(T.DynamicDrawUsage); g.setAttribute('position', at); g.setAttribute('normal', new T.BufferAttribute(nrm, 4, true)); g.setAttribute('tint', new T.BufferAttribute(tint, 4, true)); g.setAttribute('surf', new T.BufferAttribute(surf, 4, true)); g.setIndex(new T.BufferAttribute(idx, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); this.mesh = new T.Mesh(g, things.paint); this.mesh.layers.enable(MOVES); this.mesh.name = 'grains'; this.mesh.frustumCulled = false; parent.add(this.mesh)
  }
  // much: 0 … 1. place: under the knees; the three directions of whoever slides
  fly(dt, much, place, up, side, ahead, size, mask) {
    if (!this.mesh) return; this.due += much * dt * 46; const V = new T.Vector3(); for (; this.due >= 1; this.due--) { const g = this.list[this.next = (this.next + 1) % N], s = Math.random() < 0.5 ? -1 : 1, r = Math.random; g.t = 0; g.long = 0.32 + r() * 0.3; g.s = (0.006 + r() * 0.009) * size; g.p.copy(place).addScaledVector(side, s * (0.1 + r() * 0.12) * size).addScaledVector(ahead, (r() * 0.2 - 0.05) * size); g.v.set(0, 0, 0).addScaledVector(up, (0.8 + r() * 1.5) * size).addScaledVector(side, s * (0.5 + r() * 1.2) * size).addScaledVector(ahead, (0.3 + r() * 1.1) * size * much) }
    this.mesh.layers.mask = mask; this.list.forEach((g, i) => { g.t += dt; g.v.addScaledVector(up, -7.5 * size * dt); g.p.addScaledVector(g.v, dt); const k = g.t < g.long ? g.s * (1 - (g.t / g.long) ** 3) : 0; for (let c = 0; c < 12; c++) { const q = CORNERS[SIDES[c]]; V.set(q[0] * k, q[1] * k, q[2] * k).add(g.p).toArray(this.pos, (i * 12 + c) * 3) } }); this.mesh.geometry.attributes.position.needsUpdate = true
  }
  off() { this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh = null }
}
