// SPDX-License-Identifier: Apache-2.0
// All shops of the market in one panel, under four words: what one wears, what belongs to a desk, what one taps somebody with, and what
// is for the whole office (what it saves up for, its quiet rooms, the cards that have one owner ever). One tap puts a thing on my robot (house/corner.js: before the
// mirror), and what it says and costs stands at the foot of the list, with one button. The dice dress me from head to toe.
import { bdi, h, icon, line, move } from './dom.js'
import { dice } from './dice.js'
import { face } from './face.js'
import { Theirs, forDesk, mates, whom } from './for-agent.js'
import { about, cardPicture, deed, picture, shakes, sheet, trial } from './item.js'
import { inHouse, words } from './looks.js'
import { burst, coin, price, roll } from './money.js'
import { Panel } from './panel.js'
import { shelves, tops, where } from './shelves.js'
import { cap, count, list, long, num, placed, wearable, when, whose, DAY } from './words.js'
const SHOP = { hat: 'hats', back: 'wings', aura: 'wings', neck: 'wings', shirt: 'wings', hands: 'wings', feet: 'wings', pet: 'petshop', smack: 'smackbar', racket: 'smackbar' }
const MANY = 40 // from so many things on one may want to search
// what one takes off to put on a whole set
const NOTHING = { hat: null, back: null, aura: null }
export class Market extends Panel {
  sign = 'market'; wide = true; tab = 'wear'; find = ''; only = ''; finds = false
  constructor(s, data = {}) { super(s); this.data = data; this.again(data) }
  get key() { return 'market' } get title() { return this.mate ? `${whose(this.goods.name)} desk` : words().shop } get shop() { return this.link.feed.shop ?? {} } focus() { return null }
  // whoever comes for one shelf stands before it: shop (a shop of the Tower), or tab (things, cards, upgrades, rooms). who: an agent of mine whose desk I build
  again({ shop, tab, card, upgrade, who = null } = {}) { this.who = who; if (shop === 'workshop' || upgrade) tab = 'upgrades'; if (shop === 'gallery' || card) tab = 'cards'; const at = where(shop, tab); if (at) this.tab = at.tab; this.want = card ?? upgrade ?? null; this.to = this.want ? null : at?.shelf ?? null }
  open() {
    const { cards = [] } = this.link.feed.collectibles ?? {}; if (this.want && cards.some(c => c.id === this.want)) { const id = this.want; this.want = null; this.to = 'cards'; setTimeout(() => this.s.show('card', { id })) }
    // what came since I was here last says so. (The first time everything is new, so nothing is)
    const { settings } = this.s, all = (this.shop.catalog ?? []).map(i => i.id), had = settings.seen('things')?.split(' '); this.fresh = new Set(had ? all.filter(id => !had.includes(id)) : []); settings.see('things', all.join(' '))
    // what is mine stands first on every shelf. (As it was when I came in: nothing jumps when I buy it)
    this.first()
  }
  first() { this.had = new Set((this.shop.catalog ?? []).filter(i => ['mine', 'give'].includes(this.goods.stand(i).is)).map(i => i.id)) }
  // ---- for me, or for one of my agents (for-agent.js): only what belongs to a desk. The thing one looks at stays
  who = null; get mate() { return this.tab === 'desk' && this.who && mates(this.link).some(p => p.id === this.who) ? this.who : null }
  get goods() { const { s, mate } = this; return !mate ? s.goods : this.theirs?.who === mate ? this.theirs : this.theirs = new Theirs(s, mate) }
  turn(id) { const { s } = this; this.who = id; this.error = ''; this.want = this.now; this.first(); this.wears(); s.sound('tap'); this.soon() }
  close() { if (this.s.office.trying) this.s.office.try(null) }
  extra() {
    const { s } = this; return [(this.shop.catalog ?? []).length > MANY && h('button.knob.seek', { key: 'seek', class: this.finds ? 'on' : '', 'aria-label': 'Find a thing', 'aria-expanded': String(this.finds), title: 'Find a thing', onclick: () => { this.finds = !this.finds; this.find = this.only = ''; if (this.tab === 'office') this.tab = 'wear'; s.sound('tap'); s.redraw(); s.body.scrollTop = 0; if (this.finds) s.side?.querySelector('.finder input')?.focus({ preventScroll: true }) } }, icon('search')), this.link.me && h('span.purse-now', { key: 'purse' }, coin(), roll(this.link.coins))].filter(Boolean)
  }
  tabs() { const l = tops(this.link.feed); return l.length > 1 ? l : null }
  draw() { const l = tops(this.link.feed); if (!l.length) return [h('div.empty', { key: 'shut' }, icon('market'), 'The shops are closed in this office.')]; if (!l.some(t => t.id === this.tab)) this.tab = l[0].id; return this.tab === 'office' ? l.at(-1).l.map(id => h('section.block', { key: id, 'data-shelf': id }, this[id]())) : this.things(l) }
  get sells() { return this.tab !== 'office' }
  // ---- one thing at a time is on my robot, or in its hand, or stands beside it; or a whole set from the dice
  /** The list stays open while one buys something to wear, where there is room beside it (item.js). On a phone it sinks to half the screen
   *  as soon as one looks at a thing: above it stands the robot that wears it, or the desk of my agent */
  get look() { return `${this.sells && (this.now || this.set || this.mate) && this.s.rises ? 'low' : ''} ${this.mate ? 'theirs' : ''}` }
  stays = true; now = null; set = null; error = ''; fresh = new Set()
  get i() { const i = this.sells && !this.set && this.now ? this.s.goods.of(this.now) : null; return i && this.mate && !forDesk(i) ? null : i }
  /** What is in the hand of my robot, or stands beside it (house/corner.js) */
  get beside() { return this.i ?? (this.sells && this.set ? this.set.map(id => this.s.goods.of(id)).find(i => i?.slot === 'smack') ?? null : null) }
  // the same thing once more: a finger takes it off again, and with the keys one goes on to its button
  pick(i, e) {
    const { s } = this, same = this.now === i.id && !this.set; if (same && e?.detail === 0) return s.side?.querySelector('.tray-go')?.focus(); this.set = null; this.now = same ? null : i.id; this.error = ''; if (s.rises && !same) this.want = i.id; s.sound('tap'); this.wears(); this.soon()
  }
  // what is mine I see on me too; the mirror sees to that
  wears() { const { s } = this, { office } = s, i = this.mate ? null : this.i, l = this.set?.map(id => s.goods.of(id)).filter(Boolean); if (l?.length) office.try(l[0], { ...NOTHING, ...Object.fromEntries(l.map(q => [q.slot, q.id])) }); else if (i && wearable(i) && this.link.can('buy') && !['mine', 'free'].includes(s.goods.stand(i).is)) office.try(i); else if (office.trying) office.try(null) }
  roll() { const { s } = this, r = dice(this.shop, { coins: this.link.coins, level: this.link.score()?.level?.n ?? 1, inventory: this.shop.inventory?.[this.link.me] }, { last: this.set ?? [] }); s.sound('wear'); if (!r) return s.toast({ icon: 'dice', text: 'There is nothing to put on here.' }); this.now = null; this.set = r.set.map(i => i.id); this.error = ''; if (s.rises) this.want = this.set[0]; this.wears(); this.soon() }
  async all(e) {
    const { s } = this, l = this.set.map(id => s.goods.of(id)).filter(Boolean), r = await s.ask_('set', e.currentTarget, () => s.office.dressAll(l, i => s.goods.stand(i)), { no: w => { this.error = w.message; this.soon() } }); if (!r.ok) return
    s.sound('buy'); burst(s.fx, s.side?.querySelector('.tray') ?? s.hud.el, 18, 130); s.settings.do('wear'); this.set = null; if (s.rises) s.shut(); else this.soon()
  }
  // somebody (the shelf in the shop, or this list) chose a thing: both show the same one
  chosen(i) { const t = i && this.sells && tops(this.link.feed).find(t => t.id !== 'office' && t.l.some(q => q.l.some(o => o.id === i.id))); if (t) { this.tab = t.id; this.want = i.id; this.only = this.find = '' } }
  drawn(el) {
    // who has many agents finds the one that it is for in the middle of the row
    const { mate } = this, row = el.querySelector('.whom'), on = row?.querySelector('.on'); if (on && this.asked !== mate) { this.asked = mate; const a = row.getBoundingClientRect(), b = on.getBoundingClientRect(); row.scrollLeft += b.left - a.left - (a.width - b.width) / 2; row.scrollTop += b.top - a.top - (a.height - b.height) / 2 }
    if (this.want) { const e = el.querySelector(`[data-id="${CSS.escape(this.want)}"]`); if (e) { this.want = null; e.scrollIntoView({ block: 'center' }) } } if (this.to) { const e = el.querySelector(`[data-shelf="${CSS.escape(this.to)}"]`); if (e) { this.to = null; if (e.previousElementSibling) e.scrollIntoView({ block: 'start' }) } }
  }
  turned() { this.now = this.set = null; this.find = this.only = ''; this.wears() }
  // ---- things
  things(l) {
    const { s, goods, mate } = this, want = this.find.trim().toLowerCase(), fits = i => { if (mate && !forDesk(i)) return false; if (want && ![i.name, i.brand, about(i), i.rarity].some(t => t?.toLowerCase().includes(want))) return false; const { is } = goods.stand(i); return this.only === 'mine' ? is === 'mine' || is === 'give' : this.only === 'can' ? is === 'buy' : true }, first = l => [...l.filter(i => this.had?.has(i.id)), ...l.filter(i => !this.had?.has(i.id))]
    // (a search looks everywhere)
    const here = l.filter(t => t.id !== 'office' && (this.finds && !mate && (want || this.only) || t.id === this.tab)).flatMap(t => t.l).map(q => ({ ...q, l: first(q.l.filter(fits)) })).filter(q => q.l.length), only = (id, sign, name) => h('button.pick', { key: `only ${id}`, class: this.only === id ? 'on' : '', 'aria-pressed': String(this.only === id), onclick: () => { this.only = this.only === id ? '' : id; s.sound('tap'); this.soon() } }, sign, name)
    return [this.finds && h('div.finder', { key: 'finder' }, h('label.search', icon('search'), h('input', { type: 'search', placeholder: 'Find a thing', 'aria-label': 'Find a thing', value: this.find, autocomplete: 'off', oninput: e => { this.find = e.target.value; this.soon() } })), this.link.me && [only('can', coin(), 'I can buy'), only('mine', icon('check'), 'Mine')]),
      here.length ? here.map(q => h('section.block', { key: q.id, 'data-shelf': q.id }, here.length > 1 && h('h4', q.name), h('ul.wares', { class: q.id === 'outfits' ? 'tall' : '' }, q.l.map(i => this.ware(i))))) : h('div.empty', { key: 'none' }, icon('market'), this.only === 'can' && !want ? h('span', h('b', 'Nothing for this money yet.'), ' Every finished thing brings coins.') : this.only === 'mine' && !want ? 'Nothing here is yours yet.' : want ? line`No shop sells “${this.find.trim()}”.` : 'The shops are empty.')]
  }
  // a big picture, what it is called, what it costs, and from which level on. Nothing to read
  ware(i) {
    const { s, link, goods } = this, st = goods.stand(i), own = st.is === 'mine', give = st.is === 'give', now = this.set ? this.set.includes(i.id) : this.now === i.id, level = i.level_min ?? 1; return h('li', { key: i.id }, h('button.ware', { 'data-id': i.id, class: `${i.rarity ?? 'common'} ${st.is} ${st.on ? 'on' : ''} ${now ? 'trying' : ''}`, 'aria-pressed': link.me ? String(now) : null, 'aria-label': `${i.name}, ${own ? `${goods.yours.toLowerCase()}${st.on ? ', in use' : ''}` : give ? 'yours' : st.is === 'free' ? 'free' : count(i.price, 'coin')}${st.is === 'level' ? `, opens at level ${level}` : ''}${this.fresh.has(i.id) && !own && !give ? ', new' : ''}`, onclick: e => link.me ? this.pick(i, e) : s.show('ware', { id: i.id }) },
      h('span.tile', h('i.glow'), picture(i, true), this.fresh.has(i.id) && !own && !give && h('b.new', 'New'), st.is === 'level' && h('b.from', icon('lock'), `Level ${num(level)}`), st.is === 'locked' && h('b.from', icon('lock')), st.on && h('b.from.good', icon('check'), placed(i) ? 'On show' : 'On')), h('b', bdi(i.name)), own || give ? h('span.tag.good', icon('check'), give ? 'Yours' : goods.yours) : st.is === 'free' || !i.price ? h('span.tag.good', 'Free') : h('span.tag', price(i.price))))
  }
  // ---- at the foot: what I look at now, what it says, and the one button. Nothing yet: the dice, and the way to my colours
  foot() {
    const { s, link, goods, mate } = this; if (!this.sells || !link.me || !link.can('buy')) return null; const ask = this.tab === 'desk' && whom(this), i = this.i, l = this.set?.map(id => goods.of(id)).filter(Boolean), roll = this.tab === 'wear' && h('button.btn.dark.dice', { key: 'dice', 'aria-label': i || l ? 'Dress me' : null, title: 'A whole set by chance', onclick: () => this.roll() }, icon('dice'), !(i || l) && 'Dress me')
    if (l?.length) {
      const sum = l.reduce((n, i) => n + (['mine', 'free'].includes(goods.stand(i).is) ? 0 : i.price), 0), need = sum - link.coins; return [h('div.tray', { key: 'tray', class: 'tray-set' }, roll, h('span.pics', l.map(i => h('span.tile', { key: i.id, class: i.rarity ?? 'common' }, picture(i)))), h('div.main', h('b', list(l.map(i => i.name))), this.error ? h('small.no', { role: 'alert' }, this.error) : need > 0 && h('small.need', `${count(need, 'more coin')} to go`)),
        h('button.btn.tray-go', { key: 'all', class: sum ? 'gold' : 'good', 'aria-disabled': need > 0 ? 'true' : null, onclick: e => need > 0 ? shakes(s, e.currentTarget) : this.all(e) }, sum ? ['Buy all', price(sum)] : [icon('check'), 'Wear it all']))]
    }
    if (!i) return ask ? [ask] : this.tab === 'wear' && !this.finds ? [h('div.tray', { key: 'tray' }, roll, s.panels.design && link.has('looks') && h('button.btn.dark', { key: 'design', onclick: () => s.show('design', { id: link.me, tab: 'colours' }) }, icon('brush'), 'Colours and face'))] : null
    const st = goods.stand(i), full = goods.full(i, st), need = this.error ? [h('small.no', { role: 'alert' }, this.error)] : st.is === 'level' ? `Opens at level ${num(i.level_min)}` : st.is === 'locked' ? i.lock_reason : st.is === 'poor' ? `${count(st.need, 'more coin')} to go` : full ? goods.noRoom(i, true) : null
    return [ask, h('div.tray', { key: 'tray' }, roll, h('button.tray-look', { key: 'look', 'aria-label': `More about ${i.name}`, onclick: () => s.show('ware', { id: i.id, who: mate }) }, h('span.tile', { class: i.rarity ?? 'common' }, picture(i)), h('span.main', h('b', bdi(i.name)), h('small', about(i)), need && (Array.isArray(need) ? need : h('small.need', need)))), deed(goods, i, { small: true, cls: 'tray-go', from: () => s.side?.querySelector('.tray .pic'), no: e => { this.error = e.message; this.soon() } }))]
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
    return [h('p.lead', { key: 'say' }, h('b', 'For everybody.'), words().saves), h('ul.funds', { key: 'funds' }, l.map(u => {
      const left = Math.max(0, u.goal - u.funded), most = Math.min(left, link.coins), givers = Object.entries(u.donors ?? {}).sort((a, b) => b[1] - a[1]), sums = [10, 50].filter(n => n < most), i = { ...u, rarity: u.done ? 'legendary' : 'epic' }
      return h('li.fund', { key: u.id, 'data-id': u.id, class: u.done ? 'done' : '' }, h('span.tile.epic', h('i.glow'), picture(i)), h('div.main', h('h5', bdi(u.name)), about(u) && h('p', about(u)), u.done ? h('span.tag.good', icon('check'), words().stands) : [h('span.bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(u.goal), 'aria-valuenow': String(u.funded), 'aria-label': `${u.name}: ${u.funded} of ${u.goal} coins` }, h('i', { style: { transform: `scaleX(${Math.max(0.012, u.funded / u.goal)})` } })), h('p.sum', h('b', num(u.funded)), ` of ${num(u.goal)}`)],
        givers.length > 0 && h('div.givers', h('span.faces', givers.slice(0, 6).map(([id]) => face(folk.of(id), { size: 'xs' }))), h('small', givers.length === 1 ? line`${cap(folk.name(givers[0][0]))} gave ${num(givers[0][1])}` : `Given by ${count(givers.length, 'person', 'people')}`)),
        !u.done && can && h('div.give', most > 0 ? [...sums.map(n => this.give(u, n)), this.give(u, most, most === left ? 'The rest' : 'All I have')] : h('small', 'You have no coins right now.')))) }))]
  }
  give(u, n, name) { const { s } = this; return h('button.btn.gold.small', { key: `give ${name ?? n}`, 'aria-label': `Give ${count(n, 'coin')} for ${u.name}`, onclick: async e => { const box = e.currentTarget.closest('.fund'), plate = box.querySelector('.tile'), left = u.goal - u.funded; s.hud.from(plate); const r = await s.ask_(`upgrade ${u.id}`, e.currentTarget, () => s.office.donate(u, n)); if (!r.ok) return; s.sound('coin', n); burst(s.fx, plate, 10); s.settings.do('give'); if (n >= left) s.moment({ id: `built ${u.id}`, title: u.name, text: words().built, tone: 'gold', art: h('span.badge', picture(u)), sound: 'full' }) } }, name && h('span', name), h('span.price', coin(), num(n))) }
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
  sign = 'market'; error = ''; get mate() { return this.who ?? null } get look() { return this.mate ? 'theirs' : '' } get goods() { return this.mate ? this.theirs ??= new Theirs(this.s, this.mate) : this.s.goods } get i() { return this.s.goods.of(this.id) } get title() { return shelves(this.link.feed.shop).find(q => q.l.some(i => i.id === this.id))?.name ?? words().shop } extra() { return this.link.me ? h('span.purse-now', { key: 'purse' }, coin(), roll(this.link.coins)) : null }
  // whoever opens a thing sees it on their robot at once
  open() { const { s, i } = this, { office } = s; if (i && !this.mate && wearable(i) && s.link.can('buy') && !['mine', 'free'].includes(s.goods.stand(i).is) && trial(office) !== i.id) office.try(i) } close() { if (this.s.office.trying) this.s.office.try(null) }
  // never on Buy: Enter opened this page, and a second Enter must not spend anything
  focus(el) { return el.querySelector('.acts .dark, .acts .good') }
  chosen(i) { if (i && i.id !== this.id && this.s.goods.of(i.id)) { this.id = i.id; this.error = '' } }
  draw() {
    const { s, link, folk, i } = this; if (!i) return [h('p.empty', 'The shop does not sell this any more.')]; const have = Object.entries(link.feed.shop.inventory ?? {}).filter(([id, v]) => id !== link.me && id !== this.mate && v.owned?.includes(i.id) && folk.of(id)).map(([id]) => id), shop = SHOP[i.slot ?? i.tab] ?? 'depot'
    return [h('div.sheet', { key: 'sheet', class: i.rarity ?? 'common' }, sheet(this.goods, i, { error: this.error, no: e => { this.error = e.message; this.soon() }, from: () => s.side?.querySelector('.pic') })), have.length > 0 && h('p.have', { key: 'have' }, h('span.faces', have.slice(0, 5).map(id => face(folk.of(id), { size: 's' }))), h('span', have.length > 3 ? `${count(have.length, 'person', 'people')} here have one` : line`${list(have.map(id => folk.name(id)))} ${have.length > 1 ? 'have' : 'has'} one`)), !inHouse() && h('button.text-btn', { key: 'go', onclick: () => { s.office.go({ shop }); s.shut() } }, icon('walk'), 'Go and look at it in the shop')] // (in the house one stands before the mirror already)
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
// The tab "Clothes" where one changes how one looks (looks-design.js): the outfits that are mine, on and off with one tap, and the way to more.
// null: nobody can dress this one here (an agent of mine)
export function clothes(p, id = p.link.me) {
  const { s, link } = p, { goods } = s, all = shelves(link.feed.shop).find(q => q.id === 'outfits')?.l; if (!all || id !== link.me || !link.can('wear')) return null; const mine = all.filter(i => ['mine', 'free'].includes(goods.stand(i).is))
  return [mine.length ? h('ul.wares.tall', { key: 'mine' }, mine.map(i => { const { on } = goods.stand(i); return h('li', { key: i.id }, h('button.ware', { 'data-id': i.id, class: `${i.rarity ?? 'common'} mine ${on ? 'on' : ''}`, 'aria-pressed': String(on), 'aria-label': i.name, onclick: e => goods.use(i, !on, e.currentTarget) }, h('span.tile', picture(i, true), on && h('b.from.good', icon('check'), 'On')), h('b', bdi(i.name)))) })) : h('p.lead', { key: 'none' }, h('b', 'No outfit yet.'), ' The shop has a rail full of them.'), h('button.btn', { key: 'more', onclick: () => s.show('market', { shop: 'outfits' }) }, icon('market'), mine.length ? 'More outfits' : 'See them all')]
}
