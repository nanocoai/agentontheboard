// SPDX-License-Identifier: Apache-2.0
// So fast that the stars become lines: they come from where the whale swims to, and go by on all sides of the club.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, float, fract, length, mix, normalize, positionGeometry, sin, smoothstep, sqrt, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { add, quads } from './lamps.js'
const MANY = phone ? 190 : 560, LONG = 460
export class Rush {
  constructor(s) { this.s = s; this.time = 0; this.gone = uniform(0); this.power = uniform(0); this.hue = uniform(new T.Vector3(0.6, 0.8, 1)) }
  build() {
    const seed = new Float32Array(MANY * 4); for (let i = 0; i < MANY; i++) seed.set([(i * 0.6180339) % 1, (i * 0.7548776 + 0.3) % 1, (i * 0.5698402 + 0.1) % 1, (i * 0.3247179 + 0.7) % 1], i * 4)
    const m = new T.NodeMaterial(), S = attribute('seed', 'vec4'), Q = varying(positionGeometry.xy), { power } = this; Object.assign(m, add); const dye = varying(mix(vec3(1, 0.97, 0.92), this.hue, smoothstep(0.3, 0.9, S.w))), much = varying(S.w.mul(S.w).mul(0.8).add(0.35)), away = varying(float(0))
    m.vertexNode = Fn(() => {
      const a = S.x.mul(Math.PI * 2), r = sqrt(S.y).mul(120).add(17), z = fract(S.z.sub(this.gone.mul(S.w.mul(0.5).add(0.75)))).sub(0.42).mul(LONG), far = power.mul(S.w.mul(60).add(34)).add(0.4), at = vec3(cos(a).mul(r), sin(a).mul(r).sub(4), z.add(positionGeometry.y.mul(far))), eye = cameraPosition.sub(at), side = normalize(cross(vec3(0, 0, 1), eye)), d = length(eye); away.assign(d); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(at.add(side.mul(positionGeometry.x).mul(d.mul(0.0011).max(0.05).mul(S.w.add(0.7)))), 1)))
    })()
    m.fragmentNode = Fn(() => { const x = Q.x, end = smoothstep(1, 0.1, Q.y.abs()), k = x.mul(x).mul(-3.5).exp().mul(end); return vec4(squash(dye.mul(k).mul(much).mul(smoothstep(3, 16, away)).mul(power.mul(2.4))), 0) })()
    const mesh = this.mesh = new T.Mesh(quads(MANY, { seed }), m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; mesh.name = 'stars that fly by'; this.s.scene.add(mesh); return this
  }
  // much: 0 not there, 1 as fast as it gets
  set(much, dt, hue) { if (hue) this.hue.value.set(...hue); this.time += dt; this.gone.value = (this.gone.value + dt * (0.12 + much * 0.85)) % 4096; this.power.value = much; this.mesh.visible = much > 0.002 }
}
