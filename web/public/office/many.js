// SPDX-License-Identifier: Apache-2.0
// One shape drawn as often as a list of places is long: 16 numbers for each time (at0 to at3). And the shapes of the workbench
// (kit.js), made ready for the graphics card.
import * as T from 'three/webgpu'
import { PLACE } from './herd.js'
import { press } from './press.js'
export const MIRROR = 6 // the layer of what a polished floor shows
// what press.js made of a shape, as attributes
export function dress({ sides, parts, leaf, numbers, turned, bytes, order }) {
  const f = new T.InterleavedBuffer(numbers, 5), u = new T.InterleavedBuffer(bytes, 8 + sides * parts * 4), a = { position: new T.InterleavedBufferAttribute(f, 3, 0), uv: new T.InterleavedBufferAttribute(f, 2, 3), normal: new T.BufferAttribute(turned, 4, true), tint: new T.InterleavedBufferAttribute(u, 4, 0, true), [leaf ? 'more' : 'surf']: new T.InterleavedBufferAttribute(u, 4, 4, true) }
  for (let s = 0; s < sides; s++) for (let k = 0; k < parts; k++) a[`bake${s}${k}`] = new T.InterleavedBufferAttribute(u, 4, 8 + (s * parts + k) * 4, true)
  return { a, index: new T.BufferAttribute(order, 1) }
}
export const corners = (S, light, sides, parts) => dress(press(S, sides, parts, light))
export class Many {
  constructor(shape, material, most, name) {
    const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(shape.a)) g.setAttribute(k, v); g.setIndex(shape.index)
    this.data = new Float32Array(most * PLACE); this.buffer = new T.InstancedInterleavedBuffer(this.data, PLACE, 1); this.buffer.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)); g.instanceCount = 0
    const m = this.mesh = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; this.sign = -1; this.n = 0; this.most = most
  }
  begin() { this.n = 0; this.now = 17 }
  add(place, id) { if (this.n >= this.most) return; this.data.set(place, this.n * PLACE); this.n++; this.now = Math.imul(this.now, 31) + id | 0 }
  end(stamp = 0) { const s = this.now + stamp * 977 + this.n | 0; this.mesh.visible = this.n > 0; if (s === this.sign) return; this.sign = s; this.mesh.geometry.instanceCount = this.n; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, Math.max(1, this.n) * PLACE); this.buffer.needsUpdate = true }
}
