// SPDX-License-Identifier: Apache-2.0
// "Walk in" (web/demo): the office that lives in the page. Does it answer as an Office Server does, is its story whole, does it
// stay small, and does its page name only files that are there? The line to it is the tower's own (public/link/link.js).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { HOUSE } from '../demo/house.js'
import { ASKS, FOLK, MINE, WORK, TEAMS } from '../demo/folk.js'
import { planOf } from '../public/house/plan.js'
import { Office } from '../demo/office.js'
import { page } from '../demo/page.mjs'
import { Link } from '../public/link/link.js'
import { fits } from './fits.mjs'
const at = path => new URL(path, import.meta.url), read = path => readFileSync(at(path), 'utf8'), SPEC = JSON.parse(read('../../spec/v0/feed.schema.json')), HTML = read('../public/index.html')
// an office with a clock that the test holds, and somebody who came in. The day is a fixed one: the office's past depends on the hour
async function visit({ start = '2026-05-06T12:00:00Z', calm = false } = {}) {
  let t = Date.parse(start); const due = [], heard = [], office = new Office({ calm, now: () => t, later: (s, f) => due.push([t + s * 1000, f]) }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: 'http://localhost' }), rest = () => new Promise(r => setTimeout(r)); link.on('event', e => heard.push(e))
  const run = async (s, each) => { const end = t + s * 1000; for (;;) { due.sort((a, b) => a[0] - b[0]); if (!due.length || due[0][0] > end) break; const [when, f] = due.shift(); t = Math.max(t, when); f(); await rest(); each?.() } t = end }
  await link.open(); await rest(); await rest(); return { office, link, run, heard, rest, walk: () => { link.walk(true); link.step({ f: 1, p: [0, 0, 0, 0], do: 'stand' }) }, act: async (type, more) => { const r = await link.act(type, more); await rest(); return r }, get now() { return t } }
}
const right = feed => assert.deepEqual(fits(feed, SPEC), []), coins = v => v.link.coins

test('its feed fits the open spec: when one comes in, with somebody waiting, and after a flight', async () => {
  const v = await visit(); try {
    assert.equal(v.link.state, 'live'); assert.equal(v.link.me, 'you'); assert.equal(v.link.feed.people.length, FOLK.length); for (const { history } of Object.values(v.link.feed.scores)) for (const l of history) assert.ok('xp' in l !== 'coins' in l, 'a line has points or coins, as a real one has'); right(v.office.feed()); right(v.link.feed)
    v.walk(); await v.run(6); assert.equal(v.link.feed.waits.length, 1); right(v.link.feed); await v.act('reply', { wait: v.link.feed.waits[0].id, choice: 'yes' }); await v.run(8); await v.act('launch'); right(v.office.feed()); await v.run(20); assert.equal(v.link.feed.flight.flown[0].number, 4); right(v.link.feed)
    for (const [type, more] of [['buy', { item: 'cap' }], ['donate', { upgrade: 'espresso-bar', coins: 20 }], ['hello', { person: 'mila', coins: 5 }], ['ask_why', { text: 'Why?' }], ['request', { text: 'A second slide' }], ['buy', { item: 'rubber-duck' }], ['show', { item: 'rubber-duck' }]]) assert.equal((await v.act(type, more)).ok, true, type); right(v.link.feed); await v.run(600); right(v.link.feed)
  } finally { v.link.end('gone') }
})
test('the story: a colleague asks, the answer brings the last litres, the button works, everybody gets the gift', async () => {
  const v = await visit(); try {
    const { goal, fuel, number } = v.link.feed.flight; assert.ok(fuel < goal && goal - fuel <= 12, 'the tank is nearly full'); assert.equal((await v.act('launch')).error.code, 'locked'); await v.run(30); assert.equal(v.link.feed.waits.length, 0, 'nobody asks before one stands in the tower')
    v.walk(); await v.run(3); const [w] = v.link.feed.waits; assert.deepEqual([w.from, w.to, w.reply.options], ['ben', ['you'], ['yes', 'no', 'message']]); await v.run(4); assert.equal(v.link.feed.flight.ready, false); const had = coins(v)
    assert.equal((await v.act('reply', { wait: w.id, choice: 'yes' })).ok, true); assert.equal(v.link.feed.waits.length, 0); assert.equal(coins(v), had + 2); const mine = v.heard.find(e => e.actor === 'you'); assert.equal(mine.kind, 'fast_answer'); assert.equal(mine.text, 'Answered in 2 min')
    await v.run(4); assert.equal(v.link.feed.flight.ready, true); assert.equal(v.link.feed.flight.fuel, goal); assert.ok(v.heard.some(e => e.kind === 'merged' && e.actor === 'ben'))
    assert.equal((await v.act('launch')).ok, true); const { next } = v.link.feed.flight, left = Date.parse(next.at) - v.now; assert.equal(next.by, 'you'); assert.ok(left >= 12_000 && left < 13_000 && Date.parse(next.at) % 1000 === 0, 'twelve seconds, on a whole one'); assert.equal((await v.act('launch')).ok, true); assert.equal(v.link.feed.flight.next.at, next.at, 'a second press changes nothing')
    await v.run(14); const f = v.link.feed.flight; assert.equal(f.number, number + 1); assert.equal(f.next, null); assert.equal(f.flown[0].number, number); assert.ok(f.flown[0].crew.includes('you') && !f.flown[0].crew.includes('theo'), 'who sleeps stays at home'); assert.equal(f.ready, false); assert.equal(v.heard.find(e => e.kind === 'launched').subject.ref, `flight-${number}`); assert.ok(coins(v) >= had + 2 + 15)
  } finally { v.link.end('gone') }
})
for (const [choice, more] of [['no', {}], ['message', { text: 'Tomorrow' }], [null, {}]]) test(`the tank gets full after ${choice ? `the answer "${choice}"` : 'no answer at all'}, and what Ben has does not go out`, async () => {
  const v = await visit(); try {
    v.walk(); await v.run(6); const [w] = v.link.feed.waits; if (choice) await v.act('reply', { wait: w.id, choice, ...more }); await v.run(choice ? 7 : 120); assert.equal(v.link.feed.flight.ready, true); assert.ok(!v.heard.some(e => e.actor === 'ben' && e.subject?.title === 'Checkout in one step'))
    if (!choice) { await v.act('reply', { wait: w.id, choice: 'yes' }); await v.run(4); assert.ok(v.heard.some(e => e.actor === 'ben' && e.subject?.title === 'Checkout in one step'), 'a late yes counts too') }
  } finally { v.link.end('gone') }
})
test('it says no where an office says no, in the same words', async () => {
  const v = await visit({ calm: true }); try {
    const no = async (type, more, code) => { const r = await v.act(type, more); assert.equal(r.ok, false, type); assert.equal(r.error.code, code, `${type}: ${r.error.message}`) }, yes = async (type, more) => { const r = await v.act(type, more); assert.equal(r.ok, true, `${type}: ${r.error?.message}`); assert.equal(r.coins, coins(v)); return r }
    await no('buy', { item: 'crown' }, 'level_too_low'); await no('buy', { item: 'nothing' }, 'not_found'); await no('wear', { item: 'cape' }, 'forbidden'); await no('show', { item: 'bonsai' }, 'forbidden'); await no('hello', { person: 'ben' }, 'invalid'); await no('hello', { person: 'mila', coins: 51 }, 'invalid'); await no('buy_collectible', { card: 'card-01' }, 'not_enough_coins'); await no('buy_collectible', { card: 'card-s2-01' }, 'season_locked'); await no('rent_room', { room: 'any' }, 'level_too_low'); await no('reply', { wait: 'w_1', choice: 'yes' }, 'not_found'); await no('request', { text: ' ' }, 'invalid'); await no('delete_everything', {}, 'invalid')
    const had = coins(v); await yes('buy', { item: 'cap' }); assert.equal(coins(v), had - 25); assert.equal(v.link.person('you').avatar.worn.hat, 'cap', 'it is on at once'); await no('buy', { item: 'cap' }, 'already_owned'); await yes('unwear', { slot: 'hat' }); assert.equal(v.link.person('you').avatar.worn.hat, undefined); await yes('wear', { item: 'cap' })
    for (const item of ['rubber-duck', 'lava-lamp', 'book-stack', 'bonsai']) await yes('buy', { item }); for (const item of ['rubber-duck', 'lava-lamp', 'book-stack']) await yes('show', { item }); await no('show', { item: 'bonsai' }, 'invalid'); await yes('hide', { item: 'lava-lamp' }); await yes('show', { item: 'bonsai' }); assert.deepEqual(v.link.feed.shop.inventory.you.shown, ['rubber-duck', 'book-stack', 'bonsai']); assert.deepEqual(v.link.person('you').avatar.worn, { hat: 'cap' }, 'nobody wears a bonsai'); await no('wear', { item: 'bonsai' }, 'invalid'); await no('show', { item: 'cap' }, 'invalid')
    await yes('hello', { person: 'mila', coins: 5 }); assert.equal(v.link.feed.scores.mila.coins, 105); await no('hello', { person: 'mila', coins: 5 }, 'invalid'); for (let i = 0; i < 5; i++) await yes('ask_why', { text: 'Why?' }); await no('ask_why', { text: 'Why?' }, 'rate_limited')
  } finally { v.link.end('gone') }
})
test('the last coins for the espresso bar build it, and the team hears who gave them', async () => {
  const v = await visit({ calm: true }); try { const bar = () => v.link.feed.shop.upgrades.find(u => u.id === 'espresso-bar'), { goal, funded } = bar(); assert.equal(goal - funded, 20); assert.equal((await v.act('donate', { upgrade: 'espresso-bar', coins: 50 })).ok, true); assert.equal(bar().funded, goal); assert.equal(bar().done, true); assert.match(v.heard.at(-1).text, /^You gave 20 coins and unlocked Espresso bar for the office!$/) } finally { v.link.end('gone') }
})
test('a page that stays open for hours stays small, and the tank fills again in minutes', async () => {
  const v = await visit(); try {
    v.walk(); await v.run(6); await v.act('reply', { wait: v.link.feed.waits[0].id, choice: 'yes' }); await v.run(6); await v.act('launch'); await v.run(14); let minutes = 0; while (!v.link.feed.flight.ready && minutes < 30) { await v.run(60); minutes++ } assert.ok(minutes >= 2 && minutes <= 12, `${minutes} minutes`)
    await v.run(6 * 3600); assert.ok(v.heard.length > 1200, 'the office lives'); assert.ok(v.office.events.length <= 401); for (const p of v.office.people) { assert.ok(p.books.lines.length <= 121); assert.ok(p.books.coins >= 0, p.id) } const size = JSON.stringify(v.office.feed()).length; assert.ok(size < 420_000, `${size} bytes`); right(v.office.feed())
  } finally { v.link.end('gone') }
})
test('its rules are those of a real office (server/rules/default.yaml), and its shops only have what one can wear or put down', () => {
  const rules = read('../../server/rules/default.yaml'), levels = [...rules.slice(rules.indexOf('\nlevels:'), rules.indexOf('\nearn:')).matchAll(/\{ xp: (\d+), name: (\w+) \}/g)].map(([, xp, name]) => ({ xp: +xp, name })); assert.deepEqual(HOUSE.office.levels, levels)
  const earn = rules.slice(rules.indexOf('\nearn:')); for (const { id, on, xp } of HOUSE.office.rules.earn) if (xp) { const m = new RegExp(`\\n  ${id}:\\n    on: ${on}\\n(?:    .*\\n)*?    xp: (\\d+)`).exec(earn); assert.ok(m, `server/rules/default.yaml has no ${id}`); assert.equal(xp, +m[1], `${id}: run web/tools/demo-house.mjs`) }
  for (const i of HOUSE.shop.catalog) assert.ok(i.slot, i.id); const known = new Set(HOUSE.shop.catalog.map(i => i.id)); for (const p of FOLK) for (const i of [...Object.values(p.worn), ...(p.shown ?? [])]) assert.ok(known.has(i), `${p.id}: ${i}`)
  for (const a of ASKS) { assert.ok(FOLK.some(p => p.id === a.from)); assert.ok(a.text.length < 200) } for (const kind of [...MINE.map(m => m[0]), ...ASKS.flatMap(a => [a.yes?.[0], a.no?.[0]]).filter(Boolean)]) assert.ok(HOUSE.office.rules.earn.some(r => r.on === kind), kind); assert.equal(new Set(WORK.map(w => w.title)).size, WORK.length)
})
test('the page: made from the office\'s own, every file it names is there, and it may ask nobody but its own address', () => {
  const html = page(HTML, { files: '/tower/abc/', url: 'https://example.com/tower/', image: 'https://example.com/a.jpg' }); assert.ok(!/(?:href|src)="\.\//.test(html) && !html.includes('"./vendor')); assert.ok(!html.includes('/play'))
  const named = [...html.matchAll(/(?:href|src|srcset)="(\/tower\/abc\/[^"]+)"/g), ...html.matchAll(/": "(\/tower\/abc\/[^"]+)"/g)].map(m => m[1].slice('/tower/abc/'.length)); assert.ok(named.length >= 12, String(named.length)); for (const f of named) assert.ok(existsSync(f.startsWith('demo/') ? at(`../${f}`) : at(`../public/${f}`)), f)
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1], hash = s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`, [, map] = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html), blocks = [...html.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/g)].filter(m => !/\ssrc=/.test(m[2])); JSON.parse(map); assert.equal(blocks.length, 5, 'which look, the import map, its first picture, and a soft one for each look'); for (const [, , , text] of blocks) assert.ok(policy.includes(hash(text)), 'the inline blocks are allowed by their hashes'); assert.match(policy, /connect-src 'self';/); assert.ok(!/unsafe-inline|unsafe-eval'(?<!wasm-unsafe-eval')|https?:/.test(policy), policy)
  assert.ok(html.includes('content="noindex"')); assert.ok(!page(HTML, { listed: true }).includes('noindex')); assert.throws(() => page(HTML.replace('<title>The office</title>', '')), /stands 0 times/); assert.throws(() => page(HTML.replace('src="first.webp"', '')), /names 5 first pictures/); for (const id of ['madeup', 'madeup-what', 'madeup-card', 'madeup-title', 'madeup-run', 'madeup-on', 'whose']) assert.equal(html.split(`id="${id}"`).length, 2, id)
})
test('it has the two looks of an office', () => {
  const html = page(HTML); for (const t of ['id="look"', './screens/house.css', 'id="first-tower"', 'id="first-house-day"', 'id="first-house-evening"', '<title>Walk in: The office</title>', "'Walk in: The Tower' : 'Walk in: The office'"]) assert.ok(html.includes(t), t); assert.ok(html.indexOf('screens/house.css') < html.indexOf('demo/demo.css'), 'its own dress comes after the house\'s')
})
test('five teams of fifteen, a floor for each, and most of them at work: as full as the films of the web page', () => {
  const feed = new Office({ calm: true, house: true }).feed(), floors = planOf(feed).floors, by = new Map(FOLK.map(p => [p.id, p])), are = (...l) => FOLK.filter(p => l.includes(p.state)).length; assert.deepEqual(floors.map(f => [f.name, f.seats.filter(Boolean).length]), TEAMS.map(([, name]) => [name, 15]))
  assert.equal(new Set(FOLK.map(p => p.name)).size, FOLK.length, 'nobody is called like somebody else'); assert.ok(are('working') / FOLK.length > 0.7 && are('around') >= 6 && are('away') >= 2 && are('offline') >= 2)
  for (const p of FOLK) { if (p.owner) assert.equal(by.get(p.owner)?.team, p.team, `${p.id} sits beside ${p.owner}`); if (p.state === 'working' && p.id !== 'you') assert.ok(p.doing?.length > 4 && p.doing.length <= 36, `${p.id} works on something, in a few words`); assert.ok(p.id === 'you' || p.state === 'working' || !p.doing, p.id) } assert.equal(FOLK.filter(p => p.owner).length, 20)
})
test('its news tell only of what the visitor finds: the house has no market and no server room', () => {
  const house = new Office({ calm: true, house: true }).feed().whats_new, tower = new Office({ calm: true }).feed().whats_new; assert.deepEqual(house.map(n => n.id), tower.map(n => n.id)); assert.ok(house.every(n => n.title && n.body && !('house' in n) && !('days' in n)) && tower.every(n => !('house' in n)))
  assert.doesNotMatch(JSON.stringify(house), /tower|market|meadow|server room|lobby/i); assert.match(JSON.stringify(tower), /The tower is open/); assert.doesNotMatch(JSON.stringify(ASKS), /tower|market|server room|lobby/i)
})
