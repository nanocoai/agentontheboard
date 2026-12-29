// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/server-line.test.mjs : people play together over bad lines, with the server's own room and the
// pages' own live.js, in a made-up time (tools/server-line.mjs). SECONDS=60 plays longer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Evening, dice } from '../tools/server-line.mjs'
import { Live } from '../public/play/live.js'
const LONG = +(process.env.SECONDS ?? 15), score = (rules, g) => { const s = rules.save(g); return String(s.score ?? s.s.slice(0, 2)) }, held = (e, seat) => e.room.hands[seat], sure = p => p.events.filter(x => x[2]).map(x => x[0]).join(' ')
// everybody has the server's game, at every word, and at the end the same score
const together = (e, pages = e.pages) => {
  assert.equal(e.wrongs, 0, `the page's game was another one ${e.wrongs} of ${e.checked} times`); assert.ok(e.checked > pages.length * 20)
  for (const { id, live } of pages) { assert.equal(live.state, 'on', id); assert.ok(e.room.tick - live.done < 60, `${id} is ${e.room.tick - live.done} steps behind`); assert.equal(score(e.rules, live.base), String(e.room.score), `the score that ${id} sees`) }
}
for (const sport of ['padel', 'soccer']) {
  const { rules } = await import(`../public/play/${sport}.js`)
  for (const people of [2, rules.seats]) for (const trip of [20, 80, 200]) test(`${sport}: ${people} people, ${trip} ms, 3% lost: the same game for everybody, nobody leaps, few bytes`, () => {
    const e = new Evening(rules, { people, trip }).run(LONG); together(e)
    const leaps = e.leaps().filter(([m, id, body, , hit]) => (body < rules.seats || !hit) && m > (e.pages.find(p => p.id === id).hz < 60 ? 0.5 : 0.35)); assert.deepEqual(leaps.slice(0, 3).map(l => l.join(' ')), [], `${leaps.length} leaps in ${e.looks} looks`)
    for (const p of e.pages) { assert.ok(p.down.bytes / LONG < 10_000, `${p.id} gets ${p.down.bytes / LONG} bytes a second`); assert.ok(p.to.bytes / LONG < 3000 && p.to.words / LONG < 40, `${p.id} sends ${p.to.words / LONG} words a second`) }
    // what must be right is told to everybody, once, and in the same order
    const all = e.pages.map(p => sure(p)), most = all.reduce((a, b) => b.length > a.length ? b : a); for (const s of all) assert.ok(most.endsWith(s) || most.includes(s), `${s}\nis not in\n${most}`)
  })
  test(`${sport}: somebody goes silent: a robot plays for them, the others do not notice, and they come back to the same seat`, () => {
    const e = new Evening(rules, { people: 2 }).run(4), [a, b] = e.pages, seat = a.live.seat; assert.ok(held(e, seat)); a.sleeps = e.now + 4000; e.run(3); assert.equal(held(e, seat), null); assert.ok(held(e, b.live.seat)); assert.equal(b.live.state, 'on')
    e.run(3); assert.deepEqual([a.live.state, a.live.seat], ['on', seat]); assert.ok(held(e, seat), 'the hands count again'); together(e); assert.ok(a.live.ahead < 20)
  })
  test(`${sport}: whatever somebody sends, it is their own hands or nothing`, () => {
    const e = new Evening(rules, { people: 3 }).run(3), [a, b, liar] = e.pages, rnd = dice(9), seat = liar.live.seat, p = e.room.people.get(liar.id); liar.play = null; const junk = [null, 5, 'x', [], {}, NaN, 1e300, -1, [[1e9, 1e9, 1e9]], { x: 1 }]
    const some = () => junk[rnd() * junk.length | 0], t = () => e.room.tick + (rnd() * 600 - 300 | 0)
    e.run(6, () => { if (rnd() < 0.2) e.hear(liar, { op: ['h', 'h', 'h', 'mood', 'seat', 'more', 'less'][rnd() * 7 | 0], k: rnd() < 0.5 ? t() : some(), r: rnd() < 0.5 ? t() + 1e6 : some(), seat: rnd() < 0.5 ? a.live.seat : some(), l: rnd() < 0.2 ? some() : Array.from({ length: rnd() * 40 | 0 }, () => rnd() < 0.2 ? some() : [t(), rnd() < 0.3 ? some() : [900, -1e9, 4095, 7], [some(), some()]]) }) })
    for (const h of e.room.hands) if (h) assert.deepEqual(rules.clean(h), h); assert.ok(rules.bodies(e.room.game).every(o => [o.x, o.y, o.z].every(Number.isFinite))); assert.ok(p.due.length <= 240); assert.ok(p.got <= p.sent)
    const taken = [...e.room.people.values()].flatMap(q => q.seats); assert.equal(new Set(taken).size, taken.length); assert.ok(e.room.people.get(a.id).seats.includes(a.live.seat)); assert.ok(p.seats.every(s => rules.sides[s] !== undefined), `${seat} → ${p.seats}`); together(e, [a, b])
  })
  test(`${sport}: the line breaks: robots go on, and when it is back everybody has their seat again`, () => {
    const e = new Evening(rules, { people: 2 }).run(4), [a, b] = e.pages, seat = a.live.seat, states = []; a.live.onstate = s => states.push(s)
    a.up = false; a.club.tell('line', false); e.room.away(e.room.people.get(a.id)); assert.equal(a.live.state, 'lost'); const from = a.live.tick; e.run(2); assert.ok(a.live.tick > from + 100, 'the game goes on alone'); assert.equal(a.live.result, null); assert.deepEqual(b.live.people.map(p => p.id), [b.id])
    a.up = true; a.club.tell('line', true); e.run(3); assert.deepEqual(states, ['lost', 'on']); assert.equal(a.live.seat, seat); assert.deepEqual(b.live.people.map(p => p.id).sort(), [a.id, b.id]); together(e)
  })
  test(`${sport}: a line that is too slow for all of it: words are left out, never piled up, and then it is the same game again`, () => {
    const e = new Evening(rules, { people: 2, lost: 0 }).run(3), [a, b] = e.pages; a.full = true; const words = a.down.words; e.run(1.5); assert.ok(a.down.words - words <= 1); a.full = false; e.run(3); assert.equal(a.live.state, 'on'); together(e); assert.equal(sure(b).endsWith(sure(a).slice(-60)), true, `${sure(a)}\n${sure(b)}`)
  })
  test(`${sport}: a busy server that looks three times a second: nobody leaps, and nobody runs away from it`, () => {
    const e = new Evening(rules, { people: 2, trip: 40, beat: () => 320 }); let most = 0; e.run(LONG, () => { if (e.now > 2000) for (const { live } of e.pages) most = Math.max(most, live.tick - live.done) }); assert.ok(e.room.tick > LONG * 60 - 25, `${e.room.tick} steps in ${LONG} s`)
    assert.ok(most < 45, `${most} steps ahead`); for (const { live } of e.pages) assert.ok(Math.abs(live.early - 2.8) < 4, `${live.early} steps early`); assert.deepEqual(e.leaps(0.6).filter(l => l[2] < rules.seats).map(l => l.join(' ')), []); assert.equal(e.wrongs, 0)
  })
  test(`${sport}: a server that has not enough time: everybody plays as slowly as it does`, () => {
    const e = new Evening(rules, { people: 2, trip: 40, speed: 0.7 }); let most = 0; e.run(LONG, () => { for (const { live } of e.pages) most = Math.max(most, live.tick - live.done) }); assert.ok(most < 45, `${most} steps ahead`); together(e); e.speed = 1; e.run(4); for (const { live } of e.pages) assert.ok(live.tick - live.done < 15, 'and then as before')
  })
  test(`${sport}: nobody answers any more: the page says so, asks again, and is back by itself`, () => {
    const e = new Evening(rules, { people: 2 }).run(3), [a] = e.pages, hear = e.hear; e.hear = function (page, m) { if (page !== a) hear.call(this, page, m) }; a.full = true; e.run(3.2); assert.equal(a.live.state, 'lost'); e.hear = hear; a.full = false; a.live.ask(); e.run(2); assert.equal(a.live.state, 'on'); together(e); a.live.close(); e.pages[1].live.close()
  })
  test(`${sport}: two at one screen sit side by side, and both hands play`, () => {
    const e = new Evening(rules, { people: 2 }).run(2), [a, b] = e.pages; assert.equal(a.live.more(), true); e.run(1); const [one, two] = a.live.seats; assert.equal(a.live.seats.length, 2); assert.equal(rules.sides[one], rules.sides[two]); assert.ok(held(e, one) && held(e, two)); assert.deepEqual(b.live.people.filter(p => p.id === a.id).map(p => p.name), [a.id, `${a.id} 2`]); together(e)
    a.live.less(); e.run(1); assert.equal(a.live.seats.length, 1); assert.equal(held(e, two), null); a.live.sit(two); e.run(1); assert.deepEqual(a.live.seats, [two]); a.live.sit(b.live.seat); e.run(1); assert.deepEqual(a.live.seats, [two], 'somebody sits there'); together(e)
  })
  test(`${sport}: alone it is the same, without a server`, () => {
    const live = new Live(rules, { seed: 5, seats: [] }), dt = 1 / 60; let ended = 0; live.onresult = () => ended++; for (let t = 0; t < 60 * 60 * 12 && !ended; t++) { live.update(dt) } assert.equal(live.state, 'alone'); assert.equal(ended, 1); assert.equal(live.result.coins, 0); assert.equal(live.result.score.length, 2)
  })
}
