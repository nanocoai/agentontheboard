// SPDX-License-Identifier: Apache-2.0
// Somebody is at home. In the made-up office of "Walk in" the people of homes.js live in their rooms while one visits them, and one of them drops by in the visitor's own.
// Only here: in a real office only those are in a room who are really there (public/home/main.js, hear).
//   link.life = homes => import('./at-home.js').then(m => new m.Life(homes, office))        life.update(dt)   in every picture of the room
const { atan2, hypot, PI } = Math
// hello: what they say when somebody comes in. does: [a thing of theirs, for how many seconds, words, more words]: where one finds them, and then on and on
export const DAYS = {
  ben: { hello: 'You got in! So it works on your machine, too.', does: [['enter', 10], ['rope-desk', 12, 'It works. Nobody breathe.'], ['rack', 8, 'That is production. It also dries my socks.'], ['enter', 12, 'Never press it on a Friday. So I sit on it.']] },
  cleo: { hello: 'Zzz… not a bug… zzz…', does: [['cloud-bed', 9], ['duck-xl', 16], ['lamp-xl', 4, 'Too bright. Or too early.'], ['cloud-bed', 18, 'I will just sync for a minute.']] },
  ada: { hello: 'Welcome to the Monolith. Please do not pull anything out.', does: [['sofa-keys', 11], ['gong', 7, '', 'And rolled back.'], ['mainframe', 7], ['fireplace', 9, 'We put it out every morning.'], ['sofa-keys', 12, 'One day we will split all this up. One day.']] },
  eve: { hello: 'You found it! Most people only get a timeout.', does: [['cable-throne', 10], ['loop', 8], ['duck-pool', 12, 'Two hundred reviews. No comments.'], ['swing', 10], ['aquarium', 7]] }
}
// who drops by, and what they say to what stands there (the dearest thing that they know something about)
export const CALLERS = [['ben', 'I had the same box. It was called Series A.'], ['cleo', 'So much room for so few features.'], ['hugo', 'Is the box load-balanced?']]
export const ABOUT = {
  'duck-xl': 'Is that a Senior? I have a question.', duck: 'Aw. Is it on call already?', trampoline: 'Finally a bounce rate that I like.', 'cable-throne': 'And which one is the network?', loop: 'Does it ever return?', 'mug-tub': 'Is this decaf?', 'key-piano': 'It plays, but does it compile?', carrier: 'Where do you put your coffee? Ah. On the runway.',
  'pizza-table': 'Is anybody going to eat the table?', fireplace: 'Prod is on fire, and it is cosy.', reactor: 'How many shots is that? In megawatts?', mainframe: 'Do not touch it. I only looked.', enter: 'It is bigger than my last project.', cone: 'Work in progress, I see.', gong: 'May I? I have always wanted to.', swing: 'What does it point to?', 'lamp-xl': 'Somebody mixed up the units again.', teapot: 'No coffee? What is the status?', aquarium: 'Something in there looked at me.'
}
export class Life {
  constructor(homes, office) {
    Object.assign(this, { homes, office, room: homes.room, t: 0, i: 0, left: 0, w: null, todo: [], want: null, wait: false, n: 0 }); const { person, room, mine } = homes, day = !mine && DAYS[person]; if (!day) return
    // one finds them where they always are
    this.day = day; const w = this.w = room.join(homes.robot(person), { id: person }), [id, long] = day.does[0], p = this.thing(id), seat = p?.thing.head.seats?.[0]; w.acts = true; this.left = long; if (!seat) return void w.at(...room.ways.nearest(room.place.wide / 2, room.place.deep / 2), 0.6)
    w.sit(p, seat); this.later(1.7, () => { this.say(day.hello, 3.6); if (!w.use?.how.flat) w.feel('joy', 3.5) })
  }
  later(t, f) { this.todo.push([this.t + t, f]) } say(text, long) { if (text && this.w && !this.w.gone) this.room.say(this.w, text, long) }
  // the nearest one that nobody uses
  thing(id) { const { w, room } = this, far = p => w ? hypot(p.at[0] - w.pos.x, p.at[2] - w.pos.z) : 0; return room.many.all.filter(p => p.id === id && !p.gone && !p.ghost && !p.kit && !room.walkers.some(o => o !== w && o.use?.piece === p)).sort((a, b) => far(a) - far(b))[0] ?? null }
  // goes to a thing and uses it
  use(p, long, words = []) {
    const { w, room } = this, { seats = [] } = p.thing.head, tell = () => { this.left = long; words.forEach((text, i) => this.later(0.7 + i * 2.8, () => this.say(text))) }; this.left = 30
    if (seats.length) { this.wait = tell; w.take(p, seats[0], 0); return } const [x, z] = room.ways.nearest(p.at[0] + 0.9, p.at[2] + 0.9); w.go(x, z, { then: () => { w.face = atan2(p.at[0] - w.pos.x, p.at[2] - w.pos.z); room.play.tap(p, w); tell() } })
  }
  update(dt) {
    const { w, room, homes } = this; this.t += dt; for (const q of [...this.todo]) if (q[0] <= this.t) { this.todo.splice(this.todo.indexOf(q), 1); q[1]() } if (!w) return homes.mine && this.door(); if (w.gone) { this.w = null; return }
    w.update(dt, [0, 0]); this.left -= dt; if (this.wait && w.mode === 'use') { this.wait(); this.wait = null }
    // somebody waves: one waves back
    const { me } = room; if (me && w.mode === 'walk' && !w.busy && me.robot.doing === 'wave' && me.busy > 0 && this.t > (this.waved ?? 0) && hypot(me.pos.x - w.pos.x, me.pos.z - w.pos.z) < 3) { this.waved = this.t + 8; w.face = atan2(me.pos.x - w.pos.x, me.pos.z - w.pos.z); w.do('wave', 1.2, 'joy') }
    if (this.left > 0 || !this.day) return; if (w.use) { if (w.mode === 'use') w.off(); return } if (w.mode !== 'walk') return; const [id, long, ...words] = this.day.does[this.i = (this.i + 1) % this.day.does.length], p = this.thing(id); if (p) this.use(p, long, words)
  }
  // ---- in the visitor's own room: some time after they came in one of the others stands in the door, looks at the best thing, leaves a star and goes
  door() {
    const { homes, room, office } = this; if (office.calm || homes.scene || homes.hand.on) { this.quiet = this.t; return } if (this.t - (this.quiet ?? 0) < (this.n ? 75 : 9) || this.n >= CALLERS.length) return; const [id, empty] = CALLERS[this.n++], { place, ways, me } = room
    const w = this.w = room.join(homes.robot(id), { id }); w.acts = true; w.at(place.wide - 0.35, place.deep * 0.5, -PI / 2).feel('happy'); w.robot.hop(1); room.sound('hop', w); homes.dress(); homes.ui?.came(id); this.left = 1e9
    const best = room.many.all.filter(p => ABOUT[p.id] && !p.gone && !p.ghost && !p.kit).sort((a, b) => (room.shop.get(b.id)?.price ?? 0) - (room.shop.get(a.id)?.price ?? 0))[0], sit = best ?? this.thing('folding-chair'), look = me && !me.use ? atan2(me.pos.x - place.wide * 0.6, me.pos.z - place.deep * 0.6) : 0
    w.go(...ways.nearest(place.wide * 0.62, place.deep * 0.62), { turn: look, then: () => { w.do('wave', 1.3, 'joy'); this.say('Knock, knock.', 1.6); this.later(1.9, () => { const words = [best ? ABOUT[best.id] : empty]; if (sit && !sit.gone) this.use(sit, 8, words); else { this.left = 8; this.say(words[0]) } this.later(12, () => this.bye(id)) }) } })
  }
  bye(id) {
    const { w, room, office } = this; if (!w || w.gone) return; const mine = office.homes[this.homes.link.me]; if (w.use) w.off(); if (mine) { mine.stars++; office.tell(['homes']) } w.feel('love', 4); this.say('Starred. I have to go, my build is done.', 2.6)
    this.later(2.4, () => { if (w.gone) return; if (w.use) w.off(); w.go(room.place.wide - 0.3, room.place.deep * 0.5, { then: () => { w.robot.hop(1); this.later(0.25, () => { if (!w.gone) room.part(w); this.w = null; this.quiet = this.t }) } }) }); void id
  }
}
