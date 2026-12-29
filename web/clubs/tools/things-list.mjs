// SPDX-License-Identifier: Apache-2.0
// What the two clubs sell: the lines of server/catalog/default.yaml whose tab stands in club/slots.js and whose themes name the
// club, together with what packs/default says of each (model, colours, shirt …). For the packer, the tools and the tests.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { kits, slots } from '../public/club/slots.js'
import { MADE, files } from './things-made.mjs'
export const root = fileURLToPath(new URL('../../..', import.meta.url))
const word = (line, key) => { const m = line.match(new RegExp(`[{,]\\s*${key}:\\s*("([^"]*)"|\\[[^\\]]*\\]|[^,}]+)`)); return m ? (m[2] ?? m[1]).trim() : undefined }
// [{ id, name, tab, slot, price, rarity, clubs: ['padel', 'soccer'], glb: path or null, … the pack's own words }]
export function sold() {
  const text = readFileSync(join(root, 'server/catalog/default.yaml'), 'utf8'), pack = JSON.parse(readFileSync(join(root, 'packs/default/pack.json'), 'utf8')), all = []
  for (const line of text.split('\n')) {
    if (!/^\s*- \{ id: .*item: "default:/.test(line)) continue; const tab = word(line, 'tab'), themes = word(line, 'themes')?.slice(1, -1).split(',').map(s => s.trim()), clubs = Object.keys(kits).filter(k => kits[k].tabs.includes(tab) && (!themes || themes.includes(k))); if (!clubs.length) continue
    const id = word(line, 'item').split(':')[1], e = pack.items.find(i => i.id === id) ?? {}, glb = join(root, 'packs/default/items', `${id}.glb`); all.push({ ...e, id, sells: word(line, 'id'), name: word(line, 'name'), tab, slot: word(line, 'slot') ?? e.slot ?? slots[tab] ?? tab, price: +word(line, 'price'), rarity: word(line, 'rarity') ?? 'common', clubs, move: e.act, glb: e.model && existsSync(glb) ? glb : null })
  }
  return all
}
// all that is packed: what the clubs sell, and what nobody can buy
export const packed = () => [...sold(), { id: 'coin', slot: 'coin', name: 'Coin', kind: 'coin' }, { id: 'heart', slot: 'heart', name: 'Heart', kind: 'heart' }]
// a sign of everything one shape is made of: another model, another word in the catalogue or another packer gives another sign
const text = name => readFileSync(new URL(name, import.meta.url))
export function sign(i) { const { id, slot, colour, rarity, shirt, fx, pet, move } = i, h = createHash('sha256').update(JSON.stringify({ id, slot, colour, rarity, shirt, fx, pet, move })).update(text('./things-pack.mjs')); if (i.glb) h.update(readFileSync(i.glb)); if (MADE[id]) for (const f of files(id)) h.update(text(f)); return h.digest('hex').slice(0, 16) }
