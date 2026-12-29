// SPDX-License-Identifier: Apache-2.0
// One frame of the club, whoever looks at it: a match, or an evening without one. The stage calls turn() (Object.assign(stage, frame)).
import { clamp, smooth } from '../play/padel.js'
const { abs, exp, hypot, max } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
// what hands say while somebody types, or a panel holds the keys: nothing. What is held down when it ends does not count again.
const quiet = input => ({ ...input, move: [0, 0], look: [0, 0], act: false, calm: false, press: false, pause: false, next: false, up: false, run: false, knock: false, codes: new Set(), hits: new Set(), pointers: [], wheel: 0, pad: null, second: null })
export const frame = {
  // real: seconds for the one who looks. dt: seconds in the club, fewer when a hit stops time
  turn(real, input) {
    const { story, song, court, cast, place, home, others } = this, on = this.on || !!this.watching; if (place.panels?.busy) input = quiet(input); this.real = real; this.input = input; this.time0 += real; this.tank = this.club.tank.share; if (this.by !== input.by) { this.by = input.by; document.body.classList.toggle('thumbs', input.by === 'touch') }
    place.update(real, input); const dt = this.dt = this.on ? this.rally(real, input) : this.watching ? this.watching.turn(real, input) : this.rest(real, input); home.update(dt, real, input)
    if (on || others.on) cast.play(dt, this.match, this.orbs[this.match.ball.id].mesh.position); cast.crowds(dt, on ? this.orbs[this.match.ball.id].mesh.position : home.focus)
    this.bolts.update(real * 0.7); this.glare(real); court.update(dt); court.tide.value = near(court.tide.value, this.heat * 0.62 + story.tide, 2, real); this.sparks.update(dt); this.paper.update(dt)
    this.fish.wild = this.heat; this.fish.update(dt); this.jellies.update(dt); this.lanterns.up = near(this.lanterns.up ?? 0, this.aloft ? 1 : on && !story.film && (this.watching || story.phase === 'match') ? smooth(0.22, 0.75, this.heat) : 0, 0.7, real); this.lanterns.mesh.visible = this.lanterns.up > 0.01; if (this.lanterns.mesh.visible) this.lanterns.update(dt); this.mantas.update(dt); this.floats.update(dt); this.score.update(dt); this.fire.update(dt); this.bell.update(dt); this.keep.update(dt, on || story.phase === 'journey' && story.scene?.name !== 'back'); this.coins.update(); this.heart.update(dt); this.wisps.update(real)
    { const w = court.near, was = w.value; if (was !== this.wall) { w.value = abs(this.wall - was) < 0.01 ? this.wall : near(was, this.wall, 7, real); this.walled() } } this.sky.hour.value = near(this.sky.hour.value, this.hour, 0.25, real); if (this.aloft) { this.clouds.update(dt, 13); this.towers.update(dt, -13, this.view.camera.position) } if (abs(this.dimmed - this.wantDim * this.hushed()) > 0.002) this.dim(near(this.dimmed, this.wantDim * this.hushed(), this.hushed() < 1 ? 26 : 5, real))
    this.lamps(real); this.shadows(); this.eye(real, input); this.within.update(real, this.view.camera.position); song.heat = this.heat; const b = this.match.ball, fly = on ? hypot(b.vx, b.vy, b.vz) : 0; song.update(real, { time: this.time0, sea: story.sound.sea, wind: story.sound.wind, fly: clamp((fly - 4) / 16) * (this.match.state === 'play' ? 1 : 0), crowd: on ? 1 : 0.45 })
  },
  // ---- a ball is in play. Answers how many seconds went by in the club
  rally(real, input) {
    const m = this.match, { story } = this; this.wish(input, m.you, real); const told = m.update(real); if (m.gap) this.missed(); if (m.changed) { m.changed = false; this.play.turned(); story.moved() }
    if (this.lag.left > 0) { this.lag.left -= real; this.slow = near(this.slow, this.lag.k, 30, real) } else this.slow = near(this.slow, 1, 7, real); this.great = max(0, this.great - real)
    const dt = m.advance * (this.slow > 0.99 ? 1 : this.slow); this.flight(real, dt, input, told); return this.on ? dt : real
  },
  // what the whole place does while a ball flies. told: what happened in the game since the last picture
  flight(real, dt, input, told) {
    const { match: m, story, wild } = this; story.update(real, dt, input); for (const e of told) this.heard(e); wild.update(real, dt); if (!this.on && !this.watching) return
    this.heat = near(this.heat, this.wantHeat, this.wantHeat > this.heat ? 3 : 0.7, real); for (const o of this.orbs) this.orb(o, real, dt); this.sweep.update(dt, [this.hue(max(0.12, this.heat)), [0.36, 0.66, 1.15]])
    // whoever runs makes the fish flee, and wakes the light in the water
    const you = m.you; this.fish.pull = { x: you.x, z: you.z, strong: clamp(hypot(you.vx, you.vz) / 5) }; for (const p of m.players) { const v = hypot(p.vx, p.vz); if (v > 0.8 && p.y < 0.05 && p.out < 0) this.sea.touch(p.x - p.vx * 0.02, p.z - p.vz * 0.02, p.x, p.z, 0.42, -v * 0.02, 0.16 + v * 0.05) }
  },
  // The game went on while nobody looked: what is left of the moment before goes. The ball draws no line from there to here, and nobody is glad any more about a point of long ago
  missed() { const { match: m, cast } = this; m.gap = false; this.calm(); this.heat = this.wantHeat = clamp((m.rally - 1) / 12); for (const b of cast.players) { b.party = b.mien = null; b.moodFor = 0 } },
  // nothing is left of the rally before
  calm() { this.heat = this.wantHeat = this.great = 0; this.lag.left = 0; this.slow = 1; for (const o of this.orbs) o.comet.cut() },
  // ---- nobody plays on this page: the whale breathes, everything else is at home; and others may be on the court
  rest(real, input) { this.heat = near(this.heat, this.wantHeat = 0, 0.7, real); this.great = max(0, this.great - real); this.story.update(real, real, input); this.wild.update(real, real); this.others.turn(real); return real }
}
