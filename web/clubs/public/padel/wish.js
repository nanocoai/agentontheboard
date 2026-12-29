// SPDX-License-Identifier: Apache-2.0
// What the person wants: a place to run to, a swing, where the ball shall go. With the mouse, keys, a finger or a controller.
import * as T from 'three/webgpu'
import { clamp, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs, hypot, max, min } = Math
const STILL = { move: [0, 0], act: false, press: false, hits: new Set(), codes: new Set(), pad: null } // the second person while a panel holds the keys
export const wishes = {
  // ---- what the person wants: a place to run to, a swing, where the ball shall go. The rules want directions of the court; who
  // stands on its far side sees it turned round. A short press is held for a few ticks, or it could fall between two of them.
  wish(input, you, real) {
    const { story, held, live, match: m } = this, c = this.view.camera, s = m.turn, { hits, codes, pad } = input, mouse = input.pointers.find(p => !p.touch), taps = input.pointers.filter(p => p.fresh && !p.walks), finger = input.pointers.find(p => p.touch && !p.walks); let [x, z] = input.move
    if (input.by === 'mouse' && mouse && !story.eyes) { // the robot runs to the place under the pointer, as long as the pointer moves
      const old = this.pointer ??= { x: 9, y: 9, still: 9 }; old.still = hypot(mouse.x - old.x, mouse.y - old.y) > 0.004 ? 0 : old.still + real; old.x = mouse.x; old.y = mouse.y
      if (old.still < 0.8) { const d = V(mouse.x, mouse.y, 0.5).unproject(c).sub(c.position), t = (0.5 - c.position.y) / min(-0.01, d.y); if (t > 0) { const X = clamp(c.position.x + d.x * t, -4.7, 4.7) - you.x, Z = clamp(c.position.z + d.z * t, 0.6, 9.6) - you.z, l = hypot(X, Z), k = smooth(0.22, 1.1, l); if (l > 0.01) { x = X / l * k; z = Z / l * k } } }
    }
    const push = (k, on, long = 0.07) => { if (on) held[k] = long }, tap = taps.some(p => p.button !== 2), swing = input.press || tap, twice = swing && this.time0 - (this.swung ?? -9) < 0.3 && you.pearl && you.mine; if (swing) this.swung = this.time0
    push('hit', swing); push('lob', taps.some(p => p.button === 2) || hits.has('KeyE') || pad?.fresh(2) || pad?.fresh(6)); push('jump', hits.has('ShiftLeft') || hits.has('ShiftRight') || pad?.fresh(1) || story.wantJump); push('power', twice || hits.has('KeyQ') || hits.has('KeyF') || pad?.fresh(4) || pad?.fresh(5) || story.wantPower); push('again', this.again); story.wantJump = story.wantPower = this.again = false
    // a finger that hits can pull the ball to a side, down for a lob, up for a jump
    let lob = codes.has('KeyE'); if (finger && finger.far > 0.05) { const X = finger.x - finger.x0, Y = finger.y - finger.y0; if (you.stroke && !you.stroke.done && abs(X) > 0.05) x = clamp(X * 6, -1, 1); if (Y < -0.09) lob = true; if (Y > 0.12 && this.leapt !== finger.id + finger.since) { this.leapt = finger.id + finger.since; push('jump', true) } }
    // Who only watches the opening, or has left the keys, lets the robot play if others are there. Alone the match waits.
    const busy = x || z || Object.values(held).some(v => v > 0); this.idle = busy ? 0 : this.idle + real; const others = !live.alone && live.people.some(p => !p.me && p.seat >= 0), rest = others && this.idle > 30, quiet = story.mute > 0, on = k => !quiet && held[k] > 0
    live.hands[0] = { x: quiet ? 0 : x * s, z: quiet ? 0 : z * s, hit: on('hit') || !quiet && input.act || story.goOn, lob: on('lob') || !quiet && lob, jump: on('jump'), power: on('power'), rest, again: held.again > 0 }; for (const k in held) held[k] = max(0, held[k] - real)
    if (input.knock) this.pair(true); if (!this.two || live.seats.length < 2) return
    // both look at the same picture: when a film shall end, or a new match begin, one of them says it for the two
    const one = live.hands[0], two = live.hands[1] = this.beside(input.second ?? STILL, quiet, real); two.again = one.again; if (story.phase !== 'match') one.hit = two.hit = one.hit || two.hit
  },

  // The second person: arrow keys and Enter, a full stop for a lob, a slash to jump, the right Shift for the pearl. Or a controller.
  beside(q, quiet, real) {
    const held = this.held2, s = this.match.turn, { hits, codes, pad } = q, [x, z] = q.move, push = (k, on) => { if (on) held[k] = 0.07 }; push('hit', q.press); push('lob', hits.has('Period') || pad?.fresh(2) || pad?.fresh(6)); push('jump', hits.has('Slash') || pad?.fresh(1)); push('power', hits.has('ShiftRight') || pad?.fresh(4) || pad?.fresh(5)); this.idle2 = x || z || q.act || Object.values(held).some(v => v > 0) ? 0 : this.idle2 + real
    const on = k => !quiet && held[k] > 0, hand = { x: quiet ? 0 : x * s, z: quiet ? 0 : z * s, hit: on('hit') || !quiet && q.act, lob: on('lob') || !quiet && codes.has('Period'), jump: on('jump'), power: on('power'), rest: this.idle2 > 25, again: false }; for (const k in held) held[k] = max(0, held[k] - real); return hand // who has gone away leaves the place to the robot
  },
  // a second person at this same screen, on my side of the net
  pair(on) {
    const { live, hands } = this; if (on === !!this.two) return; if (on && !live.more()) return this.say('Somebody else already plays beside you', 3000); if (!on) live.less(); this.two = hands.two = on; this.held2 = {}; this.idle2 = 0; this.song.arrive?.(on); if (!on) return this.say('A robot plays beside you again', 2600)
    const b = this.cast.players[1], pad = [...(navigator.getGamepads?.() ?? [])].some(g => g?.connected); b.feel('excited'); b.moodFor = 2; b.hop(0.6); this.say(pad ? 'Player 2 is here: run with the stick, hit with A' : 'Player 2 is here: arrow keys run, Enter hits', 7000)
  },
}
