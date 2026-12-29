// SPDX-License-Identifier: Apache-2.0
// The morning before the match. As long as few of the seats are taken it is early in the ring: a low warm sun over home, mist and dew on
// the grass, sprinklers, small gardeners that mow along the boards, butterflies. The more the club moves, the further the day goes on;
// when a third of the seats is taken the morning is over. After a Cup Night the next one comes with the first day without night dress.
import * as T from 'three/webgpu'
import { uniform } from '../engine/uniform.js'
import { ahead } from './ahead.js'
import { dew, glare, mist, rays } from './dawn.js'
import { Flutter } from './flutter.js'
import { Mowers } from './mowers.js'
import { Water } from './water.js'
const { exp, max, min, random } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x))
export class Garden {
  constructor(stage) { Object.assign(this, { stage, k: uniform(0), time: uniform(0), group: new T.Group(), made: false, bird: 1.2 }); this.group.name = 'morning'; stage.scene.add(this.group) }
  // how much of the morning there is now, 0 to 1
  get much() { return this.k.value }
  get want() { const { club, cup, act } = this.stage, { tank } = club ?? {}; if (!tank?.on || act || cup.on || cup.counts) return 0; const x = clamp(1.15 - tank.share * 3.45); return x * x * (3 - 2 * x) * (1 - cup.dress) }
  // everything of it is made when it is morning for the first time: most clubs are past it when the page opens
  build() { if (this.made || this.want < 0.01) return; this.made = true; const { stage: s, k, time, group } = this; group.add(...this.light = [dew(s, k, time), mist(s, k, time), rays(s, k, time), glare(s, k)], ...(this.water = new Water(s, k, time)).meshes, (this.mowers = new Mowers(s)).build(), (this.flutter = new Flutter(s, this.mowers, k)).build()); if (s.ready) { this.waits = true; ahead(s, group, this.light).then(() => { this.waits = false }); group.visible = false } }
  update(dt) {
    const { stage: s, k } = this, { want } = this; if (!this.made) this.build(); if (!this.made || this.waits) return; this.time.value += dt; k.value = s.ready ? k.value + (want - k.value) * (1 - exp(-dt * (s.act || s.cup.on ? 5 : 0.8))) : want; const was = this.group.visible, on = this.group.visible = k.value > 0.004 || this.mowers.here && !(s.act || s.cup.on || s.cup.counts); // (the gardeners drive off first)
    if (!on) { if (was) this.hear(0, true); return } this.water.update(dt); this.mowers.update(dt); this.flutter.update(dt); this.hear(dt)
  }
  // what one hears of it: the sprinklers near by, and now and then a bird. In a game, or in front of the shop, nobody listens to them
  hear(dt, over = false) { const { stage: { sound, camera, place }, much } = this, on = over || place?.where === 'court' ? 0 : much; sound.spray(on && this.water.near(camera.position) * on); if (over) sound.mow(0, 0); else if (on > 0.3 && (this.bird -= dt) < 0) { this.bird = 1.6 + random() * 5; sound.bird(random() * 1.6 - 0.8) } }
}
