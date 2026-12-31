// SPDX-License-Identifier: Apache-2.0
// Everybody in the house. Real bodies with bones, eyes and moods for those on the floor one looks into; the crowd draws all others.
import { People } from '../office/people.js'
import { phone } from '../engine/load.js'
import { wrap } from './wheels.js'
const { abs, exp } = Math
export class Folk extends People {
  // everybody on a floor has a face, on a computer everybody in the whole house. The simplest shape has only a white plate, for a house on a phone
  constructor(stage) { super(stage); this.crowd.reach = phone ? 1 : 1.8 }
  // the whole house is in the picture: everybody is small, the crowd draws them. Only one's own robot stays the one with bones
  hide(on) { if (this.hidden === on) return; this.hidden = on; this.t = 0; if (on) for (const r of this.pool) if (r.who) this.free(r) }
  // floors that hang higher take their people with them; and whoever has arrived somewhere turns to what they came for
  update(dt, camera) {
    super.update(dt, camera); const { house, eye } = this.stage; for (const r of this.pool) if (r.who) { r.at.y = r.who.at.y + house.raised(r.who.lift ?? r.who.floor); if (eye?.before(r.at)) { r.gone = 1; r.group.visible = false } }
    for (const r of this.pool) { const p = r.who; if (!p || p.you || p.pet || p.trip || p.walks || p.remote || p.lean || p.fly || p.sits || !(p.turn < 99)) continue; p.face ??= r.group.rotation.y; p.face += wrap(p.turn - p.face) * (1 - exp(-dt * 7)); r.group.rotation.y = p.face }
    const m = this.mine; if (m) { m.floor = this.me.floor; m.lift = this.me.rides ? this.me.trip.floor : undefined; m.sits = this.me.mode === 'sit' }
  }
  // The countdown: whoever is here looks up, whoever sleeps sleeps on. Afterwards everybody does what the feed says they do now
  excite(on) {
    const { staff } = this; for (const p of this.all) {
      if (on ? p.old || !p.soul || p.you || p.trip || p.remote || !['working', 'around'].includes(p.state) : !p.old) continue; p.old = on
      if (!on) { if (p.goal && !p.trip && !p.remote) staff.settle(p); continue } p.mood = ['surprised', 'excited', 'joy', 'excited'][p.id % 4]; if (!p.sits) { p.clip = p.id % 2 ? 'cheer' : 'wave'; p.speed = 0.9 + (p.id * 0.37 % 1) * 0.35 } if (p.robot) { p.robot.play(p.clip, { speed: p.speed }); p.robot.feel(p.mood) }
    }
  }
  // the floor one looks into, from the middle of the picture outwards
  nearest() {
    const { eye, game } = this.stage, l = []; if (!eye || this.hidden) return l; const c = eye.at, f = eye.floor, me = game?.me; for (const p of this.all) { if (p.you || p.floor !== f || p.lift !== undefined && abs(p.lift - f) > 0.02) continue; const x = p.at.x - c.x, z = p.at.z - c.z; p.near = x * x + z * z - (p.robot ? 6 : 0) - (p.wanted || p.visit?.fixed ? 90 : 0) - (me?.floor === f && p.at.distanceToSquared(me.pos) < 9 ? 45 : 0); l.push(p) } return l.sort((a, b) => a.near - b.near)
  }
}
