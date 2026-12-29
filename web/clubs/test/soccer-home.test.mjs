// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-home.test.mjs : home at the ring. However many people a club has and whoever comes and goes: nobody
// stands or sleeps in anybody else, who stands on the grass has no seat, and my own robot is always there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page, stage } from './things-room.mjs'
const { Home, HERE, MOST } = await page('soccer/home.js'), { spot } = await page('soccer/walk.js'), { wide } = await page('soccer/look.js'), room = await stage(), { T } = room
const nothing = new Proxy(() => nothing, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : nothing, apply: () => nothing }), CASTS = ['mint', 'coral', 'sky', 'gold', 'violet', 'blue']
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647
// a club with so many people, the first of them is me; aspect: the window
const club = (n, here, aspect = 1.78) => {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, cast: 'bot-' + CASTS[i % 6], worn: {}, me: !i })), c = { me: 'p0', players, here: new Set(here.map(i => 'p' + i)), moved: id => ({ week: { counted: (+id.slice(1) * 37) % 90 } }), thing: () => null }
  const s = { kit: room.kit, camera: room.camera, club: c, teams: { mine: 0, all: [{}, {}], of: () => 0 }, look: { shape: aspect, aspect, flying: false, calm: { matches: false }, at: new T.Vector3(0, 0, 0), fit: (x, y) => Math.atan(Math.max(y, x / aspect)) * 360 / Math.PI }, dress: { wear(m, worn) { room.things.dress(m.b, worn) }, bare(m) { room.things.undress(m.b) }, moves: null }, crowd: { keep(l) { this.kept = l } }, sparks: nothing, bits: nothing, sound: nothing, place: { who: null }, time: 0, act: null }
  const home = s.home = new Home(s); s.live = home.live; home.build(new T.Group()); return { s, c, home, go: sec => { for (let t = 0; t < sec; t += 1 / 30) home.update(1 / 30, null) } }
}
const check = ({ home, c, s }, what) => {
  const all = [...home.friends.values()], at = f => spot(f.walk.a, f.walk.h, f.walk.w, new T.Vector3()); assert.ok(home.me, `${what}: I am there`); assert.ok(all.length <= MOST && all.length === Math.min(MOST, c.players.length - Math.max(0, c.here.size + (c.here.has('p0') ? 0 : 1) - HERE)), `${what}: ${all.length} bodies`)
  for (const [i, f] of all.entries()) for (const o of all.slice(0, i)) { const d = at(f).distanceTo(at(o)); assert.ok(d > 0.9, `${what}: ${f.id} (${f.state}) and ${o.id} (${o.state}) are ${d.toFixed(2)} m from each other`) }
  for (const f of all) { if (f.state === 'stand') assert.equal(f.seat, null, `${what}: ${f.id} stands on the grass and keeps a seat`); if (f.state === 'dream') assert.ok(f.seat, `${what}: ${f.id} sleeps without a seat`) } const seats = all.map(f => f.seat).filter(Boolean); assert.equal(new Set(seats).size, seats.length); assert.equal(s.crowd.kept.length, seats.length, `${what}: the crowd leaves the same seats free`)
}

for (const n of [1, 2, 3, 12, 13, 60]) test(`${n} people: everybody has a place of their own, whoever is here`, () => { for (const [name, here] of [['nobody else', []], ['every second one', [...Array(n).keys()].filter(i => i % 2)], ['all of them', [...Array(n).keys()]]]) for (const aspect of [1.78, 0.46]) { const h = club(n, here, aspect); check(h, `${n} people, ${name} here`); h.go(0.5); check(h, `${n} people, ${name} here, half a second later`) } })
test('people come and go, a game begins and ends: at rest nobody is in the place of anybody', () => {
  for (const [n, seed] of [[13, 5], [30, 11]]) { const h = club(n, [1, 2, 3]), r = dice(seed * 977); for (let k = 0; k < 26; k++) { const id = 'p' + (1 + Math.floor(r() * (n - 1))); h.c.here.has(id) ? h.c.here.delete(id) : h.c.here.add(id); h.home.sync(); h.go(0.4 + r() * 2.2); if (k % 9 === 8) { h.go(12); check(h, `${n} people, change ${k}`) } }
    const { live } = h.s; h.s.live = { ...live, quiet: false }; h.s.cast = { ball: new T.Vector3() }; h.go(12); const l = [...h.home.friends.values()]; assert.ok(l.every(f => f.seat), 'a game: everybody sits in the stand'); assert.equal(new Set(l.map(f => f.seat)).size, l.length); h.s.live = live; h.go(14); check(h, `${n} people, after a game`) }
})
test('a large club, a whole day: whoever is not shown any more is gone, with all that they wear', () => {
  const kept = () => [room.kit.all.length, room.things.dressed.size], before = kept(), h = club(40, [1, 2, 3]), r = dice(4711); for (const p of h.c.players) p.worn = { hat: 'hat-crown', feet: 'boots-gold' }; h.home.sync(); const full = kept(); assert.deepEqual([full[0] - before[0], full[1] - before[1]], [MOST, MOST])
  let new0 = 0; const seen = new Set(h.home.friends.keys()); for (let k = 0; k < 200; k++) { const id = 'p' + (1 + Math.floor(r() * 39)); h.c.here.has(id) ? h.c.here.delete(id) : h.c.here.add(id); h.home.sync(); for (const q of h.home.friends.keys()) if (!seen.has(q)) { seen.add(q); new0++ } if (k % 40 === 0) h.go(1); assert.deepEqual(kept(), full, `after ${k + 1} changes`) } assert.ok(new0 > 5, 'and people did come and go'); h.go(14); check(h, 'after a day')
})
test('whoever presses Play in the very moment the way in ends sees the court, not home', async () => {
  const { Place } = await page('soccer/place.js'); document.body ??= {}; document.body.classList ??= { remove() {}, add() {}, toggle() {} }
  for (const [where, cuts] of [['home', 1], ['court', 0], ['shop', 0], ['stands', 0]]) {
    let cut = 0, told = 0; const stage = { opening: { on: false, left: 0 }, look: { cut() { cut++ } }, home: {}, stands: { stream() {} } }, p = Object.assign(Object.create(Place.prototype), { stage, where, waved: true, ears: new Map(), taps: { quiet() {} } }); p.on('where', () => told++)
    p.hands(1 / 60, { press: false, hits: new Set(), pointers: [] }); assert.equal(stage.opening, null); assert.deepEqual([cut, told], [cuts, cuts], where)
  }
})
test('while a match runs one can look at the stands and nowhere else, and home ends it wholly', async () => {
  const { Place } = await page('soccer/place.js'); document.body ??= {}; document.body.classList ??= { remove() {}, add() {}, toggle() {} }; const did = [], says = name => () => did.push(name)
  const stage = { match: { close: says('closed') }, cast: { show: on => did.push(on ? 'shown' : 'hidden') }, bits: {}, home: { person: () => ({}), back: says('back'), view: 'home' }, look: { to: v => did.push(v) }, sound: {} }, p = Object.assign(Object.create(Place.prototype), { stage, where: 'stands', who: null, ears: new Map() })
  assert.deepEqual([p.go('stands'), p.go('shop'), p.go('heart'), p.go({ person: 'ben' })], [true, false, false, false]); assert.deepEqual(did, []); assert.equal(p.go('home'), true); assert.deepEqual(did, ['closed', 'hidden', 'back', 'home']); assert.equal(stage.match, null); assert.equal(p.where, 'home')
})
test('whoever comes back home sees the face of the own robot, also when it was busy with the ball', () => {
  const h = club(12, []), { home, s } = h, out = { at: new T.Vector3(), q: new T.Quaternion(), lens: 50 }, turned = () => { const f = home.me.body.f, d = s.camera.position.clone().sub(home.me.body.c); return f.angleTo(d.addScaledVector(home.me.body.u, -d.dot(home.me.body.u))) }
  s.balls = { hit() {}, take: () => 0 }; home.greet(); h.go(12); assert.ok(home.rondo.has(home.me), 'alone it plays with the ball'); const away = spot(-0.9, 6, -15, new T.Vector3()); s.camera.position.copy(away); h.go(4); home.still(out); s.camera.position.copy(out.at); assert.ok(turned() > 1, `it looked after the eye: ${turned().toFixed(2)}`)
  home.again(); h.go(0.9); assert.ok(turned() < 0.45, `and now at me again: ${turned().toFixed(2)}`); h.go(1.2); assert.ok(turned() < 0.45); assert.ok(!home.rondo.has(home.me), 'the ball lies')
})
test('a guest has a robot here too: it shows what one tries on and the moves of the shop, and a tap on it opens no page', async () => {
  const { Place } = await page('soccer/place.js'), { Dress } = await page('soccer/dress.js'), moves = await page('club/moves.js'), h = club(12, [1, 2, 3]), { c, home, s } = h, told = [], worn = []; Object.assign(c, { me: null, guest: true }); for (const p of c.players) p.me = false; home.sync()
  Object.assign(s, { trace: { near: () => 1 }, shop: { show() {} }, signs: { point() {} }, dress: { stage: s, moves, bare() {}, wear: (b, w) => worn.push(w), celebrate: Dress.prototype.celebrate } }); const place = s.place = new Place(s), { me } = home; place.on('use', o => told.push(o.id)); h.go(3)
  assert.equal(me.person.cast, 'bot-mint', 'the green one, as in the panels'); assert.equal(me.state, 'stand'); assert.ok(me.body.c.distanceTo(spot(0.86 + home.how.me[0] / 17, 0.86, home.how.me[1], new T.Vector3())) < 0.3, 'in my own place'); const all = [...home.friends.values()]; assert.equal(all.length, 13); for (const [i, f] of all.entries()) for (const o of all.slice(0, i)) assert.ok(f.body.c.distanceTo(o.body.c) > 0.7, `${f.id} and ${o.id}`)
  place.try('hat-crown'); assert.deepEqual(worn.at(-1), { hat: 'hat-crown' }); place.try(null); assert.deepEqual(worn.at(-1), {}); let high = 0; place.celebrate('move-backflip'); assert.ok(me.move, '"Show it" shows it'); for (let i = 0; i < 75; i++) { h.go(1 / 60); high = Math.max(high, me.body.b.group.position.y) } assert.ok(high > 0.5, `${high.toFixed(2)} high`); h.go(3); assert.equal(me.move, null)
  const mark = l => [...place.taps.all()].find(o => o.id === l); assert.equal(mark('guest').says, 'You'); place.taps.use(mark('guest')); assert.equal(me.doing?.clip, 'wave', 'it greets'); place.taps.use(mark('p1')); assert.deepEqual(told, ['p1'], 'nobody can read about a guest')
  const { Game } = await page('soccer/game.js'), { live } = s; s.act = Object.assign(Object.create(Game.prototype), { live: { people: [{ seat: 0, id: null, me: true }] } }); s.live = { ...live, quiet: false }; s.cast = { ball: new T.Vector3() }; h.go(1); assert.equal(me.body.frame.visible, false, 'it plays, so it is not at home as well'); s.act.live.people[0].seat = -1; h.go(6); assert.equal(me.state, 'watch', 'without a seat it looks on'); s.act = null; s.live = live; h.go(9); assert.ok(me.body.frame.visible && me.state === 'stand')
  // it plays with the same robot. A friend at the same screen gets another colour, and a guest who came through the line is nobody here
  const { hueOf } = await page('soccer/dress.js'), on = [], people = [{ seat: 0, id: null, me: true }, { seat: 1, id: null, me: true }, { seat: 4, id: 'p1', me: false }, { seat: 5, id: null, me: false }]; Game.prototype.sit.call({ glad: {}, live: { people }, stage: { club: { person: id => c.players.find(p => p.id === id) }, place: { tell() {} }, cast: { men: [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ i, c: new T.Vector3() })) }, dress: { player: (m, p) => on.push(p && [p.id, hueOf(p)]) } } }, true)
  assert.deepEqual(on.map(q => q?.[0] ?? null), ['guest', 'guest 2', null, null, 'p1', null, null, null]); assert.equal(on[0][1], hueOf(me.person)); assert.notEqual(on[1][1], on[0][1])
  // signed in: this is me now, and the green one is gone. Somebody whom the club shows although they are only a guest is not here twice
  c.me = 'p0'; c.guest = false; c.players[0].me = true; home.sync(); assert.equal(home.me.id, 'p0'); assert.ok(!home.friends.has('guest')); c.guest = true; home.sync(); assert.equal(home.me.id, 'p0'); assert.ok(!home.friends.has('guest'))
})
