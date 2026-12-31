// SPDX-License-Identifier: Apache-2.0
// The two ways to remind somebody, as one sees them in the house. The gentle one: a finger on the shoulder, twice, and they turn
// round to you. The less gentle one is the smack that everybody knows (office/smacks.js), as in a cartoon: a word in the air, the
// eye jumps nearer and shakes, everybody around turns their head, and whoever was hit shakes itself and laughs. It hurts nobody.
//   taps.poke(p, q)      p (one of people.all) taps the shoulder of q. Resolves when the finger lands
//   taps.tap(p, q)       the smack, with what p carries. Resolves when it lands
//   taps.nearer(long, q) the eye comes closer to me and q for so many seconds, and goes back to where it was. (share: how much of the way from me to q it looks; 0.5 is the middle)
import * as T from 'three/webgpu'
import { Smacks } from '../office/smacks.js'
import { calm } from './game.js'
import { wrap } from './ways.js'
const { sin, cos, exp, min, max, hypot, abs, atan2 } = Math, V = new T.Vector3(), NEAR = 0.92, SEES = 9, ease = t => { const k = max(0, min(1, t)); return k * k * (3 - 2 * k) }
const HELLO = ['Got a minute?', 'Friendly ping!', 'Knock, knock.', 'No pressure. Well, some.'], SORRY = ['Right. Sorry. Now.', 'It was in another tab!', 'Top of my backlog. Promise.', 'Oh. That one. Yes.'], AROUND = ['Ha!', 'Again!', 'Ouch.', 'Fair enough.', 'Not my merge.']
export class Taps extends Smacks {
  constructor(stage) { super(stage); this.kick = 0; this.shaken = []; this.k = 0; this.mid = 0 }
  // is the floor of q in the picture, and from near enough that one sees two robots?
  seen(q) { const { eye, game } = this.stage; return game.mode === 'me' && eye.mode !== 'film' && (q.you ? game.me.floor : Math.round(q.floor)) === eye.floor }
  at(q, out = V) { return out.copy(q.you ? this.stage.game.me.pos : q.at) }
  // the eye comes nearer to the middle between me and q, and goes back, unless a hand moves it meanwhile
  nearer(long, q, k = NEAR, share = 0.5) {
    const { eye } = this.stage; if (calm() || eye.mode !== 'floor') return; if (!this.eyes) { const own = eye.who, M = new T.Vector3(), O = new T.Vector3(); this.eyes = true; eye.who = () => { const p = own(); if (!(this.mid > 1e-3) || !this.two) return p; M.copy(p); return M.lerp(this.at(this.two, O), this.share * this.mid) } }
    this.two = q; this.share = share; this.till = this.t + long; if (eye.inTo >= k) return; const was = eye.inTo; eye.inTo = k; this.after(long, () => { if (abs(eye.inTo - k) < 1e-3 && eye.mode === 'floor') eye.inTo = was })
  }
  // one's face towards somebody, and back after a while
  faces(q, to, long) { const r = this.body(q); if (!r?.lookAt) return; const p = this.at(to, new T.Vector3()); p.y += 1.15; r.lookAt(p); this.after(long, () => r.lookAt(null)) }
  poke(p, q) {
    const { noise, bits, names, game } = this.stage, r = this.body(p), o = this.body(q), a = this.at(p, new T.Vector3()), b = this.at(q, new T.Vector3()); if (p.you) { game.me.turn = atan2(b.x - a.x, b.z - a.z); game.me.busy = 1.5; game.me.act = null } r?.feel?.('happy', 3)
    for (const wait of [0, 0.36]) this.after(wait, () => r?.play?.('poke', { loop: false, then: p.you ? 'idle' : p.clip, again: true, speed: 1.7, fade: 0.06 }))
    return new Promise(done => this.after(0.17, () => {
      noise?.nudge?.(b); for (const wait of [0, 0.36]) this.after(wait, () => { o?.hop?.(0.34); this.shake(q, 0.12, 0.3); if (this.seen(q)) bits?.burst({ at: { x: b.x + (a.x - b.x) * 0.3, y: b.y + 1.15, z: b.z + (a.z - b.z) * 0.3 }, kind: 'spark', n: 6, fast: 0.9, up: 0.9, long: 0.45 }) })
      o?.feel?.('surprised', 1.1); if (q.you) game.rest = 0; this.after(0.5, () => { this.faces(q, p, 3.2); this.round(q, p, 3.2); if (q.you) names?.jokes(p, HELLO[this.k++ % HELLO.length], { tone: 'calm', long: 3.4 }); else names?.jokes(q, SORRY[this.k++ % SORRY.length], { tone: 'calm', long: 3 }) }); this.after(1.2, () => o?.feel?.('happy', 2.4)); this.after(0.7, () => { this.faces(p, q, 2.6); this.round(p, q, 2.8) }); done(true)
    }))
  }
  tap(p, q, o) { super.tap(p, q, o); return new Promise(done => this.after(0.57, () => done(true))) }
  // it lands
  land(p, q) {
    const { bits, people, names } = this.stage, at = this.at(q, new T.Vector3()), seen = this.seen(q), { d, r } = this.strike(p, q, seen); if (q.you) this.stage.game.rest = 0
    this.faces(q, p, 3.4); this.shake(q, 0.5, 0.75); this.after(0.3, () => this.round(q, p, 3.6)); if (seen) { bits?.burst({ at: { x: at.x, y: at.y + 1.5, z: at.z }, kind: 'star', n: 12, fast: 2.7, up: 1.2, long: 0.8 }); if (p.you || q.you) this.kick = calm() ? 0 : 1 }
    // whoever is near looks what that was: the nearest first
    const near = people.all.filter(o => o !== q && o !== p && !o.you && o.robot && !o.trip && Math.round(o.floor) === (q.you ? this.stage.game.me.floor : Math.round(q.floor)) && !['offline', 'away'].includes(o.state)).map(o => [hypot(o.at.x - at.x, o.at.z - at.z), o]).filter(([l]) => l < SEES).sort((a, b) => a[0] - b[0]); if (!seen) near.length = 0
    near.forEach(([l, o], i) => this.after(0.12 + l * 0.05, () => { this.faces(o, q, 2.6 + (i % 3) * 0.4); o.robot?.feel('surprised', 0.9); this.after(0.9, () => o.robot?.feel('joy', 2)); if (i === 1 || i === 4) this.after(0.5 + i * 0.1, () => names?.jokes(o, AROUND[this.k++ % AROUND.length], { tone: 'joy', long: 1.8 })) }))
    // and then it is funny
    this.after(0.95, () => { this.faces(p, q, 2.8); this.round(p, q, 3); this.body(p)?.feel?.('joy', 3) })
    this.after(d.pancake ? d.pancake + 0.5 : 1.15, () => { this.laughs(q, 3); if (q.you) return; r?.play?.('cheer', { loop: false, then: q.clip, again: true, speed: 1.25 }); names?.jokes(q, this.answer(d), { tone: 'joy', long: 2.6 }) })
  }
  // how a robot is turned besides the way it stands: it shakes itself, less and less, and it turns round to somebody (who sits only a little)
  twist(q, more) { const r = this.body(q); if (!r?.group) return; let w = this.shaken.find(w => w.r === r); if (!w) this.shaken.push(w = { r, now: null, turn: r.group.rotation.y, l: [] }); w.l.push({ t: 0, ...more }) }
  shake(q, by, long) { this.twist(q, { long, at: t => by * sin(t * 38) * exp(-t * 4.2) }) }
  // (as on a stage nobody shows us only the back: whoever turns to somebody turns a little to us, too)
  round(q, to, long) {
    const a = this.at(q, new T.Vector3()), b = this.at(to, new T.Vector3()), g = this.body(q)?.group?.rotation; if (!g || q.you && this.stage.game.me.mode !== 'walk') return; const way = atan2(b.x - a.x, b.z - a.z), us = wrap((this.stage.eye.now?.a ?? 0.3) - way), d = wrap(way + max(-0.55, min(0.55, us)) - g.y), by = q.sits ? max(-0.45, min(0.45, d * 0.4)) : d
    this.twist(q, { long, at: t => by * (ease(t / 0.4) - ease((t - long + 0.6) / 0.6)) })
  }
  update(dt) {
    super.update(dt); const { camera } = this.stage; this.mid += ((this.t < (this.till ?? 0) ? 1 : 0) - this.mid) * (1 - exp(-dt * 6))
    this.shaken = this.shaken.filter(w => { const g = w.r.group.rotation; if (g.y !== w.now) w.turn = g.y; w.l = w.l.filter(o => (o.t += dt) < o.long); g.y = w.now = w.turn + w.l.reduce((a, o) => a + o.at(o.t), 0); return w.l.length > 0 })
    // the jolt of the picture: a few centimetres, a quarter of a second
    if (this.kick > 0.01) { this.kick *= exp(-dt * 11); const t = this.t * 60, k = this.kick * 0.11; camera.position.x += sin(t * 1.31) * k; camera.position.y += cos(t * 1.73) * k; camera.updateMatrixWorld() } else this.kick = 0
  }
}
