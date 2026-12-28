// SPDX-License-Identifier: Apache-2.0
// All shops of the market in one panel, for phones and for people in a hurry: every thing with its price, what is mine, what I can
// buy now; the cards that have one owner ever; what the whole office saves up for; the quiet rooms one can rent.
import { bdi, h, icon, line, move } from './dom.js'
import { face } from './face.js'
import { about, cardPicture, picture, sheet, trial } from './item.js'
import { burst, coin, price, roll } from './money.js'
import { Panel } from './panel.js'
import { stalls } from './sums.js'
import { cap, count, list, long, num, wearable, when, DAY } from './words.js'
const FROM = { hats: 'hats', wings: 'wings', petshop: 'pets', depot: 'desk', smackbar: 'smack' }, SHOP = { hat: 'hats', back: 'wings', aura: 'wings', neck: 'wings', shirt: 'wings', hands: 'wings', feet: 'wings', pet: 'petshop', smack: 'smackbar', racket: 'smackbar' }
// The shelves: the shop's own tabs that have something in them; what one wears stands on two of them.
export function shelves(shop) {
  const all = shop?.catalog ?? [], tabs = shop?.tabs ?? [], out = [], take = (id, name, l) => { if (l.length) out.push({ id, name, l: [...l].sort((a, b) => (a.price ?? 0) - (b.price ?? 0)) }) }
  for (const t of tabs) { const l = all.filter(i => i.tab === t.id); if (t.id === 'wear') { take('hats', 'Hats', l.filter(i => i.slot === 'hat')); take('wings', 'Wings and glow', l.filter(i => i.slot !== 'hat')) } else take(t.id, t.name, l) } take('else', 'More', all.filter(i => !tabs.some(t => t.id === i.tab))); return out
}
const STALLS = { things: 'Things', cards: 'Cards', upgrades: 'For everybody', rooms: 'Quiet rooms' }
export class Market extends Panel {
  title = 'Market'; sign = 'market'; wide = true; tab = 'things'; shelf = 'all'; find = ''; only = ''
  constructor(s, data = {}) { super(s); this.data = data; this.again(data) }
  get key() { return 'market' } get shop() { return this.link.feed.shop ?? {} } focus() { return null }
  again({ shop, tab, card, upgrade } = {}) { if (shop === 'workshop' || upgrade) tab = 'upgrades'; if (shop === 'gallery' || card) tab = 'cards'; if (tab) this.tab = tab; if (shop && !tab) { this.tab = 'things'; this.shelf = FROM[shop] ?? 'all' } this.want = card ?? upgrade ?? null }
  open() { if (this.want && this.tab === 'cards') { const id = this.want; this.want = null; setTimeout(() => this.s.show('card', { id })) } }
  extra() { return this.link.me ? h('span.purse-now', { key: 'purse' }, coin(), roll(this.link.coins)) : null }
  tabs() { const l = stalls(this.link.feed); return l.length > 1 ? l.map(id => ({ id, name: STALLS[id] })) : null }
  draw() { const l = stalls(this.link.feed); if (!l.length) return [h('div.empty', { key: 'shut' }, icon('market'), 'The shops are closed in this office.')]; if (!l.includes(this.tab)) this.tab = l[0]; return this[this.tab]() }
  // somebody (the shelf in the shop, or this list) chose a thing: both show the same one
  chosen(i) { if (i && this.tab === 'things') { this.want = i.id; if (this.shelf !== 'all' && !shelves(this.shop).find(q => q.id === this.shelf)?.l.some(q => q.id === i.id)) this.shelf = 'all'; this.only = ''; this.find = '' } }
  drawn(el) { if (this.want) { const e = el.querySelector(`[data-id="${CSS.escape(this.want)}"]`); if (e) { this.want = null; e.scrollIntoView({ block: 'center' }) } } }
  // ---- things
  things() {
    const { s } = this, { goods } = s, all = shelves(this.shop), want = this.find.trim().toLowerCase(), fits = i => { if (want && ![i.name, i.brand, about(i), i.rarity].some(t => t?.toLowerCase().includes(want))) return false; const { is } = goods.stand(i); return this.only === 'mine' ? is === 'mine' : this.only === 'can' ? is === 'buy' : true }
    if (!all.some(q => q.id === this.shelf)) this.shelf = 'all'; const here = all.filter(q => want || this.shelf === 'all' || q.id === this.shelf).map(q => ({ ...q, l: q.l.filter(fits) })).filter(q => q.l.length), chip = (id, name) => h('button.pick', { key: id, class: this.shelf === id && !want ? 'on' : '', 'aria-pressed': String(this.shelf === id && !want), onclick: () => { this.shelf = id; this.find = ''; s.sound('tap'); this.soon(); s.body.scrollTop = 0 } }, name), only = (id, sign, name) => h('button.pick', { key: `only ${id}`, class: this.only === id ? 'on' : '', 'aria-pressed': String(this.only === id), onclick: () => { this.only = this.only === id ? '' : id; s.sound('tap'); this.soon() } }, sign, name)
    return [h('div.finder', { key: 'finder' }, h('label.search', icon('search'), h('input', { type: 'search', placeholder: 'Find a thing', 'aria-label': 'Find a thing', value: this.find, autocomplete: 'off', oninput: e => { this.find = e.target.value; this.soon() } })), this.link.me && [only('can', coin(), 'I can buy'), only('mine', icon('check'), 'Mine')]),
      all.length > 1 && h('div.picks', { key: 'shelves', role: 'group', 'aria-label': 'Shelves' }, chip('all', 'All'), all.map(q => chip(q.id, q.name))),
      here.length ? here.map(q => h('section.block', { key: q.id }, (here.length > 1 || want) && h('h4', q.name), h('ul.wares', q.l.map(i => this.ware(i))))) : h('div.empty', { key: 'none' }, icon('market'), this.only === 'can' && !want ? h('span', h('b', 'Nothing for this money yet.'), ' Every finished thing brings coins.') : this.only === 'mine' && !want ? 'Nothing here is yours yet.' : want ? line`No shop sells “${this.find.trim()}”.` : 'The shops are empty.')]
  }
  ware(i) {
    const { s } = this, st = s.goods.stand(i), owner = st.is === 'mine', now = trial(s.office) === i.id; return h('li', { key: i.id }, h('button.ware', { 'data-id': i.id, class: `${i.rarity ?? 'common'} ${st.is} ${st.on ? 'on' : ''} ${now ? 'trying' : ''}`, 'aria-current': now ? 'true' : null, 'aria-label': `${i.name}, ${owner ? (st.on ? 'yours, in use' : 'yours') : st.is === 'level' ? `opens at level ${i.level_min}` : count(i.price, 'coin')}`, onclick: () => s.show('ware', { id: i.id }) }, h('span.tile', h('i.glow'), picture(i), now && h('b.tick', icon('mirror'))), h('b', bdi(i.name)), owner ? h('span.tag.good', icon('check'), st.on ? 'In use' : 'Yours') : st.is === 'level' ? h('span.tag.lock', icon('lock'), `Level ${num(i.level_min)}`) : st.is === 'free' ? h('span.tag.good', 'Free') : h('span.tag', price(i.price))))
  }
  // ---- cards: one of one
  cards() {
    const { s, link, folk } = this, { cards, rules } = link.feed.collectibles, mine = cards.filter(c => c.owner === link.me).length, need = rules?.room_for_cards, open = q => cards.some(c => c.season === q && !c.locked), seasons = [...new Set(cards.map(c => c.season))].sort((a, b) => open(b) - open(a) || b - a)
    return [h('p.lead', { key: 'say' }, h('b', 'One of one.'), ' Each card has one owner, ever.', need ? ` Collect ${num(need)} and a quiet room is yours for good${mine ? ` (you have ${num(mine)})` : ''}.` : ''),
      seasons.map(q => h('section.block', { key: `s${q}` }, seasons.length > 1 && h('h4', `Season ${num(q)}`), h('ul.deck', cards.filter(c => c.season === q).map(c => { const p = c.owner && folk.of(c.owner); return h('li', { key: c.id }, h('button.tcard', { 'data-id': c.id, class: c.owner ? (c.owner === link.me ? 'mine' : 'gone') : c.locked ? 'locked' : '', 'aria-label': `${c.name}, ${c.number ?? ''}. ${c.owner ? `It belongs to ${folk.name(p ?? c.owner)}` : count(c.price, 'coin')}`, onclick: () => s.show('card', { id: c.id }) }, card(c), c.owner ? h('span.owner', face(p, { size: 's' }), h('bdi', c.owner === link.me ? 'Yours' : folk.name(p ?? c.owner))) : c.locked ? h('span.tag.lock', icon('lock'), 'Later') : h('span.tag', price(c.price)))) }))))]
  }
  // ---- for everybody: the office saves up together
  upgrades() {
    const { s, link, folk } = this, l = [...this.shop.upgrades].sort((a, b) => !!a.done - !!b.done || b.funded / b.goal - a.funded / a.goal), can = link.can('donate')
    return [h('p.lead', { key: 'say' }, h('b', 'For everybody.'), ' What the office saves up for together appears in the tower. Giving coins never lowers your points.'), h('ul.funds', { key: 'funds' }, l.map(u => {
      const left = Math.max(0, u.goal - u.funded), most = Math.min(left, link.coins), givers = Object.entries(u.donors ?? {}).sort((a, b) => b[1] - a[1]), sums = [10, 50].filter(n => n < most), i = { ...u, rarity: u.done ? 'legendary' : 'epic' }
      return h('li.fund', { key: u.id, 'data-id': u.id, class: u.done ? 'done' : '' }, h('span.tile.epic', h('i.glow'), picture(i)), h('div.main', h('h5', bdi(u.name)), about(u) && h('p', about(u)), u.done ? h('span.tag.good', icon('check'), 'It stands in the tower') : [h('span.bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(u.goal), 'aria-valuenow': String(u.funded), 'aria-label': `${u.name}: ${u.funded} of ${u.goal} coins` }, h('i', { style: { transform: `scaleX(${Math.max(0.012, u.funded / u.goal)})` } })), h('p.sum', h('b', num(u.funded)), ` of ${num(u.goal)}`)],
        givers.length > 0 && h('div.givers', h('span.faces', givers.slice(0, 6).map(([id]) => face(folk.of(id), { size: 'xs' }))), h('small', givers.length === 1 ? line`${cap(folk.name(givers[0][0]))} gave ${num(givers[0][1])}` : `Given by ${count(givers.length, 'person', 'people')}`)),
        !u.done && can && h('div.give', most > 0 ? [...sums.map(n => this.give(u, n)), this.give(u, most, most === left ? 'The rest' : 'All I have')] : h('small', 'You have no coins right now.')))) }))]
  }
  give(u, n, name) { const { s } = this; return h('button.btn.gold.small', { key: `give ${name ?? n}`, 'aria-label': `Give ${count(n, 'coin')} for ${u.name}`, onclick: async e => { const box = e.currentTarget.closest('.fund'), plate = box.querySelector('.tile'), left = u.goal - u.funded; s.hud.from(plate); const r = await s.ask_(`upgrade ${u.id}`, e.currentTarget, () => s.office.donate(u, n)); if (!r.ok) return; s.sound('coin', n); burst(s.fx, plate, 10); s.settings.do('give'); if (n >= left) s.moment({ id: `built ${u.id}`, title: u.name, text: 'Everybody has it now. Go and look!', tone: 'gold', art: h('span.badge', picture(u)), sound: 'full' }) } }, name && h('span', name), h('span.price', coin(), num(n))) }
  // ---- quiet rooms
  rooms() {
    const { s, link, folk } = this, { rooms } = link.feed, zone = link.feed.office, most = this.shop.room_days_max ?? 3, level = link.score()?.level?.n ?? 1, need = Math.min(...rooms.map(r => r.level_min ?? 1)), mine = rooms.find(r => r.holder === link.me), queue = rooms.some(r => r.queue?.length), free = rooms.filter(r => !r.holder), days = this.days ?? 1
    return [h('p.lead', { key: 'say' }, h('b', 'A door that one can close.'), ' While you hold a quiet room, your robot works in there.'), level < need && !mine && h('p.hint', { key: 'level' }, icon('lock'), h('span', h('b', `Quiet rooms open at level ${num(need)}.`), ` You are level ${num(level)}.`)),
      h('ul.rooms', { key: 'rooms' }, rooms.map((r, i) => { const p = r.holder && folk.of(r.holder), own = r.holder === link.me, left = r.until ? Math.ceil((Date.parse(r.until) - link.now) / DAY - 0.01) : 0, more = own && !r.permanent ? most - left : 0, able = level >= (r.level_min ?? 1) && link.can('rent_room') && !queue; return h('li.quiet', { key: r.id, class: own ? 'own' : r.holder ? 'taken' : 'free' }, h('span.door', icon('room'), h('b', num(i + 1))), h('div.main', h('h5', `Quiet room ${num(i + 1)}`), r.holder ? h('p', own ? (r.permanent ? 'Yours for good' : `Yours until ${when(r.until, zone, link.now)}`) : [folk.say(p ?? r.holder, true), r.permanent ? ' has it for good' : ` until ${when(r.until, zone, link.now)}`]) : h('p', price(r.price_per_day), ' a day'),
        !r.holder && !mine && able ? h('div.give', h('span.days', { role: 'radiogroup', 'aria-label': 'How many days' }, Array.from({ length: most }, (_, k) => h('button', { key: String(k), role: 'radio', 'aria-checked': String(days === k + 1), class: days === k + 1 ? 'on' : '', onclick: () => { this.days = k + 1; s.sound('tick'); this.soon() } }, count(k + 1, 'day')))), this.rent(r, days, 'Rent it')) : more > 0 && able ? h('div.give', this.rent(r, 1, 'One more day')) : null), r.holder && !own && face(p)) })),
      queue ? h('p.faint', { key: 'queue' }, 'A collector waits for the next free room.') : !free.length && !mine ? h('p.faint', { key: 'full' }, 'Every room is taken. Try again later.') : null]
  }
  rent(r, days, name) { const { s, link } = this, sum = r.price_per_day * days, poor = sum > link.coins; return h('button.btn.gold.small', { key: 'rent', 'aria-disabled': poor ? 'true' : null, title: poor ? `You need ${count(sum - link.coins, 'more coin')}` : null, onclick: async e => { if (poor) return s.sound('error'); s.hud.from(e.currentTarget.closest('.quiet').querySelector('.door')); const q = await s.ask_(`room ${r.id}`, e.currentTarget, () => link.act('rent_room', { room: r.id, days })); if (q.ok) { s.sound('buy'); s.toast({ icon: 'room', tone: 'good', text: `The room is yours for ${long(days * DAY)}. Close the door behind you.` }) } } }, name, price(sum)) }
}
// the picture of a card, or a card of our own when there is none
const card = c => { const url = cardPicture(c); return url ? h('img.art', { src: url, alt: '', draggable: 'false', decoding: 'async', loading: 'lazy' }) : h('span.art.none', icon('card'), h('b', bdi(c.name)), h('small', c.number ?? '')) }
// ---- one thing of the catalogue
export class Ware extends Panel {
  sign = 'market'; error = ''; get i() { return this.s.goods.of(this.id) } get title() { return shelves(this.link.feed.shop).find(q => q.l.some(i => i.id === this.id))?.name ?? 'Market' } extra() { return this.link.me ? h('span.purse-now', { key: 'purse' }, coin(), roll(this.link.coins)) : null }
  // whoever opens a thing sees it on their robot at once
  open() { const { s, i } = this, { office } = s; if (i && wearable(i) && s.link.can('buy') && !['mine', 'free'].includes(s.goods.stand(i).is) && trial(office) !== i.id) office.try(i) } close() { if (this.s.office.trying) this.s.office.try(null) }
  // never on Buy: Enter opened this page, and a second Enter must not spend anything
  focus(el) { return el.querySelector('.acts .dark, .acts .good') }
  chosen(i) { if (i && i.id !== this.id && this.s.goods.of(i.id)) { this.id = i.id; this.error = '' } }
  draw() {
    const { s, link, folk, i } = this; if (!i) return [h('p.empty', 'The shop does not sell this any more.')]; const have = Object.entries(link.feed.shop.inventory ?? {}).filter(([id, v]) => id !== link.me && v.owned?.includes(i.id) && folk.of(id)).map(([id]) => id), shop = SHOP[i.slot ?? i.tab] ?? 'depot'
    return [h('div.sheet', { key: 'sheet', class: i.rarity ?? 'common' }, sheet(s.goods, i, { error: this.error, no: e => { this.error = e.message; this.soon() }, from: () => s.side?.querySelector('.pic') })), have.length > 0 && h('p.have', { key: 'have' }, h('span.faces', have.slice(0, 5).map(id => face(folk.of(id), { size: 's' }))), h('span', have.length > 3 ? `${count(have.length, 'person', 'people')} here have one` : line`${list(have.map(id => folk.name(id)))} ${have.length > 1 ? 'have' : 'has'} one`)), h('button.text-btn', { key: 'go', onclick: () => { s.office.go({ shop }); s.shut() } }, icon('walk'), 'Go and look at it in the shop')]
  }
}
// ---- one card, large: it turns a little with the pointer, and the light runs over it
export class Card extends Panel {
  sign = 'card'; sure = false; error = ''; get c() { return this.link.feed.collectibles?.cards?.find(c => c.id === this.id) } get title() { return this.c?.name ?? 'A card' } get sub() { const { c } = this; return c ? `Season ${num(c.season)}${c.number ? `, ${c.number}` : ''}` : null }
  focus() { return null } extra() { return this.link.me ? h('span.purse-now', { key: 'purse' }, coin(), roll(this.link.coins)) : null }
  draw() {
    const { s, link, folk, c } = this; if (!c) return [h('p.empty', 'This card is not here any more.')]; const p = c.owner && folk.of(c.owner), poor = c.price > link.coins, text = about(c), need = link.feed.collectibles.rules?.room_for_cards, mine = link.feed.collectibles.cards.filter(q => q.owner === link.me).length
    return [h('div.show', { key: 'show', onpointermove: e => this.tilt(e), onpointerleave: e => this.tilt(e, true) }, h('span.tilt', card(c), h('i.shine')), c.owner && h('span.ribbon', c.owner === link.me ? 'Yours for good' : 'Sold')), text && h('p.about', { key: 'about' }, text),
      c.owner ? h('p.have', { key: 'owner' }, face(p, { size: 's' }), h('span', c.owner === link.me ? 'It is yours, and nobody else will ever have one.' : line`${folk.name(p ?? c.owner, true)} has it${c.paid ? `, for ${count(c.paid, 'coin')}` : ''}. There is no second one.`)) : h('p.faint', { key: 'one' }, 'There is only this one. Whoever buys it keeps it for good.'), need && !c.owner && mine < need && h('p.hint', { key: 'need' }, icon('room'), h('span', `With ${count(need, 'card')} a quiet room is yours for good. You have ${num(mine)}.`)), this.error && h('p.error', { key: 'error', role: 'alert' }, this.error),
      !c.owner && link.can('buy_collectible') && (c.locked ? h('p.hint', { key: 'lock' }, icon('lock'), h('span', c.lock_reason || 'It is not for sale yet.')) : h('button.btn.gold.big.wide', { key: 'buy', class: this.sure ? 'sure' : '', 'aria-disabled': poor ? 'true' : null, onclick: e => this.buy(c, e.currentTarget, poor) }, this.sure ? 'Yes, it is mine' : poor ? `${count(c.price - link.coins, 'more coin')} to go` : 'Buy it', price(c.price)))]
  }
  tilt(e, out) { const b = e.currentTarget.getBoundingClientRect(), t = e.currentTarget.querySelector('.tilt'), x = out ? 0 : (e.clientX - b.x) / b.width - 0.5, y = out ? 0 : (e.clientY - b.y) / b.height - 0.5; t.classList.toggle('back', !!out); t.style.transform = `perspective(900px) rotateY(${(x * 26).toFixed(1)}deg) rotateX(${(-y * 20).toFixed(1)}deg)`; t.querySelector('.shine').style.transform = `translate(${(x * 60).toFixed(1)}%, ${(y * 60).toFixed(1)}%)` }
  async buy(c, b, poor) {
    const { s } = this; if (poor) { s.sound('error'); return move(b, [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { ms: 260, ease: 'linear' }) } if (!this.sure) { this.sure = performance.now(); s.sound('tap'); clearTimeout(this.calm); this.calm = setTimeout(() => { this.sure = false; this.soon() }, 5000); return this.soon() }
    if (performance.now() - this.sure < 500) return /* a double click is no yes */; clearTimeout(this.calm); this.sure = false; this.error = ''; s.hud.from(s.side.querySelector('.art')); const r = await s.ask_(`card ${c.id}`, b, () => s.office.card(c), { no: e => { this.error = e.code === 'sold_out' ? 'Too late: somebody was faster. You paid nothing.' : e.message } }); if (r.ok) { s.sound('buy'); burst(s.fx, b, 24, 150); s.shut() } // and the world shows it
  }
}
