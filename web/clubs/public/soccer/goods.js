// SPDX-License-Identifier: Apache-2.0
// What is in the window of the tram: three shirts on hangers, two pairs of boots, the cup, a ball, gloves, and a scarf round a bust of
// wood. All of them are things that one can have (club/things.js): from every kind the ones that the shop of this club sells.
import * as T from 'three/webgpu'
import { look } from '../club/things-shirt.js'
import { MOVES } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { RAIL, SHELF } from './waggon.js'
const { max, round, sqrt } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), n = k => max(4, round(k * (phone ? 0.55 : 1))), A = V(), M = new T.Matrix4(), Q = new T.Quaternion()
const shown = (things, g, name) => { const o = new T.Group(), m = o.mesh = new T.Mesh(g, things.paint); m.name = name; m.castShadow = true; m.layers.enable(MOVES); o.add(m); things.made.add(new WeakRef(o)); return o } // (made: far away it is drawn with fewer corners)
// a thing as numbers, put to its place
function piece(things, id, m) {
  const g = things.alone(id), p = g.attributes, count = p.position.count, pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), turn = new T.Matrix3().getNormalMatrix(m), all = g.index.array
  for (let i = 0; i < count; i++) { A.fromBufferAttribute(p.position, i).applyMatrix4(m).toArray(pos, i * 3); A.set(p.normal.getX(i), p.normal.getY(i), p.normal.getZ(i)).applyMatrix3(turn).normalize().toArray(nrm, i * 3) } return { pos, nrm, tint: p.tint.array, surf: p.surf.array, flutter: null, order: g.levels.map(([a, k]) => all.subarray(a, a + k)) }
}
// a shape of our own in the paint of the things
function own(g, rgb, { metal = 0, rough = 0.35 } = {}) { const k = g.attributes.position.count, tint = new Uint8Array(k * 4), surf = new Uint8Array(k * 4), order = g.index.array; for (let i = 0; i < k; i++) { tint.set([...rgb.map(c => sqrt(c) * 255), 250], i * 4); surf.set([0, rough * 255, metal * 255, 120], i * 4) } return { pos: g.attributes.position.array, nrm: g.attributes.normal.array, tint, surf, flutter: null, order: [order, order, order] } }
const wire = (r, k, ...l) => new T.TubeGeometry(new T.CatmullRomCurve3(l.map(p => V(...p))), n(k), r, 7)
// A shirt by itself: the one that is sewn for a player, without the player. The middle of its collar is where the group is, so it can
// hang and swing. big: how large; more: other pieces that belong to it
export function shirt({ dress: { things }, cast }, id, big = 1, more = []) {
  const robot = cast.all[0].b, e = things.book[id]?.shirt, sewn = e && things.piece(robot, id); if (!sewn) return new T.Group(); let top = -1e9; for (const { pos } of sewn.parts) for (let i = 1; i < pos.length; i += 3) top = max(top, pos[i]); top += 0.055
  // (the paint knows a shirt by its places on the body: so the shape stays as it is, and the mesh is moved and made larger)
  const g = things.geometry([...sewn.parts.map(q => ({ ...q, joints: undefined })), ...more.map(q => ({ ...q, pos: q.pos.map((v, i) => i % 3 === 1 ? v / big + top : v / big) }))]), o = shown(things, g, id), { mesh } = o; mesh.position.y = -top * big; mesh.scale.setScalar(big); mesh.shirt = look({ ...e, crest: 1 }, 0, things.body(robot))
  g.computeBoundingBox(); o.size = g.boundingBox.getSize(V()).multiplyScalar(big); o.middle = g.boundingBox.getCenter(V()).multiplyScalar(big).add(mesh.position); return o
}
export function goods(stage) {
  const { club, dress: { things } } = stage; if (!things) return { all: [], hung: [] }
  // so many of a kind: what we like best, as far as the shop has it. (A club without a shop has them all in the window)
  const sold = club?.shop.things ?? [], best = (slot, like, k) => { const l = sold.filter(t => t.slot === slot).map(t => String(t.item ?? t.id).split(':').at(-1)).filter(id => things.book[id]); return [...new Set([...like.filter(id => l.includes(id) || !l.length), ...l, ...like])].slice(0, k) }
  const hanger = [own(wire(0.013, 20, [-0.2, -0.155, 0], [-0.1, -0.1, 0], [0, -0.075, 0], [0.1, -0.1, 0], [0.2, -0.155, 0]), [0.62, 0.4, 0.2]), own(wire(0.006, 16, [0, -0.075, 0], [0, -0.01, 0], [0.026, 0.012, 0], [0.012, 0.036, 0], [-0.018, 0.03, 0]), [0.8, 0.8, 0.82], { metal: 1 })]
  const hung = best('shirt', ['shirt-hoops', 'shirt-stripes', 'shirt-sash'], 3).map((id, i) => { const o = shirt(stage, id, 1.32, hanger); o.position.set([-0.92, -0.12, 0.68][i], RAIL, -0.02); o.rotation.y = [0.22, 0, -0.18][i]; return o })
  // what stands on the step, in one piece
  const y = SHELF + 0.09, put = (id, x, z, k, turn = 0, up = y) => things.book[id]?.at ? [piece(things, id, M.compose(V(x, up, z), Q.setFromAxisAngle(A.set(0, 1, 0), turn), V(k, k, k)))] : [], [b1, b2] = best('feet', ['boots-blaze', 'boots-gold', 'boots-classic'], 2), [scarf] = best('neck', ['scarf-stripes', 'scarf-blocks'], 1)
  const bust = own(new T.LatheGeometry([[0.001, 0], [0.085, 0], [0.088, 0.015], [0.03, 0.03], [0.026, 0.12], [0.1, 0.14], [0.118, 0.2], [0.1, 0.27], [0.062, 0.31], [0.056, 0.38], [0.04, 0.4], [0.001, 0.402]].map(q => new T.Vector2(...q)), n(28)).translate(1.1, y, 0), [0.66, 0.42, 0.22]), neck = things.book[scarf]?.at ? things.alone(scarf).boundingBox.getCenter(V()) : V()
  const o = shown(things, things.geometry([...put(b1, -1.06, -0.06, 1.55, 0.5), ...put(b2, -0.46, -0.06, 1.55, -0.4), ...put('club-cup', 0.13, 0, 0.95), ...put('match-ball', 0.52, -0.03, 0.8), ...put('keeper-gloves', 0.79, 0.02, 1.05, -0.2), bust, ...put(scarf, 1.1 - neck.x * 0.78, 0, 0.78, 0, y + 0.3 - neck.y * 0.78)]), 'in the window'); o.mesh.castShadow = false; return { all: [...hung, o], hung }
}
