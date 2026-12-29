// SPDX-License-Identifier: Apache-2.0
// What play/live.js is for a game that somebody plays, this is for one that is only looked at: the club's match (watch.js), and those who
// play on our court while I stand at its edge (others.js). Whoever holds it says how far it is. Between two ticks everything is smooth.
import { rules } from '../play/padel.js'
import { NOBODY } from './told.js'
const { floor, max, min } = Math, HZ = 60
export class Strip {
  constructor() { Object.assign(this, { game: null, left: 0, events: [], people: [], seats: [], hands: [], moods: [], seat: -1, alone: false, result: null, state: 'watch', why: '', until: 0 }); this.old = Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0 })); this.now = this.old.map(p => ({ ...p })); this.place = { x: 0, y: 0, z: 0 } }
  // another rally, from this tick on
  set(game, tick) { this.game = game; game.run(max(1, floor(tick) - 1)); this.keep(); this.keep(); this.to(tick); this.events = [] }
  keep() { [this.old, this.now] = [this.now, this.old]; rules.bodies(this.game).forEach((p, i) => { const q = this.now[i]; q.x = p.x; q.y = p.y; q.z = p.z }) }
  to(tick) { const { game } = this, n = floor(tick); this.events = []; while (game.tick < n) { game.step(NOBODY); this.events.push(...game.events.splice(0)); this.keep() } this.left = (tick - n) / HZ }
  at(i) { const a = this.old[i], b = this.now[i], k = min(1, this.left * HZ), o = this.place; o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k; return o }
  update() {} sit() {} say() {} close() {}
}
