// SPDX-License-Identifier: Apache-2.0
// The club's match on the court (padel/watch.js): every point ends the way the server says, everybody sees the same ball at the same
// second, nothing is told before it was seen, and between the rallies one sees them come in, change ends and hold up the cup.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { Clips } = await page('padel/clips.js'), { Watch } = await page('padel/watch.js'), T = await import('three/webgpu')
const chance = seed => () => { seed = Math.imul(seed ^ seed >>> 15, 0x2C1B3C6D) + 0x9E3779B9 | 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296 }

// a match as the server tells one: one set, whoever serves changes with every game, a point lasts as long as its shots
const SIX = ['right', 'left'], player = (id, i) => ({ id, role: SIX[i] }), HOME = ['ann', 'bob'], AWAY = ['cat', 'dot']
function match(seed, long = 4) {
  const r = chance(seed), pick = l => l[Math.floor(r() * l.length)], timeline = [], games = [0, 0]; let t = 0, n = 0; const push = o => { timeline.push({ t: +t.toFixed(1), ...o }); t = +(t + o.d).toFixed(1) }; push({ d: 3, kind: 'start', score: { sets: [0, 0], games: [0, 0], points: [0, 0] } })
  while (Math.max(...games) < long) {
    const serve = [HOME[0], AWAY[0], HOME[1], AWAY[1]][n++ % 4], points = [0, 0]; let won
    for (;;) { won = r() < 0.5 ? 0 : 1; const shots = 1 + Math.floor(r() * 9), how = shots === 1 ? 'error' : pick(['winner', 'smash', 'volley', 'error']), by = shots === 1 ? serve : pick((how === 'error') === (won === 0) ? AWAY : HOME); if (shots === 1) won = HOME.includes(serve) ? 1 : 0; points[won]++; const over = points[won] >= 4, highlight = over || shots >= 9; push({ d: +(highlight ? 1.5 + 0.8 * shots : 1 + 0.5 * shots).toFixed(1), kind: 'point', set: 1, game: n, serve, side: won ? 'away' : 'home', how, by, shots, ...(highlight && { highlight }), score: { sets: [0, 0], games: [...games], points: [...points] } }); if (over) break }
    games[won]++; push({ d: 1.5, kind: 'game', side: won ? 'away' : 'home', score: { sets: [0, 0], games: [...games], points: [0, 0] } })
  }
  push({ d: 4, kind: 'set', score: { sets: [1, 0], games, points: [0, 0] } }); push({ d: 0, kind: 'end', score: { sets: [1, 0], games, points: [0, 0] } }); return { id: `m${seed}`, seed, timeline, home: { team: 'one', name: 'One', colour: '#ff8800', players: HOME.map(player) }, away: { team: 'two', name: 'Two', colour: '#2266ff', players: AWAY.map(player) } }
}
const points = m => m.timeline.map((o, i) => [o, i]).filter(([o]) => o.kind === 'point')

test('every point ends the way the server says: who had the last ball, and who has the point', () => {
  let right = 0, all = 0; for (const seed of [3, 8]) { const m = match(seed, 3), c = new Clips(m); for (const [o, i] of points(m)) {
    const { told } = c.clip(i, true), who = c.seats(i), near = told.won === 0 !== c.of[i].flip ? 'home' : 'away'; assert.ok(told.exact, `point ${i}: ${o.how} by ${o.by} after ${o.shots}`); assert.equal(who[told.struck.who].id, o.by); assert.equal(near, o.side); assert.ok(Math.abs(told.hits.length - o.shots) <= 1 || o.shots === 1, `${told.hits.length} shots for ${o.shots}`); assert.equal(who[told.o.serve].id, o.serve)
    if (o.shots < 4) continue; all++; if (o.how === 'error' || o.how === 'smash' === (told.struck.kind === 'smash')) right++ // (nobody can smash a serve)
  } } assert.ok(all > 20 && right / all > 0.75, `${right} of ${all} with the right last stroke`)
})
test('two pages cut the same clips, and see the same ball at the same second', () => {
  const m = match(5, 2), a = new Clips(m), b = new Clips(structuredClone(m)); for (const [, i] of points(m)) {
    const x = a.clip(i, true); let y; while (!(y = b.clip(i))) b.work(0.2); assert.deepEqual([x.from, x.start, x.end, x.fast, x.told.end], [y.from, y.start, y.end, y.fast, y.told.end]); const t = (x.start + x.end) / 2, k = Math.floor(a.tick(x, t)), p = x.told.play().run(k).balls[0], q = y.told.play().run(k).balls[0]; assert.deepEqual([p.x, p.y, p.z], [q.x, q.y, q.z])
  }
})
test('a clip never tells the end too early, leaves the one before its moment of joy, and is no faster than one can follow', () => {
  for (const seed of [2, 9]) { const m = match(seed), c = new Clips(m); let was = null; for (const [o, i] of points(m)) {
    const x = c.clip(i, true); assert.ok(x.end <= o.t + o.d * 0.92 && x.end > o.t, `the end of ${i}`); assert.ok(x.fast <= 1.23 && x.fast >= 1); assert.ok(x.start < x.end - 0.3, `${i} is ${(x.end - x.start).toFixed(2)} s long`); if (was) assert.ok(x.start > was.end + 0.7, `after ${was.i} there is time`); was = x; assert.ok(Math.abs(c.tick(x, x.end) - x.told.end) < 1e-6 && Math.abs(c.tick(x, x.start) - x.from) < 1.5); assert.ok(Math.abs(c.time(x, x.told.end) - x.end) < 1e-6)
    let last = -1; for (let t = x.start; t < x.end; t += 0.05) { const k = c.tick(x, t); assert.ok(k >= last); last = k } if (o.highlight) assert.ok(c.time(x, x.told.hits.at(-1) + 20) - c.time(x, x.told.hits.at(-1)) > 20 / 60 * 1.6 / x.fast, 'the last ball of a great point is slow')
  } }
})
test('they change ends after the first game and then after every second one; whoever serves stands where he should', () => {
  const m = match(4, 5), c = new Clips(m), flips = points(m).map(([o, i]) => [o.game, c.of[i].flip]); for (const [game, flip] of flips) assert.equal(flip, [false, true, true, false, false, true, true, false, false, true][game - 1], `game ${game}`)
  assert.deepEqual(c.seats(c.first).map(p => p.id), ['ann', 'bob', 'cat', 'dot']); const i = points(m).find(([o]) => o.game === 2)[1]; assert.deepEqual(c.seats(i).map(p => p.id), ['cat', 'dot', 'ann', 'bob'])
})

// the stage without a picture: who wears what, and what the panels hear
function room(m) {
  const told = [], worn = [], s = { club: { me: 'cat', match: id => id === m.id ? m : null, person: id => ({ id, first: id.toUpperCase() }), clock: () => s.now, shown: () => ({ score: { points: [1, 2] } }) }, place: { mode: 'home', eyeNow: () => ({}), tell: (name, o) => told.push([name, o.i]) }, home: { focus: new T.Vector3(), sync() {} }, play: { end() {}, sides() {}, idle() {} }, others: { clear() {} }, cast: { suit: (seat, p, team) => { worn[seat] = [p.id, team.id] }, show() {} }, calm() {}, on: false, now: 0 }
  globalThis.document.documentElement = { style: { setProperty() {} } }; const w = s.watch = new Watch(s), scenes = []; w.tv = { from() {}, stop() {}, cut: scene => scenes.push(scene) }; w.scenes = { set(name, u) { this.name = name; this.u = u }, stop() {} }; return { s, w, told, worn, scenes }
}
test('from its start to the cup: what is told was seen, in order, and every scene comes where it belongs', () => {
  const m = match(6, 3), { w, told, worn, scenes } = room(m); assert.equal(w.begin('nobody'), false); assert.equal(w.begin(m.id), true); assert.deepEqual(w.state, { id: m.id, t: 0, long: w.clips.long, live: false, paused: false })
  const l = m.timeline; for (let t = 0; t < w.clips.long + 6; t += 1 / 30) { w.t = t; w.show(t); const [, i] = told.at(-1), o = l[i], n = l[i + 1]; if (n) assert.ok(t < n.t + 0.8, 'it is not late'); assert.ok(t >= o.t); if (o.kind === 'point') assert.equal(w.clip.i, i, 'its rally is what one sees'); if (o.kind === 'point' && t > w.clip.end + 0.1) assert.ok(w.strip.game.state === 'point') }
  assert.deepEqual(told.map(([, i]) => i), l.map((_, i) => i)); assert.deepEqual([scenes[0], scenes.at(-2), scenes.at(-1)], ['row', 'glory', 'cup']); const games = l.filter(o => o.kind === 'game').length; assert.equal(scenes.filter(x => x === 'ends').length, Math.ceil((games - 1) / 2)); const { flip } = w.clips.of[w.clips.last]; assert.deepEqual(worn.map(([id]) => id), flip ? ['cat', 'dot', 'ann', 'bob'] : ['ann', 'bob', 'cat', 'dot']); assert.deepEqual(w.strip.people.map(p => p.name), worn.map(([id]) => id.toUpperCase())); assert.equal(w.strip.people.find(p => p.me).id, 'cat')
})
test('seeing it again: to and fro, still and fast. Live it is the time of the club, and whoever comes late is in the middle of it', () => {
  const m = match(7, 3), { s, w, told } = room(m), mid = points(m)[9]; w.begin(m.id); w.seek(mid[0].t + mid[0].d); assert.deepEqual(told.at(-1), ['match', mid[1]]); assert.equal(w.clip.i, mid[1]); w.seek(1); assert.deepEqual(told.at(-1), ['match', 0]); w.pause(true); assert.equal(w.state.paused, true); w.speed(2); assert.equal(w.fast, 2); w.speed(7); assert.equal(w.fast, 1); w.seek(1e6); assert.equal(w.state.t, w.clips.long); w.end(); assert.equal(w.state, null); assert.equal(s.watching, null)
  s.now = 20; w.begin(m.id, { live: true }); assert.ok(w.live && w.state.live && Math.abs(w.state.t - 20) < 1e-9); w.seek(3); w.pause(true); w.speed(2); assert.ok(w.state.t === 20 && !w.state.paused && w.fast === 1); s.now = 1e5; w.begin(m.id, { live: true }); assert.equal(w.state.live, false, 'it is long over: from its start'); s.place.mode = 'film'; assert.equal(w.begin(m.id), false)
})
