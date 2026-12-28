// SPDX-License-Identifier: Apache-2.0
// The wall of the room FLIGHTS. The patch of the last flight hangs in the big ring in the middle, those before it around it, each at
// its own place (after 41 flights the oldest make room). One mesh, one picture for all of them; nothing of it exists before somebody
// comes near. The light runs along the threads: a second picture says which way they go, so a patch shines like silk when one walks by.
//   const wall = new PatchWall(stage)      wall.update(camera) in every frame
import * as T from 'three/webgpu'
import { Fn, attribute, dot, float, length, mix, normalize, positionGeometry, positionWorld, pow, smoothstep, texture, uv, varying, vec2, vec3, vec4, cross } from 'three/tsl'
import { phone } from '../engine/load.js'
import { sewn } from './patches.js'
import { facts } from './sew.js'
import { inTower, turnInTower } from './things.js'
const { cos, sin, PI, floor } = Math, TAU = PI * 2, U = phone ? 160 : 320, BIG = U * 3.2, WIDE = U * 8, HIGH = U * 7.2, SMALL = 40, Y = new T.Vector3(0, 1, 0), V = new T.Vector3()
// where a patch lies in the picture: the newest (-1) in a corner four times as large, twelve beside it, the others below
const cellOf = i => i < 0 ? [0, 0, BIG] : i < 12 ? [BIG + i % 4 * U, floor(i / 4) * U, U] : [(i - 12) % 8 * U, BIG + floor((i - 12) / 8) * U, U]
// a disc of the radius 1: cloth, a little cushioned, and around it the sewn edge
const FORM = [[0, 0.036], [0.3, 0.035], [0.6, 0.032], [0.82, 0.026], [0.915, 0.028], [0.93, 0.05], [0.952, 0.064], [0.975, 0.058], [0.993, 0.036], [1, 0]]
function disc(sides) {
  const P = [], N = [], W = [], I = [], n = FORM.length; for (let j = 0; j < n; j++) { const [r, z] = FORM[j], a = FORM[Math.max(0, j - 1)], b = FORM[Math.min(n - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, q = Math.min(r, 0.986) * 0.4925; for (let i = 0; i <= sides; i++) { const t = i / sides * TAU, c = cos(t), s = sin(t); P.push(c * r, s * r, z); N.push(c * nr, s * nr, nz, 0); W.push(0.5 + c * q, 0.5 - s * q) } }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) { const a = j * (sides + 1) + i, b = a + sides + 1; I.push(a, b, b + 1, a, b + 1, a + 1) } return { P, N, W, I }
}
export class PatchWall {
  constructor(stage) {
    this.stage = stage; const { tower } = stage; this.place = tower.places.find(p => p.room && tower.kinds[p.kind]?.info?.patches); this.wants = new Map(); this.cells = new Map(); this.jobs = []; if (!this.place) return
    const { A, floor: f, data, y } = this.place, { patches, newest } = tower.kinds[this.place.kind].info; this.spots = [newest, ...patches.slice(0, SMALL)].map(q => ({ at: inTower(A, f, q.x, q.y, q.z), spin: new T.Quaternion().setFromAxisAngle(Y, turnInTower(A, q.turn)), r: q.r, room: [A, data[8], y, data[11]] })); this.mid = this.spots[0].at.clone()
  }
  build() {
    const { stage } = this, sheet = (w, h, colour) => Object.assign(new T.DataTexture(new Uint8Array(w * h * 4), w, h), { colorSpace: colour ? T.SRGBColorSpace : T.NoColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 8, flipY: false, needsUpdate: true })
    this.map = sheet(WIDE, HIGH, true); this.way = sheet(WIDE / 2, HIGH / 2, false); const data = this.data = new Float32Array(this.spots.length * 16), buffer = this.buffer = new T.InstancedInterleavedBuffer(data, 16, 1); buffer.setUsage(T.DynamicDrawUsage)
    this.spots.forEach((q, i) => { const [x, y, w] = cellOf(i - 1); data.set([...q.at, 0, q.spin.x, q.spin.y, q.spin.z, q.spin.w, x / WIDE, y / HIGH, w / WIDE, w / HIGH, ...q.room], i * 16) })
    const form = ({ P, N, W, I }) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 4)); g.setAttribute('uv', new T.Float32BufferAttribute(W, 2)); g.setIndex(I); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(buffer, 4, i * 4)); g.instanceCount = this.spots.length; return g }
    // the shade behind it: the lamps stand above the wall, so it lies a little lower
    const R = 1.32, flat = { P: [-R, -R, 0, R, -R, 0, R, R, 0, -R, R, 0], N: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], W: [-R, -R, R, -R, R, R, -R, R], I: [0, 1, 2, 0, 2, 3] }, under = new T.NodeMaterial(); Object.assign(under, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    under.positionNode = stage.tower.set(positionGeometry, attribute('normal', 'vec4').xyz).P; { const q = varying(uv()); under.fragmentNode = Fn(() => { const r = length(q.sub(vec2(0, -0.075))), k = smoothstep(1.22, 0.9, r).mul(0.62).oneMinus(); return vec4(vec3(k), 1) })() }
    this.group = new T.Group(); this.group.name = 'patches'; for (const [name, g, m] of [['shade of the patches', form(flat), under], ['patches', form(disc(phone ? 36 : 56)), this.cloth()]]) { const o = new T.Mesh(g, m); Object.assign(o, { name, frustumCulled: false, matrixAutoUpdate: false }); this.group.add(o) } this.group.children[0].renderOrder = 2
    this.group.visible = false; stage.tower.group.add(this.group); const { picture, camera, scene } = stage, { renderer } = picture, was = renderer.getRenderTarget(); this.group.visible = true; renderer.setRenderTarget(picture.lit.renderTarget); const made = renderer.compileAsync(this.group, camera, scene); renderer.setRenderTarget(was); this.group.visible = false; made.catch(() => {}).then(() => { this.ready = true })
  }
  cloth() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), W = tower.set(positionGeometry, attribute('normal', 'vec4').xyz), v = tower.common(m, null, 'thing', { ...W, i1: vec4(1) }), cell = attribute('at2', 'vec4'), at = varying(cell.xy.add(uv().mul(cell.zw))), q = attribute('at1', 'vec4'), spin = a => a.add(cross(q.xyz, cross(q.xyz, a).add(a.mul(q.w))).mul(2)), across = varying(spin(vec3(1, 0, 0))), E = v.E(0)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, eye = v.V(), N = normalize(v.N), X = normalize(across), up = vec3(0, 1, 0), c = texture(this.map, at).bias(float(-0.5)).rgb, way = texture(this.way, at).xyz.mul(2).sub(1), near = light.blobShade(P, N), lit = E.mul(near)
      // half the angle of the thread; along it the light falls away, across it it shines
      const half = vec2(way.x.add(1.004), way.y), t = half.div(length(half).max(1e-3)), straight = length(way.xy).min(1), T_ = normalize(X.mul(t.x).add(up.mul(t.y)).add(N.mul(way.z.mul(0.62)))), L = normalize(N.mul(0.5).add(vec3(0, 0.86, 0))), H = normalize(L.add(eye)), th = dot(T_, H), silk = pow(th.mul(th).oneMinus().max(0), 26).mul(straight).mul(dot(N, L).clamp()), soft = pow(th.mul(th).oneMinus().max(0), 5).mul(straight)
      const base = tower.shade({ N, V: eye, albedo: c.mul(soft.mul(0.3).add(0.72)), rough: float(0.78), metal: float(0), held: float(1.5), coat: float(0), coatRough: float(0.5), light: lit, sun: tower.sunSeen(Q, v.w, N, true).mul(near.mul(0.62).add(0.38)), shine: float(0.55), sheen: c.mul(0.35).add(0.02), see: (R, r) => tower.sees(Q, R, r, v.w, v.tone, v.hallTone) })
      return tower.finish(base.add(lit.mul(mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.25).mul(1.5).add(0.045)).mul(silk)), P)
    })(); return m
  }
  // which patch hangs where: from the list of the flights, the last one first
  hang(list) {
    this.wants.clear(); list.slice(0, SMALL + 1).forEach((v, i) => { const j = i ? (v.number - 1) % SMALL : -1; if (!this.wants.has(j)) this.wants.set(j, { ...facts(v), number: v.number }) })
    this.spots.forEach((q, i) => { const w = this.wants.get(i - 1), key = w && `${w.number} ${w.day} ${w.many}`, c = this.cells.get(i - 1); if (c?.key === key) return; this.cells.set(i - 1, { key }); this.data[i * 16 + 3] = 0; if (w) this.sew(i - 1, w, key) }); this.buffer.needsUpdate = true
  }
  async sew(i, w, key) { const n = cellOf(i)[2], made = await sewn(w.number, w, n, n / 2); if (this.cells.get(i)?.key === key) this.jobs.push([i, made]); else made.forEach(b => b.close?.()) }
  // a picture that is ready goes to its cell
  stamp([i, made]) {
    const { renderer } = this.stage.picture, [x, y] = cellOf(i); [[this.map, 1], [this.way, 2]].forEach(([sheet, k], j) => { const t = Object.assign(new T.Texture(made[j]), { colorSpace: sheet.colorSpace, generateMipmaps: false, minFilter: T.LinearFilter, flipY: false, needsUpdate: true }); renderer.copyTextureToTexture(t, sheet, null, new T.Vector2(x / k, y / k)); t.dispose() }); made.forEach(b => b.close?.())
    this.data[(i + 1) * 16 + 3] = this.spots[i + 1].r; this.buffer.needsUpdate = true
  }
  // list: for trying it out; else the flights that the office knows
  update(camera, list = this.stage.link?.feed?.flight?.flown) {
    if (!this.place || !list?.length) return; const far = V.copy(this.mid).sub(camera.position).length(); if (far > (phone ? 22 : 40)) { if (this.group) this.group.visible = false; return } if (!this.group) return this.build(); if (!this.ready) return
    if (list !== this.list) { this.list = list; this.hang(list) } if (this.map.version && this.jobs.length) { if (!this.sent) { const { renderer } = this.stage.picture; renderer.initTexture(this.map); renderer.initTexture(this.way); this.sent = true; this.map.image.data = this.way.image.data = null; return } this.stamp(this.jobs.shift()) } this.group.visible = true
  }
}
