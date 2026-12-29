// SPDX-License-Identifier: Apache-2.0
// Shapes that are made here, not in a file, with fewer triangles for a phone (engine/few.js says how lists of triangles are chosen).
//   listed(g, lists)                                      lists of triangles, the finest first, as the one index of a shape
//   const { g, turn, ready } = ball([28, 18], [3, 20], [2, 10])
//                                a ball that lies in many places. A computer draws all of it; a phone only the half that looks at the eye:
//                                turn(v, at) turns the corner v of it to the eye, for the ball at that place; ready(mesh) chooses the list
//   twin(mesh, name)                                      the same shape once more, for another scene: with what chooses its list, or it would draw
//                                the one that the last picture left
import * as T from 'three/webgpu'
import { cameraPosition, normalize, vec3 } from 'three/tsl'
import { chain, dome, soft } from '../engine/few.js'
import { phone } from '../engine/load.js'
export function listed(g, lists) { const { idx, levels } = chain(lists); g.setIndex(new T.BufferAttribute(new Uint16Array(idx), 1)); g.levels = levels; return g }
export const twin = (m, name) => Object.assign(new T.Mesh(m.geometry, m.material), { name, renderOrder: m.renderOrder, frustumCulled: m.frustumCulled, onBeforeRender: m.onBeforeRender })
export function ball([sides, rings], ...nets) {
  const g = new T.InstancedBufferGeometry(); if (!phone) { const s = new T.SphereGeometry(1, sides, rings); g.setAttribute('position', s.attributes.position); return { g: listed(g, [s.index.array]), turn: v => v, ready: m => m } }
  const { pos, lists } = dome(...nets); g.setAttribute('position', new T.BufferAttribute(pos, 3)); listed(g, lists)
  return { g, turn: (v, at) => { const z = normalize(cameraPosition.sub(at)), x = normalize(vec3(z.z.add(1e-5), 0, z.x.negate())); return x.mul(v.x).add(z.cross(x).mul(v.y)).add(z.mul(v.z)) }, ready: m => { m.onBeforeRender = soft; return m } }
}
