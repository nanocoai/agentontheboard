// SPDX-License-Identifier: Apache-2.0
// What a kick, a landing, a save, a goal looks and sounds like: grass that flies, dust, sparks, the net, the light that runs round the
// ring. A game (game.js) and the club's match (match.js) both show it, so it is the same soccer in both.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { HIP, R, ang } from '../play/soccer.js'
import { DIRT, along } from './mood.js'
const { PI, abs, cos, hypot, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), A = V(), B = V()
export const CREAM = [1.2, 1.05, 0.8]
export class Deeds {
  constructor(stage) { this.stage = stage }
  // a place, as the others here want it: which way is up there, how high it is over the grass, how near to the ear and on which side
  at(x, y, z) { const { trace } = this.stage, at = V(x, y, z); return { at, up: V(-x, -y, 0).normalize(), high: R - hypot(x, y), near: trace.near(at), pan: trace.pan(at) } }
  // the great barrel in the axis throws a ball down
  cannon() { const { wild, sound, sparks } = this.stage; wild.aim.back = 1; A.set(sin(wild.aim.a), -cos(wild.aim.a), 0).multiplyScalar(0.5); sound.boom(0.5, 0.6); for (let i = 0; i < 16; i++) { B.set(random() - 0.5, random() - 0.5, (random() - 0.5) * 2).normalize().multiplyScalar(2 + random() * 5); sparks.one(A, B, 0.02 + random() * 0.02, CREAM, 0.4 + random() * 0.5, 0, 2, 0.1) } sparks.flash(A, 1.4, CREAM, 0.2) }
  // b: which ball, v: how it flies now, dye: the light of the team, k: how hard (0 to 1), hard: more than a pass
  kick({ at, up, near, pan, high }, { b, v, dye, k, hard, kind, comet = false, loud = 1 }) {
    const { balls, sound, bits, sparks, crowd } = this.stage; balls.kick(b, comet ? [1.6, 0.5, 0.1] : dye, k); if (hard) sound.kick(0.3 + 0.7 * k, near * loud, pan, kind); else sound.pass(near, pan)
    if (high < 0.9) bits.grass(at, up, A.copy(balls.list[b].v).normalize().clone(), hard ? 14 + k * 16 | 0 : 5, 1.6 + k * 2.4); if (hard) { sparks.flash(at, 0.28 + 0.5 * k, dye, 0.1 + 0.07 * k); sparks.burst(at, B.copy(v).normalize(), 6 + k * 14 | 0, 5 + 9 * k, dye); if (k > 0.5) crowd.surge(0.16) } balls.hit(b, A.copy(v), 6 + 12 * k)
  }
  touch({ up, near, pan }, b, v) { this.stage.sound.touch(v, near, pan); this.stage.balls.hit(b, up, v * 0.6) }
  jump({ at, up, near, high }, loud = 1) { const { sound, sparks } = this.stage; sound.jump(near * loud); if (high < 1.4) { A.copy(at).addScaledVector(up, -HIP); sparks.dust(A, up, 4, 0.13, DIRT, 1.2) } }
  // answers how hard it was, 0 to 1
  land({ at, up, near }, man, v) { const { sound, sparks, bits } = this.stage, k = clamp(v / 18); sound.land(v, near); A.copy(at).addScaledVector(up, -HIP * man.big); man.dip.v -= 1.2 + 2.6 * k; if (k > 0.25) { sparks.dust(A, up, 4 + 14 * k | 0, 0.14 + 0.16 * k, DIRT, 1.6 + 3 * k); bits.grass(A, up, up, 6 + 22 * k | 0, 1.5 + 3 * k) } return k }
  // a burst, a dive, a slide: along the grass, and a slide leaves a furrow in it
  low({ at, up, near, high }, man, slides) { const { sound, sparks, bits, trace, pitch } = this.stage; if (slides) { sound.slide(near); if (high < 1.6) trace.furrow = { man, i: pitch.hurt(along(ang(at)), at.z, along(ang(at)), at.z, 0.2), left: 0.5 } } else sound.dash(near); if (high < 1.4) { A.copy(at).addScaledVector(up, -HIP); sparks.dust(A, up, 6, 0.15, DIRT, 2.2); bits.grass(A, up, man.f, 8, 2.4) } }
  tumble({ at, up, near }, i, speed) { const { sound, cast, sparks, bits } = this.stage; sound.tumble(near, 1 + (i % 3) * 0.15); cast.hard = speed; A.copy(at).addScaledVector(up, -0.6); sparks.dust(A, up, 8, 0.16, DIRT, 2.4); bits.grass(A, up, up, 14, 2.6); sound.gasp(0.35 * near) }
  save({ at, up, near }, b, v) { const { sound, balls, sparks, crowd } = this.stage; sound.save(near); balls.hit(b, up, v); sparks.burst(at, up, 10, 5, CREAM); sound.gasp(1); crowd.surge(0.5) }
  post({ at, up, near, pan }, b, v) { const { sound, balls, sparks } = this.stage; sound.bounce(v, 'post', near, pan); sparks.burst(at, up, 14, 7, CREAM); sparks.flash(at, 0.5, CREAM, 0.12); sound.pity(0.8); balls.hit(b, A.copy(balls.list[b].v), v) }
  // onto the grass
  bounce({ at, up, near, pan }, b, v) { const { sound, balls, sparks, bits } = this.stage; sound.bounce(v, 'grass', near, pan); if (v > 7) { bits.grass(at, up, up, v * 0.7 | 0, 1.8); sparks.dust(at, up, 3, 0.1, DIRT, 1.4) } balls.hit(b, up, v) }
  // In! T: whose goal, by: who (-1: nobody). The net, the stands, the boards, the light round the whole ring, paper and steam beside the goal
  goal({ at }, T, by, cheer = 1) {
    const { stage } = this, { teams, sound, goals, wave, side, axis, station, crowd, trace, bits, sparks } = stage, team = teams.all[T], dye = team.dye, G = at.y < 0 ? 0 : 1; sound.net(); sound.cheer(cheer); if (cheer < 1) sound.pity(0.7); goals.flash.value[G ? 'y' : 'x'] = 1; wave.run(ang(at), dye.map(v => v * 1.2), 4.5); side.loud('GOAL', team.ink); axis.say('GOAL!', team.ink, 3); station.flash.value.set(...dye).multiplyScalar(1.7); crowd.goal(T); trace.heat = 1; trace.vents = { left: 1.5, G }; void by
    for (const w of [-4.4, 4.4]) { const y = G ? 1 : -1; A.set(0, y * (R - 0.4), w); B.set(0, -y, -w * 0.05).normalize(); bits.paper(A, B, phone ? 40 : 130, 10, team.paper); sparks.burst(A, B, 24, 13, dye, 0.02); sparks.flash(A, 1.6, dye, 0.25) }
  }
  // the light of the winners, round everything
  won(T, words, from = T ? PI : 0) { const { teams, wave, station, side, sound } = this.stage, dye = teams.all[T].dye; sound.cheer(1); wave.run(from, dye.map(v => v * 1.2), 6); station.flash.value.set(...dye).multiplyScalar(2.6); side.loud(words.toUpperCase(), teams.all[T].ink) }
  // fireworks: one light that opens
  rocket(at, hue) { const { sparks, sound } = this.stage, far = hypot(at.x, at.y); if (far > R - 2.5) { at.x *= (R - 2.5) / far; at.y *= (R - 2.5) / far } sparks.flash(at, 1.9, hue, 0.3); for (let i = 0; i < (phone ? 14 : 34); i++) { A.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(4.5 + random() * 3); sparks.one(at, A, 0.03, hue, 0.8 + random() * 0.7, 0, 1.8, 0.12) } sound.boom(0.25, 0.7) }
  // paper that rains round somebody
  rain(man, dt, right, ahead) { const { bits, teams } = this.stage; if (dt) for (let i = 0; i < (phone ? 1 : 3); i++) { A.copy(man.c).addScaledVector(man.u, 2.6 + random() * 2).addScaledVector(right, (random() - 0.5) * 9).addScaledVector(ahead, (random() - 0.6) * 5); B.copy(man.u).multiplyScalar(-0.7); bits.paper(A, B, 1, 1, teams.all[man.T].paper, 6, 0.05) } }
}
// the Suns win, Orbit wins
export const wins = name => /s$/i.test(name) ? `${name} win` : `${name} wins`
void abs
