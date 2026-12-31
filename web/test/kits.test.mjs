// SPDX-License-Identifier: Apache-2.0
// Big furniture comes in a box, and finished work puts it together (server/src/kits.ts counts it): how the page counts what came and what one has put in
// by hand (web/public/screens/kits.js), what this browser remembers of it, and that the made-up office does as a real one, only faster.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { steeper } from '../demo/builds.js'
import { HOUSE } from '../demo/house.js'
import { Office } from '../demo/office.js'
import { Link } from '../public/link/link.js'
import { arrived, boxed, built, myKits, note, putIn, waiting } from '../public/screens/kits.js'
import { fits } from './fits.mjs'
const SPEC = JSON.parse(readFileSync(new URL('../../spec/v0/feed.schema.json', import.meta.url), 'utf8')), BIG = HOUSE.shop.homes.things.filter(t => t.parts), rest = () => new Promise(r => setTimeout(r))
// my page, as far as this part of it needs one. kits: what the office says; owned: my things
function page(kits, owned = Object.keys(kits ?? {})) {
  const kept = {}, told = []; return { kept, told, settings: { seen: k => kept[k], see(k, v) { kept[k] = v } }, toast: t => told.push(t), link: { me: 'me', feed: { homes: { me: kits ? { kits } : {} }, shop: { homes: { things: BIG }, inventory: { me: { owned } } } } }, says(kits) { this.link.feed.homes = { me: kits ? { kits } : {} } } }
}

test('how far a thing is: what came, less what still lies in the box', () => {
  for (const [came, put, is] of [
    [null, null, null], [[3, 8], null, [3, 8, 0]], [[0, 8], null, [0, 8, 0]], [[3, 8], [1, 8], [1, 8, 2]], [[3, 8], [3, 8], [3, 8, 0]],
    [null, [3, 8], [3, 8, 5]] /* the office is done with it, my hands are not */, [null, [8, 8], null], [[3, 8], [5, 8], [3, 8, 0]] /* work that counts no more takes its part along */
  ]) { const k = built(came, put); assert.deepEqual(k && [k.has, k.needs, k.waits], is, JSON.stringify([came, put])) }
})
test('one thing after the other, and only the first one gets the next part', () => {
  const s = page({ swing: [2, 4], 'duck-pool': [0, 8] }, ['swing', 'duck-pool', 'gong']); s.settings.see('kits me', { gong: [3, 5], swing: [1, 4] })
  assert.deepEqual(myKits(s), [{ id: 'gong', has: 3, needs: 5, waits: 2, next: false }, { id: 'swing', has: 1, needs: 4, waits: 1, next: true }, { id: 'duck-pool', has: 0, needs: 8, waits: 0, next: false }]); assert.equal(waiting(s), 3)
  assert.equal(waiting({ link: { me: null } }), 0); assert.equal(waiting({ link: { me: 'me', feed: {} } }), 0)
})
test('this browser remembers what I put in, and nothing for longer than it has to', () => {
  const s = page({ swing: [2, 4] }), mine = () => s.kept['kits me']
  // the first look: what came before is in its place
  note(s); assert.deepEqual(mine(), { swing: [2, 4] }); assert.equal(waiting(s), 0); s.says({ swing: [4, 5] }); s.says({ swing: [3, 4] }); assert.equal(waiting(s), 1); putIn(s, 'swing'); assert.deepEqual([mine().swing, waiting(s)], [[3, 4], 0])
  // the last part: the office is done with it, I am not. After that nobody has to know
  s.says(null); assert.deepEqual(myKits(s).map(k => [k.id, k.has, k.waits]), [['swing', 3, 1]]); note(s); assert.ok(mine().swing, 'still to do'); putIn(s, 'swing'); assert.deepEqual(myKits(s), []); note(s); assert.deepEqual(mine(), {})
  // bought a second ago: it is in its box before the office says so
  s.link.feed.shop.inventory.me.owned = []; boxed(s, 'gong', 5); assert.deepEqual(myKits(s).map(k => [k.id, k.has, k.needs, k.waits]), [['gong', 0, 5, 0]]); note(s); assert.ok(mine().gong); assert.deepEqual(myKits(s, Date.now() + 16_000), [], 'it never came'); note(s, Date.now() + 16_000); assert.deepEqual(mine(), {})
  s.link.feed.shop.inventory.me.owned = ['gong']; boxed(s, 'gong', 5); s.says({ gong: [0, 5] }); note(s); assert.deepEqual(mine().gong, [0, 5]); s.says({ gong: [1, 5] }); assert.equal(waiting(s), 1)
  // a browser that keeps nothing: everything is in its place at once
  const none = { ...page({ swing: [2, 4] }), settings: { seen: () => undefined, see() {} } }; note(none); assert.deepEqual(myKits(none).map(k => [k.has, k.waits]), [[2, 0]])
})
test('the last part came while I was elsewhere: one line says so, once, and never while I am in my room', () => {
  const s = page({ 'duck-pool': [7, 8] }), says = () => s.told.splice(0).map(t => t.text); note(s); arrived(s); assert.deepEqual(says(), [], 'nothing on the first look')
  s.says(null); arrived(s); assert.deepEqual(says(), ['All parts of “Duck pool” are here. Put them in.']); arrived(s); assert.deepEqual(says(), [])
  s.says({ swing: [3, 4] }); s.link.feed.shop.inventory.me.owned = ['swing']; arrived(s); s.says(null); arrived(s); assert.deepEqual(says(), ['“Dangling pointer” stands in your room.'], 'nothing to put in here: another browser did, or this one keeps nothing')
  for (const more of [{ ui: { at: 'me' } }, { tv: true }]) { const q = Object.assign(page({ swing: [3, 4] }), more); arrived(q); q.says(null); arrived(q); assert.deepEqual(q.told, []) }
})

async function visit({ calm = true, coins = 5000 } = {}) {
  let t = Date.parse('2026-05-06T12:00:00Z'); const jobs = [], office = new Office({ calm, house: true, now: () => t, later: (s, run) => jobs.push({ at: t + s * 1000, run }) }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: 'http://localhost' }); await link.open(); await rest(); await rest(); if (coins) office.gift('you', coins, 'a present')
  return { office, link, kits: () => link.feed.homes.you?.kits, act: async (type, more) => { const r = await link.act(type, more); await rest(); return r }, async run(s) { const end = t + s * 1000; for (;;) { jobs.sort((a, b) => a.at - b.at); if (!jobs.length || jobs[0].at > end) break; const j = jobs.shift(); t = Math.max(t, j.at); j.run(); await rest() } t = end } }
}
test('the made-up office: what the visitor buys comes in parts, and what they or their agent finish puts them in, one thing after the other', async () => {
  const v = await visit(); try {
    await v.act('buy_home', { size: 'container' }); await v.act('buy', { item: 'cactus' }); assert.equal(v.kits(), undefined, 'small things stand at once'); for (const item of ['swing', 'duck-pool']) assert.equal((await v.act('buy', { item })).ok, true); assert.deepEqual(v.kits(), { swing: [0, 4], 'duck-pool': [0, 8] }); assert.deepEqual(fits(v.link.feed, SPEC), [])
    const does = async (...a) => { v.office.done(...a); await rest() }; await does('merged', 'you'); await does('approved', 'beep'); await does('merged', 'ada'); assert.deepEqual(v.kits(), { swing: [2, 4], 'duck-pool': [0, 8] }, 'the work of others builds nothing in here')
    // to answer somebody is work, too
    const w = v.office.asks({ from: 'ben', title: 'Quick review?', text: 'It is two lines.' }); assert.equal((await v.act('reply', { wait: w.id, text: 'yes' })).ok, true); assert.deepEqual(v.kits().swing, [3, 4])
    await does('merged', 'beep'); assert.deepEqual(v.kits(), { 'duck-pool': [0, 8] }); for (let i = 0; i < 8; i++) await does('merged', 'beep'); assert.equal(v.kits(), undefined, 'it stands'); assert.deepEqual(fits(v.link.feed, SPEC), [])
  } finally { v.link.end('gone') }
})
test('the made-up office works faster while the visitor puts something together: eight parts in about a minute', async () => {
  const v = await visit({ calm: false }); try {
    await v.act('buy_home', { size: 'container' }); await v.act('buy', { item: 'duck-pool' }); await v.run(12); const [has] = v.kits()['duck-pool']; assert.ok(has >= 1 && has <= 5, `${has} parts after twelve seconds: something to see, and something to do`); await v.run(50); assert.equal(v.kits(), undefined, 'eight parts in a minute')
    await v.run(10); assert.equal(v.office.hurries, false, 'and then it is as quiet as before')
  } finally { v.link.end('gone') }
})
test('each floor makes the next one more work, up to twice as much, by the rules that the server has', () => {
  assert.equal(HOUSE.office.rules.flight.steeper, 10); assert.deepEqual([0, 1, 2, 5, 10, 40].map(n => steeper(100, n)), [100, 110, 120, 150, 200, 200]); assert.equal(steeper(90, 2), 110); assert.equal(steeper(4000, 10), HOUSE.office.rules.flight.max)
  // what the rules say of furniture: from 100 coins on it comes in parts, and nothing below that
  for (const t of HOUSE.shop.homes.things) assert.equal(t.parts, t.price >= 100 ? Math.min(20, Math.max(3, Math.ceil(t.price / 40))) : undefined, t.id); assert.ok(BIG.length > 20)
})
