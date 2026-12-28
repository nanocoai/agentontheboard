// SPDX-License-Identifier: Apache-2.0
// What the office of "Walk in" (web/demo) has from a real one: its rules, its levels and its shops, as the Office Server sends
// them. Writes web/demo/house.js from a running test office (web/tools/office.sh). Run it again when the rules or the shops change:
//   OFFICE=http://127.0.0.1:8490 node web/tools/demo-house.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const OFFICE = process.env.OFFICE ?? 'http://127.0.0.1:8490', OUT = fileURLToPath(new URL('../demo/house.js', import.meta.url))
const r = await fetch(`${OFFICE}/v0/feed`); if (!r.ok) throw Error(`the office answers ${r.status}`); const { office, shop, rooms, collectibles } = await r.json()
// the shop of an office: not the rackets and the kit of the sport clubs
const here = shop.catalog.filter(i => i.slot), tabs = shop.tabs.filter(t => t.id === 'office' || here.some(i => i.tab === t.id))
const house = { office: { levels: office.levels, currency: office.currency, rules: office.rules }, shop: { tabs, desk: shop.desk, room_days_max: shop.room_days_max, catalog: here, upgrades: shop.upgrades.map(({ id, item, name, goal }) => ({ id, item, name, goal })) }, rooms: rooms.map(({ id, price_per_day, level_min }) => ({ id, price_per_day, level_min })), collectibles: { cards: collectibles.cards.map(({ owner, at, ...c }) => c), rules: collectibles.rules } }
const lines = o => JSON.stringify(o, null, 1).replace(/\n\s+(?=[^\s[{])/g, ' ').replace(/\n\s*([\]}])/g, ' $1'), text = `// SPDX-License-Identifier: Apache-2.0\n// The rules, levels and shops of a real office, as its server sends them. Written by tools/demo-house.mjs: do not change it by hand.\nexport const HOUSE = ${lines(house)}\n`
if (process.argv.includes('--check')) { if (readFileSync(OUT, 'utf8') !== text) { console.error('web/demo/house.js is old: run node web/tools/demo-house.mjs'); process.exit(1) } console.log('web/demo/house.js is as the office says') } else { writeFileSync(OUT, text); console.log(`web/demo/house.js: ${here.length} things, ${house.shop.upgrades.length} upgrades, ${house.collectibles.cards.length} cards, ${text.length} bytes`) }
