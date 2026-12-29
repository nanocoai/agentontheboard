// SPDX-License-Identifier: Apache-2.0
// "Try it" (web/clubs/demo): the club that lives in the page. Does it answer as a club's server does, is its story whole, does it stay small?
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { MadeUp } from '../demo/club.js'
import { Club } from '../public/club/club.js'
import { Link } from '../../public/link/link.js'
import { fits } from '../../test/fits.mjs'
import * as line from '../public/play/line.js'
import { Live } from '../public/play/live.js'
import { rules as padel } from '../public/play/padel.js'
import { rules as soccer } from '../public/play/soccer.js'
const RULES = { padel, soccer }
const SPEC = JSON.parse(readFileSync(new URL('../../../spec/v0/feed.schema.json', import.meta.url), 'utf8')), right = feed => assert.deepEqual(fits(feed, SPEC), [])
async function visit(sport, { calm = false, start = '2026-05-06T18:00:00Z' } = {}) {
  const { HOUSE } = await import(`../demo/house-${sport}.js`); let t = Date.parse(start); const due = [], club = new MadeUp(HOUSE, { calm, play: { rules: RULES[sport], line }, now: () => t, later: (s, f) => due.push([t + s * 1000, f]) }), link = new Link({ fetch: club.fetch, WebSocket: club.WebSocket, origin: 'http://localhost' }), rest = () => new Promise(r => setTimeout(r, 2))
  await link.open(); await rest(); await rest(); const see = new Club(link), run = async s => { const end = t + s * 1000; for (;;) { due.sort((a, b) => a[0] - b[0]); if (!due.length || due[0][0] > end) break; const [when, f] = due.shift(); t = Math.max(t, when); f(); await rest() } t = end }; return { club, link, see, run, rest, go: () => club.begin() }
}
for (const sport of ['padel', 'soccer']) {
  test(`${sport}: its feed fits the open spec, before, in and after the story`, async () => {
    const v = await visit(sport); try { assert.equal(v.link.state, 'live'); assert.equal(v.see.sport, sport); assert.equal(v.see.me, 'you'); right(v.club.feed()); v.go(); await v.run(5); right(v.club.feed()); await v.run(400); right(v.club.feed()); v.club.plays(0); await v.run(60); right(v.club.feed()); await v.run(400); right(v.club.feed()); assert.ok(v.see.played.length >= 3) } finally { v.link.end('gone') }
  })
  test(`${sport}: a friend asks, the visitor believes it, tells the club, the tank is full, everybody flies and gets the gift`, async () => {
    const v = await visit(sport), { see } = v, sparks = []; see.on('spark', s => sparks.push(s)); try {
      v.go(); await v.run(2); const [w] = see.waiting; assert.equal(w.person, 'ben'); assert.equal(see.tank.ready, false); assert.equal((await see.launch()).error.code, 'locked'); assert.equal((await see.approve(w.thread)).ok, true); await v.rest(); assert.deepEqual(sparks.at(-1), { person: 'ben', minutes: 28 }); assert.equal(see.waiting.length, 0); assert.equal(see.tank.goal - see.tank.fuel, 8)
      const had = see.purse.coins, r = await see.tellClub({ minutes: 15, kind: 'walking', text: 'To the shop and back' }); assert.deepEqual([r.ok, r.state], [true, 'held']); await v.run(4); assert.equal(see.purse.coins, had + 10); assert.equal(see.moved().today.counted, 10); assert.ok(see.tank.ready); assert.deepEqual(sparks.at(-1), { person: 'you', minutes: 10 })
      assert.equal((await see.launch()).ok, true); await v.rest(); assert.equal(see.tank.phase, 'countdown'); await v.run(14); assert.equal(see.tank.number, 4); assert.equal(see.tank.flown[0].number, 3); assert.equal(see.purse.coins, had + 25); assert.ok(see.tank.share < 0.2)
    } finally { v.link.end('gone') }
  })
  test(`${sport}: the shop: it says no in the server's words, and what is bought is worn`, async () => {
    const v = await visit(sport, { calm: true }), { see } = v; try {
      const { things } = see.shop, buy = things.find(t => t.can === 'buy' && t.slot !== 'shelf'), dear = things.find(t => t.can === 'poor'), high = things.find(t => t.can === 'level'); assert.ok(buy, 'something to buy at once'); assert.ok(dear, 'something to save for'); assert.ok(high, 'something for a higher level'); assert.equal((await see.buy(dear.id)).error.code, 'not_enough_coins'); assert.equal((await see.buy(high.id)).error.code, 'level_too_low'); const { coins } = see.purse
      assert.equal((await see.buy(buy.id)).ok, true); await v.rest(); assert.equal(see.purse.coins, coins - buy.price); assert.ok(see.thing(buy.id).on, 'it is on at once'); assert.equal((await see.wear(buy.id, false)).ok, true); await v.rest(); assert.ok(!see.thing(buy.id).on)
      assert.equal((await see.practice()).ok, true); await v.rest(); assert.equal(see.fixture.live.kind, 'practice'); assert.equal(see.fixture.live.score, undefined, 'nobody hears the result before the end'); assert.equal((await see.practice()).error.code, 'locked')
    } finally { v.link.end('gone') }
  })
}
// ---- the court that lives in the page (demo/court.js), with the page's own side of a live game
// so many seconds of play: the page's pictures and the court's clock go on together
const plays = async (v, live, s, each = () => {}) => { for (let i = 0; i < s * 20; i++) { each(i); live.update(1 / 20); await v.run(1 / 20) } }
for (const sport of ['padel', 'soccer']) test(`${sport}: the visitor plays with the club: friends come one by one, everybody sees the same game, and the seats are free again`, async () => {
  const v = await visit(sport, { calm: true }), { see, club } = v, live = new Live(RULES[sport], { club: see, room: 'open' }), who = () => live.people.map(p => p.id).sort(); let most = 0; try {
    assert.equal(await live.open(), true, 'there is a place'); await v.rest(); assert.deepEqual([live.state, who(), see.courts.map(c => [c.id, c.mine])], ['on', ['you'], [['open', true]]]); right(club.feed())
    await plays(v, live, 10, i => { live.hands[0] = { x: Math.sin(i / 7), z: Math.cos(i / 9), hit: i % 9 === 0 } }); assert.equal(live.state, 'on', 'the line holds'); assert.ok(who().includes('ben') && who().includes('cleo'), `friends came: ${who()}`)
    const side = id => RULES[sport].sides[live.people.find(p => p.id === id).seat]; assert.equal(side('ben'), side('you'), 'Ben plays beside the visitor'); assert.notEqual(side('cleo'), side('you'), 'and Cleo against them'); assert.deepEqual(see.courts[0].people.map(p => p.id).sort(), who())
    await plays(v, live, 12, i => { live.hands[0] = { x: Math.sin(i / 5), z: Math.cos(i / 6), hit: i % 11 === 0 }; most = Math.max(most, live.wrong) }); assert.ok(most < 0.3, `the page is right about the game: ${most}`); assert.ok(Math.abs(live.tick - club.courts.room.tick) < 12, 'page and court are at the same step'); right(club.feed())
    live.close(); await v.rest(); assert.deepEqual([club.courts.room, see.courts], [null, []]); await v.run(30); assert.equal(club.courts.room, null, 'and nobody comes onto a court that is not there')
  } finally { live.close(); v.link.end('gone') }
})
test('padel: two at one screen, another seat, and a second game after the first', async () => {
  const v = await visit('padel', { calm: true }), { see, club } = v; let live = new Live(padel, { club: see, room: 'open', count: 2, side: 1 }); try {
    await live.open(); await v.rest(); assert.deepEqual(live.people.map(p => padel.sides[p.seat]), [1, 1], 'both on the side they asked for'); live.less(); await v.run(0.2); await plays(v, live, 0.3); assert.equal(live.seats.length, 1); const free = padel.sides.findIndex((s, i) => s === 0 && !live.people.some(p => p.seat === i)); live.sit(free); await plays(v, live, 0.3); assert.deepEqual(live.seats, [free]); live.close()
    live = new Live(padel, { club: see, room: 'open' }); assert.equal(await live.open(), true); await plays(v, live, 2); assert.equal(live.state, 'on')
  } finally { live.close(); v.link.end('gone') }
})
test('padel: a match for coins: Ben says yes, comes, and the winner has them; it counts once', async () => {
  const v = await visit('padel', { calm: true }), { see, club } = v; let live; try {
    const had = see.purse.coins; assert.equal((await see.challenge('ben', 10)).ok, true); await v.rest(); assert.equal(see.bets[0].way, 'out'); assert.equal((await see.challenge('eve', 5)).ok, false, 'one question at a time'); await v.run(3); const [b] = see.bets; assert.deepEqual([b.way, b.other, b.stake], ['on', 'ben', 10]); right(club.feed())
    live = new Live(padel, { club: see, room: b.room }); const open = live.open(); await v.rest(); assert.deepEqual([live.state, live.why], ['joining', 'waiting']); await v.run(3); assert.equal(await open, true); await v.rest(); assert.deepEqual(live.people.map(p => [p.id, padel.sides[p.seat]]).sort(), [['ben', 1], ['you', 0]])
    const { room } = club.courts; for (let i = 0; i < 3000 && !room.result; i++) room.run(500); assert.ok(room.result, 'the match ends'); await v.rest(); const won = room.result.side === 0; assert.equal(live.result.coins, won ? 10 : -10); assert.equal(see.purse.coins, had + (won ? 10 : -10)); assert.equal(see.bets.length, 0); assert.equal(club.results.length, 1); assert.equal(see.champion, won ? 'you' : 'ben'); right(club.feed())
    for (let i = 0; i < 3000 && room.result; i++) room.run(500); for (let i = 0; i < 3000 && !room.result; i++) room.run(500); await v.rest(); assert.equal(club.results.length, 1, 'what they play after it is for fun')
  } finally { live?.close(); v.link.end('gone') }
})
test('padel: after the journey a friend asks for a match, and one may say no', async () => {
  const v = await visit('padel'), { see } = v; try { v.go(); await v.run(160); assert.ok(see.tank.ready); assert.equal((await see.launch()).ok, true); await v.run(13); assert.equal(see.bets.length, 0); await v.run(40); const [b] = see.bets; assert.deepEqual([b.way, b.other], ['in', 'eve']); assert.ok(b.stake > 0 && b.stake <= see.purse.coins); right(v.club.feed()); assert.equal((await see.answer(b, false)).ok, true); await v.rest(); assert.equal(see.bets.length, 0); right(v.club.feed()) } finally { v.link.end('gone') }
})
test('a page that stays open for hours stays small, and goes on', async () => { const v = await visit('padel'); try { v.go(); await v.run(3600 * 3); assert.ok(JSON.stringify(v.club.feed()).length < 260_000); assert.ok(v.see.tank.ready || v.see.tank.number > 3); right(v.club.feed()) } finally { v.link.end('gone') } })
// ---- the pages
import { existsSync } from 'node:fs'
import { ABOUT, page } from '../demo/page.mjs'
for (const sport of ['padel', 'soccer']) test(`${sport}: its page is the club's own, names only files that are there, and may ask nobody but its own address`, () => {
  const html = page(sport, readFileSync(new URL(`../public/${sport}.html`, import.meta.url), 'utf8'), { files: '/f/', home: '/home', run: '/run', url: `https://example.org/${sport}/`, image: 'https://example.org/og.jpg' }), named = [...html.matchAll(/(?:href|src|srcset|": )="?\/f\/([^"]+)"|": "\/f\/([^"]+)"/g)].map(m => m[1] ?? m[2]).filter(f => !f.endsWith('/')); assert.ok(named.length >= 7, String(named))
  for (const f of named) assert.ok(['../public/', '../../public/', '../'].some(b => existsSync(new URL(b + f, import.meta.url))), `${f} is not there`); assert.doesNotMatch(html, /(?:href|src|srcset)="(?:\.\/)?(?:assets|engine|padel|soccer|demo|panels)\//, 'every file has its address')
  assert.match(html, /<html lang="en" data-club="(padel|soccer)">/); assert.ok(html.includes(`<title>Try it: ${ABOUT[sport].name}</title>`)); const [, may] = html.match(/Content-Security-Policy" content="([^"]+)"/); assert.match(may, /default-src 'none'/); assert.match(may, /connect-src 'self'(;|$)/); assert.doesNotMatch(may, /unsafe-inline|https?:|\*/); assert.ok(html.includes('id="madeup"') && html.includes('href="/run"') && html.includes('noindex'))
})
