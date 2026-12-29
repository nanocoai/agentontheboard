// SPDX-License-Identifier: Apache-2.0
// A tap for somebody who is late: with the thing one carries (the Smack Bar sells them; `avatar.worn.smack` in the feed). It hurts
// nobody, but everybody near sees and hears it. Whoever waits at your desk until the hourglass is red may tap you by themselves.
//   smacks.tap(p, q)            p (one of people.all) swings what they carry, and it lands on q
//   smacks.came(p, q)           the same, for a colleague whose move comes over the line: their arm moves already
//   smacks.update(dt)           once in every frame
import { SHOULDER, grip } from './grip.js'
export const FREE = 'smack-keyboard' // what everybody has from the start
// up: how high they jump; flat: first pressed together, then up; dizzy: so many seconds sparks circle the head
export const DOES = {
  'smack-keyboard': { up: 1.2, says: ['hey!', 'my Enter key!', 'Ctrl+Z! Ctrl+Z!'], bits: { kind: 'paper', n: 16, fast: 2.2, up: 2.6, long: 1.3, colours: ['#f4efe6', '#d8d2c6', '#fffaf0', '#7ad7c0'] } },
  'smack-chicken': { up: 1.5, says: ['hey!', 'a chicken?!', 'squeak yourself!'], bits: { kind: 'star', n: 12, fast: 2 } },
  'smack-pan': { up: 1, dizzy: 2.2, says: ['boooong!', 'I see stars!', 'is it lunch?'], bits: { kind: 'spark', n: 24, fast: 2.8, up: 1.7 } },
  'smack-hammer': { flat: -1.9, says: ['boing!', 'soft, but rude!', 'do that again!'], bits: { kind: 'heart', n: 9, fast: 1.5, up: 2.2, colours: ['#ff7a59', '#ffd84a', '#59c9ff'] } },
  'smack-anvil': { flat: -2.6, dizzy: 3.2, says: ['oof!', 'who orders an anvil?!', 'I am fine. Totally fine.'], bits: { kind: 'star', n: 22, fast: 2.6, up: 3 } }
}
export const LATE = ['Still here…', 'Knock, knock!', 'Hello? Anybody home?', 'Psst! Your answer?']
const AGAIN = 300, REST = 40, CALM = 2.5, REACH = 2.4 // seconds until the same one taps me again; between two; before the first; metres
const GROWS = 0.85, { sin, cos, PI, max, min } = Math, smooth = t => t * t * (3 - 2 * t)
// the thing somebody carries: their own when this page has a shape for it, else the one everybody has
export const carried = (worn, props) => { const id = worn?.smack; return id && props?.[id] ? id : FREE }
// who of those at my desk may tap me now: the first one whose time is over, who stands there and did not do it lately
export const impatient = (queue, me, now, last) => queue.find(({ p, waits }) => waits[0]?.cost.late && !p.trip && !p.remote && p.robot && p.at.distanceTo(me) < REACH && now - (last.get(p) ?? -1e9) > AGAIN) ?? null
export class Smacks {
  constructor(stage) { this.stage = stage; this.pool = []; this.soon = []; this.swings = []; this.dizzy = []; this.last = new Map(); this.t = this.near = this.rest = this.n = 0 }
  what(p) { const { kit, office } = this.stage; return carried(p.you ? office?.worn() : p.worn, kit.props) }
  body(p) { return p.you ? this.stage.game.me.robot : p.robot }
  after(wait, then) { this.soon.push({ at: this.t + wait, then }) }
  // into the hand for as long as the arm swings. As in a cartoon it is nearly twice as big when it lands. leans: a visitor turns a shoulder forward
  hold(p, long, leans = false) {
    const r = this.body(p), hand = r?.bone?.hand; if (!hand) return; const what = this.what(p); let m = this.pool.find(m => m.what === what && !m.visible); if (!m) { m = this.stage.kit.thing(what); m.what = what; this.pool.push(m) }
    hand.add(m); m.quaternion.fromArray(grip(what)); m.visible = true; m.scale.setScalar(1); const swing = { m, t: 0, hit: long - 0.89, long, r: leans && r.group ? r : null }; this.swings.push(swing); this.after(long, () => { this.lean(swing, 0); m.visible = false; m.removeFromParent(); this.swings.splice(this.swings.indexOf(swing), 1) })
  }
  tap(p, q, { speed = 1.15 } = {}) {
    if (p.you) { const { game } = this.stage, { me } = game, turn = me.turn, to = me.turn = turn - SHOULDER; if (game.come > 0) game.come = 0 /* it would turn me back */; this.after(1.3, () => { if (me.turn === to) me.turn = turn }) }
    this.body(p)?.play('smack', { loop: false, then: p.you ? 'idle' : p.clip, again: true, speed, fade: 0.08 }); this.hold(p, 1.45, !p.you); this.after(0.56, () => this.land(p, q))
  }
  // (their own way to look may be written anew in every picture, or stay as it was for a long time)
  lean(w, k) { if (!w.r) return; const g = w.r.group.rotation; if (g.y !== w.now) w.turn = g.y; g.y = w.now = w.turn - SHOULDER * k }
  came(p, q) { this.hold(p, 1.3); this.after(0.42, () => this.land(p, q)) }
  land(p, q) {
    const { noise, bits, names, game } = this.stage, what = this.what(p), d = DOES[what] ?? DOES['smack-chicken'], r = this.body(q), at = q.you ? game.me.pos : q.at; noise?.smack?.(what, at); r?.feel?.('surprised', 2.6)
    if (q.you) { game.rest = 0; r.lookAt?.({ x: p.at.x, y: p.at.y + 1.1, z: p.at.z }); this.after(2.2, () => r.lookAt?.(null)) } // who was that?
    if (d.flat) { r?.hop?.(d.flat); this.after(0.22, () => r?.hop?.(1.5)) } else r?.hop?.(d.up)
    bits?.burst({ ...d.bits, at: { x: at.x, y: at.y + 1.6, z: at.z } }); if (d.dizzy) this.dizzy.push({ q, t: 0, long: d.dizzy }); if (!q.you) names?.say(q, d.says[this.n++ % d.says.length], { tone: 'late' })
  }
  update(dt) {
    this.t += dt; if (this.soon.length) { const now = this.soon.filter(s => s.at <= this.t); if (now.length) { this.soon = this.soon.filter(s => s.at > this.t); for (const s of now) s.then() } }
    for (const w of this.swings) { w.t += dt; const k = w.t < w.hit ? w.t / w.hit : Math.max(0, 1 - (w.t - w.hit) / 0.5); w.m.scale.setScalar(1 + GROWS * k * k * (3 - 2 * k)); this.lean(w, smooth(max(0, min(1, w.t / 0.3, (w.long - w.t) / 0.35)))) }
    // sparks around a head that heard the pan
    if (this.dizzy.length) { const { bits, names, game } = this.stage; this.dizzy = this.dizzy.filter(d => (d.t += dt) < d.long); for (const { q, t, long } of this.dizzy) { const top = names.top(q, this.v ??= game.me.pos.clone()), w = 0.3 * Math.min(1, (long - t) * 3, t * 5); for (let i = 0; i < 3; i++) { const a = t * 6.4 + i / 3 * PI * 2; bits?.trail({ x: top.x + cos(a) * w, y: top.y - 0.06 + sin(a * 2) * 0.03, z: top.z + sin(a) * w }, i ? '#ffd84a' : '#ffffff', 0.07, 0.26) } } }
    this.wait(dt)
  }
  // Somebody has waited too long and stands beside me: first a word, then the tap. Never while I read or answer, or do something
  // with somebody (me.act); what my robot does by itself when I do nothing (game.js idle) does not count
  wait(dt) {
    const { people: { staff, mine }, game: { me, mode }, launch, office, link, names } = this.stage; if ((this.rest -= dt) > 0 || !staff?.queue?.length || !mine) return
    const free = mode === 'me' && (me.mode === 'walk' || me.mode === 'sit') && !(me.busy > 0 && me.act) && !launch.film && launch.state === 'ground' && !office?.busy && link?.has?.('smack'), q = free ? impatient(staff.queue, me.pos, this.t, this.last) : null
    if (!q) { this.near = 0; return } if ((this.near += dt) < CALM) return; this.near = 0; this.rest = REST; this.last.set(q.p, this.t); names?.say(q.p, LATE[this.n++ % LATE.length], { tone: 'late' }); this.after(1.2, () => { if (staff.queue.some(o => o.p === q.p) && q.p.at.distanceTo(me.pos) < REACH && !office?.busy) this.tap(q.p, mine) })
  }
}
