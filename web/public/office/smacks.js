// SPDX-License-Identifier: Apache-2.0
// A tap for somebody who is late: with the thing one carries (the Smack Bar sells them; `avatar.worn.smack` in the feed). It hurts
// nobody, but everybody near sees and hears it. Whoever waits at your desk until the hourglass is red may tap you by themselves.
//   smacks.tap(p, q)            p (one of people.all) swings what they carry, and it lands on q
//   smacks.came(p, q)           the same, for a colleague whose move comes over the line: their arm moves already
//   smacks.update(dt)           once in every frame, after the robots have moved
//   smacks.draw(camera)         puts the things into the hands: before items.draw (wear.js calls it)
// It is a cartoon: a word in a jagged star (boom.js), the one who is hit jumps or is pressed flat, shakes, and then laughs; whoever
// stands near turns the head. How each thing sounds: smack-sounds.js.
import { Boom } from './boom.js'
import { SHOULDER, grip } from './grip.js'
export const FREE = 'smack-keyboard' // what everybody has from the start
// word: in the star, and its two colours; up: how high they jump; flat: first pressed together, then up; pancake: so many seconds as flat as a
// coin; hops: how often they bounce; dizzy: so many seconds sparks circle the head; says: what they answer; bits: what flies about
export const DOES = {
  'smack-keyboard': { word: 'QWERTY!', tint: ['#ffd84a', '#ff7a59'], up: 1.2, says: ['hey!', 'my Enter key!', 'Ctrl+Z! Ctrl+Z!'], bits: { kind: 'paper', n: 16, fast: 2.2, up: 2.6, long: 1.3, colours: ['#f4efe6', '#d8d2c6', '#fffaf0', '#7ad7c0'] } },
  'smack-chicken': { word: 'SQUEAK!', tint: ['#ffe14d', '#ff8a3d'], up: 1.5, says: ['hey!', 'a chicken?!', 'squeak yourself!'], bits: { kind: 'star', n: 12, fast: 2 } },
  'smack-pan': { word: 'BONNNG!', tint: ['#ffffff', '#7fb4ff'], up: 1, dizzy: 2.2, says: ['boooong!', 'I see stars!', 'is it lunch?'], bits: { kind: 'spark', n: 24, fast: 2.8, up: 1.7 } },
  'smack-hammer': { word: 'BOING!', tint: ['#ffd84a', '#ff5d4f'], flat: -1.9, says: ['boing!', 'soft, but rude!', 'do that again!'], bits: { kind: 'heart', n: 9, fast: 1.5, up: 2.2, colours: ['#ff7a59', '#ffd84a', '#59c9ff'] } },
  'smack-anvil': { word: 'KA-CLANK!', tint: ['#ffd23f', '#8d96a8'], pancake: 1.1, dizzy: 3.2, says: ['oof!', 'who orders an anvil?!', 'I am fine. Totally fine.'], bits: { kind: 'star', n: 22, fast: 2.6, up: 3 } },
  'smack-baguette': { word: 'CRUNCH!', tint: ['#ffe9b8', '#d98a3a'], up: 1.1, says: ['crumbs! in my fan!', 'that is from Monday!', 'bon appetit to you too!'], bits: { kind: 'paper', n: 34, fast: 1.9, up: 2.3, long: 1.6, size: 0.024, colours: ['#d98a3a', '#f2d9a4', '#b9702a', '#fff1cf'] } },
  'smack-mallet': { word: 'FWOOMP!', tint: ['#9ff5ee', '#ff4f9a'], flat: -1.5, hops: 3, says: ['wheee!', 'again! again!', 'who pumps this up?'], bits: { kind: 'star', n: 10, fast: 1.4, up: 2.6, colours: ['#ff4f9a', '#27c9c4', '#ffc527'] } },
  'smack-salmon': { word: 'SPLAT!', tint: ['#c9f1ff', '#3f8fd0'], up: 1.3, says: ['is that a fish?!', 'I am soaked!', 'it winked at me!'], bits: { kind: 'spark', n: 38, fast: 2.6, up: 2.9, long: 1.1, colours: ['#7fd0ff', '#d6f4ff', '#4aa8ff'] } },
  'smack-mech': { word: 'CLACKETY!', tint: ['#b7ffe9', '#8d5cf6'], up: 1.35, says: ['my ears!', 'type more quietly!', 'that was all 104 keys!'], bits: { kind: 'paper', n: 36, fast: 2.9, up: 3.2, long: 1.7, size: 0.042, colours: ['#f3ead8', '#4fd3a8', '#8d6bf2', '#ff6d5c'] } },
  'smack-duck': { word: 'QUACK!', tint: ['#ffe14d', '#ff8326'], up: 1.6, dizzy: 2.6, says: ['quack?!', 'fine, I will explain it!', 'they all look at me!'], bits: { kind: 'paper', n: 26, fast: 1.6, up: 2.7, long: 2.4, size: 0.04, colours: ['#ffcf33', '#ffe27a', '#ffb52e'] } },
  'smack-monitor': { word: 'KRRRZT!', tint: ['#b6ffd3', '#1f9d68'], up: 0.9, dizzy: 2.8, says: ['no signal!', 'is this from 1998?!', 'did you try off and on?'], bits: { kind: 'spark', n: 40, fast: 3.3, up: 2, long: 0.9, colours: ['#5dffa0', '#d9fff0', '#7fd0ff'] } },
  'smack-rack': { word: 'DOWNTIME!', tint: ['#ffd23f', '#e0483a'], pancake: 1.25, dizzy: 3.4, says: ['that was prod!', '503. Try later!', 'who pulled the plug?'], bits: { kind: 'spark', n: 46, fast: 3.4, up: 2.6, long: 1.3, colours: ['#52ff9a', '#ffa42e', '#ff5d4f'] } },
  'smack-ban': { word: 'BANNED!', tint: ['#ffcf4d', '#d81f45'], pancake: 1.5, dizzy: 4, says: ['I want to appeal!', 'what did I even post?!', 'for how long?!'], bits: { kind: 'spark', n: 60, fast: 4.2, up: 3.2, long: 1.6, colours: ['#ffd76a', '#ff3d5a', '#fff1e0'] } },
  'smack-trowel': { word: 'SPLONK!', tint: ['#fff0b8', '#c79a35'], flat: -1.7, says: ['I am not a wall!', 'mind the wet paint!', 'is this in the plan?'], bits: { kind: 'paper', n: 22, fast: 1.8, up: 1.9, long: 1.2, size: 0.042, colours: ['#83878b', '#a5a9ad', '#6c7074', '#f7c64f'] } }
}
export const LATE = ['Still here…', 'Knock, knock!', 'Hello? Anybody home?', 'Psst! Your answer?']
const AGAIN = 300, REST = 40, CALM = 2.5, REACH = 2.4, SEES = 7 // seconds until the same one taps me again; between two; before the first; metres (how far one reaches, and how far away one still turns the head)
const GROWS = 1.25, FLAT_ = 0.24, { sin, cos, PI, max, min } = Math, smooth = t => t * t * (3 - 2 * t)
// the thing somebody carries: their own when this page has a shape for it, else the one everybody has
export const carried = (worn, props) => { const id = worn?.smack; return id && props?.[id] ? id : FREE }
// who of those at my desk may tap me now: the first one whose time is over, who stands there and did not do it lately
export const impatient = (queue, me, now, last) => queue.find(({ p, waits }) => waits[0]?.cost.late && !p.trip && !p.remote && p.robot && p.at.distanceTo(me) < REACH && now - (last.get(p) ?? -1e9) > AGAIN) ?? null
export class Smacks {
  constructor(stage) { this.stage = stage; this.pool = []; this.soon = []; this.swings = []; this.dizzy = []; this.pressed = []; this.last = new Map(); this.t = this.near = this.rest = this.n = 0 }
  // (its shape may still be on the way: then it is the keyboard this time)
  what(p) { const { kit, office, items } = this.stage, worn = p.you ? office?.worn() : p.worn, id = worn?.smack; return id && items?.ready?.(id) ? items.find(id) : carried(worn, kit.props) }
  body(p) { return p.you ? this.stage.game.me.robot : p.robot }
  after(wait, then) { this.soon.push({ at: this.t + wait, then }) }
  // into the hand for as long as the arm swings. As in a cartoon it is nearly twice as big when it lands. leans: a visitor turns a shoulder forward
  hold(p, long, leans = false) {
    const r = this.body(p), hand = r?.bone?.hand; if (!hand) return; const what = this.what(p), { items, kit } = this.stage, own = !!items?.ready?.(what), swing = { p, hand, what, size: 1, m: null, t: 0, hit: long - 0.89, long, r: leans && r.group ? r : null }
    // like all things of the shop; before those have arrived, the one that came with the robots
    if (!own) { let m = this.pool.find(m => m.what === what && !m.visible); if (!m) { m = kit.thing(what); m.what = what; this.pool.push(m) } hand.add(m); m.quaternion.fromArray(grip(what)); m.visible = true; m.scale.setScalar(1); swing.m = m }
    this.swings.push(swing); this.after(long, () => { this.lean(swing, 0); if (swing.m) { swing.m.visible = false; swing.m.removeFromParent() } this.swings.splice(this.swings.indexOf(swing), 1) })
  }
  draw(camera) { const { wear } = this.stage; for (const w of this.swings) if (!w.m) wear.held(w.p, w.hand, w.what, grip(w.what), w.size, camera) }
  tap(p, q, { speed = 1.15 } = {}) {
    if (p.you) { const { game } = this.stage, { me } = game, turn = me.turn, to = me.turn = turn - SHOULDER; if (game.come > 0) game.come = 0 /* it would turn me back */; this.after(1.3, () => { if (me.turn === to) me.turn = turn }) }
    this.body(p)?.play('smack', { loop: false, then: p.you ? 'idle' : p.clip, again: true, speed, fade: 0.08 }); this.hold(p, 1.45, !p.you); this.after(0.56, () => this.land(p, q))
  }
  // (their own way to look may be written anew in every picture, or stay as it was for a long time)
  lean(w, k) { if (!w.r) return; const g = w.r.group.rotation; if (g.y !== w.now) w.turn = g.y; g.y = w.now = w.turn - SHOULDER * k }
  came(p, q) { this.hold(p, 1.3); this.after(0.42, () => this.land(p, q)) }
  // what every hit does, whoever tells the rest of the story (the house does: house/taps.js): the sound, how the one is pressed or jumps,
  // and when somebody sees it (seen) also what flies about, and the word
  strike(p, q, seen = true) {
    const { noise, bits, game } = this.stage, what = this.what(p), d = DOES[what] ?? DOES['smack-chicken'], r = this.body(q), at = q.you ? game.me.pos : q.at; noise?.smack?.(what, at); r?.feel?.('surprised', 1.5)
    if (d.pancake) { this.pressed.push({ r, t: 0, long: d.pancake }); this.after(d.pancake, () => r?.hop?.(1.6)) } else if (d.flat) { r?.hop?.(d.flat); this.after(0.22, () => r?.hop?.(1.5)) } else r?.hop?.(d.up); for (let i = 1; i < (d.hops ?? 1); i++) this.after(0.22 + i * 0.42, () => r?.hop?.(1.5 - i * 0.35))
    if (d.dizzy) this.dizzy.push({ q, t: 0, long: d.dizzy }); if (seen) { bits?.burst({ ...d.bits, at: { x: at.x, y: at.y + 1.6, z: at.z } }); this.shout(p, q, d) } return { d, r, at }
  }
  land(p, q) {
    const { names, game } = this.stage, { d, r } = this.strike(p, q); if (q.you) { game.rest = 0; r.lookAt?.({ x: p.at.x, y: p.at.y + 1.1, z: p.at.z }); this.after(2.2, () => r.lookAt?.(null)) } else this.after(0.75, () => names?.jokes(q, this.answer(d), { tone: 'late' })) // who was that?
    this.stares(p, q, 2.4); this.after(1.7, () => this.laughs(q))
  }
  answer(d) { return d.says[this.n++ % d.says.length] }
  laughs(q, long = 2.2) { this.body(q)?.feel?.('joy', long); this.stage.noise?.giggle?.(q, q.you ? this.stage.game.me.pos : q.at) }
  // the word of the hit, over the head, and a little further away from whoever did it: one wants to see what comes down there
  shout(p, q, d) { const { names, game: { me } } = this.stage, on = r => r.you ? me.pos : r.at, a = on(p), b = on(q), x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1, top = names.top(q, this.at_ ??= me.pos.clone()); this.word(d, { x: top.x + x / l * 0.42, y: top.y + 0.16, z: top.z + z / l * 0.42 }) }
  word(d, at) { if (typeof document !== 'undefined') (this.boom ??= new Boom()).say(d.word, at, d.tint) }
  /** One tries a thing (before the mirror): it hits only the air, but one sees and hears what it does. */
  tries(id, at) { const d = DOES[id], { noise, bits } = this.stage; if (!d) return; noise?.smack?.(id, at); bits?.burst({ ...d.bits, at }); this.word(d, at) }
  // whoever is near turns the head and looks there, whatever they looked at before
  stares(p, q, long) {
    const l = [], { people: { all = [], mine }, game: { me } } = this.stage, on = q.you ? me.pos : q.at, to = { x: on.x, y: on.y + 1.1, z: on.z }; for (const o of all) { const r = this.body(o); if (o === p || o === q || o === mine && q.you || !r?.lookAt || o.pet || Math.abs(o.at.y - on.y) > 1.5 || o.at.distanceTo(on) > SEES) continue; r.lookAt = () => { r.aim = to; return r }; r.lookAt(); r.feel?.('surprised', 1.6); l.push(r) }
    if (l.length) this.after(long, () => { for (const r of l) { delete r.lookAt; r.lookAt(null); r.feel?.('joy', 1.8) } })
  }
  update(dt) {
    this.t += dt; if (this.soon.length) { const now = this.soon.filter(s => s.at <= this.t); if (now.length) { this.soon = this.soon.filter(s => s.at > this.t); for (const s of now) s.then() } }
    for (const w of this.swings) { w.t += dt; const k = w.t < w.hit ? w.t / w.hit : Math.max(0, 1 - (w.t - w.hit) / 0.5); w.size = 1 + GROWS * k * k * (3 - 2 * k); w.m?.scale.setScalar(w.size); this.lean(w, smooth(max(0, min(1, w.t / 0.3, (w.long - w.t) / 0.35)))) }
    // as flat as a coin, it trembles a little, and then it springs up again (their own spring wrote the size of this picture already)
    if (this.pressed.length) this.pressed = this.pressed.filter(o => { o.t += dt; const { r, t, long } = o, m = r?.mesh?.scale; if (!m || t > long + 0.12) return false; const k = t < 0.05 ? t / 0.05 : t < long ? 1 : 1 - (t - long) / 0.12, f = 1 - k * (1 - FLAT_ - 0.035 * sin(t * 34) * max(0, 1 - t * 1.4)); m.y *= f; m.x *= 1 + 0.62 * k; m.z *= 1 + 0.62 * k; return true })
    this.boom?.update(dt, this.stage.camera)
    // sparks around a head that heard the pan
    if (this.dizzy.length) { const { bits, names, game } = this.stage; this.dizzy = this.dizzy.filter(d => (d.t += dt) < d.long); for (const { q, t, long } of this.dizzy) { const top = names.top(q, this.v ??= game.me.pos.clone()), w = 0.3 * Math.min(1, (long - t) * 3, t * 5); for (let i = 0; i < 3; i++) { const a = t * 6.4 + i / 3 * PI * 2; bits?.trail({ x: top.x + cos(a) * w, y: top.y - 0.06 + sin(a * 2) * 0.03, z: top.z + sin(a) * w }, i ? '#ffd84a' : '#ffffff', 0.07, 0.26) } } }
    this.wait(dt)
  }
  // Somebody has waited too long and stands beside me: first a word, then the tap. Never while I read or answer, or do something
  // with somebody (me.act); what my robot does by itself when I do nothing (game.js idle) does not count
  wait(dt) {
    const { people: { staff, mine }, game: { me, mode }, launch, office, link, names } = this.stage; if ((this.rest -= dt) > 0 || !staff?.queue?.length || !mine) return
    const free = mode === 'me' && (me.mode === 'walk' || me.mode === 'sit') && !(me.busy > 0 && me.act) && !launch.film && launch.state === 'ground' && !office?.busy && link?.has?.('smack'), q = free ? impatient(staff.queue, me.pos, this.t, this.last) : null
    if (!q) { this.near = 0; return } if ((this.near += dt) < CALM) return; this.near = 0; this.rest = REST; this.last.set(q.p, this.t); names?.jokes(q.p, LATE[this.n++ % LATE.length], { tone: 'late' }); this.after(1.2, () => { if (staff.queue.some(o => o.p === q.p) && q.p.at.distanceTo(me.pos) < REACH && !office?.busy) this.tap(q.p, mine) })
  }
}
