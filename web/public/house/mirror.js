// SPDX-License-Identifier: Apache-2.0
// The mirror in the corner to dress up. While somebody stands before it, it is a real one: the room is drawn once more, as one would see
// it through the glass from behind the wall, and the edges of that picture are the edges of the glass. So every point of it is seen.
// Nobody is there, or the graphics card is slow: then it shows the soft picture of the room that all shiny things have.
import * as T from 'three/webgpu'
import { Fn, min, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash, unsquash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { times } from './mesh.js'
import { SIDES } from './plan.js'
const { cos, sin, max, exp, round } = Math
// the glass as tools/house/build.js leans it against the wall: its middle over the floor, how wide and high it is, how far it leans back
const GLASS = { x: -9.562, y: 1.132, z: 3.85, w: 0.9, h: 1.94, lean: 0.06 }, SEEN = 6 /* the layer of robots and what they wear */, ROOM = 7
// the rail with the clothes stands between the glass and whoever looks into it. In the picture it is left out: one wants to see oneself
const rail = l => l.every(([x, y, z]) => x > -8.97 && x < -8.3 && y > 0.07 && z > 2.85 && z < 4.15) && l.some(([, y]) => y > 0.1)
const without = (g, inside) => { const { position: P } = g.attributes, i = g.index.array, l = [], at = k => [P.getX(k), P.getY(k), P.getZ(k)]; for (let k = 0; k < i.length; k += 3) if (!inside([at(i[k]), at(i[k + 1]), at(i[k + 2])])) l.push(i[k], i[k + 1], i[k + 2]); const o = new T.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) o.setAttribute(name, a); o.setIndex(l); return o }
export class Mirror {
  constructor(s) {
    Object.assign(this, { s, much: uniform(0), near: uniform(9), room: { sides: [] }, floor: 0, on: false, size: new T.Vector2(), at: new T.Vector3(), seen: new T.Vector3() })
    const a = GLASS.lean, n = this.n = new T.Vector3(cos(a), sin(a), 0), up = this.up = new T.Vector3(-sin(a), cos(a), 0), right = this.right = n.clone().cross(up)
    const eye = this.eye = new T.PerspectiveCamera(); eye.layers.set(SEEN); eye.layers.enable(ROOM); eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false
    this.target = new T.RenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, samples: 4 })
    // the glass itself. The edge is cut: there one sees the room a little shifted. What is far behind one is a little soft
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => {
      const p = uv().sub(0.5), half = vec2(GLASS.w / 2, GLASS.h / 2), way = half.sub(p.abs().mul(half.mul(2))), cut = smoothstep(0.016, 0.0145, min(way.x, way.y)), at = p.mul(vec2(-1, -1)).mul(cut.mul(-0.05).add(1)).add(0.5), t = this.target.texture, far = texture(t, at).level(0).a.sub(1), k = smoothstep(2.6, 8, far.sub(this.near))
      const c = unsquash(texture(t, at).level(k.mul(1.5)).rgb).mul(vec3(0.93, 0.955, 0.94)).mul(cut.mul(0.16).add(1)); return vec4(squash(c).mul(this.much), this.much)
    })()
    const q = this.quad = new T.Mesh(new T.PlaneGeometry(GLASS.w, GLASS.h), m); Object.assign(q, { name: 'mirror', visible: false, renderOrder: -1, matrixAutoUpdate: false }); this.basis = new T.Matrix4().makeBasis(right.clone().negate(), up, n); s.scene.add(q)
  }
  // a part of the room as the mirror draws it
  part(name) { const { house } = this.s, own = name === 'base' ? { solid: without(house.shapes.base.solid, rail) } : {}; return ['floor', 'solid', 'print', 'leaf'].filter(k => house.shapes[name][k]).map(k => { const g = times(own[k] ?? house.shapes[name][k], 1), m = new T.Mesh(g, house.paper.few[k]); g.instanceCount = 1; Object.assign(m, { name: `mirror ${name} ${k}`, frustumCulled: false, visible: false, matrixAutoUpdate: false }); m.layers.set(ROOM); house.group.add(m); return m }) }
  /** Somebody will stand before the mirror of floor f: its shapes and shaders, one after the other, while the eye is still on its way. */
  async prepare(f) {
    const { s, room } = this, { house, picture: { renderer }, scene } = s, side = house.plan.floors[f].side; this.floor = f; this.eye.coordinateSystem = renderer.coordinateSystem; const made = l => house.prepare(l, this.target, this.eye).then(() => { l.ready = true })
    if (!room.base) { room.base = this.part('base'); await made(room.base); await house.prepare([this.quad]); if (!house.polish) { const l = []; scene.traverseVisible(o => { if (o.isMesh && o.layers.isEnabled(SEEN)) l.push(o) }); await house.prepare(l, this.target, this.eye) } this.ready = true }
    if (!room.sides[side]) { room.sides[side] = this.part('side' + side); await made(room.sides[side]) }
  }
  /** on: somebody looks at it. high: how many points of the page a metre is. */
  update(dt, on, high) {
    const { picture } = this.s; this.on = on && this.ready && !picture.plain && picture.share > 0.7; const to = this.on ? 1 : 0; this.much.value = Math.abs(to - this.much.value) < 0.01 ? to : this.much.value + (to - this.much.value) * (1 - exp(-dt * 6)); this.quad.visible = this.much.value > 0; this.high = high
  }
  draw() {
    if (!this.quad.visible) return; const { s, eye, n, up, right, at, seen, target, room, quad, floor: f } = this, { house, scene, picture: { renderer } } = s, y = house.y(f), { w, h } = GLASS, side = house.plan.floors[f].side
    at.set(GLASS.x, y + GLASS.y, GLASS.z); quad.matrix.copy(this.basis).setPosition(at.x + n.x * 0.005, at.y + n.y * 0.005, at.z); quad.matrixWorldNeedsUpdate = true
    seen.setFromMatrixPosition(s.camera.matrixWorld); const d = seen.sub(at).dot(n); if (d < 0.5) return; seen.setFromMatrixPosition(s.camera.matrixWorld).addScaledVector(n, -2 * d) // (where the eye would be behind the wall)
    const all = renderer.getDrawingBufferSize(this.size), tall = max(64, Math.min(phone ? 640 : 1400, round(this.high * h * all.y / innerHeight / 32) * 32)), wide = round(tall * w / h); if (Math.abs(target.height / tall - 1) > 0.15) target.setSize(wide, tall)
    eye.matrixWorld.makeBasis(right, up, at.clone().copy(n).negate()).setPosition(seen); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.copy(seen); const c = at.sub(seen), x = c.dot(right), z = c.dot(up); eye.near = d; eye.far = d + 60; this.near.value = d; eye.projectionMatrix.makePerspective(x - w / 2, x + w / 2, z + h / 2, z - h / 2, eye.near, eye.far, renderer.coordinateSystem); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    // (the floor has its own second picture of the room: that one is not in here)
    const p = house.polish?.room, off = p ? [...p.base, ...p.sides.flat()].filter(m => m.visible) : [], own = [room.base, room.sides[side]].filter(l => l?.ready).flat(); for (const m of off) m.visible = false; for (const m of own) { const a = m.geometry.attributes.spot; if (a.getX(0) !== y || a.getY(0) !== f) { a.setXYZW(0, y, f, 0, 0); a.needsUpdate = true } m.visible = true }
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(was); for (const m of own) m.visible = false; for (const m of off) m.visible = true
  }
}
