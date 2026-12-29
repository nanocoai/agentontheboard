// SPDX-License-Identifier: Apache-2.0
// The shop: things stand on real shelves, each in the light of how rare it is, with its price on a tag. Whatever one chooses one
// wears at once (only I see it: place.try), and the counter below says what it costs, what is missing, how to get it. Buying is a
// button one holds. A victory move is shown, a trophy goes on the shelf, everything else is put on.
import { calm, h, move } from '../screens/dom.js'
import { bump, burst, coin, fly, roll } from '../screens/money.js'
import { Card, live } from './card.js'
import { Hold } from './hold.js'
import { pin } from './signs.js'
import { away, count, num } from './words.js'
export const RARE = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', unique: 'One of a kind' }
// The picture of a thing, standing on the ground: how much air is under it is measured once
const AIR = new Map(), at = id => new URL(`../assets/things/pics/${id}.webp`, import.meta.url).href
function stands(img, id) {
  if (!AIR.has(id)) try { const n = 48, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let y = n - 1; for (; y > n / 2; y--) { let sum = 0; for (let x = 0; x < n; x++) sum += d[(y * n + x) * 4 + 3]; if (sum > 260) break } AIR.set(id, (n - 1 - y) / n) } catch { AIR.set(id, 0) }
  img.style.translate = `0 ${(AIR.get(id) * 100).toFixed(1)}%`
}
// a thing without a picture yet: its place stays empty, and a soft light turns there
export const picture = (t, cls = '') => h('img.pic', { key: `pic ${t.id}`, class: cls, src: at(t.id), alt: '', draggable: 'false', loading: 'lazy', decoding: 'async', onload: e => stands(e.currentTarget, t.id), onerror: e => { const o = h('span.pic.none', { key: `pic ${t.id}`, class: cls }, h('i')); e.currentTarget.replaceWith(o) } })
const isMove = t => t.slot === 'celebration', isTrophy = t => t.slot === 'shelf'
export class Shop extends Card {
  static at = 'shop'
  constructor(s, data) {
    super(s, data); const { shop } = this.club, t = this.club.thing(this.id); this.tab = t?.tab ?? Shop.last ?? shop.tabs[0]?.id; if (!shop.tabs.some(q => q.id === this.tab)) this.tab = shop.tabs[0]?.id
    this.pick = t?.id ?? this.tempt(); this.hold = new Hold({ sound: n => s.sound(n), tell: t => s.say(t), done: () => this.buy(), twice: 'Press again to buy it' })
  }
  get title() { return 'Shop' } get sign() { return 'shop' }
  tabs() { return this.club.shop.tabs } extra() { return this.club.guest ? null : h('span.price.purse', coin(), roll(this.club.purse.coins)) }
  get rows() { const l = this.club.shop.things.filter(t => t.tab === this.tab), out = []; for (let i = 0; i < l.length; i += 3) out.push(l.slice(i, i + 3)); return out }
  get thing() { return this.club.thing(this.pick) }
  // what one would like most, on the first two shelves: the finest thing one can have now, else the next one to get
  tempt() { const l = this.club.shop.things.filter(t => t.tab === this.tab).slice(0, 6); return (l.filter(t => t.can === 'buy').sort((a, b) => b.price - a.price)[0] ?? l.find(t => t.can === 'poor') ?? l.find(t => t.on) ?? l[0])?.id ?? null }
  open() { this.wearing(true) }
  close() { this.place.try?.(null) }
  turned() { Shop.last = this.tab; this.pick = this.tempt(); this.wearing() }
  again(data) { const t = this.club.thing(data.id); if (t) { this.tab = t.tab; this.choose(t) } }
  focus(el) { return this.s.input === 'touch' ? null : el.querySelector('.thing.on') }
  drawn(el) { if (this.first !== this.pick) { this.first = this.pick; this.near(el.querySelector('.thing.on')) } }
  // its shelf stands where one sees all of it
  near(b) { const box = this.s.body, row = b?.closest('.shelf'); if (!row || !box) return; const top = row.offsetTop - 14, low = row.offsetTop + row.offsetHeight + 22 - box.clientHeight, to = top < box.scrollTop ? top : low > box.scrollTop ? low : null; if (to !== null) box.scrollTo({ top: to, behavior: calm() ? 'instant' : 'smooth' }) }
  wearing(quiet) { const t = this.thing; this.place.try?.(t && !isMove(t) ? t : null); if (t && isMove(t) && !quiet) this.place.celebrate?.(t.id) }
  choose(t, el) { const { s } = this; if (this.pick === t.id && isMove(t)) return this.place.celebrate?.(t.id); this.pick = t.id; this.first = t.id; s.sound('pick'); this.wearing(); s.redraw(); this.near(el); const pic = el?.querySelector('.pic'); if (pic) move(pic, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-26%) scale(1.16) rotate(-5deg)', offset: 0.35 }, { transform: 'none' }], { ms: 620 }) }

  // ---- the shelves
  draw() { const { rows } = this; return rows.map((l, i) => h('div.shelf', { key: `${this.tab} ${i}`, class: rows.length < 3 ? 'few' : '' }, l.map(t => this.one(t)), h('i.plank', { 'aria-hidden': 'true' }))) }
  one(t) {
    const on = t.id === this.pick, says = t.own ? t.on ? isTrophy(t) ? 'on your shelf' : 'you have it on' : 'yours' : t.can === 'level' || t.can === 'locked' ? t.level > 1 ? `opens at level ${num(t.level)}` : t.why ?? 'not open yet' : count(t.price, 'coin')
    return h('button.thing', { key: t.id, class: `${t.rarity} ${on ? 'on' : ''} ${t.can}`, 'aria-pressed': String(on), 'aria-label': `${t.name}, ${RARE[t.rarity] ?? t.rarity}: ${says}`, onclick: e => this.choose(t, e.currentTarget) }, h('i.light'), h('i.foot-shade'), picture(t),
      h('span.slip', { class: t.own ? t.on ? 'worn' : 'mine' : t.can === 'level' || t.can === 'locked' ? 'shut' : '' }, t.own ? t.on ? isTrophy(t) ? 'Shown' : 'On' : 'Yours' : t.can === 'level' || t.can === 'locked' ? [pin('lock'), t.level > 1 ? `Level ${num(t.level)}` : 'Later'] : [coin(), num(t.price)]))
  }

  // ---- the counter. A guest looks at everything, and reads how one comes to it here
  foot() {
    const { club, thing: t } = this; if (!t) return [h('p.foot-say', { key: 'say' }, 'The shelves are being filled. Come back a little later.')]; const { purse } = club, level = club.office.levels?.[t.level - 1]
    const say = club.guest ? t.can === 'level' && level ? `Opens at level ${num(t.level)}, ${level.name}.` : t.can === 'locked' ? t.why ?? 'Not open yet.' : 'Moving pays for it.' : { mine: t.on ? isTrophy(t) ? 'It stands on your shelf.' : isMove(t) ? 'You do this when you win.' : 'You have it on.' : 'It is yours.', buy: `You keep ${count(purse.coins - t.price, 'coin')}.`, poor: away(t.need, club), level: `Opens at level ${num(t.level)}${level ? `, ${level.name}` : ''}. ${level ? `${num(Math.max(1, level.xp - purse.xp))} XP to go.` : ''}`, locked: t.why ?? 'Not open yet.' }[t.can], share = club.guest ? null : t.can === 'poor' ? purse.coins / t.price : t.can === 'level' && level ? purse.xp / level.xp : null
    return [h('div.counter', { key: 'counter', class: t.rarity }, h('span.rarity', { key: 'r' }, h('i.gem'), RARE[t.rarity] ?? t.rarity), h('h3.big', { key: `n ${t.id}` }, t.name), h('p.dim', { key: 'p' }, say), share !== null && h('span.lanes', { key: 'l', role: 'img', 'aria-label': `${num(Math.floor(share * 100))} percent of the way` }, h('i', { style: { width: `${Math.max(3, Math.min(100, share * 100)).toFixed(1)}%` } }))),
      h('div.deeds', { key: 'deeds' }, this.deeds(t))]
  }
  deeds(t) {
    const { s } = this, again = isMove(t) ? h('button.soft.tall', { key: 'show', onclick: () => this.place.celebrate?.(t.id) }, 'Show it') : null
    if (this.club.guest) return [again]; if (t.can === 'buy') return [again, live(this.hold.say('Hold to buy', h('span.price', coin(), num(t.price))))]
    if (t.own) return [again, h(t.on ? 'button.soft.wide.tall' : 'button.go.wide.tall', { key: t.on ? 'off' : 'on', onclick: e => this.wear(t, !t.on, e.currentTarget) }, h('span', t.on ? isTrophy(t) ? 'Put it away' : isMove(t) ? 'Without a move' : 'Take it off' : isTrophy(t) ? 'Put it on the shelf' : isMove(t) ? 'My victory move' : 'Put it on'))]
    // no coins yet: the way to them is to move
    return [again, h('button.go.wide.tall', { key: 'moved', onclick: e => s.show('moved', {}, { root: true, from: e.currentTarget }) }, 'I moved')]
  }
  async wear(t, on, button) { const { s, club } = this, r = await s.ask(`wear ${t.id} ${on}`, button, () => club.wear(t.id, on)); if (!r.ok) return; s.sound(on ? 'wear' : 'tap'); if (on && isMove(t)) this.place.celebrate?.(t.id); if (on) this.place.try?.(null); s.say(`${t.name}: ${on ? 'on' : 'off'}`) }
  async buy() {
    const { s, club, thing: t } = this, { el } = this.hold; if (!t || t.can !== 'buy') return; const side = s.side, from = s.hud.el.querySelector('.me .coin') ?? side?.querySelector('.purse'), spot = side?.querySelector('.thing.on .pic')
    const r = await s.ask(`buy ${t.id}`, el, () => club.buy(t.id), { more: { need: t.need, level: t.level } }); if (!r.ok || r.again) return
    // the coins go to the shop, the thing jumps off its shelf, and it is on at once: one has seen it on oneself already
    s.sound('buy'); if (this.atop) fly(s.fx, s.upright ? side?.querySelector('.purse') : from, spot, Math.min(10, 3 + t.price / 25), { land: i => { if (i % 2 === 0) s.sound('tick') } }).then(() => { burst(s.fx, spot, 18, 110); bump(spot, 1.6) }); s.say(`${t.name} is yours.`)
    setTimeout(() => s.moment({ id: `buy ${t.id}`, tone: 'low', title: t.name, text: isTrophy(t) ? 'Yours. It stands on your shelf.' : isMove(t) ? 'Yours. Win a point and show it.' : 'Yours, and it suits you.', sound: 'mine', many: 40, ms: 2800 }), 520); if (isMove(t)) this.place.celebrate?.(t.id); await club.wear(t.id, true); this.place.try?.(null); s.redraw()
  }
}
