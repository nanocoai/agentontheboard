// SPDX-License-Identifier: Apache-2.0
// What a phone draws: everything with as many triangles as one can see from where the eye is, and not one more. tools/padel-thin.mjs chose
// them. A camera that says `soft` makes a picture that is small or blurred (the glass floor, the sea, a shadow) and gets the coarsest ones.
//   s.few = phone ? await new Few().load() : null       .sets: the club (stand.js); .guests: which list each guest has (crowd.js)
//   few.robots(kit)                                     every robot that is made from now on
//   few.worn(things)                                    once in a frame: what they wear has its own lists (club/things.js)
import * as T from 'three/webgpu'
import { chain } from '../engine/few.js'
import { json, pack } from '../engine/load.js'
const A = new T.Vector3(), B = new T.Vector3(), POINT = 0.8 // so much of a point on the screen a corner may be from its place
// how many points on the screen a metre makes where this mesh is
const points = (renderer, camera, mesh) => camera.projectionMatrix.elements[5] * renderer.domElement.height / renderer.getPixelRatio() / 2 / Math.max(0.1, A.setFromMatrixPosition(mesh.matrixWorld).distanceTo(B.setFromMatrixPosition(camera.matrixWorld)))
export class Few {
  async load() {
    const [book, file] = await Promise.all([json('padel-few.json'), pack('padel-few.bin')]), lists = l => l.map(o => file.order(o)); Object.assign(this, { far: book.far, guests: book.guests, bodies: {}, faces: {} })
    this.sets = Object.fromEntries(Object.entries(book.sets).map(([k, l]) => [k, lists(l)])); for (const [id, { body, face }] of Object.entries(book.robots)) { this.bodies[id] = lists(body); this.faces[id] = lists(face) } return this
  }
  // all lists of a shape in one index. The same shape in other colours has the same one
  shape(g, index, levels) { const b = new T.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) b.setAttribute(k, a); b.setIndex(index); b.setDrawRange(...levels[0]); b.boundingSphere = g.boundingSphere; b.boundingBox = g.boundingBox; return b }
  robots(kit) {
    kit.few = this; const make = kit.make.bind(kit), all = {}, own = id => { if (all[id]) return all[id]; const { g, f } = kit.models[id], body = chain([g.index.array, ...this.bodies[id]]), face = chain(this.faces[id]); return all[id] = { body: body.levels, index: new T.BufferAttribute(body.idx, 1), plain: null, face: this.shape(f, new T.BufferAttribute(face.idx, 1), face.levels), plate: face.levels } }
    kit.make = (id, o) => {
      const r = make(id, o); if (!this.bodies[id]) return r; const { far } = this, k = own(id), plain = r.model === kit.models[id], g = plain && k.plain || this.shape(r.model.g, k.index, k.body); if (plain) k.plain = g
      // (the robot's model is another one now, the kit's own stays: from that one the things measure a body)
      r.model = { ...r.model, g }; r.mesh.geometry = g; r.face.geometry = k.face; r.level = 0
      r.mesh.onBeforeRender = (renderer, _, camera, g) => { let l = far.length; if (!camera.soft) { const m = POINT / points(renderer, camera, r.group) / r.group.scale.y; l = 0; while (l < far.length && far[l] <= m) l++; r.level = l } g.setDrawRange(...k.body[l]) }
      r.face.onBeforeRender = (_, __, camera, g) => g.setDrawRange(...k.plate[camera.soft || r.level > 2 ? 1 : 0])
      return r
    }
  }
  // (things.js makes this mesh anew when somebody puts something else on, and says which of its lists is right for the eye)
  worn(things) { for (const d of things.dressed.values()) if (d.mesh && !d.mesh.few) { d.mesh.few = true; d.mesh.onBeforeRender = (_, __, camera, g) => g.setDrawRange(...g.levels[camera.soft ? 2 : d.level ?? 0]) } }
}
