// SPDX-License-Identifier: Apache-2.0
// The second picture for the water and the glass floor: what is under them, seen by the same eye. What stands over them, upside
// down, comes from the mirror of engine/built.js; on phones, where that one is not drawn, from here.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { MIRROR } from '../engine/built.js'
export { MIRROR }
export class Twice {
  constructor(renderer, scene, sea, mirror) {
    Object.assign(this, { renderer, scene, sea, below: new T.Scene(), eye: new T.PerspectiveCamera(), share: phone ? 0.3 : 0.5, size: new T.Vector2() }); this.eye.layers.set(MIRROR); this.eye.soft = phone; this.eye.matrixAutoUpdate = false; this.eye.matrixWorldAutoUpdate = false
    const make = () => new T.RenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, samples: 4 })
    this.under = make(); sea.under.value = this.under.texture; sea.hasUnder.value = 1; if (mirror) sea.mirrored.value = mirror.target.texture; else { this.over = make(); sea.mirrored.value = this.over.texture } sea.hasMirror.value = 1
  }
  update(camera) {
    const r = this.renderer, { eye } = this, s = r.getDrawingBufferSize(this.size), w = Math.max(8, Math.round(s.x * this.share / 8) * 8), h = Math.max(8, Math.round(s.y * this.share / 8) * 8); if (this.under.width !== w || this.under.height !== h) { this.over?.setSize(w, h); this.under.setSize(w, h) }
    this.sea.focal.value = camera.projectionMatrix.elements[5]; r.setClearColor(0x000000, 0)
    if (this.over) { const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(); camera.matrixWorld.extractBasis(x, y, z); for (const v of [x, y, z]) v.y *= -1; x.negate(); eye.matrixWorld.makeBasis(x, y, z).setPosition(camera.position.x, -camera.position.y, camera.position.z); eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.setFromMatrixPosition(eye.matrixWorld); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.near = camera.near; eye.far = camera.far; r.setRenderTarget(this.over); r.render(this.scene, eye) }
    camera.soft = phone; r.setRenderTarget(this.under); r.render(this.below, camera); r.setRenderTarget(null); camera.soft = false
  }
}
