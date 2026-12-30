// SPDX-License-Identifier: Apache-2.0
// What the office of "Walk in" (web/demo) has from a real one: its rules, its levels and its shops, as the Office Server sends
// them. Writes web/demo/house.js from the test office (web/dev/office.yaml), which it makes for a moment in its own memory. Run
// it again when the rules or the shops change (Node 24; a test of the server says so too):
//   node web/tools/demo-house.mjs [--check]
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const file = f => fileURLToPath(new URL(f, import.meta.url)), OUT = file('../demo/house.js'), [{ loadConfig }, { Office }, { snapshot }] = await Promise.all(['config', 'office', 'feed'].map(f => import(`../../server/src/${f}.ts`)))
process.env.OFFICE_DEMO_SECRET ??= 'nobody sends anything here'; const dataDir = mkdtempSync(join(tmpdir(), 'demo-house-')), one = new Office(loadConfig(file('../dev/office.yaml')), { dataDir }), feed = snapshot({ office: one, viewer: { person: null, member: false, admin: false }, base: 'http://localhost', now: Date.now() })
one.close(); rmSync(dataDir, { recursive: true }); const { office, shop, rooms, collectibles } = JSON.parse(JSON.stringify(feed))
// the shop of an office: not the rackets and the kit of the sport clubs, nor what is locked for whoever asked (office.js says that itself)
const always = ({ locked, lock_reason, ...i }) => i, here = shop.catalog.filter(i => i.slot).map(always), tabs = shop.tabs.filter(t => t.id === 'office' || here.some(i => i.tab === t.id))
const house = { office: { levels: office.levels, currency: office.currency, rules: office.rules }, shop: { tabs, desk: shop.desk, room_days_max: shop.room_days_max, catalog: here, homes: { ...shop.homes, things: shop.homes.things.map(always) }, upgrades: shop.upgrades.map(({ id, item, name, goal }) => ({ id, item, name, goal })) }, rooms: rooms.map(({ id, price_per_day, level_min }) => ({ id, price_per_day, level_min })), collectibles: { cards: collectibles.cards.map(({ owner, at, ...c }) => c), rules: collectibles.rules } }
const lines = o => JSON.stringify(o, null, 1).replace(/\n\s+(?=[^\s[{])/g, ' ').replace(/\n\s*([\]}])/g, ' $1'), text = `// SPDX-License-Identifier: Apache-2.0\n// The rules, levels and shops of a real office, as its server sends them. Written by tools/demo-house.mjs: do not change it by hand.\nexport const HOUSE = ${lines(house)}\n`
if (process.argv.includes('--check')) { if (readFileSync(OUT, 'utf8') !== text) { console.error('web/demo/house.js is old: run node web/tools/demo-house.mjs'); process.exit(1) } console.log('web/demo/house.js is as the office says') } else { writeFileSync(OUT, text); console.log(`web/demo/house.js: ${here.length} things, ${shop.homes.things.length} for a room, ${house.shop.upgrades.length} upgrades, ${house.collectibles.cards.length} cards, ${text.length} bytes`) }
