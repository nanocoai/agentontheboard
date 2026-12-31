// SPDX-License-Identifier: Apache-2.0
// The things of the shop: every outfit has its clothes, its line of text, its picture and its price; the tailor sews each of them for
// every body; the dice never spend more than somebody has. No browser.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COSTUMES } from '../public/office/costumes.js'
import { BONE, Suit, thin } from '../public/office/tailor.js'
import { WARDROBE } from '../public/office/wardrobe.js'
import { dice } from '../public/screens/dice.js'
import { shelves, tops, where } from '../public/screens/shelves.js'
const YAML = readFileSync(new URL('../../server/catalog/default.yaml', import.meta.url), 'utf8'), BODIES = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky']

test('an outfit in the shop is an outfit in the wardrobe: clothes, a line of text, a picture', () => {
  const sold = [...YAML.matchAll(/\{ id: ([\w-]+),[^}]*slot: outfit, price: (\d+), level_min: (\d+), rarity: (\w+)/g)].map(m => ({ id: m[1], price: +m[2], level: +m[3], rarity: m[4] })), ids = sold.map(s => s.id).sort()
  assert.ok(ids.length >= 14); assert.deepEqual(ids, Object.keys(COSTUMES).sort()); assert.deepEqual(ids, Object.keys(WARDROBE).sort())
  for (const id of ids) { assert.ok(existsSync(new URL(`../public/assets/items/pics/${id}.webp`, import.meta.url)), `a picture of ${id}`); const text = WARDROBE[id]; assert.ok(text.length <= 40 && /[.!?]$/.test(text), `one short line: ${text}`) }
  // what costs more is rarer, as everywhere in the shop
  const span = { common: [15, 45], rare: [45, 95], epic: [100, 175], legendary: [220, 380] }; for (const s of sold) { const [a, b] = span[s.rarity]; assert.ok(s.price >= a && s.price <= b, `${s.id} costs ${s.price}`) }
})

test('the tailor sews every outfit for every body: no broken number, not too heavy, and nothing below the floor', () => {
  // (of the robot itself one corner at each bone is enough here)
  const names = Object.keys(BONE), n = names.length * 3, base = { names, pos: new Float32Array(n * 3).fill(0.5), nrm: new Int8Array(n * 4), jnt: Uint8Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : Math.floor(i / 12)), wgt: Uint8Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 255), tint: new Uint8Array(n * 4), surf: new Uint8Array(n * 4), idx: Uint32Array.from({ length: n }, (_, i) => i) }
  Object.keys(COSTUMES).forEach((what, k) => { for (const id of [BODIES[k % 6], BODIES[(k + 3) % 6]]) {
    const t = new Suit(id, { fine: 0.4 }); COSTUMES[what].make(t); const suit = t.finish(base), corners = suit.pos.length / 3, name = `${what} for ${id}`; assert.ok(suit.pos.every(Number.isFinite), `${name}: a place that is no number`); assert.ok(suit.idx.length / 3 > 800 && suit.idx.length / 3 < 24000, `${name}: ${suit.idx.length / 3} triangles`)
    let low = 9, high = 0, far = 0; for (let i = 0; i < corners; i++) { low = Math.min(low, suit.pos[i * 3 + 1]); high = Math.max(high, suit.pos[i * 3 + 1]); far = Math.max(far, Math.abs(suit.pos[i * 3]), Math.abs(suit.pos[i * 3 + 2])) } assert.ok(low > -0.03 && high < 2.75 && far < 1.35, `${name}: from ${low.toFixed(2)} to ${high.toFixed(2)}, ${far.toFixed(2)} wide`)
    assert.ok(suit.idx.every(i => i < corners)); const small = thin(suit, 0.13, { least: 0.16, plain: true }); assert.ok(small.idx.length < suit.idx.length * 0.75, `${name}: far away it is lighter: ${small.idx.length} of ${suit.idx.length}`)
  } })
})

const shop = { catalog: [['ghost', 'outfit', 40], ['king', 'outfit', 320, 4], ['cap', 'hat', 25], ['crown', 'hat', 240, 4], ['cape', 'back', 95, 2], ['ring', 'aura', 35], ['turtle', 'pet', 35], ['chicken', 'smack', 20], ['duck', 'desk', 15]].map(([id, slot, price, level_min = 1]) => ({ id, name: id, slot, price, level_min })) }, some = (who, how = {}) => { let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; return Array.from({ length: 300 }, () => dice(shop, who, { rnd, ...how })) }
test('the dice: a whole set, never dearer than what somebody has, nothing from a level they have not reached, one thing in each place', () => {
  for (const coins of [60, 100, 169, 400]) for (const r of some({ coins, level: 2 })) { assert.ok(r.price <= coins, `${r.price} of ${coins}`); assert.ok(r.set.every(i => i.level_min <= 2)); assert.equal(new Set(r.set.map(i => i.slot)).size, r.set.length); assert.ok(['outfit', 'hat'].includes(r.set[0].slot)); assert.ok(r.set.every(i => i.slot !== 'desk')); if (r.set[0].slot === 'outfit') assert.ok(!r.set.some(i => ['hat', 'back'].includes(i.slot)), 'an outfit brings its own hat') }
  const sets = new Set(some({ coins: 400, level: 4 }).map(r => r.set.map(i => i.id).join())); assert.ok(sets.size > 12, `${sets.size} different ones`)
})
test('the dice: what is mine costs nothing; who can pay for nothing sees a dream and its price; not the same twice', () => {
  const mine = some({ coins: 0, level: 4, inventory: { owned: ['ghost', 'cap', 'turtle'] } }); assert.ok(mine.every(r => r.price === 0 && r.set.every(i => ['ghost', 'cap', 'turtle'].includes(i.id))))
  const dream = some({ coins: 5, level: 1 }); assert.ok(dream.every(r => r.price > 5 && r.set.every(i => i.level_min === 1))); assert.ok(some({ coins: 400, level: 4 }, { last: ['ghost'] }).every(r => !r.set.some(i => i.id === 'ghost')), 'another outfit than the last one'); assert.equal(dice({ catalog: [] }, { coins: 50 }), null)
})

test('four words at the top, and every thing of the catalogue is under one of them', () => {
  const tabs = [...YAML.matchAll(/^  - \{ id: ([a-z]+), name: ([^,}]+)( \}|, icon)/gm)].map(m => ({ id: m[1], name: m[2].trim() })), catalog = [...YAML.split('\nupgrades:')[0].matchAll(/^  - \{ id: ([\w-]+),(.*)\}/gm)].filter(m => m[2].includes('tab: ')).map(m => ({ id: m[1], tab: /tab: (\w+)/.exec(m[2])[1], slot: /slot: (\w+)/.exec(m[2])?.[1], price: +/price: (\d+)/.exec(m[2])[1], sport: /themes: \[(?!.*office)/.test(m[2]) })).filter(i => !i.sport)
  const feed = { office: {}, shop: { tabs, catalog, upgrades: [{}] }, collectibles: { cards: [{}] }, rooms: [{}] }, l = tops(feed); assert.deepEqual(l.map(t => t.name), ['Wear', 'Desk', 'For pings', 'Office']); assert.deepEqual(l.at(-1).l, ['upgrades', 'rooms', 'cards'])
  const under = l.slice(0, 3).flatMap(t => t.l).flatMap(q => q.l.map(i => i.id)); assert.equal(under.length, catalog.length); assert.equal(new Set(under).size, catalog.length); assert.ok(catalog.length >= 70, `${catalog.length} things`); for (const q of shelves(feed.shop)) assert.ok(q.l.every((i, k) => !k || i.price >= q.l[k - 1].price), `${q.name}: the cheapest first`)
  // an office may close a part of it, and one may sell only cards
  assert.deepEqual(tops({ ...feed, office: { features: { shop: false } } }).map(t => t.id), ['office']); assert.deepEqual(tops({}), [])
  assert.deepEqual([where('hats'), where('workshop'), where(undefined, 'rooms'), where(undefined, 'things'), where()], [{ tab: 'wear', shelf: 'hats' }, { tab: 'office', shelf: 'upgrades' }, { tab: 'office', shelf: 'rooms' }, { tab: 'wear', shelf: null }, null])
})
