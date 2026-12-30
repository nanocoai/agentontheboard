// SPDX-License-Identifier: Apache-2.0
// The pets in the house. They live as in the Tower (office/pets.js): a basket beside the desk, a round now and then, and they come
// along wherever their owner goes. Only what they know about the place is another thing: tables, the round step, the lift.
import { phone } from '../engine/load.js'
import { Pets } from '../office/pets.js'
import { hallOf } from './halls.js'
import { LIFT, MIRROR_AT, RISE, X0, X1, Z0, Z1, hardOf } from './plan.js'
import { DECK } from './ways.js'
const { hypot, max, min } = Math, lists = {}, hard = kind => lists[kind] ??= hardOf(kind)
export class Flock extends Pets {
  constructor(items) { super(items); this.far = phone ? 34 : 42; this.here = false }
  update(dt, camera) { if (this.here) super.update(dt, camera) }
  // a pet stays on its floor: around the tables, on foot
  get ways() { const { ways } = this.stage.people.staff; return this.walks ??= { go: (a, b) => ways.walk(a.floor, [a.x, a.z], [b.x, b.z], 1) } }
  // (while the crane has the garden in the air, whoever is up there holds their pet tight: one does not see it)
  live(p, b, dt, camera) { const { launch, house } = this.stage; if (!launch?.film || p.floor !== house.n) return super.live(p, b, dt, camera); if (!b.fresh) { b.fresh = true; this.leave(b) } }
  whose(p) { const how = super.whose(p); return (p.you ? this.stage.game.me.trip?.leg === 'ride' : p.trip?.how === 'lift') ? 'lift' : how }
  free(x, z, f, place, wide = 0.17) { if (x < X0 + wide || x > X1 - 0.15 - wide || z < Z0 + wide || z > Z1 - 0.3 - wide) return false; const p = this.room(x, z, f); return hard(this.stage.desk?.map(p) ?? p.kind).every(([x0, z0, x1, z1]) => hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1)) >= wide) }
  room(x, z, f) { const { house } = this.stage; return house.byFloor[max(0, min(house.n, Math.round(f)))][0] }
  ground(x, z, f) { const { kind } = this.room(x, z, f), hall = hallOf(kind); return f * RISE + (kind === 'roof' ? DECK : hall ? hall.ground?.(x, z) ?? 0 : hypot(x - MIRROR_AT.x, z - MIRROR_AT.z) < MIRROR_AT.r ? 0.08 : 0) }
  // in the cabin at its owner's side
  beside(b, P, O) { P.set(LIFT.x + (O.x > LIFT.x ? -0.36 : 0.36), O.y, LIFT.z + (O.z > LIFT.z ? -0.2 : 0.2)); b.cab = true }
  along(p, b, how, dt) { b.cab = false; super.along(p, b, how, dt) }
  // (in the lift it is between two floors, like its owner)
  where(b) { const w = this.items.within(b.at, b.cab ? { lift: b.at.y / RISE } : { floor: b.place?.floor ?? b.floor }), r = b.room; r[0] = w[0]; r[1] = w[1]; r[2] = w[2]; r[3] = w[3] }
}
