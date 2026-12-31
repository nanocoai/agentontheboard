// SPDX-License-Identifier: Apache-2.0
// Before the crane comes (public/house/grow.js, crane.js): all of the show is fetched and made while the countdown runs, and nobody sees any of it too early,
// whatever is ready first. The same crane brings an office that somebody has just made. With a made-up house and a clock that one turns by hand, no browser.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
// (what a page finds by its import map, and the little of a page that these files ask for)
const web = new URL('../public/', import.meta.url), three = { three: 'build/three.webgpu.js', 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }
registerHooks({ resolve: (name, at, next) => next(three[name] || name.startsWith('three/addons/') ? new URL(`vendor/three/${three[name] ?? name.replace('three/addons', 'examples/jsm')}`, web).href : name, at) })
globalThis.location ??= new URL('http://localhost/house/'); globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { hidden: false, documentElement: { classList: { contains: () => false } } }
const T = await import('three/webgpu'), { Grow } = await import('../public/house/grow.js'), { Together } = await import('../public/house/together.js'), { Site } = await import('../public/house/crane.js')
const CINEMA = { n: 3, hall: 'cinema' }

/** A house of six floors that gets its next one. long: after how many pictures the floor, the roof and the crane are ready; lost: the one that never comes. */
class Stage {
  constructor(long, lost = null) {
    this.now = 0; this.waits = []; this.pieces = []; const scene = this.scene = new T.Scene(), top = { visible: true }, all = [{}], after = (n, fn) => new Promise((yes, no) => this.waits.push([this.now + n, () => { try { yes(fn?.()) } catch (e) { no(e) } }]))
    const house = this.house = {
      n: 6, bald: false, sets: { few: {}, tiny: {}, near: { top: [top] } },
      // like the real one (house.js): out of sight while it is made, then in the picture, and the house does not draw its own roof any more
      piece: q => { const roof = q === 'roof', group = new T.Group(), p = { roof, group, floor: q, lamps() {}, free: () => { if (roof) house.bald = false; scene.remove(group); this.pieces.splice(this.pieces.indexOf(p), 1) } }, name = roof ? 'roof' : 'floor'; group.visible = false; scene.add(group); return after(long[name], () => { if (lost === name) throw new Error('it did not come'); this.pieces.push(p); group.visible = true; if (roof) house.bald = true; return p }) },
      plan: { floors: Array.from({ length: 6 }, (_, f) => ({ f })) }, none: on => { house.n = on ? 0 : 1 }, prepare: l => after(l === all ? long.crane : 1), grow: q => after(4, () => { if (this.refuses?.(q)) throw new Error('it did not come'); if (q.f !== house.n) return false; house.n++; house.plan.floors.push(q); house.bald = false; return true })
    }
    const s = { scene, house, plan: house.plan, pile: { group: new T.Group() } }, site = this.site = Object.assign(Object.create(Site.prototype), { stage: s, man: {}, all, group: new T.Group(), stand() {}, foundation() { this.plate_ = true } }); site.group.visible = false
    this.grow = Object.assign(new Grow(s), { site, dust: { mesh: {} }, shade: {}, what: CINEMA, higher() {} /* (who stands in the garden goes up with it: long-day.test.mjs) */ }); this.top = top; s.launch = this.grow; s.people = { excite() {} }
    // the office: what it has built, and which build it counts down to
    this.feed = { flight: { built: [], next: null } }; const t = this.together = s.together = Object.assign(Object.create(Together.prototype), { stage: s, link: { now: 0, feed: this.feed }, going: null, n: 0, say() {}, tell() {} }); this.build = (b, left = 0) => { const { flight: f } = this.feed; if (f.next) f.built.push(f.next.b); f.next = left > 0 ? { id: `b${b.n}`, number: b.n, hall: b.hall, at: new Date(t.link.now + left * 1000).toISOString(), b } : null; if (left > 0) t.news(); else f.built.push(b) }
  }
  /** Picture after picture, until it is so. see: what has to be true in each of them. */
  async until(so, see) {
    for (let i = 0; i < 999; i++) {
      this.now++; for (const w of this.waits.filter(w => w[0] <= this.now)) { this.waits.splice(this.waits.indexOf(w), 1); w[1]() } await new Promise(r => setImmediate(r)); this.top.visible = !this.house.bald; this.grow.bald()
      see({ gardens: this.pieces.filter(p => p.roof && p.group.visible).length + this.top.visible, floor: this.pieces.some(p => !p.roof && p.group.visible), crane: this.site.group.visible }); if (so()) return
    } assert.fail('it never came to an end')
  }
}
const ORDERS = [[3, 9, 20], [3, 20, 9], [9, 3, 20], [20, 3, 9], [9, 20, 3], [20, 9, 3]].map(([floor, roof, crane]) => ({ floor, roof, crane })), quiet = async fn => { const { warn } = console, l = []; console.warn = (...a) => l.push(a.join(' ')); try { await fn() } finally { console.warn = warn } return l }

test('nothing of the show is seen before it begins, whatever is ready first', async () => {
  for (const long of ORDERS) { const s = new Stage(long), { grow, house, site } = s; grow.prepare(CINEMA); await s.until(() => grow.set, p => { assert.deepEqual(p, { gardens: 1, floor: false, crane: false }, JSON.stringify({ long, picture: s.now })); assert.equal(house.bald, false) }); assert.ok(grow.floor && grow.roof); site.show(true); assert.ok(site.group.visible) }
})
test('without the show the floor is there from one picture to the next, and the garden is always on the house', async () => {
  for (const long of ORDERS) { const s = new Stage(long), { grow, house } = s, seen = []; s.build(CINEMA); grow.still(); await s.until(() => house.n === 7 && !grow.adds, p => { assert.equal(p.gardens, 1, JSON.stringify({ long, picture: s.now })); assert.equal(p.crane, false); seen.push(p.floor || house.n === 7) }); assert.deepEqual(seen, [...seen].sort(), 'it does not go away again'); assert.deepEqual([s.pieces.length, house.bald, grow.set, house.plan.floors[6].hall], [0, false, false, 'cinema']) }
})
test('one of the two does not come: the other one is given back, and the house stands there as before', async () => {
  for (const lost of ['floor', 'roof']) for (const long of ORDERS) { const s = new Stage(long, lost), { grow, house } = s; const said = await quiet(async () => { let over = false; grow.prepare(CINEMA).then(() => { over = true }); await s.until(() => over, p => assert.deepEqual(p, { gardens: 1, floor: false, crane: false })) }); assert.deepEqual(said, ['the build: it did not come']); assert.ok(!grow.set && !grow.key && !s.pieces.length && !house.bald && house.n === 6) }
})
test('an office that somebody has just made: the land is bare until the crane has set it down, then the house stands there as always', async () => {
  for (const long of ORDERS) {
    const s = new Stage(long), { grow, house, site } = s; house.n = 1; let came = null; grow.first().then(ok => { came = ok }); assert.equal(house.n, 0, 'at once: nobody has seen anything yet'); await s.until(() => came !== null, p => assert.deepEqual([p.floor, p.crane], [false, false], JSON.stringify(long)))
    assert.equal(came, true); assert.ok(grow.set && grow.floor && grow.roof && site.plate_); assert.equal(grow.floor.floor, house.plan.floors[0], 'its own first floor, not one more')
    await grow.settle(); assert.deepEqual([house.n, house.bald, s.pieces.length, grow.set, grow.key], [1, false, 0, false, null])
  }
})
test('… and when one part of the show does not come, it simply stands there', async () => {
  for (const lost of ['floor', 'roof']) for (const long of ORDERS) { const s = new Stage(long, lost), { grow, house } = s; house.n = 1; let came = null; await quiet(async () => { grow.first().then(ok => { came = ok }); await s.until(() => came !== null, () => {}) }); assert.deepEqual([came, house.n, house.bald, s.pieces.length], [false, 1, false, 0], JSON.stringify({ lost, long })) }
})

// ---- what a visitor who pressed anything in any order has found
test('somebody at the table football kicks when the crane comes: the crowd does not know that move, and the show begins all the same', async () => {
  const { Crowd } = await import('../public/office/crowd.js'), c = Object.assign(Object.create(Crowd.prototype), { rows: [{ idle: { long: 2, frames: 60, from: 0 }, walk: { long: 1, frames: 30, from: 60 } }], time: { value: 3.5 } }), p = { cast: 0, clip: 'kick', speed: 1, phase: 0, at: {}, turn: 0, A: 0, half: 0, floor: 0, zone: 0 }
  assert.equal(c.now(p), 0.75); c.since(p, 0.25); assert.equal(c.now(p), 0.25); c.hour([p]); assert.equal(c.now(p), 0.25, 'the clock begins again, and everybody goes on where they are'); assert.equal(c.record(p)[8], 0); p.clip = 'walk'; assert.equal(c.record(p)[8], 60)
})
test('every floor that can still come while the page is open has room for its words', async () => {
  const { roomFor } = await import('../public/house/house.js'); for (let n = 1; n < 40; n++) { const { wide, words } = roomFor(n); assert.ok(wide >= n + 6, `${n}`); for (let k = n; k <= wide; k++) assert.ok(Math.min(24, k) <= words, `a house of ${n}: floor ${k}`) }
})
test('one floor comes once: also when the show breaks in the middle, and when two put it there at the same time', async () => {
  const { House } = await import('../public/house/house.js'), q = { f: 6, kind: 'hall', hall: 'arcade', way: 'hall-arcade', key: 'hall:7:arcade', name: 'The Arcade', seats: [] }, parts = { base: [], 'hall-arcade': [] }, house = Object.assign(Object.create(House.prototype), { n: 6, wide: 12, words: { holds: Array(13) }, plan: { floors: Array.from({ length: 6 }, (_, f) => ({ f, key: `${f}`, name: '' })) }, sets: { few: parts }, shapes: parts, count: {}, light: { still: { shadow: {} } }, prepare: async () => {}, enter() {}, tell() {}, lid() {} })
  assert.deepEqual(await Promise.all([house.grow(q), house.grow({ ...q })]), [true, false]); assert.equal(house.n, 7); assert.equal(house.plan.floors.length, 7)
  const did = [], launch = { set: true, film: null, begin() { did.push('begin'); this.film = []; throw Error('in the middle of it') }, still() { did.push('still') } }, t = Object.assign(Object.create(Together.prototype), { stage: { launch, people: { excite() {} }, house: { plan: { floors: [] } } }, going: { at: 0, flew: false, log: [], long: 12 }, say() {}, tell() {}, far: () => false, n: 0 }); Object.defineProperty(t, 'link', { value: { now: 1000 } })
  assert.throws(() => t.update(0.1), /in the middle/); for (let i = 0; i < 40; i++) { t.link.now += 500; if (i === 30) launch.film = null; t.update(0.5) } assert.deepEqual(did, ['begin']); assert.equal(t.going, null, 'and then it is over')
})
test('the crane and a floor that is missing ask for the same room at the same moment: it is fetched once, and both have it', async () => {
  const { House } = await import('../public/house/house.js'), { unpack } = await import('../public/house/unpack.js'), { readFileSync } = await import('node:fs'), had = { fetch, Worker: globalThis.Worker }, asked = [], zones = [], paint = new T.MeshBasicMaterial(), q = { f: 6, kind: 'hall', hall: 'arcade', way: 'hall-arcade', key: 'hall:7:arcade', name: 'The Arcade', seats: [] }
  // (a helper beside the page takes the file with it, like a real one: whoever still has it in the hand finds it empty)
  globalThis.fetch = async u => { asked.push(String(u).split('/').pop()); return new Response(readFileSync(new URL(u))) }; globalThis.Worker = class { async postMessage({ raw, rich }, moved) { const own = structuredClone(raw, { transfer: moved }); this.onmessage({ data: { made: await unpack(own, rich) } }) } terminate() {} }
  const house = Object.assign(Object.create(House.prototype), { n: 6, wide: 12, words: { holds: Array(13), of: () => 0 }, plan: { floors: Array.from({ length: 6 }, (_, f) => ({ f, key: `${f}`, name: '' })) }, sets: { few: { base: [] } }, shapes: { base: {} }, rooms: {}, coming: new Map(), numbers: new Float32Array(4096), facts: {}, count: {}, stage: { scene: new T.Scene() }, paper: { apart: { floor: paint, print: paint, leaf: paint } }, sky: { put: zone => zones.push(zone) }, light: { still: { shadow: {} } }, prepare: async () => {}, add: () => [], throws() {}, enter() {}, tell() {}, lid() {}, spot: () => [0, 0, 0, 0] })
  try { const [grown, piece] = await Promise.all([house.grow(q), house.piece(q)]); assert.equal(grown, true); assert.ok(piece.group.children.length > 0, 'the crane has something to carry'); assert.deepEqual(asked, ['hall-arcade-few.bin']); assert.deepEqual(zones, [2], 'and its air has one place'); assert.equal(house.coming.size, 0) } finally { Object.assign(globalThis, had) }
})
test('a show that breaks, at its beginning or later, is over at once, and the floor is simply there', async () => {
  const stage = () => { const s = new Stage(ORDERS[0]), { grow } = s, over = []; Object.assign(grow.s, { game: { me: { robot: { group: {}, lookAt() {} } }, words() {}, whole() {} }, people: { hidden: 0, hide(on) { this.hidden += on ? 1 : -1 }, all: [] }, eye: { go() {} }, office: { tell: what => over.push(what), leave() {} }, hint() {} }); document.body = { classList: { list: new Set(), add(c) { this.list.add(c) }, remove(c) { this.list.delete(c) } }, dataset: {} }; Object.assign(grow, { dust: { mesh: {}, clean() {}, hour() {} }, riders() {}, back() {} }); return { s, grow, over } }
  const { error } = console, said = []; console.error = (...a) => said.push(a.join(' ')); try {
    for (const when of ['begin', 'later']) {
      const { s, grow, over } = stage(); grow.prepare(CINEMA); await s.until(() => grow.set, () => {}); if (when === 'begin') grow.start = () => { throw Error('in the middle of it') }; else { grow.start = () => {}; grow.world = () => { throw Error('in the middle of it') } }
      assert.equal(grow.begin(), true); if (when === 'later') { assert.ok(grow.film); grow.at = 5; assert.equal(grow.step(0.1, { hits: new Set(), pointers: [] }), true) } assert.equal(grow.film, null, when); let there = false; grow.settled.then(ok => { there = ok }); await s.until(() => there, p => assert.equal(p.gardens, 1)); assert.deepEqual([s.house.n, s.house.bald, over.includes('built'), document.body.classList.list.has('film'), grow.s.people.hidden], [7, false, true, false, 0], when)
    } assert.equal(said.filter(t => /^the crane: Error: in the middle of it/.test(t)).length, 2)
  } finally { console.error = error }
})
test('two floors were built while one was in one\'s own room: both are there afterwards, the oldest first, and the third one comes with its own show, if there is still time for one', async () => {
  const halls = ({ plan }) => plan.floors.slice(6).map(q => [q.f, q.n, q.name])
  for (const long of ORDERS) for (const back of [-60, -14, -3, 0.5, 5, 40]) {
    const s = new Stage(long), { grow, house, together: t, feed } = s, note = JSON.stringify({ long, back }); let shows = 0
    grow.begin = late => { if (!grow.set) return false; shows++; assert.deepEqual([house.n, grow.floor.floor.f, grow.floor.floor.n, grow.what.n], [8, 8, 5, 5], `the crane brings the third one, over the two others: ${note}`); assert.ok(late < 13, note); grow.film = []; return true }
    // (the house stands still in the meantime: what the office says comes all the same)
    s.build({ n: 3, hall: 'cinema' }, 12); t.link.now += 40_000; s.build({ n: 4, hall: 'pool' }, 12); t.link.now += 40_000; s.build({ n: 5, hall: 'cinema' }, 70); const at = Date.parse(feed.flight.next.at); t.link.now = at + back * 1000; assert.equal(house.n, 6)
    await s.until(() => house.n === 9 && !grow.adds && !t.going && !s.waits.length /* (nothing is on its way any more) */, p => { if (!grow.film) assert.equal(p.gardens, 1, note); assert.equal(p.crane, false); t.link.now += 100; if (t.link.now >= at && feed.flight.next) { feed.flight.built.push(feed.flight.next.b); feed.flight.next = null } t.update(0.1); if (grow.film && t.link.now > at + 16_000) { grow.film = null; grow.settle() } })
    assert.equal(shows, back < 1 ? 1 : back > 13 ? 0 : shows, note); assert.deepEqual(halls(house), [[6, 3, 'The Cinema'], [7, 4, 'The Pool'], [8, 5, 'The Cinema v2']], note); assert.deepEqual([s.pieces.length, house.bald], [0, false], note)
  }
})
test('a floor that does not come (the line broke) is asked for again a little later, and not in every picture', async () => {
  const s = new Stage(ORDERS[0]), { grow, house, together: t } = s; let asked = 0; s.refuses = () => { asked++; return true }; s.build(CINEMA); const run = n => s.until(() => --n < 0, () => { t.link.now += 250; t.update(0.25) })
  const said = await quiet(() => run(60)); assert.equal(asked, 1); assert.deepEqual(said, ['the new floor: it did not come']); s.refuses = null; await run(60); assert.deepEqual([house.n, house.plan.floors[6].n], [7, 3])
})
test('"Go in", pressed before the floor is there: one is in it as soon as it is, but not half a minute later', () => {
  for (const [wait, to] of [[2000, [6]], [30_000, []]]) {
    const went = [], { grow, house, together: t } = new Stage(ORDERS[0]); delete grow.higher; Object.assign(grow.s, { office: { tell() {}, go: ({ floor }) => went.push(floor) }, game: { me: { floor: 0, mode: 'walk' }, list() {} }, eye: { mode: 'house' }, people: { all: [], staff: {} } }); assert.equal(grow.enter(CINEMA), true); assert.deepEqual(went, [])
    t.link.now += wait; house.plan.floors.push({ f: 6, kind: 'hall', n: 3 }); house.n = 7; grow.higher(6); assert.deepEqual(went, to); assert.equal(grow.enter(CINEMA), false, 'now it is a floor like all others'); grow.higher(7); assert.deepEqual(went, to)
  }
})
