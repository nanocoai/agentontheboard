// The tower as the eye sees it. Every kind of room exists once in the memory of the graphics card, at four levels of detail,
// and is drawn many times: a list of places for each kind and level. What it costs depends on what one sees, not on the plan.
//   Everything is lit in the frame where the building stands still and is round. From there it can be bent (fold: the round
//   tower opens into a wide wall) and taken apart (floors fly), and the light goes with it.
import * as T from 'three/webgpu'
import { Fn, If, abs, atan, attribute, cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, exp, exp2, faceDirection, float, floor, fract, fwidth, int, screenCoordinate, inverseSqrt, ivec2, length, log2, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, select, sin, smoothstep, screenUV, sqrt, step, texture, texture3D, textureLoad, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { ask, counted, phone } from '../engine/load.js'
import { MOVES, STILL, squash, top3, unsquash } from '../engine/light.js'
import { sway } from '../engine/room.js'
import { weave } from '../engine/weave.js'
import { ORDER, PARTS, isOut, make, piece, place as placeOf } from './build.js'
import { Herd, Stock } from './herd.js'
import { bench, hex } from './kit.js'
import { CEIL, EDGE, FH, KINDS, LIGHTS, MID, SEG, SLIDE, VOID, WALK, bridgeAngle, gateAngle, roofKind } from './plan.js'
import { press } from './press.js'
import { panes, railGlass } from './rooms.js'
import { light as book } from './shape.js'
import { Shapes } from './shapes.js'
import { screenSheet } from './sheets.js'
import { offNear, offStill } from './skin.js'
import { MOON } from './space.js'
import { DEPTH, LAYERS, surfaces } from './surfaces.js'
const turned = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2))
const TAU = Math.PI * 2, R0 = 13, PLACE = 16, ROOMS = Object.keys(KINDS), glassy = new Set(['meet', 'server', 'studio', 'lab'])
const lampOf = r => { if (r.kind !== 'server') return LIGHTS[r.kind]; const h = hex(r.hue), m = Math.max(...h); return h.map(v => (0.2 + 0.8 * v / m) * 1.5) }
export const outward = a => [-Math.cos(a), -Math.sin(a)] // the direction away from the axis, x and z
const wrap = a => a.sub(floor(a.div(TAU).add(0.5)).mul(TAU)), sq = x => x.mul(x)
// what press.js made of a shape, as attributes
function dress({ sides, parts, leaf, numbers, turned, bytes, order }) {
  const f = new T.InterleavedBuffer(numbers, 5), u = new T.InterleavedBuffer(bytes, 8 + sides * parts * 4), a = { position: new T.InterleavedBufferAttribute(f, 3, 0), uv: new T.InterleavedBufferAttribute(f, 2, 3), normal: new T.BufferAttribute(turned, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), [leaf ? 'more' : 'surf']: new T.InterleavedBufferAttribute(u, 4, 4, true) }
  for (let s = 0; s < sides; s++) for (let k = 0; k < parts; k++) a[`bake${s}${k}`] = new T.InterleavedBufferAttribute(u, 4, 8 + (s * parts + k) * 4, true)
  return { a, index: new T.BufferAttribute(order, 1) }
}
const corners = (S, light, sides, parts) => dress(press(S, sides, parts, light))
// One list of places: a mesh that is drawn as often as the list is long.
class Many {
  constructor(shape, material, most, name) {
    const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(shape.a)) g.setAttribute(k, v); g.setIndex(shape.index)
    this.data = new Float32Array(most * PLACE); this.buffer = new T.InstancedInterleavedBuffer(this.data, PLACE, 1); this.buffer.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)); g.instanceCount = 0
    const m = this.mesh = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; this.sign = -1; this.n = 0; this.most = most
  }
  begin() { this.n = 0; this.now = 17 }
  add(place, id) { if (this.n >= this.most) return; this.data.set(place, this.n * PLACE); this.n++; this.now = Math.imul(this.now, 31) + id | 0 }
  end(stamp = 0) { const s = this.now + stamp * 977 + this.n | 0; this.mesh.visible = this.n > 0; if (s === this.sign) return; this.sign = s; this.mesh.geometry.instanceCount = this.n; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, Math.max(1, this.n) * PLACE); this.buffer.needsUpdate = true }
}
// The floor one stands on is polished: the tower once more, upside down and coarser, cut off exactly at the floor. Then every
// point of that picture is spread out as far as the thing it shows is away from the floor: feet are sharp, lamps are soft.
export const MIRROR = 6
const REACH = 15
class Below {
  constructor(tower) {
    this.tower = tower; this.eye = new T.PerspectiveCamera(); this.eye.layers.set(MIRROR); this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false; this.target = new T.RenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, samples: 4 }); this.even = new T.RenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }); this.wide = uniform(new T.Vector2(960, 540)); this.y = uniform(-999); this.size = new T.Vector2(); this.plane = new T.Plane(); this.q = new T.Vector4()
    const v = () => uniform(new T.Vector3()), X = this.X = v(), Y = this.Y = v(), Z = this.Z = v(), H = this.H = uniform(1), m = new T.NodeMaterial(); m.depthTest = m.depthWrite = false
    m.fragmentNode = Fn(() => {
      // how far the floor is on this ray, and from there how far whatever it meets
      const t = this.target.texture, at = screenUV, way = Z.add(X.mul(at.x.mul(2).sub(1))).add(Y.mul(at.y.mul(-2).add(1))), floorAt = H.mul(length(way)).div(way.y.max(1e-3)), off = a => { const d = a.sub(1); return d.sub(floorAt).div(d.max(0.05)).clamp(0, 1) }, reach = a => off(a).mul(this.wide.y).mul(0.021).min(REACH)
      const c = texture(t, at).level(0), mine = reach(c.a).toVar(), n = smoothstep(0.6, 4, mine).mul(-0.9).add(1).toVar(), sum = unsquash(c.rgb).mul(n).toVar(), k = off(c.a).mul(n).toVar()
      for (let i = 0; i < 32; i++) { const r = REACH * Math.sqrt((i + 0.6) / 32), a = i * 2.399963, s = texture(t, at.add(vec2(Math.cos(a) * r, Math.sin(a) * r).div(this.wide))).level(r < 3 ? 0.7 : r < 7 ? 1.4 : 2), his = reach(s.a), on = smoothstep(r - 1.4, r + 1.4, mix(his, min(his, mine.mul(1.5).add(0.6)), smoothstep(0, 0.4, s.a.sub(c.a)))); sum.addAssign(mix(sum.div(n), unsquash(s.rgb), on)); k.addAssign(mix(k.div(n), off(s.a), on)); n.addAssign(1) }
      return vec4(squash(sum.div(n)), k.div(n))
    })(); this.quad = new T.QuadMesh(m)
  }
  seen(P, N, N0) {
    const t = this.even.texture, at = vec2(screenUV.x.oneMinus(), screenUV.y), bend = N.sub(N0).xz.mul(texture(t, at).level(0).a).mul(0.07), c = unsquash(texture(t, at.add(vec2(bend.x.negate(), bend.y))).level(0).rgb).div(this.tower.light.exposure)
    // what is dark is lifted a little, what is bright held back: the feet belong into the floor as much as the lamps do
    return c.mul(1.8).div(top3(c).mul(0.5).add(1))
  }
  // how much of the mirror a point shows: only the floor at its height
  on(Q, N0) { return step(0.98, N0.y).mul(step(abs(Q.y.sub(this.y)), 0.02)).mul(step(this.tower.bent, 1e-4)) }
  update(camera, y) {
    const { renderer } = this.tower.stage.picture, { eye } = this, s = renderer.getDrawingBufferSize(this.size), w = Math.max(8, Math.round(s.x * 0.5 / 8) * 8), t = Math.max(8, Math.round(s.y * 0.5 / 8) * 8); if (this.target.width !== w || this.target.height !== t) { this.target.setSize(w, t); this.even.setSize(w, t); this.wide.value.set(w, t) }
    this.y.value = y; const X = this.vx ??= new T.Vector3(), Y = this.vy ??= new T.Vector3(), Z = this.vz ??= new T.Vector3(); camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(X, Y, Z); for (const v of [X, Y, Z]) v.y *= -1; X.negate(); const c = camera.position
    eye.matrixWorld.makeBasis(X, Y, Z).setPosition(c.x, 2 * y - c.y, c.z); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.setFromMatrixPosition(eye.matrixWorld); eye.near = camera.near; eye.far = camera.far; eye.projectionMatrix.copy(camera.projectionMatrix)
    { const e = camera.projectionMatrix.elements; this.X.value.copy(X).divideScalar(e[0]); this.Y.value.copy(Y).divideScalar(e[5]); this.Z.value.copy(Z).negate(); this.H.value = c.y - y }
    // the near side of what this eye sees is the floor itself (depth goes from 0 to 1)
    const P = this.plane.set((this.up ??= new T.Vector3()).set(0, 1, 0), -y + 0.004).applyMatrix4(eye.matrixWorldInverse), C = this.q.set(P.normal.x, P.normal.y, P.normal.z, P.constant), inv = eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(), Q = (this.far ??= new T.Vector4()).set(Math.sign(C.x), Math.sign(C.y), 1, 1).applyMatrix4(inv), k = 1 / C.dot(Q), e = eye.projectionMatrix.elements; if (renderer.backend.isWebGPUBackend) { e[2] = C.x * k; e[6] = C.y * k; e[10] = C.z * k; e[14] = C.w * k } else { e[2] = 2 * C.x * k - e[3]; e[6] = 2 * C.y * k - e[7]; e[10] = 2 * C.z * k - e[11]; e[14] = 2 * C.w * k - e[15] } eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    const was = renderer.getRenderTarget(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(this.target); renderer.render(this.tower.stage.scene, eye); renderer.setRenderTarget(this.even); this.quad.render(renderer); renderer.setRenderTarget(was)
  }
}
export class Tower {
  constructor(stage, plan) {
    Object.assign(this, { stage, plan, light: stage.light, floors: plan.floors.length }); this.group = new T.Group(); this.group.name = 'tower'
    // how it is bent: 0 round, 1 opened into a wall; front: the angle that stays where it is
    this.curve = uniform(1 / R0); this.front = uniform(0); this.bent = uniform(0); this.aside = uniform(0); this.dusk = uniform(new T.Vector3(1, 1, 1)); this.time = uniform(0); this.glow = uniform(1); this.sink = uniform(0); this.blinds = uniform(0.8); this.fire = uniform(new T.Vector3(0.012, 0.014, 0.022))
    // the light outside, by the side of the tower one is on
    const v = (...a) => uniform(new T.Vector3(...a)); this.skyWest = v(2.5, 1.42, 1.32); this.skyEast = v(0.4, 0.45, 1.05); this.sunBack = v(1, 1, 1); this.lowWest = v(1.15, 0.66, 0.74); this.lowEast = v(0.28, 0.27, 0.6); this.lampsOf = v(0.95, 1.0, 1.2)
    // in space the floors come apart (apart.js): for each its turn and how far it went. home: the floor that stays where it is built
    const F = this.floors + 1, d = this.rackData = new Float32Array(F * 8); for (let f = 0; f < F; f++) d[f * 8 + 3] = 1; this.apart = uniform(0); this.homeY = uniform(0); this.home = 0; this.only = uniform(new T.Vector2(0, this.floors)); const t = this.rack = new T.DataTexture(d, 2, F, T.RGBAFormat, T.FloatType); Object.assign(t, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, needsUpdate: true })
  }
  // where a point of floor f is then; and a direction of the world, as that floor feels it
  drift(P, f) { const row = int(f), q = textureLoad(this.rack, ivec2(int(0), row), int(0)), m = vec3(0, float(f).mul(FH).add(1.6), 0); return select(this.apart.greaterThan(0), turned(q, P.sub(m)).add(m).add(textureLoad(this.rack, ivec2(int(1), row), int(0)).xyz), P) }
  back(d, f) { const q = textureLoad(this.rack, ivec2(int(0), int(f)), int(0)); return select(this.apart.greaterThan(0), turned(vec4(q.xyz.negate(), q.w), d), d) }
  // the same for the page
  // how far the joint under floor f is open: 0 to 1
  gap(f) { return textureLoad(this.rack, ivec2(int(1), int(f)), int(0)).w }
  driftNow(f, v) { if (!this.apart.value) return v; const d = this.rackData, o = f * 8, x = d[o], y = d[o + 1], z = d[o + 2], w = d[o + 3], m = f * FH + 1.6, a = v.x, b = v.y - m, c = v.z, i = y * c - z * b + w * a, j = z * a - x * c + w * b, k = x * b - y * a + w * c; v.x = a + 2 * (y * k - z * j) + d[o + 4]; v.y = b + 2 * (z * i - x * k) + m + d[o + 5]; v.z = c + 2 * (x * j - y * i) + d[o + 6]; return v }
  // how often a kind of room or part can stand in this tower at most (0: it has none)
  most(name) { if (!this.counts) { this.counts = {}; for (const f of this.plan.floors) for (const r of f.rooms) this.counts[r.kind] = (this.counts[r.kind] ?? 0) + 1 } return name === 'gate' ? this.floors * 2 : ['bridge', 'shaft', 'slide'].includes(name) ? this.floors + 1 : name.startsWith('walk') ? this.floors * 10 : isOut(name) || name === 'pit' ? 12 : this.counts[name] ?? 0 }
  // the workers begin at once, beside everything else that the page has to load: how each kind looks from the next room on
  begin() { this.shapes = new Shapes(phone ? 2 : 3); this.made = Promise.all(ORDER.filter(n => this.most(n)).map(n => counted(this.shapes.ask(n, 'far')))); this.made.catch(() => {}); return this }
  async load(renderer) { if (!this.shapes) this.begin(); const [info, skin, made] = await Promise.all([book(), surfaces(renderer), this.made]); Object.assign(this, { info, skin, leaves: weave(renderer) }); this.made = new Map(made.map(o => [o.kind, o])); this.tops = info.parts.map(p => p.top); this.air3() }
  // ---- the points in the air: which light a thing gets that can be anywhere
  air3() {
    const { info, plan, light } = this, { n, zones } = info.air, Z = zones.length; this.airs = info.parts.map((_, k) => { const w = n[0] * Z, h = n[1] * 6, all = new Uint8Array(w * h * n[2] * 4); for (const { kind, air } of this.made.values()) if (air) { const q = info.order.indexOf(kind) * n[0]; for (let r = 0; r < h * n[2]; r++) all.set(air[k].subarray(r * n[0] * 4, r * n[0] * 4 + n[0] * 4), (r * w + q) * 4) } const t = new T.Data3DTexture(all, w, h, n[2]); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); return t })
    this.zoneFrom = uniformArray(zones.map(z => new T.Vector4(...z.from, 0)), 'vec4'); this.zoneStep = uniformArray(zones.map(z => new T.Vector4(...z.step, 0)), 'vec4'); this.hall = ORDER.indexOf('walk0')
    // the plan as a picture: for every piece of every floor its kind, the middle and half the width of the room it belongs to (in steps of 15 degrees), and its lamps
    const F = this.rows = plan.floors.length + 1, roof = F - 1, map = this.map = new Uint8Array(12 * F * 4); for (let i = 0; i < 12; i++) map.set([placeOf(roofKind(i, roof)), i * 2 + 1, 1, 255], (roof * 12 + i) * 4); plan.floors.forEach((f, y) => f.rooms.forEach(r => { for (let i = 0; i < r.size; i++) { const o = (y * 12 + (r.from + i) % 12) * 4; map.set([ORDER.indexOf(r.kind), r.from * 2 + r.size, r.size, 255], o) } })); const t = this.mapTex = new T.DataTexture(map, 12, F, T.RGBAFormat, T.UnsignedByteType); Object.assign(t, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, unpackAlignment: 1, needsUpdate: true })
    const own = this.lampMap = new Uint8Array(12 * F * 4); for (let i = 0; i < 12; i++) own.set([128, 98, 66, 255], (roof * 12 + i) * 4); plan.floors.forEach((f, y) => f.rooms.forEach(r => { const c = lampOf(r); for (let i = 0; i < r.size; i++) own.set([...c.map(v => Math.min(255, Math.round(v / 2.5 * 255))), 255], (y * 12 + (r.from + i) % 12) * 4) })); const q = this.lampTex = new T.DataTexture(own, 12, F, T.RGBAFormat, T.UnsignedByteType); Object.assign(q, { wrapS: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true })
    // the mean light of every kind, for what its floors and cups mirror
    const mean = []; zones.forEach((_, z) => { for (let k = 0; k < 4; k++) { const d = this.airs[k].image.data, w = n[0] * Z, h = n[1] * 6, s = [0, 0, 0]; let c = 0; for (let q = 1; q < n[2] - 5; q += 2) for (let y = 1; y < h; y += 2) for (let x = 2; x < n[0] - 2; x += 3) { const o = ((q * h + y) * w + z * n[0] + x) * 4; for (let i = 0; i < 3; i++) s[i] += (d[o + i] / 255) ** 2 * this.tops[k]; c++ } mean.push(new T.Vector4(...s.map(v => v / c), 0)) } }); this.means = uniformArray(mean, 'vec4')
    light.hours = [{ grid: null }]; light.air = (P, N) => this.air(P, N); light.outer = { on: P => this.outer(length(P.xz)), sun: P => this.voidSun(P) }
  }
  // colours of the four parts at the angle al of the tower. hall: in the open middle light comes from all sides
  tints(al, hall) { const w = cos(al), k = mix(smoothstep(-0.7, 1, w), float(0.42).add(w.mul(0.2)), hall); return [mix(this.skyEast, this.skyWest, k).mul(this.dusk), this.sunBack.mul(this.light.sun).mul(mix(w.max(0), w.mul(0.3).add(0.34).max(0), hall)), this.lampsOf, mix(this.lowEast, this.lowWest, k).mul(this.dusk)] }
  sum(parts, al, hall, lamp) { const t = this.tints(al, hall); return parts.map((c, k) => c.mul(k === 2 ? t[k].mul(lamp) : t[k])).reduce((a, b) => a.add(b)).mul(this.light.fill) }
  // the colour of the lamps: of the room one is in; on the walk what comes out of the rooms beside it, blending from one to the next
  lampAt(al, f, inRoom) { const u = fract(al.div(TAU).add(1)), soft = mix(vec3(1), texture(this.lampTex, vec2(u, f.add(0.5).div(this.rows))).level(0).rgb.mul(2.5), 0.72), hard = textureLoad(this.lampTex, ivec2(int(floor(u.mul(12)).clamp(0, 11)), int(f)), int(0)).rgb.mul(2.5); return this.calm(mix(soft, hard, inRoom)) }
  // seen from far the lamps are nearer to warm white: light instead of colour
  calm(c) { return mix(c, dot(c, vec3(0.3, 0.5, 0.2)).mul(vec3(1.16, 0.97, 0.76)), this.aside.mul(0.62)) }
  // where a point of the standing tower is: floor, height over it, distance from the axis, angle, its room
  whereIs(Q, on = null) {
    const r = length(Q.xz), al = atan(Q.z.negate(), Q.x.negate().sub(1e-5)), f = on ?? clamp(floor(Q.y.add(0.35).div(FH)), this.only.x, this.only.y), inRoom = step(WALK, r), pc = floor(fract(al.div(TAU).add(1)).mul(12)).clamp(0, 11), cell = floor(textureLoad(this.mapTex, ivec2(int(pc), int(f)), int(0)).mul(255).add(0.5)), A = cell.y.mul(SEG / 2), zone = mix(float(this.hall), cell.x, inRoom)
    return { r, al, f, y: Q.y.sub(f.mul(FH)), inRoom, A: mix(float(0), A, inRoom), zone, half: mix(float(Math.PI), cell.z.mul(SEG / 2), inRoom), lamp: this.lampAt(al, f, inRoom), out: step(this.floors - 0.5, f) }
  }
  air(Q, N, on = null) {
    const w = this.whereIs(Q, on), a = w.al.sub(w.A), n = this.info.air.n, Z = this.info.air.zones.length, z = int(w.zone), from = this.zoneFrom.element(z), st = this.zoneStep.element(z), p = vec3(w.r.mul(sin(a)), w.y, float(MID).sub(w.r.mul(cos(a)))), u = p.sub(from.xyz).div(st.xyz).add(0.5), x = clamp(u.x, 0.5, n[0] - 0.5).add(w.zone.mul(n[0])).div(n[0] * Z), y = clamp(u.y, 0.5, n[1] - 0.5), q = clamp(u.z, 0.5, n[2] - 0.5).div(n[2]), cA = cos(w.A), sA = sin(w.A), M = vec3(N.x.mul(sA).sub(N.z.mul(cA)), N.y, N.x.mul(cA).add(N.z.mul(sA))), nn = M.mul(M)
    const pick = (t, d) => { const c = texture3D(t, vec3(x, y.add(d.mul(n[1])).div(n[1] * 6), q)).level(0).rgb; return c.mul(c) }, parts = this.airs.map((t, k) => pick(t, step(0, M.x).oneMinus()).mul(nn.x).add(pick(t, step(0, M.y).oneMinus().add(2)).mul(nn.y)).add(pick(t, step(0, M.z).oneMinus().add(4)).mul(nn.z)).mul(this.tops[k]))
    // whatever looks down right over the floor sees its own shade
    const inside = this.sum(parts, w.al, w.inRoom.oneMinus(), w.lamp).mul(N.y.negate().clamp(0, 1).mul(smoothstep(0.02, 0.6, w.y).oneMinus()).mul(0.93).oneMinus())
    return mix(inside, this.voidLight(Q, N), this.outer(w.r))
  }
  // ---- in space outside the glass: the blue earth shines from below, the moon from one side, and the warm windows from the tower
  outer(r) { return smoothstep(EDGE + 0.5, EDGE + 1.4, r).mul(this.stage.city.space) }
  voidLight(Q, N) { const r = length(Q.xz).max(1), down = N.y.mul(-0.5).add(0.5), face = dot(N.xz, Q.xz.div(r)).mul(-0.5).add(0.5), wide = r.sub(EDGE).max(0); return vec3(0.03, 0.04, 0.085).add(vec3(0.1, 0.27, 0.72).mul(down.mul(down)).mul(1.25)).add(vec3(0.42, 0.47, 0.58).mul(dot(N, vec3(MOON.x, MOON.y, MOON.z)).max(0)).mul(0.62)).add(vec3(1.25, 0.82, 0.46).mul(face.mul(face)).mul(exp(wide.div(-7))).mul(0.85)) }
  // and the sun: the tower stands in its way
  voidSun(Q) { const L = this.light.to, a = dot(L.xz, L.xz), b = dot(Q.xz, L.xz), rr = dot(Q.xz, Q.xz), d = b.mul(b).sub(a.mul(rr.sub(EDGE * EDGE))); return smoothstep(-6, 10, d).mul(step(b, 0)).mul(0.86).oneMinus() }
  // ---- from the standing round tower to where things are now
  // al: angle, r: distance from the axis, y: height, mid: the angle of the middle of the room (a room never tears)
  bend(al, r, y, mid) {
    const c = this.curve, f = this.front, m = wrap(mid.sub(f)), a = m.add(wrap(al.sub(mid))), s = a.mul(R0), th = s.mul(c), d = float(R0).sub(r), small = abs(th).lessThan(1e-3), one = select(small, float(1), th), sn = select(small, float(1), sin(one).div(one)), cs = select(small, float(0.5), cos(one).oneMinus().div(one.mul(one))), along = s.mul(sn).sub(d.mul(sin(th))), out = float(R0).sub(s.mul(th).mul(cs)).sub(d.mul(cos(th)))
    return { P: vec3(cos(f).negate().mul(out).add(sin(f).mul(along)), y, sin(f).negate().mul(out).sub(cos(f).mul(along))), turn: f.add(th).sub(al) }
  }
  // what stands in the open middle gets thin until it is a line
  thin(P) { const k = this.aside.oneMinus(); return vec3(P.x.mul(k), P.y, P.z.mul(k)) }
  // for a corner p of a room (or of something in it) at the place this list says
  placed(p, n) {
    const i0 = attribute('at0', 'vec4'), i2 = attribute('at2', 'vec4'), c = i0.x, s = i0.y, zc = p.z.sub(MID), rest = vec3(zc.mul(c).add(p.x.mul(s)), p.y.add(i0.z), p.x.negate().mul(c).add(zc.mul(s))), N = n && vec3(n.z.mul(c).add(n.x.mul(s)), n.y, n.x.negate().mul(c).add(n.z.mul(s)))
    const r = length(vec2(p.x, zc)), a = atan(p.x, zc.negate()), al = i0.w.add(a), b = this.bend(al, r, rest.y, i0.w), core = step(placeOf('bridge') - 0.5, i2.w).mul(step(i2.w, placeOf('dome') + 0.5)), on = step(1e-4, this.bent), P = mix(rest, mix(b.P, this.thin(rest), core), on).sub(vec3(0, this.sink.mul(step(placeOf('stand') - 0.5, i2.w)), 0)), turn = b.turn.mul(on).mul(core.oneMinus())
    return { rest, N, P: this.drift(P, i2.y), still: P, turn, al, r, i0, i2 }
  }
  // the same for a thing that can be anywhere: where it is in the standing tower, how it is turned (a quaternion), its paint, its room
  set(p, n) {
    const a = attribute('at0', 'vec4'), q = attribute('at1', 'vec4'), i1 = attribute('at2', 'vec4'), o = attribute('at3', 'vec4'), spin = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), off = spin(p.mul(a.w)), N = spin(n), rest = a.xyz.add(off), r0 = length(a.xz), al0 = atan(a.z.negate(), a.x.negate().sub(1e-5)), b = this.bend(al0, r0, a.y, o.x), on = step(1e-4, this.bent), core = step(r0, VOID), turn = b.turn.mul(on).mul(core.oneMinus()), c = cos(turn), s = sin(turn), P = mix(rest, mix(b.P.add(vec3(off.x.mul(c).sub(off.z.mul(s)), off.y, off.x.mul(s).add(off.z.mul(c)))), this.thin(rest), core), on)
    return { rest, N, P: this.drift(P, floor(o.z.div(FH).add(0.5))), still: P, turn, al: atan(rest.z.negate(), rest.x.negate().sub(1e-5)), r: length(rest.xz), i0: vec4(0, 0, o.z, o.x), i1, i2: vec4(o.y, 0, 1, o.w), i3: vec4(1) }
  }
  // ---- the evening as seen in a floor or a cup: the ray meets the ceiling, a wall, the open middle or the window
  sees(Q, R, rough, w, tone, hallTone) {
    const Qr = Q.xz, Rr = R.xz, aa = dot(Rr, Rr).max(1e-5), bb = dot(Qr, Rr), rr = dot(Qr, Qr), tOut = bb.negate().add(sqrt(bb.mul(bb).sub(aa.mul(rr.sub(EDGE * EDGE))).max(0))).div(aa), di = bb.mul(bb).sub(aa.mul(rr.sub(WALK * WALK))), tIn = select(di.greaterThan(0).and(bb.lessThan(0)).and(rr.greaterThan(WALK * WALK)), bb.negate().sub(sqrt(di.max(0))).div(aa), float(99))
    const tUp = select(R.y.greaterThan(0), float(CEIL).sub(w.y), w.y).max(0).div(abs(R.y).max(1e-4)), side = q => { const e = w.A.add(w.half.mul(q)), t = vec2(sin(e), cos(e).negate()), v = dot(Rr, t).mul(q); return select(v.greaterThan(1e-4).and(w.half.lessThan(2)), dot(Qr, t).negate().mul(q).div(v), float(99)) }, tSide = min(side(1), side(-1)), other = min(tUp, min(tSide, tIn)), soft = rough.mul(rough).mul(1.6).add(0.03)
    const E = Qr.add(Rr.mul(tOut)), high = w.y.add(R.y.mul(tOut)), e = soft.mul(tOut).add(0.02), al = atan(E.y.negate(), E.x.negate()), bar = abs(fract(al.div(SEG / 4).add(0.5)).sub(0.5)).mul(EDGE * SEG / 4), edge = smoothstep(e.negate(), e, high.sub(0.07)).mul(smoothstep(e.negate(), e, float(3.42).sub(high))), sideways = wrap(al.sub(w.A)), near = smoothstep(e.negate(), e, w.half.sub(abs(sideways)).mul(EDGE)), post = mix(smoothstep(0.03, float(0.03).add(e), bar), float(0.95), smoothstep(0.15, 0.6, e)), win = edge.mul(near).mul(post).mul(smoothstep(float(-0.2).sub(e), float(0.05), other.sub(tOut).add(0.1)))
    const up = R.y.mul(0.5).add(0.5), inside = mix(tone, hallTone, step(tIn, min(tUp, tSide)).mul(0.6)).mul(mix(float(0.42), float(0.95), up))
    // from the open middle and the walk around it: across the middle, floor above floor, or along the walk to the glass
    const root = bb.mul(bb).sub(aa.mul(rr.sub(VOID * VOID))), within = step(rr, VOID * VOID), q = sqrt(root.max(0)), t1 = bb.negate().sub(q).div(aa).mul(within.oneMinus()), t2 = q.sub(bb).div(aa), over = max(within, step(0, root).mul(step(bb, 0)).mul(step(t1, tUp)))
    const sky = this.city.mirror(R, rough), all = mix(mix(inside, sky, win), this.well(Qr, R, mix(float(0), t2, over), tOut, w.y, over, soft, rough, hallTone), w.inRoom.oneMinus().mul(this.aside.mul(0.8).oneMinus())); return mix(all, mix(tone.mul(0.8), sky, smoothstep(-0.12, 0.12, R.y)), w.out)
  }
  // t: where the ray leaves the open middle (0 if it does not go through it), y: how high over the floor it started
  well(Qr, R, t, tOut, y, over, soft, rough, tone) {
    const high = y.add(R.y.mul(t)), f = high.sub(mix(float(0), floor(high.add(0.64).div(FH)), over).mul(FH)), e = soft.mul(t).mul(0.5).add(0.01), band = smoothstep(0.03, float(0.03).sub(e), f).mul(over), end = f.add(R.y.mul(tOut.sub(t))), k = soft.mul(tOut).mul(0.6).add(0.04), roof = smoothstep(k.negate(), k, end.sub(3.45)), ground = smoothstep(k, k.negate(), end.sub(0.05)), east = R.x.mul(0.5).add(0.5)
    const tc = t.add(float(CEIL).sub(f).div(R.y.max(0.02))), rc = length(Qr.add(R.xz.mul(tc))), er = soft.mul(tc).mul(0.6).div(R.y.max(0.1)).add(0.008), ring = (r, h) => smoothstep(er.add(h), h, abs(rc.sub(r))).mul(h.div(h.add(er.mul(0.6)))), lines = ring(5.5, float(0.032)).add(ring(VOID - 0.13, float(0.03))).mul(roof).mul(band.oneMinus()), under = smoothstep(e.add(0.04), 0.03, abs(f.add(0.6))).mul(float(0.03).div(e.mul(0.5).add(0.03))).mul(band).mul(smoothstep(0, 0.2, R.y))
    const open = mix(mix(this.city.mirror(R, rough).mul(0.85), tone.mul(1.1), roof), tone.mul(mix(float(0.5), float(1.6), east.mul(east))), ground), rail = smoothstep(e.add(0.025), 0.02, abs(f.sub(0.74))).mul(over)
    const melt = smoothstep(0.62, 0.9, abs(R.y)).mul(over), shown = mix(open, tone.mul(vec3(0.62, 0.5, 0.38)), band).mul(rail.mul(0.5).oneMinus()).add(vec3(6.5, 4.9, 3.2).mul(this.light.lamps).mul(lines.add(under)))
    return mix(shown, tone.mul(mix(vec3(0.75, 0.68, 0.6), vec3(1.25, 1.1, 0.95), step(0, R.y))), melt.mul(0.93))
  }
  // for robots and other things that do not know their room
  seenBy(P, R, rough) { const w = this.whereIs(P), z = int(w.zone).mul(4), hall = w.inRoom.oneMinus(), tone = this.sum([0, 1, 2, 3].map(k => this.means.element(z.add(k)).xyz), w.al, hall, w.lamp); const rim = pow(clamp(dot(R, normalize(P.sub(cameraPosition))), 0, 1), 9); const out = this.outer(w.r), aa = dot(R.xz, R.xz).max(1e-4), bb = dot(P.xz, R.xz), root = bb.mul(bb).sub(aa.mul(dot(P.xz, P.xz).sub(EDGE * EDGE))), hit = smoothstep(-4, 6, root).mul(step(bb, 0)), high = P.y.add(R.y.mul(bb.negate().sub(sqrt(root.max(0))).div(aa))).sub(this.homeY), row = abs(fract(high.div(11.2).add(0.18)).sub(0.32)), lit = smoothstep(0.2, 0.14, row)
    // outside: the sky of space, and the tower with its floors as bright bands
    const far = mix(this.stage.city.mirror(R, rough), mix(vec3(0.02, 0.025, 0.05), vec3(1.0, 0.68, 0.4), lit).mul(0.85), hit).add(this.around(R).mul(1.3).add(vec3(0.05, 0.06, 0.09)).mul(rim)); return mix(this.sees(P, R, rough, w, tone, tone).add(vec3(0.55, 0.34, 0.22).mul(this.dusk).mul(rim)), far, out) }
  // ---- direct sun: in the shadow picture near the player, by numbers elsewhere (through the glass of the room, past its walls and ceiling)
  // moves: it is in the picture of what moves itself, so it looks from a little further away
  sunSeen(Q, w, N, moves = false) {
    const { light } = this, L = light.to; offNear.assign(moves ? N.mul(0.024).add(L.mul(0.03)) : L.mul(0.012)); offStill.assign(moves ? N.mul(0.02).add(L.mul(0.05)) : N.mul(0.034).add(L.mul(0.08))); const a = dot(L.xz, L.xz), b = dot(Q.xz, L.xz), rr = dot(Q.xz, Q.xz), root = sqrt(b.mul(b).sub(a.mul(rr.sub(EDGE * EDGE))).max(0)), t = b.negate().add(root).div(a), y = w.y.add(L.y.mul(t)), E = Q.xz.add(L.xz.mul(t)), al = atan(E.y.negate(), E.x.negate()), off = abs(wrap(al.sub(w.A))), bar = abs(fract(al.div(SEG / 4).add(0.5)).sub(0.5)).mul(EDGE * SEG / 4), ok = smoothstep(3.47, 3.37, y).mul(smoothstep(0.02, 0.1, y)).mul(smoothstep(w.half.add(0.004), w.half.sub(0.004), off)).mul(smoothstep(0.018, 0.045, bar).mul(0.95).add(0.05)), through = b.mul(b).sub(a.mul(rr.sub(WALK * WALK))), across = step(0, through).mul(step(b, 0)), rough = ok.mul(mix(float(1), float(0.3), max(across, w.inRoom.oneMinus())))
    const m = this.mapOf ??= uniform(light.still.shadow.matrix), q = m.mul(vec4(Q, 1)), e = q.xy.sub(0.5).abs(), near = smoothstep(0.49, 0.46, max(e.x, e.y)).mul(step(this.bent, 1e-4)).mul(light.still.live ??= uniform(1))
    const seen = mix(max(rough, w.out), float(light.stillShade).mul(float(light.nearShade)), near); return moves ? mix(seen, this.voidSun(Q), this.outer(sqrt(rr))) : seen
  }
  // ---- the whole surface (a copy of Light.shade that knows the tower): N, V in the frame of the standing tower
  shade(o) {
    const { light } = this, { N, V, albedo, metal, rough: r0 } = o, L = light.to, nv = dot(N, V).clamp(1e-3, 1), nl = dot(N, L), f0 = mix(vec3(0.04), albedo, metal), body = albedo.mul(metal.oneMinus()), A = light.sun.mul(o.sun), dx = dFdx(N), dy = dFdy(N), turn = dot(dx, dx).add(dot(dy, dy)).mul(0.5).min(0.2), soft = r => sqrt(sqrt(clamp(r.mul(r).mul(r.mul(r)).add(turn), 0.0004, 1))), rough = soft(r0)
    const spot = (r, f) => { const H = normalize(L.add(V)), a = r.mul(r), a2 = a.mul(a), nh = dot(N, H).clamp(), lh = dot(L, H).clamp(), d = nh.mul(nh).mul(a2.sub(1)).add(1), l = nl.clamp(), vis = float(0.5).div(mix(l.mul(nv).mul(2), l.add(nv), a).max(1e-3)); return f.add(vec3(1).sub(f).mul(pow(lh.oneMinus(), 5))).mul(a2.div(d.mul(d)).mul(vis).mul(l).min(14)) }
    const round = (r, f) => { const c = r.mul(vec4(-1, -0.0275, -0.572, 0.022)).add(vec4(1, 0.0425, 1.04, -0.04)), k = min(c.x.mul(c.x), exp2(nv.mul(-9.28))).mul(c.x).add(c.y); return f.mul(k.mul(-1.04).add(c.z)).add(k.mul(1.04).add(c.w)) }
    const amb = light.party ? o.light.add(light.party(positionWorld, N)) : o.light, R = bounce(V.negate(), N), day = nl.clamp(); let c = body.mul(A.mul(o.held ? day.div(day.mul(o.held).add(1)) : day).add(amb)).add(A.mul(spot(rough, f0))); c = c.add(o.see(R, rough).mul(round(rough, f0)).mul(o.shine)); if (o.sheen) c = c.add(o.sheen.mul(pow(nv.oneMinus(), 3)).mul(amb.add(A.mul(clamp(nl.mul(0.5).add(0.5), 0, 1)).mul(0.35))))
    const cn = o.coatNormal ?? N, r = soft(o.coatRough), cv = dot(cn, V).clamp(1e-3, 1), f = pow(cv.oneMinus(), 5).mul(0.96).add(o.base ?? 0.04).mul(o.coat); return c.mul(f.oneMinus()).add((o.coatSeen ?? o.see(bounce(V.negate(), cn), r)).mul(f).mul(o.shine)).add(A.mul(spot(r, vec3(0.04))).mul(o.coat))
  }
  finish(c, P) { const { light } = this, far = length(P.sub(cameraPosition)); return vec4(squash(this.city.air(c, P, far).mul(light.exposure).max(0)), far.add(1)) }
  // what all materials need of the place: put into the corners' part of the shader once
  common(m, normal, way = 'room', own = null) {
    const thing = way === 'thing', W = own ?? (thing ? this.set(positionGeometry, normal) : this.placed(positionGeometry, normal)), i1 = way === 'leaf' ? vec4(1) : W.i1 ?? attribute('at1', 'vec4'), kind = int(W.i2.w), out = step(placeOf('dome') - 0.5, W.i2.w), hall0 = step(W.r, WALK - 0.02), hall = max(hall0, out), al = W.al, engine = W.i2.w.equal(placeOf('foot')).or(W.i2.w.equal(placeOf('pit'))), dyeing = way === 'room' ? vec4(i1.rgb.mul(select(engine, this.fire, vec3(1))), i1.a) : i1, onFloor = thing ? floor(W.i0.z.div(FH).add(0.5)) : W.i2.y, i3 = thing ? this.lampAt(al, onFloor, hall.oneMinus()) : mix(this.calm(attribute('at3', 'vec4').xyz), this.lampAt(al, onFloor, float(0)), hall0.mul(out.oneMinus())); m.positionNode = W.P; m.castShadowPositionNode = W.still
    const mean = z => this.sum([0, 1, 2, 3].map(k => this.means.element(z.mul(4).add(k)).xyz), al, hall, i3.xyz), p0 = varying(vec4(W.rest, W.turn)), p1 = varying(vec4(W.N, thing ? float(0.4) : attribute('bake00', 'vec4').a)), p2 = varying(mean(kind)), p4 = varying(mix(mix(vec3(1), i3.xyz, 0.85), vec3(1), hall)), p3 = varying(vec4(this.sum([0, 1, 2, 3].map(k => this.means.element(int(this.hall * 4 + k)).xyz), al, float(1), this.lampAt(al, onFloor, float(0))), W.i2.z)), v = { Q: p0.xyz, N: p1.xyz, turn: p0.w, room: varying(vec4(W.i0.w, W.i2.x, W.i0.z, hall.add(out))), dye: varying(dyeing), lamp: p4, tone: p2, hallTone: p3.xyz, shown: p3.w, open: p1.w }
    const parts = side => this.info.parts.map((_, k) => { const c = attribute(`bake${side}${k}`, 'vec4').rgb; return c.mul(c).mul(this.tops[k]) }); v.E = side => varying(thing ? this.air(W.rest, W.N, onFloor) : this.sum(parts(side), al, hall, i3.xyz))
    v.w = { A: v.room.x, half: v.room.y, y: v.Q.y.sub(v.room.z), inRoom: v.room.w.min(1).oneMinus(), out: step(1.5, v.room.w) }; const toEye = varying((d => { const c = cos(W.turn), s = sin(W.turn); return vec3(d.x.mul(c).add(d.z.mul(s)), d.y, d.z.mul(c).sub(d.x.mul(s))) })(this.back(cameraPosition.sub(W.P), onFloor))); v.V = () => normalize(toEye); return v
  }
  // The opened tower is seen from far: there every room gets its light from small lamps in the ceiling, brighter under them and
  // darker between them, and no two rooms are equally bright. x: how much of the light, y: the lamps themselves
  pools(v, N) {
    const r = length(v.Q.xz), al = atan(v.Q.z.negate(), v.Q.x.negate().sub(1e-5)), long = v.w.half.mul(2 * 11), n = floor(long.div(2.7).add(0.5)).max(1), u = wrap(al.sub(v.w.A)).div(v.w.half).mul(0.5).add(0.5), a = fract(u.clamp(0.001, 0.999).mul(n)).sub(0.5).mul(v.w.half.mul(2).mul(r).div(n)), b = fract(r.sub(6.75).div(3.05).max(0.001)).sub(0.5).mul(3.05), out = v.Q.xz.div(r.max(1e-3)), along = vec2(out.y.negate(), out.x)
    const L = vec3(a.negate(), float(2.5).sub(v.w.y), b.negate()), M = vec3(dot(N.xz, along).mul(-1), N.y, dot(N.xz, out)), up = abs(N.y), l2 = dot(L, L).add(0.3), lit = dot(M, L).max(0).add(0.06).div(l2.mul(sqrt(l2))), even = mix(float(0.13), mix(float(0.105), float(0.27), step(N.y, 0)), smoothstep(0.4, 0.8, up)), room = fract(v.w.A.mul(3.77).add(v.room.z.mul(0.1471))), dim = mix(float(0.6), float(1.22), room)
    const px = length(fwidth(vec2(a, b))).max(1e-3), size = max(px.mul(1.1), 0.075), spot = smoothstep(size.mul(1.25), size.mul(0.7), length(vec2(a, b))).mul(float(0.075).div(size).pow(2)).mul(step(N.y, -0.9)).mul(step(3.3, v.w.y))
    return vec2(mix(float(1), lit.div(even).mul(0.72).add(0.34).min(2.1).mul(dim), v.w.inRoom), spot.mul(v.w.inRoom))
  }
  solid(way = 'room', plain = false) {
    const m = new T.NodeMaterial(), { skin, light } = this; m.shadowSide = T.DoubleSide; const v = this.common(m, attribute('normal', 'vec4').xyz, way), tint = varying(attribute('tint', 'vec4')), surf = varying(attribute('surf', 'vec4')), at = varying(attribute('uv', 'vec2')), E = v.E(0), open = v.open
    m.fragmentNode = Fn(() => {
      const P = positionWorld, Q = v.Q, N0 = normalize(v.N), code = floor(surf.x.mul(63).add(0.5)), dyed = floor(code.div(16)), kind = code.sub(dyed.mul(16)), has = step(0.5, kind).mul(step(kind, LAYERS + 0.5)), layer = kind.sub(1).clamp(0, LAYERS - 1).toInt(), a = texture(skin.pattern, at).depth(layer), b = texture(skin.relief, at).depth(layer), deep = DEPTH.reduce((q, k, i) => mix(q, float(k), step(i + 0.5, kind)), float(0)).mul(has)
      const px = dFdx(Q), py = dFdy(Q), ux = dFdx(at), uy = dFdy(at), p1 = cross(py, N0), p2 = cross(N0, px), X = p1.mul(ux.x).add(p2.mul(uy.x)), Y = p1.mul(ux.y).add(p2.mul(uy.y)), inv = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-14)), d = b.rg.mul(2).sub(1).mul(deep), N = normalize(N0.add(X.mul(inv).mul(d.x)).add(Y.mul(inv).mul(d.y)))
      const dye = mix(vec3(1), v.dye.rgb, step(0.5, dyed)), own = tint.rgb.mul(tint.rgb).mul(dye), print = a.rgb.mul(a.rgb).mul(4), leds = step(8.5, kind).mul(step(kind, 9.5)), glows = step(14.5, kind), paint = own.mul(mix(vec3(1), print, has)).min(0.95).mul(leds.mul(0.97).oneMinus()).toVar(), rough = tint.a.mul(mix(float(1), a.a.mul(0.75).add(0.35), has)), V = v.V(), coat = surf.z, see = (R, r) => this.sees(Q, R, r, v.w, v.tone, v.hallTone), cn = normalize(mix(N0, N, 0.4)), look = this.below && way === 'room' && !plain ? mix(see(bounce(V.negate(), cn), float(0.13)), this.below.seen(P, N, N0), this.below.on(Q, N0)) : undefined
      paint.assign(mix(paint, dot(paint, vec3(0.3, 0.55, 0.15)).mul(vec3(1.12, 0.98, 0.84)), this.aside.mul(0.3))); const pool = vec2(1, 0).toVar(); if (!plain) If(this.aside.greaterThan(0.001), () => { pool.assign(mix(vec2(1, 0), this.pools(v, N0), this.aside)) }); const near = light.blobShade(P, N0), far = this.aside.mul(this.stage.city.space), E1 = mix(E, dot(E, vec3(0.3, 0.5, 0.2)).mul(vec3(1.2, 0.95, 0.68)), far.mul(0.62)).mul(far.mul(0.55).add(1)), front = v.tone.mul(this.aside).mul(smoothstep(0, 0.5, open)).mul(N.y.max(0).mul(0.5).add(dot(N, V).clamp().mul(0.75))), c = this.shade({ N, V, albedo: paint, rough, metal: surf.y, held: way === 'thing' ? float(1.5) : smoothstep(0, 0.2, surf.w).mul(1.2).add(0.3), coat, coatRough: float(0.13), coatNormal: cn, coatSeen: look, base: look ? this.below.on(Q, N0).mul(0.055).add(0.04) : undefined, light: E1.mul(pool.x).add(front).add(way === 'thing' ? light.front.mul(this.stage.city.space).mul(dot(N, V).clamp().mul(1.6)) : vec3(0)).mul(near), sun: this.sunSeen(Q, v.w, N0, way === 'thing').mul(near.mul(0.62).add(0.38)), sheen: mix(paint, vec3(1), 0.25).mul(surf.w).mul(0.9), shine: smoothstep(0, 0.35, open).mul(0.8).add(0.2), see })
      const blink = sin(this.time.mul(a.a.mul(3).add(0.6)).add(a.a.mul(60)).add(v.dye.w.mul(20))).mul(0.35).add(0.75), lit = mix(own.mul(tint.a).mul(12).mul(light.lamps).mul(v.lamp), own.mul(print).mul(0.9).mul(blink).mul(light.lamps), leds)
      return this.finish(mix(c.add(lit.mul(leds)).add(vec3(1.3, 0.95, 0.6).mul(pool.y.mul(7))), lit.mul(pow(dot(N0, V).clamp(0, 1), 0.7).mul(0.5).add(0.56)), glows), P)
    })(); return m
  }
  green() {
    const m = new T.NodeMaterial(), { light, leaves } = this; m.side = m.shadowSide = T.DoubleSide; const v = this.common(m, attribute('normal', 'vec4').xyz, 'leaf'), tint = varying(attribute('tint', 'vec4')), more = varying(attribute('more', 'vec4')), E0 = v.E(0), E1 = v.E(1), rest = m.positionNode, deep = [0, 0.0016, 0.002, 0.0011, 0.0024, 0.004]
    m.positionNode = rest.add(sway(rest, 0.9).mul(attribute('more', 'vec4').w))
    m.fragmentNode = Fn(() => {
      // leaves right in front of the eye let it through: by a fixed fine pattern that the lens blurs
      { const c = floor(screenCoordinate.xy).mod(4), a = c.mod(2), b = floor(c.mul(0.5)), two = (x, y) => x.mul(2).add(y.mul(3)).sub(x.mul(y).mul(4)), sieve = two(a.x, a.y).mul(4).add(two(b.x, b.y)).add(0.5).div(16); smoothstep(0.85, 1.55, length(positionWorld.sub(cameraPosition))).lessThan(sieve).discard() }
      const P = positionWorld, Q = v.Q, V = v.V(), face = faceDirection, L = light.to, tile = floor(more.y.mul(15).add(0.5)), thin = more.x, N0 = normalize(v.N).mul(face).toVar(), at = uv(), s = texture(leaves, at).depth(tile.toInt()).bias(float(0.6)), high = deep.reduce((a, d, i) => mix(a, float(d), step(i - 0.5, tile)), float(0))
      const dx = dFdx(at), dy = dFdy(at), px = dFdx(Q), py = dFdy(Q), slope = s.xy.sub(0.5).mul(vec2(128, 256)).mul(high), r1 = cross(py, N0), r2 = cross(N0, px), det = dot(px, r1), pull = r1.mul(dot(slope, dx)).add(r2.mul(dot(slope, dy))).mul(det.sign()).div(abs(det).max(1e-10)), long = length(pull), N = normalize(N0.sub(pull.mul(face).div(max(long.div(0.8), 1)))).toVar()
      const vein = s.z, paint = tint.rgb.mul(tint.rgb).mul(vec3(0.82, 0.8, 0.86)).mul(vein.mul(0.3).add(0.82)).mul(s.w.sub(0.5).mul(0.3).add(1)).toVar(), nl = dot(N, L), lit = smoothstep(-0.04, 0.04, dot(N0, L)), mine = mix(E1, E0, step(0, face)), his = mix(E0, E1, step(0, face)), sky = v.open, A = light.sun.mul(this.sunSeen(Q, v.w, N0))
      const share = thin.mul(0.5), dye = pow(paint, vec3(1.32)).mul(1.25).mul(vein.mul(-0.4).add(1.12)), ahead = pow(clamp(dot(V, L).negate(), 0, 1), 5), nv = clamp(dot(N, V), 1e-3, 1), on = clamp(nl.add(0.12).div(1.12), 0, 1).mul(lit), under = clamp(nl.negate().add(0.25).div(1.25), 0, 1).mul(lit.oneMinus())
      const c = paint.mul(share.oneMinus()).mul(mine.add(A.mul(on))).add(dye.mul(share).mul(1.7).mul(his.add(A.mul(under).mul(ahead.mul(1.5).add(1))))).toVar()
      c.addAssign(mix(paint, vec3(1), 0.35).mul(more.z).mul(pow(nv.oneMinus(), 3.2)).mul(mine.add(his).mul(0.4).add(A.mul(0.5))))
      const rough = tint.a.sub(vein.mul(0.08)).clamp(0.24, 1), H = normalize(L.add(V)), nh = clamp(dot(N, H), 0, 1), a = rough.mul(rough), turn = dot(dFdx(N), dFdx(N)).add(dot(dFdy(N), dFdy(N))).min(0.25), a2 = a.mul(a).add(turn.mul(0.6)).min(1), q = nh.mul(nh).mul(a2.sub(1)).add(1), f = float(0.04).add(pow(clamp(dot(L, H), 0, 1).oneMinus(), 5).mul(0.96))
      c.addAssign(A.mul(a2.div(q.mul(q)).mul(0.25).mul(f).mul(clamp(nl, 0, 1)).min(5))); c.addAssign(v.tone.mul(pow(nv.oneMinus(), 4).mul(0.4).mul(rough.oneMinus()).add(0.025)).mul(smoothstep(0, 0.3, sky)))
      return this.finish(c, P)
    })(); return m
  }
  // glass: the panes to the evening, the inner fronts
  pane(way = 'room') {
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const { light } = this, v = this.common(m, attribute('normal', 'vec4').xyz, way), at = varying(attribute('uv', 'vec2'))
    m.fragmentNode = Fn(() => { const V = v.V(), out = step(0, dot(V.xz, v.Q.xz).mul(step(WALK + 1, length(v.Q.xz)))), N = normalize(v.N).mul(faceDirection), nv = dot(N, V).clamp(), f = nv.oneMinus().pow(5).mul(0.9).add(0.055), R = N.mul(nv.mul(2)).sub(V), seen = mix(this.sees(v.Q, R, float(0.05), v.w, v.tone, v.hallTone), this.city.mirror(R, float(0.04)), out), e = min(min(at.x, at.x.oneMinus()), min(at.y, at.y.oneMinus())), rim = smoothstep(0.012, 0.0, e).mul(0.1), blind0 = this.aside.mul(step(WALK + 1, length(v.Q.xz)))
      // in the opened tower curtains of linen hang at the windows, in the calm colours of the rooms: small lamps in the ceiling
      // wash down over their folds, and between them one sees the evening
      const across = wrap(atan(v.Q.z.negate(), v.Q.x.negate()).sub(v.w.A)).div(v.w.half), high = v.w.y, seed = v.dye.w, die = k => fract(seed.mul(k)), m0 = across.mul(v.w.half).mul(EDGE), px = fwidth(m0).max(1e-3)
      const gap = smoothstep(0.2, 0.75, die(7.31)).mul(0.62), at0 = die(13.7).sub(0.5).mul(0.5), cloth = smoothstep(px.div(v.w.half.mul(EDGE)).mul(-0.7), px.div(v.w.half.mul(EDGE)).mul(0.7), abs(across.sub(at0)).sub(gap)).mul(smoothstep(0.03, 0.07, high))
      const waves = sin(m0.mul(24).add(sin(m0.mul(2.3).add(seed.mul(40))).mul(2.1)).add(high.mul(0.25))), fold = mix(waves.mul(0.24).add(0.76), float(0.72), smoothstep(0.03, 0.11, px)), dh = float(3.5).sub(high).max(0.02), wash = [0, 1].map(i => { const u = fract(m0.div(1.42).add(0.5)).sub(0.5), dm = (i ? u.abs().oneMinus() : u.abs()).mul(1.42), r2 = dm.mul(dm).add(dh.mul(dh)).add(0.13), c = dh.mul(dh).div(r2); return c.mul(c).div(r2) }).reduce((a, b) => a.add(b))
      const linen = [[0.74, 0.66, 0.54], [0.62, 0.5, 0.38], [0.46, 0.5, 0.4], [0.62, 0.45, 0.4], [0.42, 0.47, 0.54], [0.7, 0.64, 0.6]].reduce((a, c, i) => mix(a, vec3(...c), step(i / 6, die(23.9))), vec3(0.74, 0.66, 0.54)), hue = v.dye.rgb.div(max(max(v.dye.r, v.dye.g), v.dye.b).max(0.02)), lamp = mix(v.lamp, vec3(1.25, 0.98, 0.7), 0.5)
      const lit = mix(linen, hue.mul(0.6), 0.1).mul(lamp.mul(wash.mul(0.62).add(0.035)).add(v.tone.mul(0.42))).mul(fold).mul(this.blinds.mul(1.25)), blind = blind0.mul(cloth)
      return vec4(squash(this.city.air(mix(seen.mul(f).add(vec3(0.006, 0.011, 0.009)), lit, blind), positionWorld, length(positionWorld.sub(cameraPosition))).mul(light.exposure)), mix(f.mul(0.7).add(0.05).add(rim), float(1), blind)) })(); return m
  }
  // the screens: clear dark glass with light written in it; those on a wall let nothing through
  screen() {
    const m = new T.NodeMaterial(), { light } = this; Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const v = this.common(m, attribute('normal', 'vec4').xyz), at = varying(attribute('uv', 'vec2')), surf = attribute('surf', 'vec4'), cell = varying(vec2(floor(surf.x.mul(63).add(0.5)).add(floor(attribute('at1', 'vec4').w.mul(29))).mod(6), surf.y)); this.on = uniform(1); this.call = uniform(0); this.flash = uniform(0)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, V = v.V(), N = normalize(v.N).mul(faceDirection), nv = dot(N, V).clamp(), wall = step(0.5, cell.y), i = mix(floor(cell.x.add(0.5)), this.call.add(5), step(0.5, this.call)), e = min(min(at.x, at.x.oneMinus()), min(at.y, at.y.oneMinus())), across = mix(at.x.oneMinus(), at.x, step(0, faceDirection)), q = vec2(across.clamp(0.004, 0.996).add(i.mod(3)).div(3), at.y.clamp(0.006, 0.994).add(float(3).sub(floor(i.div(3)))).div(4)), c = texture(this.sheet, q), written = c.rgb.mul(c.a), f = pow(nv.oneMinus(), 5).mul(0.9).add(0.05), R = N.mul(nv.mul(2)).sub(V), rim = smoothstep(0.012, 0.004, e)
      const lit = written.mul(mix(float(1.9), float(1.5), wall)).mul(this.on).mul(this.flash.add(1)).add(mix(vec3(0.014, 0.03, 0.036), vec3(0.02, 0.034, 0.05), wall)).add(this.sees(v.Q, R, float(0.05), v.w, v.tone, v.hallTone).mul(f)).add(vec3(0.35, 0.6, 0.7).mul(rim).mul(0.25)), a = mix(max(c.a.mul(0.8), float(0.26)).add(f.mul(0.5)).min(0.95), float(1), wall); return vec4(squash(this.city.air(lit, P, length(P.sub(cameraPosition))).mul(light.exposure)), a)
    })(); return m
  }
  // ---- numbers into the graphics card
  build(city) {
    this.city = city; this.below = !phone && !ask.has('plain') ? new Below(this) : null; const { plan } = this, near = phone ? 'phone' : 'near', most = name => this.most(name)
    const stuff = this.stuff = { solid: this.solid(), back: this.below ? this.solid('room', true) : null, green: this.green(), pane: this.pane(), thing: this.solid('thing'), bell: this.pane('thing') }; this.sheet = screenSheet(); stuff.screen = this.screen(); this.kinds = {}; const parts = this.info.parts.length, stock = this.stock = { solid: new Stock(), green: new Stock(), glass: new Stock(), screens: new Stock() }
    // what stands near in all detail comes later (bring): names and room for it
    const later = { solid: [], green: [] }, room = { solid: [0, 0], green: [0, 0] }; let old = 0; this.left = new Set(); this.asked = 0; this.again = 0
    for (const name of ORDER) {
      if (!most(name)) continue; const made = this.made.get(name), e = this.kinds[name] = { name, levels: [], shade: [], mirror: [], whole: false }, own = this.info.kinds[name]?.[near]; e.info = make(name, phone ? 4 : 0, { dry: true }).info; this.left.add(name); if (made.old) { old++; console.warn(`the light of ${name} is older than the room: run tools/office-bake.sh`) }
      for (const q of made.shapes) stock[q.leaf ? 'green' : 'solid'].add(`${name} ${q.level}`, dress(q)); for (const key of ['solid', 'green']) { const l = own?.sets.find(l => l.sides === (key === 'green' ? 2 : 1)); if (l) { room[key][0] += l.count; room[key][1] += l.order } if (l || made.old) later[key].push(`${name} 0`) }
      if (!['shaft', 'pit', 'foot', 'stand'].includes(name) && !name.startsWith('roof')) { const k = bench({ level: 0, seed: 3 }); if (KINDS[name]) panes(k, KINDS[name].size, glassy.has(name)); else railGlass(k, name); stock.glass.add(name, corners(k.S, null, 1, parts)) }
      if (e.info?.screens.length) { const k = bench({ level: 0, seed: 3 }); e.info.screens.forEach((q, i) => k.at({ p: q.p, ry: q.ry, rx: q.wall ? 0 : -0.13 }, () => k.sheet((u, v) => [(u - 0.5) * q.w, (v - 0.5) * q.h, 0], 1, 1, { ...k.P('plain'), kind: i, metal: q.wall ? 1 : 0 }, { uv: (p, u, v) => [u, v], keep: true }))); stock.screens.add(name, corners(k.S, null, 1, parts)) }
    }
    if (old) for (const r of Object.values(room)) { r[0] += 200_000; r[1] += 900_000 } // (rooms that somebody works on: nobody knows yet how large they are)
    this.made = null
    // one mesh for each material: first what is near, so that it hides what is behind it
    const { renderer } = this.stage.picture, names = Object.keys(this.kinds), all = names.reduce((a, n) => a + most(n), 0) + 24, herd = (from, material, n, name, f = null) => { const h = new Herd(renderer, stock[from], material, n, name); if (f) h.set(f); this.group.add(h.group); return h }, shade = m => { m.layers.set(STILL); m.castShadow = true }, under = m => m.layers.set(MIRROR)
    for (const [key, s] of Object.entries(stock)) s.seal(later[key], room[key]); const H = this.herds = { solid: herd('solid', stuff.solid, all, 'solid'), green: herd('green', stuff.green, all, 'green'), glass: herd('glass', stuff.pane, all, 'glass', m => { m.renderOrder = 6 }), screens: herd('screens', stuff.screen, all, 'screens', m => { m.renderOrder = 5 }) }, D = this.shades = [herd('solid', stuff.solid, 420, 'solid shade', shade), herd('green', stuff.green, 420, 'green shade', shade)], B = this.below ? this.under = [herd('solid', stuff.back, 72, 'solid mirrored', under), herd('green', stuff.green, 72, 'green mirrored', under)] : []
    for (let level = 0; level < 4; level++) for (const n of names) { const e = this.kinds[n], key = `${n} ${level}`; // (from very far a vine is no more than specks)
      e.levels[level] = [H.solid.part(key), level === 3 && !KINDS[n] ? null : H.green.part(key)].filter(Boolean); if (level === 1 || level === 2) e.shade[level] = D.map(h => h.part(key)).filter(Boolean); if (level === 1) e.mirror = B.map(h => h.part(key)).filter(Boolean) }
    for (const n of names) { this.kinds[n].glass = H.glass.part(n); this.kinds[n].screens = H.screens.part(n) }
    // ---- every place where a kind stands
    this.places = []; 
    const put = (kind, A, floor, size, hue, seed, lamp, room = null, more = {}) => { const c = Math.cos(A), s = Math.sin(A), y = floor * FH, [ox, oz] = outward(A), r = KINDS[kind] ? 11 : kind.startsWith('walk') || kind === 'gate' ? 5.4 : kind === 'bridge' ? 3 : 0; this.places.push({ id: this.places.length, kind, floor, A, y, r, room, ball: KINDS[kind] ? size === 2 ? 8.9 : 6.2 : kind === 'slide' ? 5 : 3.2, x: ox * r, z: oz * r, data: new Float32Array([c, s, y, A, ...hue, seed, size * SEG / 2, floor, 1, ORDER.indexOf(kind), ...lamp, 0]), mid: 1.7, ...more }) }
    plan.floors.forEach((f, y) => { for (const r of f.rooms) put(r.kind, (r.from + r.size / 2) * SEG, y, r.size, hex(r.hue), r.seed / 65536, lampOf(r), r); for (let i = 0; i < 12; i++) put(i === f.bridge || i === (f.bridge + 6) % 12 ? 'gate' : 'walk' + (i * 7 + y * 5) % 3, (i + 0.5) * SEG, y, 12, [0.6, 0.55, 0.5], (i * 0.37 + y * 0.61) % 1, [1, 1, 1]); put('bridge', (f.bridge + 0.5) * SEG, y, 12, [0.6, 0.55, 0.5], 0.5, [1, 1, 1]); put('shaft', 0, y, 12, [0.6, 0.55, 0.5], 0.5, [1, 1, 1]); put('slide', gateAngle(y) + SLIDE.turn / 2, y, 12, new T.Color().setHSL(plan.floors[y + 1]?.hue ?? 0.12, 0.95, 0.55).toArray(), 0.5, [1, 1, 1]) })
    // the roof, the glass over the open middle, the pool where it ends, the engines and the launch pad
    const F = this.floors, no = [0.6, 0.55, 0.5], lamp = [1.25, 0.96, 0.66], cloths = ['#e8604c', '#2f9f95', '#f0b83c', '#efe6d6'].map(hex)
    for (let i = 0; i < 12; i++) { const A = (i + 0.5) * SEG, a = [-Math.cos(A) * 11, -Math.sin(A) * 11], kind = roofKind(i, F); put(kind, A, F, 1, cloths[(i >> 1) % 4], i * 0.37 % 1, lamp, null, { r: 11, x: a[0], z: a[1], ball: kind === 'roof2' ? 14 : 6.6, mid: kind === 'roof2' ? 6 : 1.7, title: 'Roof garden' }); put('foot', A, 0, 1, [1, 0.8, 0.55], 0.5, lamp, null, { r: 11, x: a[0], z: a[1], ball: 7.5, mid: -4.5, under: true }); put('stand', A, 0, 1, no, 0.5, lamp, null, { r: 11, x: a[0], z: a[1], ball: 26, mid: -24, under: true }) }
    put('pit', 0, 0, 12, [1, 0.8, 0.55], 0.5, [1, 1, 1], null, { ball: 7, mid: -4 }); put('dome', bridgeAngle(F) - SEG / 2, F, 12, no, 0.5, lamp, null, { ball: 7.5, mid: 4 }); put('shaft', 0, F, 12, no, 0.5, [1, 1, 1]); put('bridge', bridgeAngle(F), F, 12, no, 0.5, [1, 1, 1])
    this.byFloor = Array.from({ length: F + 1 }, (_, y) => this.places.filter(p => p.floor === y)); this.stats = {}
  }
  // ---- what stands near in all detail: the page is open already when it comes, first for the rooms around the player, then for all.
  // Until a kind is here one sees it as from the next room.
  async bring(name) {
    this.left.delete(name); this.asked++; const e = this.kinds[name], { solid, green } = this.stock
    try { const { shapes } = await this.shapes.ask(name, phone ? 'phone' : 'near'); await Promise.all(shapes.map(q => new Promise((yes, no) => { if (!(q.leaf ? green : solid).bring(`${name} 0`, dress(q), yes)) no(Error(`no room for ${name}`)) }))); e.whole = true }
    catch (err) { console.warn(err.message); if (!/no room/.test(err.message)) { this.left.add(name); this.again = performance.now() + 6000 } }
    this.asked--; if (!this.left.size && !this.asked) { this.shapes.end(); this.shapes = null }
  }
  // the nearest kind that is still missing (another floor is three times as far)
  bringNext(c) { let best = null, least = Infinity; for (const p of this.places) { if (!this.left.has(p.kind)) continue; const d = Math.hypot(p.x - c.x, (p.y + 1.5 - c.y) * 3, p.z - c.z); if (d < least) { least = d; best = p.kind } } if (best) this.bring(best) }
  // for films and tests: everything now
  async all() { while (this.left.size || this.asked) { for (const n of [...this.left]) this.bring(n); this.copy(1e9); await new Promise(r => setTimeout(r, 5)) } }
  copy(bytes) { const { solid, green } = this.stock; if (solid.coming.length || green.coming.length) green.step(bytes - solid.step(bytes)) }
  // ---- which places are drawn, and how finely. Every frame; cheap, whatever the plan is.
  update(dt, camera) {
    this.time.value += dt; this.homeY.value = this.home * FH; const { kinds } = this, c = camera.position; if (this.shapes) { if (this.asked < 2 && this.left.size && performance.now() > this.again) this.bringNext(this.stage.game?.me.pos ?? c); this.copy(phone ? 6e5 : 16e5) }
    const bent = this.bent.value > 1e-4, re = Math.hypot(c.x, c.z), apart = this.apart.value > 0, floorAt = apart ? this.home : Math.floor((c.y + 0.05) / FH), within = re < EDGE && !bent && (!apart || c.y > floorAt * FH && c.y < floorAt * FH + CEIL), inside = within && !apart, D = this.dv ??= new T.Vector3()
    const M = this.see ??= new T.Matrix4(), F = this.frustum ??= new T.Frustum(), ball = this.ball ??= new T.Sphere(); F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth)
    const { herds, under } = this; for (const h in herds) herds[h].begin(); if (under) for (const h of under) h.begin()
    this.near = []; const looks = this.looks ??= new Uint8Array(this.floors + 1); looks.fill(0); const drawn = this.stats.drawn = [0, 0, 0, 0], best = this.quick ? 1 : 0, far = this.fine /* a photograph: the finest shapes at any distance */ ?? (phone ? 0.6 : 1), h = c.y - floorAt * FH, gap = Math.max(0.05, re - VOID + 0.24), upMost = (CEIL + 0.1 - h) / gap, downMost = (h + 0.62) / gap, hi = this.floors
    for (let y = 0; y <= hi; y++) {
      const d = y - floorAt; if (within && d && !this.all) { const Y = apart ? this.driftNow(y, D.set(0, y * FH, 0)).y : y * FH, dy = (d > 0 ? Y - 0.7 - c.y : c.y - (Y + CEIL)) - (apart ? 1.6 : 0); if (dy > (d > 0 ? upMost : downMost) * (re + EDGE)) continue } looks[y] = 1
      for (const p of this.byFloor[y]) {
        if (inside && p.under) continue; let X = p.x, Y = p.y + p.mid, Z = p.z; if (apart) { this.driftNow(y, D.set(X, Y, Z)); X = D.x; Y = D.y; Z = D.z } if (bent && p.r < VOID && this.aside.value > 0.98) continue; if (bent && p.r >= VOID) { const b = this.bendNow(p.A, p.r, Y, p.A); X = b[0]; Z = b[2] } ball.center.set(X, Y, Z); ball.radius = p.ball; if (!F.intersectsSphere(ball)) continue
        const away = Math.max(0, ball.center.distanceTo(c) - p.ball * 0.8), steep = inside && d ? Math.abs(Y - c.y) / Math.max(1, Math.hypot(X - c.x, Z - c.z)) : 0; let level = away < 9 * far && Math.abs(d) < (phone && p.room ? 1 : 2) ? 0 : away < 26 * far ? 1 : away < 75 * far ? 2 : 3; if (inside && d && steep > 1.2 && level < 2 && p.room) level = 2; const k = kinds[p.kind]; level = Math.max(best, k.whole ? 0 : 1, level); if (p.room && level < 2) this.near.push(p); for (const q of k.levels[level]) q.add(p.data, p.id); if (p.room || level < 3) k.glass?.add(p.data, p.id); if (level < 3) k.screens?.add(p.data, p.id); if (within && (d === 0 || d === 1 && !p.room)) for (const q of k.mirror) q.add(p.data, p.id); drawn[level]++
      }
    }
    for (const h in herds) herds[h].end(); if (under) for (const h of under) h.end()
    if (this.below) { this.mirrors = within && !this.quick && !this.stage.picture.plain; this.below.y.value = this.mirrors ? floorAt * FH : -999 }
    // what throws shade in the sun: a few floors around the player, only when that changes
    // (quick: the eye falls through all floors; then once in four floors, and for those below it)
    const { light, quick } = this, mid = Math.max(0, Math.min(this.floors, floorAt - (quick ? 2 : 0))); if (!bent && (quick ? Math.abs((this.shadeFloor ?? -99) - mid) > 3 : this.shadeFloor !== mid)) { this.shadeFloor = mid; for (const h of this.shades) h.begin(); for (let y = Math.max(0, mid - 5); y <= Math.min(this.floors, mid + 5); y++) for (const p of this.byFloor[y]) if (!p.under) for (const q of kinds[p.kind].shade[y === mid && !phone ? 1 : 2] ?? []) q.add(p.data, p.id); for (const h of this.shades) h.end(); light.middle = [0, mid * FH + 1.6, 0]; light.centreOn(light.still, ...light.middle); light.still.shadow.needsUpdate = true }
  }
  // after everything has its place: the picture in the polished floor
  mirror(camera) { if (this.below && this.mirrors) this.below.update(camera, this.below.y.value) }
  // the same as bend(), for the page
  bendNow(al, r, y, mid) { const c = this.curve.value, f = this.front.value, w = a => a - Math.floor(a / TAU + 0.5) * TAU, a = w(mid - f) + w(al - mid), s = a * R0, th = s * c, d = R0 - r, small = Math.abs(th) < 1e-3, along = s * (small ? 1 : Math.sin(th) / th) - d * Math.sin(th), out = R0 - s * th * (small ? 0.5 : (1 - Math.cos(th)) / th / th) - d * Math.cos(th); return [-Math.cos(f) * out + Math.sin(f) * along, y, -Math.sin(f) * out - Math.cos(f) * along, f + th - al] }
}
export { Many, ROOMS, corners, piece, MOVES, SEG, FH, EDGE, WALK, VOID, If, log2, exp, inverseSqrt, sq }
