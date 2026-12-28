// SPDX-License-Identifier: Apache-2.0
// The way to a far place, in the last seconds of the climb: every star becomes a line and runs past the windows, faster and
// faster, then one flash, and then it is silent and one is there. The way home is the same thing backwards.
import * as T from 'three/webgpu'
import { Fn, abs, atan, cameraPosition, clamp, dFdy, dFdx, exp, float, floor, fract, length, max, mix, normalize, positionWorld, smoothstep, step, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { LOOK, ease, glowing, h2 } from './heavens.js'
export class Rush {
  // k: 0 nothing, 1 as fast as it gets; far: how far one has come; way: 1 outwards, -1 home
  constructor(journey) {
    this.k = uniform(0); this.far = uniform(0); this.sound = 0; const { k, far } = this, m = glowing(new T.NodeMaterial()); m.side = T.BackSide; m.depthTest = true
    m.fragmentNode = Fn(() => {
      const D = normalize(positionWorld.sub(cameraPosition)).toVar(), a = atan(D.z, D.x).div(Math.PI * 2), flat = length(D.xz).max(0.02), up = D.y.div(flat), px = max(length(dFdx(D)), length(dFdy(D))).max(1e-5), sum = vec3(0).toVar()
      // three shells of stars, near ones run faster; a line is never thinner than two points of the picture
      for (const [n, rho, tall, seed, light] of phone ? [[70, 1, 5, 3, 1], [170, 2.3, 7, 11, 0.7]] : [[64, 1, 5, 3, 1.25], [150, 2.3, 7, 11, 0.9], [380, 5.2, 11, 29, 0.55]]) {
        const u = a.mul(n), i = floor(u), h = h2(vec2(i, seed)), d = abs(fract(u).sub(h.mul(0.6).add(0.2))).div(n).mul(Math.PI * 2).mul(flat), wide = max(px.mul(1.1), float(0.0016 / Math.sqrt(rho))), y = up.mul(rho).add(far.mul(h.mul(0.5).add(0.75))).div(tall).add(h.mul(37)), j = floor(y), g = fract(y), q = h2(vec2(i.add(seed), j)), long = mix(float(0.012), float(0.85), k.mul(k)).mul(q.mul(0.6).add(0.4)), body = smoothstep(0, long.mul(0.12), g).mul(smoothstep(long, long.mul(0.1), g)), on = step(0.42, q)
        const hue = mix(vec3(0.42, 0.62, 1.35), mix(vec3(1.15, 1.1, 1.2), vec3(0.95, 0.6, 1.3), step(0.86, q)), smoothstep(long.mul(0.9), 0, g)); sum.addAssign(hue.mul(exp(d.div(wide).pow(2).negate())).mul(body).mul(on).mul(light).mul(q.mul(0.8).add(0.35)))
      }
      // the glow ahead, where all lines come from
      const ahead = exp(D.y.oneMinus().mul(-3.2)).mul(k.pow(3)); return vec4(sum.mul(k.mul(1.6)).mul(clamp(flat.mul(3), 0, 1)).add(vec3(0.34, 0.5, 1.0).mul(ahead).mul(0.7)).min(0.93), 0)
    })()
    const mesh = this.mesh = new T.Mesh(new T.SphereGeometry(9000, 48, 28), m); mesh.name = 'rush'; mesh.layers.enable(LOOK); mesh.layers.enable(6); mesh.renderOrder = 4; mesh.frustumCulled = false; mesh.visible = false; mesh.onBeforeRender = (_, __, camera) => { mesh.position.setFromMatrixPosition(camera.matrixWorld); mesh.updateMatrixWorld() }
    this.flash = journey.flash; this.fall = 0
  }
  // stage and time of the film -> how fast, how white, how far home has fallen away. much: a near place needs less of it
  update(dt, stage, t, much) {
    const { k, flash, far } = this; let q = 0, w = 0, fall = 0
    if (stage === 'rise') { q = ease(t, 4.7, 6.6); w = Math.max(0, (t - 6.55) / 0.45) ** 2; fall = ease(t, 4.2, 6.5) } else if (stage === 'there') w = Math.exp(-t * 4.2); else if (stage === 'back') { q = t < 1.7 ? ease(t, 0.55, 1.6) : 1 - ease(t, 1.7, 2.3); w = t < 1.7 ? Math.max(0, (t - 1.3) / 0.4) ** 2 : Math.exp((1.7 - t) * 6); fall = 1 - ease(t, 1.6, 2.7) }
    k.value = q * much; flash.value = w * much; this.fall = fall; far.value += dt * (stage === 'back' ? -1 : 1) * (2 + 46 * q * q); this.mesh.visible = q > 0.002; return this
  }
}
