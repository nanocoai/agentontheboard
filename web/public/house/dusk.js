// SPDX-License-Identifier: Apache-2.0
// What shiny things see while the day goes over into the evening: a mixture of the two pictures of the room. It has a picture of its
// own, so nothing on the way has to be bound anew, and no thing has to look into two pictures.
import * as T from 'three/webgpu'
import { cubeTexture, positionWorldDirection, vec4 } from 'three/tsl'
import { own } from '../engine/uniform.js'
export class Between {
  constructor(renderer) { this.renderer = renderer; this.turn = 0 }
  /** Begins with the first of the two pictures. */
  from(a, b) { this.make(a); this.ready.forEach((_, i) => this.draw(i, a, b, 1, 0)) }
  /** So much of the one and so much of the other. In each picture of the screen one of its sizes (it has one for each roughness) is done anew: nobody sees that the others wait for a moment. */
  mix(a, b, p, q) { this.draw(this.turn++ % this.ready.length, a, b, p, q) }
  get picture() { return this.eye.renderTarget.texture }
  make(like) {
    if (this.eye) return; const wide = like.image[0]?.width ?? like.image.width, target = new T.CubeRenderTarget(wide, { type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: false, depthBuffer: false }), t = target.texture; Object.assign(t, { colorSpace: T.LinearSRGBColorSpace, isPMREMTexture: true, name: 'between' }); this.ready = like.mipmaps.map((_, i) => { t.mipmaps.push({ width: wide >> i, height: wide >> i }); return i })
    const pics = this.pics = [cubeTexture(like), cubeTexture(like)], share = this.share = [own(1), own(0)], size = this.size = own(0), m = new T.NodeMaterial(), one = i => pics[i].sample(positionWorldDirection).level(size).rgb.mul(share[i]); Object.assign(m, { side: T.BackSide, blending: T.NoBlending, depthTest: false, depthWrite: false, fragmentNode: vec4(one(0).add(one(1)), 1) })
    const box = new T.Mesh(new T.BoxGeometry(5, 5, 5), m); this.scene = new T.Scene(); this.scene.add(box); this.eye = new T.CubeCamera(1, 10, target)
  }
  draw(size, a, b, p, q) { this.pics[0].value = a; this.pics[1].value = b; this.share[0].value = p; this.share[1].value = q; this.size.value = size; this.eye.activeMipmapLevel = size; this.eye.update(this.renderer, this.scene) }
}
