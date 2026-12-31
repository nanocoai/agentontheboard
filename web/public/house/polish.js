// SPDX-License-Identifier: Apache-2.0
// The varnish on the boards of the floor one looks into. The room is drawn once more, small, as its boards see it from below, and each point
// of that picture is spread out as far as the thing it shows is away from the boards: feet and legs stand in the wood, lamps are soft pools,
// and what is high over the floor is not in it at all (there the wood shows the soft picture of the room that all shiny things have).
// Only on computers, only on the one floor that is open, and not while the card has too much to do (engine/steady.js, Extra).
import * as T from 'three/webgpu'
import { Fn, length, max, min, mix, screenUV, smoothstep, step, texture, vec2, vec4 } from 'three/tsl'
import { squash, unsquash } from '../engine/light.js'
import { prepared } from '../engine/quad.js'
import { Extra } from '../engine/steady.js'
import { uniform } from '../engine/uniform.js'
import { times } from './mesh.js'
import { partsOf } from './plan.js'
const SEEN = 6 // the layer of what a polished floor shows (robots and what they own are on it: office/many.js)
const TAPS = 24, REACH = 0.021, SPREAD = 0.042 // how many looks around, how far at most (parts of the height), and how rough the varnish is: metres to the side for each metre away
const LOW = [1.6, 3.8] // things up to this height (metres) are in it, and from that height on they are not
const BRIGHT = 3.4
const { round, cos, sin, sqrt, sign, exp } = Math
export class Polish {
  constructor(house) {
    this.house = house; this.stage = house.stage; this.floor = uniform(-9); this.much = uniform(0); this.is = -9; this.extra = new Extra()
    const { eye } = Object.assign(this, { eye: new T.PerspectiveCamera(), size: new T.Vector2(), plane: new T.Plane(), corner: new T.Vector4(), beam: new T.Vector4(), up: new T.Vector3(), clear: new T.Color(), axes: [0, 1, 2].map(() => new T.Vector3()) }); eye.layers.set(SEEN); eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false
    this.sharp = new T.RenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, samples: 4 }); this.soft = new T.RenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false })
    const v = () => uniform(new T.Vector3()), X = this.X = v(), Y = this.Y = v(), Z = this.Z = v(), H = this.H = uniform(1), wide = this.wide = uniform(new T.Vector2(1, 1)), fine = this.fine = uniform(1), m = new T.NodeMaterial(); m.depthTest = m.depthWrite = false
    m.fragmentNode = Fn(() => {
      // how far the floor is on this ray, and from there how far whatever it meets (the sky: it is the same all around)
      const t = this.sharp.texture, at = screenUV, way = Z.add(X.mul(at.x.mul(2).sub(1))).add(Y.mul(at.y.mul(-2).add(1))), floorAt = H.mul(length(way)).div(way.y.max(1e-3)), most = wide.y.mul(REACH), reach = a => { const d = a.sub(1); return d.sub(floorAt).div(d.max(0.05)).clamp(0, 1).mul(fine).min(most) }
      const low = a => { const d = a.sub(1); return smoothstep(LOW[1], LOW[0], H.mul(d.sub(floorAt)).div(floorAt)).mul(step(0.5, d)) }, own = s => vec4(unsquash(s.rgb), 1).mul(low(s.a))
      const c = texture(t, at).level(0), mine = reach(c.a).toVar(), n = smoothstep(0.6, 4, mine).mul(-0.9).add(1).toVar(), sum = own(c).mul(n).toVar()
      for (let i = 0; i < TAPS; i++) { const k = sqrt((i + 0.6) / TAPS), r = most.mul(k), a = i * 2.399963, s = texture(t, at.add(vec2(cos(a), sin(a)).mul(r).div(wide))).level(r.div(4).max(1).log2().add(0.7)), his = reach(s.a), on = smoothstep(r.sub(1.6), r.add(1.6), mix(his, min(his, mine.mul(1.5).add(0.6)), smoothstep(0, 0.4, s.a.sub(c.a)))); sum.addAssign(own(s).mul(on)); n.addAssign(on) }
      const all = sum.div(n); return vec4(squash(all.rgb), all.a)
    })(); this.quad = new T.QuadMesh(m)
  }
  /** Once, after the shapes are there: what of the room the boards see. */
  build() {
    this.room = {}; this.more([...new Set(this.house.plan.floors.flatMap(partsOf))]); return this
  }
  /** The same for parts that came later (house.js: grow). */
  async more(parts) {
    const { house } = this, set = part => ['solid', 'print', 'leaf'].filter(k => house.shapes[part][k]).map(k => { const g = times(house.shapes[part][k], 1), m = new T.Mesh(g, house.paper.few[k]); g.instanceCount = 1; m.name = `polish ${part} ${k}`; m.frustumCulled = m.visible = false; m.matrixAutoUpdate = false; m.layers.set(SEEN); house.group.add(m); return m })
    const made = parts.filter(p => !this.room[p]).flatMap(p => this.room[p] = set(p)); if (this.warmed) await house.prepare(made, this.sharp, this.eye)
  }
  // ---- parts of the shader. on: how much a corner of floor f shows of it
  on(f) { return step(f.sub(this.floor).abs(), 0.5).mul(this.much) }
  // what the boards show at a point where the soft picture of the room is `ball`; where they are uneven it is a little beside it. Bright things are a little brighter than they would be: that is what one likes in a floor
  seen(N, N0, ball, on) { const bend = N.sub(N0).xz.mul(0.01), s = texture(this.soft.texture, vec2(screenUV.x.oneMinus().sub(bend.x), screenUV.y.add(bend.y))).level(0), more = unsquash(s.rgb).div(this.stage.light.exposure).sub(ball.mul(s.a)); return ball.add(max(more, more.mul(BRIGHT)).mul(on)) }
  // ---- in every picture. f: the open floor, or -1. It comes and goes softly
  see(camera, f) {
    const { stage, house, much } = this, { picture } = stage, now = stage.time, dt = Math.min(0.1, Math.max(0, now - (this.last ?? now))); this.last = now; if (!this.warmed || !house.ready('base')) return
    if (picture.plain || !this.extra.next(dt, picture) || f >= house.n) f = -1
    if (f !== this.is) { much.value = Math.max(0, much.value - dt * 5); if (!much.value) { this.is = f; this.floor.value = f < 0 ? -9 : f; for (const [part, l] of Object.entries(this.room)) for (const m of l) { m.visible = f >= 0 && house.made(f).includes(part); m.geometry.attributes.spot.setXYZW(0, ...house.spot(part, Math.max(0, f))); m.geometry.attributes.spot.needsUpdate = true } } }
    else if (f >= 0) much.value += (1 - much.value) * (1 - exp(-dt * 3))
    if (this.is >= 0) this.draw(camera, house.y(this.is))
  }
  draw(camera, y) {
    const { stage: { picture: { renderer }, scene }, eye, sharp, soft, plane, corner, beam, axes: [X, Y, Z] } = this, s = renderer.getDrawingBufferSize(this.size), w = Math.max(8, round(s.x / 16) * 8), h = Math.max(8, round(s.y / 16) * 8); if (sharp.width !== w || sharp.height !== h) { sharp.setSize(w, h); soft.setSize(w, h); this.wide.value.set(w, h) }
    camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(X, Y, Z); for (const v of [X, Y, Z]) v.y *= -1; X.negate(); const c = camera.position; eye.matrixWorld.makeBasis(X, Y, Z).setPosition(c.x, 2 * y - c.y, c.z); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.setFromMatrixPosition(eye.matrixWorld); eye.near = camera.near; eye.far = camera.far; const P = eye.projectionMatrix.copy(camera.projectionMatrix), e = P.elements; e[8] = -e[8] // (left and right are changed in this picture: so is the side on which a panel covers it)
    this.X.value.copy(X).divideScalar(e[0]); this.Y.value.copy(Y).divideScalar(e[5]); this.Z.value.copy(Z).negate().addScaledVector(X, e[8] / e[0]).addScaledVector(Y, e[9] / e[5]); this.H.value = c.y - y; this.fine.value = h / 2 * e[5] * SPREAD
    // the near side of what this eye sees is the floor itself (depth goes from 0 to 1, in WebGL from -1)
    plane.set(this.up.set(0, 1, 0), -y - 0.004).applyMatrix4(eye.matrixWorldInverse); corner.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const inv = eye.projectionMatrixInverse.copy(P).invert(), k = 1 / corner.dot(beam.set(sign(corner.x), sign(corner.y), 1, 1).applyMatrix4(inv)), C = corner
    if (renderer.backend.isWebGPUBackend) { e[2] = C.x * k; e[6] = C.y * k; e[10] = C.z * k; e[14] = C.w * k } else { e[2] = 2 * C.x * k - e[3]; e[6] = 2 * C.y * k - e[7]; e[10] = 2 * C.z * k - e[11]; e[14] = 2 * C.w * k - e[15] } inv.copy(P).invert()
    // where nothing is, it is far away: farther than all boards, but not so far that the edge of a chair in front of it would be lost
    const was = renderer.getRenderTarget(), back = scene.background, clear = renderer.getClearColor(this.clear), alpha = renderer.getClearAlpha(); scene.background = null; renderer.setClearColor(0x000000, 14 + 1.4 * Math.hypot(c.x - 2, c.y - y, c.z)); renderer.setRenderTarget(sharp); renderer.render(scene, eye); scene.background = back; renderer.setClearColor(clear, alpha); renderer.setRenderTarget(soft); this.quad.render(renderer); renderer.setRenderTarget(was)
  }
  /** Before the first picture with it: all shaders. */
  async warm() { await prepared(this.stage.picture.renderer, this.quad, this.soft); await this.house.prepare(Object.values(this.room).flat(), this.sharp, this.eye); this.warmed = true }
}
