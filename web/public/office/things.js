// What can be moved in the rooms: chairs, cups, books, planes of paper. Each kind of thing is one mesh, drawn as often as it is
// near enough to matter; further away the rooms have their chairs built in. A thing has a place in the standing tower (at), a
// turn (spin), and it belongs to a room.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { PIECES, piece } from './build.js'
import { Herd, Stock } from './herd.js'
import { hex } from './kit.js'
import { EDGE, FH, MID, SEG } from './plan.js'
import { MIRROR, corners } from './tower.js'
const Y = new T.Vector3(0, 1, 0), V = new T.Vector3()
// from the frame of a room (its middle at the angle A, on floor y) to the standing tower
export const inTower = (A, floor, x, y, z, out = new T.Vector3()) => { const c = Math.cos(A), s = Math.sin(A), w = z - MID; return out.set(w * c + x * s, y + floor * FH, -x * c + w * s) }
// a turn in the room (0 looks to the open middle, +z) as a turn of the world: there 0 looks to +z
export const turnInTower = (A, turn) => turn + Math.PI / 2 - A
export class Things {
  constructor(tower) {
    this.tower = tower; this.lists = {}; this.rooms = new Map(); this.size = {}; const { stuff } = tower, { renderer } = tower.stage.picture, most = phone ? 500 : 1400, stock = new Stock(), levels = phone ? [1, 2] : [0, 1, 2], names = Object.keys(PIECES); for (const n of names) for (const l of levels) { const { S } = piece(n, l), P = S.pos; stock.add(`${n} ${l}`, corners(S, null, 1, 0)); if (l === levels[0]) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]) } this.size[n] = { y: (lo[1] + hi[1]) / 2, h: [0, 1, 2].map(k => (hi[k] - lo[k]) / 2), r: Math.max(0.04, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 0.44) } } } stock.seal()
    // planes of paper throw no shade, all others do
    const seen = shade => m => { m.castShadow = shade; m.layers.enable(MOVES); m.layers.enable(MIRROR) }, a = new Herd(renderer, stock, stuff.thing, most, 'things').set(seen(true)), b = new Herd(renderer, stock, stuff.thing, most, 'planes of paper').set(seen(false)); this.herds = [a, b]; tower.group.add(a.group, b.group); for (const l of levels) for (const n of names) (this.lists[n] ??= []).push((n === 'plane' ? b : a).part(`${n} ${l}`))
  }
  // the things of one room, made when somebody comes near for the first time
  of(place) {
    let l = this.rooms.get(place.id); if (l) return l; const { info } = this.tower.kinds[place.kind], { room, A, floor, data } = place, own = hex(room.hue); this.rooms.set(place.id, l = []); let i = 0
    for (const q of info.props) { const at = inTower(A, floor, q.x, q.y, q.z), spin = new T.Quaternion().setFromAxisAngle(Y, turnInTower(A, q.turn)); l.push({ what: q.what, at, spin, home: at.clone(), rest: spin.clone(), hue: q.hue ? hex(q.hue) : own, hang: !!q.hang, seed: (i++ * 0.618 + room.seed) % 1, record: new Float32Array(16), place, half: data[8], zone: data[11] }) }
    return l
  }
  // more: letters, balls and other things that belong to no room
  update(dt, near, camera, more = []) {
    for (const h of this.herds) h.begin(); const c = camera.position, t = this.time = (this.time ?? 0) + dt, j = this.tower.stage.launch?.rattle ?? 0; let k = 1, moved = 0
    for (const p of near) for (const q of this.of(p)) {
      if (q.loose) continue
      const d = this.tower.apart.value ? this.tower.driftNow(p.floor, V.copy(q.at)).distanceTo(c) : q.at.distanceTo(c), lists = this.lists[q.what], level = Math.min(lists.length - 1, d < 6 && !this.tower.quick ? 0 : d < 15 ? 1 : 2); if (d > 32 && q.what === 'cup') continue; const r = q.record, y = q.hang ? Math.sin(t * 0.7 + q.seed * 40) * 0.03 : 0; if (q.hang) moved++
      r.set([q.at.x, q.at.y + y, q.at.z, q.size ?? 1, q.spin.x, q.spin.y, q.spin.z, q.spin.w, ...q.hue, 1, p.A, q.half, p.y, q.zone]); if (j > 0.01 && !q.fly) { const s = q.seed * 60, light = this.size[q.what].r < 0.25 ? 1 : 0.25, up = Math.max(0, Math.sin(t * 33 + s)) * light; r[1] += up * j * (0.012 + 0.04 * q.seed); r[0] += Math.sin(t * 41 + s) * 0.004 * j; r[2] += Math.sin(t * 37 + s * 2) * 0.004 * j; r[4] += Math.sin(t * 29 + s) * 0.035 * j * light; r[6] += Math.sin(t * 35 + s * 3) * 0.035 * j * light; moved++ } lists[level].add(r, k++ + p.id * 64)
    }
    for (const q of more) { const l = this.lists[q.what]; l[Math.min(l.length - 1, q.level)].add(q.record, k++); moved++ }
    // something hangs in the wind or was pushed: then the places are new though the list is the same
    for (const h of this.herds) h.end(moved > 0 || this.changed)
  }
}
export { EDGE, SEG }
