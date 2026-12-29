// SPDX-License-Identifier: Apache-2.0
// Whoever scores in a game shows their own celebration, the one from the shop that they wear: one sees them from the front for about a
// second, and then the goal once more. The best one of a round does it at the end, and again, until the next round begins. Whoever wears
// none, and the robots of the club, do what everybody does (cast.js). Nobody waits longer for it: the film of the goal is shorter.
import * as T from 'three/webgpu'
import { R, W, WIDE } from '../play/soccer.js'
// after a goal: so long one is still where one was, and then so long one sees whoever scored
export const SEEN = 0.55, SHOWN = 1.05
// so long before that the move begins: its best moment belongs into the picture
const LEAD = { 'move-knee-slide': 0.42, 'move-airplane': 0.3, 'move-backflip': 0.25 }, { PI, abs, atan2, cos, hypot, max, min, sign, sin, sqrt } = Math, A = new T.Vector3()
export const lead = id => SEEN - (LEAD[id] ?? 0.1)
// where the eye stands for it: so far round (an aeroplane flies in a circle: from there one sees the face all the way), and so much further away
const EYE = { 'move-knee-slide': [0, 1.14], 'move-airplane': [1.35, 1.14] }
export const eyeFor = id => { const [turn, far] = EYE[id] ?? [0, 1]; return { turn, far } }
export class Glad {
  constructor(stage) { Object.assign(this, { stage, man: null, move: null, id: null, wait: 0, again: null, hold: 0 }) }
  // what somebody who plays has for this; null: nothing. (A second person at the same screen wears nothing of mine)
  wears({ people }, seat) { const o = people.find(p => p.seat === seat); return o?.id && people.find(p => p.id === o.id) === o && this.stage.club?.person(o.id)?.worn?.celebration || null }
  // man: who does it. id: what. wait: so long until it begins. again: and once more so long after it
  start(man, id, { wait = 0, again = null } = {}) { this.stop(); Object.assign(this, { man, id, wait, again, hold: 4 }) }
  // my hands let go while my own robot celebrates, or it would run out of it
  holds(seat) { return this.hold > 0 && this.man?.i === seat }
  // once a frame, after the bodies stand where they belong (in a break too, dt 0: the move has the puppet, and it stays where it is)
  update(dt) {
    const { man, stage } = this; if (!man || !dt && !this.move) return; const { p } = man, fast = hypot(p.vx, p.vy, p.vz) > 1.5; this.hold -= dt
    if (!this.move) { if ((this.wait -= dt) > 0 || !p.g || p.act !== 'run' || fast) return; this.move = stage.dress.celebrate(man, this.id, room(man, stage.cast.men)); if (!this.move) return this.stop(); man.free = true } else if (fast) this.move.end() // whoever runs, runs
    if (this.move.update(dt)) return man.carried(); this.move = null; man.free = false; this.hold = 0; if (this.again === null) this.stop(); else this.wait = this.again
  }
  stop() { const { man, move } = this; if (move) { move.end(); move.finish() } if (man) man.free = false; this.man = this.move = null; this.hold = 0 }
}
// how many metres are free in front of somebody: nobody slides over the boards, through a goal or into anybody
export function room(m, men, most = 1.9) {
  const way = m.f.x * cos(m.a) + m.f.y * sin(m.a), over = m.f.z; let free = most; if (abs(over) > 0.05) free = min(free, (W - 0.9 - m.c.z * sign(over)) / abs(over))
  for (const g of [0, PI]) { const d = atan2(sin(g - m.a), cos(g - m.a)) * R / (abs(way) > 1e-3 ? way : 1e-3); if (d > 0 && d < most + 0.7 && abs(m.c.z + over * d) < WIDE + 0.5) free = min(free, d - 0.7) }
  for (const o of men) { if (o === m) continue; A.copy(o.c).sub(m.c); const t = A.dot(m.f); if (t > 0 && t < most + 1.1 && sqrt(max(0, A.lengthSq() - t * t)) < 0.95) free = min(free, t - 1.1) } return max(0, free)
}
