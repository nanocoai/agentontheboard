// SPDX-License-Identifier: Apache-2.0
// What people wear in the house: hats, packs, capes, wings, a quiet light around them. All of it is put on as in the Tower
// (office/wear.js); only where somebody stands is another thing here.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { BODY, Wear } from '../office/wear.js'
import { RISE } from './plan.js'
const SPACE = 100
export class Dress extends Wear {
  constructor(stage) { super(stage); this.far = phone ? 30 : 75; this.foot = new T.Vector3() }
  // Floors over an open one hang higher. A robot with bones stands up there, and every thing is lifted by the card: so it is put on where the robot would stand without that
  frame(p) { if (!super.frame(p)) return false; if (p.robot) BODY.elements[13] -= this.stage.house.raised(p.lift ?? p.floor); return true }
  // the light is a ring on the boards, also when somebody sits or hops
  feet(p) { const { me } = this.stage.game; return p.flies ? p.at : this.foot.set(p.at.x, p.lift !== undefined ? p.at.y : p.floor * RISE + (p.you ? me.up : p.sits ? 0 : p.at.y - p.floor * RISE), p.at.z) }
  // before the mirror whoever sits between the eye and the corner is not in the picture (eye.js, clears): neither is their light
  before(p) { return !p.you && this.stage.eye.before(p.at) }
  dress(p, w, dt, camera, d) { super.dress(p, w.aura && (p.fly && p.flies || this.before(p)) ? { ...w, aura: null } : w, dt, camera, d) }
  update(dt, camera) {
    const { items, launch, house, people } = this.stage; if (!items.here) return; const crew = launch?.film && launch.crew; if (!crew) return super.update(dt, camera)
    // Who flies, stands on the roof and floats out there, whatever they do in the house: for this moment they belong to the roof
    const { looks, n } = house, was = looks[n], old = crew.map(({ p, me, r }) => { const q = me ? people.mine : p, now = { at: r.at, size: r.group.scale.x, floor: n, lift: undefined, sits: false, trip: null, spot: null, you: false, fly: launch.H > SPACE, flies: true }, o = { q }; for (const k in now) { o[k] = q[k]; q[k] = now[k] } return o }); looks[n] = 1
    try { super.update(dt, camera) } finally { for (const { q, ...o } of old) Object.assign(q, o); looks[n] = was }
  }
}
