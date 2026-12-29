// SPDX-License-Identifier: Apache-2.0
// Small lights that stay as long as somebody holds them: the lamp over a dreamer, a minute on its way through the ring. Each is a soft
// round glow with a bright middle; all of them are one draw.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraProjectionMatrix, cameraViewMatrix, dot, exp, max, positionGeometry, smoothstep, varying, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { added } from './side.js'
export class Lights {
  constructor(light) { this.light = light; this.most = phone ? 220 : 700; this.n = 0 }
  build() {
    const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const put = k => { const a = new T.InstancedBufferAttribute(new Float32Array(this.most * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }; this.A = put('spot'); this.B = put('dye'); g.instanceCount = 1
    const S = attribute('spot', 'vec4'), D = varying(attribute('dye', 'vec4')), at = varying(positionGeometry.xy), m = added(new T.NodeMaterial()), c = cameraViewMatrix.mul(vec4(S.xyz, 1)), size = max(S.w, c.z.negate().mul(0.0024)); m.vertexNode = cameraProjectionMatrix.mul(c.add(vec4(positionGeometry.xy.mul(size), size.mul(0.4), 0)))
    m.fragmentNode = Fn(() => { const r = dot(at, at), soft = exp(r.mul(-4.2)).sub(0.015).max(0).mul(smoothstep(1, 0.6, r)), core = exp(r.mul(-46)).mul(1.7); return vec4(squash(D.xyz.mul(soft).add(D.xyz.mul(0.5).add(0.5).mul(core)).mul(D.w).mul(this.light.exposure)), 0) })()
    const mesh = this.mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.name = 'small lights'; return mesh
  }
  begin() { this.n = 0 }
  // p: where, size in metres, hue as light, much: 0 to 1
  one(p, size, hue, much = 1) { if (this.n >= this.most || much <= 0) return; const i = this.n++ * 4, a = this.A.array, b = this.B.array; a[i] = p.x; a[i + 1] = p.y; a[i + 2] = p.z; a[i + 3] = size; b[i] = hue[0]; b[i + 1] = hue[1]; b[i + 2] = hue[2]; b[i + 3] = much }
  end() { const { mesh, n } = this; mesh.visible = n > 0; mesh.geometry.instanceCount = max2(1, n); if (!n) return; for (const a of [this.A, this.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true } }
}
const max2 = Math.max
