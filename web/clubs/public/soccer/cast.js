// SPDX-License-Identifier: Apache-2.0
// Those who play: eight in a game, ten in the club's match. In each seat stands one robot in the kit of its team; when a person sits there
// it wears that person's colours, name and things, else it is one of the club's own. The rules say where everybody is and what he does.
import * as T from 'three/webgpu'
import { mirrored } from '../engine/built.js'
import { Body } from './body.js'
const { floor, random } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), pick = l => l[floor(random() * l.length)], K0 = V()
export const SEATS = 10
export class Cast {
  constructor(stage) { this.stage = stage; this.men = []; this.time = 0; this.ball = V(); this.on = true; this.n = 8 }
  build(scene) {
    const { kit, dress } = this.stage; this.all = Array.from({ length: SEATS }, (_, i) => { const m = new Body(kit, 'player-bot', { dress: dress.kit(i < 4 ? 0 : 1, i % 4 === 3, null), i }); m.wing(); scene.add(m.frame); m.show(i < 8); return m })
    this.field(8); mirrored(this.men[0].frame); return this
  }
  // how many play, and which of them for which team: four against four, or the two teams of the club's match, the first one of each its keeper
  field(n, home = 0) { this.n = n = Math.min(n, this.all.length); this.men = this.all.slice(0, n); this.all.forEach((m, i) => { m.T = i < (home || n / 2) ? 0 : 1; m.keeper = home ? i === 0 || i === home : i % 4 === 3; m.i = i; m.show(this.on && i < n) }) }
  show(on) { this.on = on; this.all.forEach((m, i) => m.show(on && i < this.n)) }
  sticks(m) { return m.sticks() }
  mood(i, name, long = 1.2) { this.men[i]?.feel(name, long) }
  // a goal: who is glad, who is not, and how
  goal(T0, by) { for (const m of this.men) { m.party = m.T === T0 ? 'joy' : 'sad'; m.dance = m.party === 'joy' ? (m.i === by ? pick(['kneeslide', 'airplane', 'dance']) : pick(['cheer', 'highfive', 'dance', 'cheer'])) : pick(['complain', 'idle', 'complain']); m.moodFor = 0 } }
  calm() { for (const m of this.men) { m.party = ''; m.dance = null } }
  // everybody. live: the game; balls: where they are drawn
  update(dt, live, balls) { this.time += dt; const { game } = live, k = live.left * 60 - 1; this.balls = balls; let last = 0; for (let i = 1; i < game.balls.length; i++) if (!game.balls[last].on && game.balls[i].on) last = i; this.last = last; this.ball.copy(balls[last]); this.game = game; if (this.on) for (let i = 0; i < this.n; i++) { const c = live.at(i); K0.set(c.x, c.y, c.z); this.men[i].follow(game.players[i], K0, this, k, dt) } }
}
