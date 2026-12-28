// SPDX-License-Identifier: Apache-2.0
// The capsules in which finished work flies to the fuel pipe: glass with two caps of brass, light inside. Where they are is told
// by the sparks that fly with them (bits.js: solid = how big); here they only get their body.
import * as T from 'three/webgpu'
import { MOVES } from '../engine/light.js'
import { bench } from './kit.js'
import { paints } from './pieces.js'
import { FH } from './plan.js'
import { MIRROR, Many, corners } from './tower.js'
const { cos, sin, PI, min, hypot, atan2, round } = Math, MOST = 24, UP = new T.Vector3(0, 1, 0)
export class Capsules {
  constructor(stage) {
    this.stage = stage; const { tower } = stage, { stuff } = tower, thing = f => { const k = bench({ level: 1, seed: 9 }); f(k, paints(k)); return corners(k.S, null, 1, 0) }
    const caps = thing((k, p) => { for (const s of [-1, 1]) k.at({ rx: s < 0 ? PI : 0 }, () => { k.turned([[0.052, 0.058], [0.058, 0.066], [0.058, 0.084], [0.05, 0.104], [0.032, 0.12], [0.012, 0.126], [0, 0.127]], p.brass, { sides: 20 }); k.tube(Array.from({ length: 21 }, (_, i) => [cos(i / 10 * PI) * 0.0585, 0.071, sin(i / 10 * PI) * 0.0585]), 0.005, p.brass, { sides: 6, keep: true }) }); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; k.rod([cos(a) * 0.053, -0.06, sin(a) * 0.053], [cos(a) * 0.053, 0.06, sin(a) * 0.053], 0.0035, p.brass, 5) } })
    const glass = thing((k, p) => k.sheet((u, v) => { const a = v * PI * 2; return [cos(a) * 0.05, (u - 0.5) * 0.13, sin(a) * 0.05] }, 2, 18, p.brass, { wrapV: true, keep: true, uv: () => [0.5, 0.5] }))
    const add = (shape, m, order = 0) => { const q = new Many(shape, m, MOST, 'capsule'); q.mesh.renderOrder = order; q.mesh.layers.enable(MOVES); q.mesh.layers.enable(MIRROR); tower.group.add(q.mesh); return q }; this.parts = [add(caps, stuff.thing), add(glass, stuff.bell, 7)]; this.records = Array.from({ length: MOST }, () => new Float32Array(16)); this.v = new T.Vector3(); this.q = new T.Quaternion(); this.s = new T.Quaternion(); this.t = 0
  }
  update(dt) {
    this.t += dt; const { stage, parts, records, v, q, s } = this, { tower, bits, game } = stage; for (const p of parts) p.begin(); let n = 0
    for (const b of bits.list) {
      if (!b.solid || !b.path || n >= MOST) continue; v.set(b.vx, b.vy, b.vz); if (v.lengthSq() < 1e-8) v.copy(UP); q.setFromUnitVectors(UP, v.normalize()).multiply(s.setFromAxisAngle(UP, this.t * 7 + n)); const f = min(tower.floors, Math.max(0, Math.floor((b.y + 0.3) / FH))), room = hypot(b.x, b.z) > 6.4 ? game.me.room(f, atan2(-b.z, -b.x)) : null, r = records[n]
      r.set([b.x, b.y, b.z, b.solid * min(1, b.t / 0.15), q.x, q.y, q.z, q.w, 1, 1, 1, 1, room ? room.A : 0, room ? room.data[8] : PI, f * FH, room ? room.data[11] : tower.hall]); for (const p of parts) p.add(r, n); n++
    }
    for (const p of parts) p.end(n ? round(this.t * 240) : 0)
  }
}
