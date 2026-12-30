// The frame of light around the room one points at, in the picture of the whole tower. It bends with the tower.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, length, positionWorld, sin, smoothstep, varying, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { squash } from '../engine/light.js'
import { CEIL, EDGE, SEG, VOID } from './plan.js'
export class Mark {
  constructor(tower) {
    // a ring of corners: which corner of the room (x -1 or 1, y 0 or 1), which way out of it, inner or outer edge
    const R = 0.34, N = 6, P = [], I = []; const corners = [[1, 1, 0], [-1, 1, 1], [-1, 0, 2], [1, 0, 3]]; for (const [x, y, q] of corners) for (let i = 0; i <= N; i++) { const a = (q + i / N) * Math.PI / 2; for (const e of [-1, 1]) P.push([x, y, e, Math.cos(a), Math.sin(a), R]) }
    const n = P.length / 2; for (let i = 0; i < n; i++) { const a = i * 2, b = (i + 1) % n * 2; I.push(a, a + 1, b, b, a + 1, b + 1) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flatMap(p => p.slice(0, 3)), 3)); g.setAttribute('away', new T.Float32BufferAttribute(P.flatMap(p => p.slice(3)), 3)); g.setIndex(I)
    const at = this.at = uniform(new T.Vector4(0, 0.5, -900, 0)), wide = this.wide = uniform(0.1), time = this.time = uniform(0), p = attribute('position', 'vec3'), o = attribute('away', 'vec3'), r = float(VOID + 0.1), R0 = 13, e = o.z.add(p.z.mul(wide)), along = p.x.mul(at.y.mul(R0).sub(o.z.sub(0.12))).add(o.x.mul(e)), y = p.y.mul(CEIL + 0.5 - 2 * R).add(R - 0.42).add(o.y.mul(e)).add(at.z), m = new T.NodeMaterial(), b = tower.bend(at.x.add(along.div(R0)), r, y, at.x)
    m.positionNode = b.P; const side = varying(p.z), { light, city } = tower; Object.assign(m, { transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const a = smoothstep(0.55, 1, side.abs()).oneMinus().mul(at.w), c = city.air(vec4(6, 5.2, 3.6, 1).rgb.mul(sin(time.mul(3.2)).mul(0.18).add(0.9)), positionWorld, length(positionWorld.sub(cameraPosition))); return vec4(squash(c.mul(light.exposure)).mul(a), a) })()
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'mark'; this.on = 0; this.place = null
  }
  set(p) { if (p === this.place) return; this.place = p; if (!p) return; this.on = 0.25; this.at.value.set(p.A, (p.room?.size ?? 1) * SEG / 2, p.y, 0) }
  update(dt, camera) { this.time.value += dt; this.on += ((this.place ? 1 : 0) - this.on) * (1 - Math.exp(-dt * 12)); this.at.value.w = this.on < 0.01 ? 0 : this.on; this.wide.value = Math.min(0.32, Math.max(0.045, camera * 0.0016)); if (!this.place && this.on < 0.01) this.at.value.z = -900 }
}
export { EDGE }
