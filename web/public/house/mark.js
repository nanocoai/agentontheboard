// SPDX-License-Identifier: Apache-2.0
// The ring on the boards where one tapped: there one's robot goes.
import * as T from 'three/webgpu'
import { Fn, length, positionGeometry, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { landOf } from './plan.js'
const { min, max, sin } = Math
export class Mark {
  constructor(s) {
    this.s = s; this.much = uniform(0); this.wide = uniform(0.6); const g = new T.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = length(varying(positionGeometry.xz)), ring = smoothstep(0.03, 0.055, r.sub(this.wide).abs()).oneMinus(), dot = smoothstep(0.075, 0.1, r).oneMinus(), a = ring.max(dot).mul(this.much); return vec4(squash(vec3(1.25, 1.12, 0.9)).mul(a), a) })()
    const o = this.mesh = new T.Mesh(g, m); Object.assign(o, { name: 'mark', visible: false, renderOrder: 5, frustumCulled: false }); s.scene.add(o); this.t = 0; this.on = false
  }
  set(x, z, floor) { const { house } = this.s; this.mesh.position.set(x, house.y(floor) + Math.max(0, landOf(house.byFloor[floor][0].kind).ground?.(x, z) ?? 0) + 0.012, z); this.t = 0; this.on = true }
  done() { this.on = false }
  update(dt) { this.t += dt; const k = min(1, this.t / 0.28); this.wide.value = 0.62 - 0.26 * k * (2 - k) + (this.on ? 0.018 * sin(this.t * 4) : 0); this.much.value = max(0, min(1, this.much.value + (this.on ? dt * 7 : -dt * 4))); this.mesh.visible = this.much.value > 0.01 }
}
