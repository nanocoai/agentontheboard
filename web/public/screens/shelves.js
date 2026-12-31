// SPDX-License-Identifier: Apache-2.0
// What stands where in the shop. Four words at the top: what one wears, what belongs to a desk, what one taps somebody with, and what
// is for the whole office. Under each word its shelves, one below the other. No page in here: only which thing belongs where.
//   shelves(shop)        every shelf that has something on it: [{ id, name, l: the things, the cheapest first }]
//   tops(feed)           the words: [{ id, name, l: its shelves; for the office: which of upgrades, rooms, cards it has }]
//   where(shop, tab)     where somebody wants to go who comes from a shop of the Tower, or asks for the cards: { tab, shelf }
import { stalls } from './sums.js'
const TOPS = { wear: ['Wear', ['outfits', 'hats', 'wings', 'pets']], desk: ['Desk', ['furniture', 'desk']], smack: ['For pings', ['smack', 'racket']] }, OFFICE = ['upgrades', 'rooms', 'cards']
const FROM = { outfits: 'outfits', hats: 'hats', wings: 'wings', petshop: 'pets', depot: 'furniture', smackbar: 'smack', workshop: 'upgrades', gallery: 'cards' }
// (the shop's own tabs; what one wears stands on three shelves)
export function shelves(shop) {
  const all = shop?.catalog ?? [], tabs = shop?.tabs ?? [], out = [], take = (id, name, l) => { if (l.length) out.push({ id, name, l: [...l].sort((a, b) => (a.price ?? 0) - (b.price ?? 0)) }) }
  for (const t of tabs) { const l = all.filter(i => i.tab === t.id); if (t.id === 'wear') { take('outfits', 'Outfits', l.filter(i => i.slot === 'outfit')); take('hats', 'Hats', l.filter(i => i.slot === 'hat')); take('wings', 'Wings and glow', l.filter(i => !['hat', 'outfit'].includes(i.slot))) } else take(t.id, t.id === 'desk' ? 'For the desk' : t.name, l) } take('else', 'More', all.filter(i => !tabs.some(t => t.id === i.tab))); return out
}
export function tops(feed) {
  const open = stalls(feed), all = open.includes('things') ? shelves(feed.shop) : [], out = [], put = (id, name, l) => { if (l.length) out.push({ id, name, l }) }
  for (const [id, [name, has]] of Object.entries(TOPS)) put(id, name, has.map(k => all.find(q => q.id === k)).filter(Boolean))
  // (a fifth word only where an office sells something that nobody here thought of)
  put('more', 'More', all.filter(q => !Object.values(TOPS).some(t => t[1].includes(q.id)))); put('office', 'Office', OFFICE.filter(id => open.includes(id))); return out
}
export function where(shop, tab) { const shelf = OFFICE.includes(tab) ? tab : FROM[shop]; if (!shelf) return tab ? { tab: TOPS[tab] || tab === 'office' ? tab : 'wear', shelf: null } : null; return { tab: OFFICE.includes(shelf) ? 'office' : Object.keys(TOPS).find(t => TOPS[t][1].includes(shelf)), shelf } }
