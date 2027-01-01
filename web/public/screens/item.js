// SPDX-License-Identifier: Apache-2.0
// One thing of the shop, beside the thing itself: what it is, how rare, what it costs, and what I can do with it. The same words
// and buttons stand in the catalogue (shop.js), so buying works the same in both places.
import { bdi, fill, h, holdKeys, icon, leave, live, move } from './dom.js'
import { burst, coin, price } from './money.js'
import { pace, room, rowsOf, stand, ways } from './sums.js'
import { RARITY, SLOT, count, list, long, num, placed, verbs, wearable, DAY } from './words.js'
import { GOODS } from './goods.js'
import { WARDROBE } from '../office/wardrobe.js'
let pictures = null
// the id of the thing that is tried on right now, wherever it was chosen
export const trial = office => office.trying?.id ?? office.trying ?? null
// the items helper's pictures (office/items.js: icon(id) → url), when the page has them
export const itemPictures = p => { pictures = p }
export const cardPicture = c => pictures?.card?.(c.id) ?? pictures?.icon?.(c.id) ?? null
export const picture = (i, later = false) => { const url = pictures?.icon?.(i.id); return url ? h('img.pic', { src: url, alt: '', draggable: 'false', decoding: 'async', loading: later ? 'lazy' : null }) : h('span.pic.none', icon({ hat: 'crown', back: 'flight', pet: 'people', smack: 'smack', card: 'card' }[i.slot] ?? (i.goal ? 'upgrade' : 'market'))) }
export const about = i => i.description ?? WARDROBE[i.id] ?? GOODS[i.id] ?? GOODS[`upgrade-${i.id}`] ?? ''
// Everything one does with a thing. how: where the sound and the coins start, a place for the words of the office when it says no
// (for the desk of an agent of mine: for-agent.js)
export class Goods {
  yours = 'Yours'; where(i) { return SLOT[i.slot] }
  constructor(s) { this.s = s } get link() { return this.s.link } get shop() { return this.link.feed.shop ?? {} }
  of(id) { return this.shop.catalog?.find(i => i.id === id) ?? null }
  stand(i) { const me = this.link.me; return stand(i, { coins: this.link.coins, level: this.link.score()?.level?.n ?? 1, inventory: this.shop.inventory?.[me] }) }
  async buy(i, button, from, no) {
    const { s } = this, { office } = s, id = `item ${i.id}`; if (s.once.has(id)) return { ok: false }; s.hud.from(from); const r = await s.ask_(id, button, () => office.buy(i), { no }); if (!r.ok) return r; s.sound('buy'); burst(s.fx, from ?? button, 18, 130); if (trial(office)) office.try(null)
    // the world shows it now: nothing stands in front of that. (The list of the shop stays open beside the mirror: one may want a second thing)
    if (s.itemCard.held) s.itemCard.letGo(); if (!(s.panel?.stays && wearable(i) && !s.rises)) s.shut()
    // bought to be used: it goes on (or on the desk) at once, if there is room
    await new Promise(ok => setTimeout(ok, 60)); if (!this.stand(i).on && (wearable(i) || placed(i) && this.free(i))) await (placed(i) ? office.show(i, true) : office.wear(i, true)); s.settings.do(wearable(i) ? 'wear' : 'thing'); this.fresh = i.id; s.soon(); return r
  }
  use(i, on, button, no) { const { s } = this; return s.ask_(`item ${i.id}`, button, () => placed(i) ? s.office.show(i, on) : s.office.wear(i, on), { ok: () => s.sound(on ? 'wear' : 'tap'), no }) }
  free(i) { const [have, most] = room(this.shop, this.link.me)[i.slot] ?? [0, 1]; return most === undefined || have < most }
  /** There is no place left for it, and what one says then (small: at the foot of the list) */
  full(i, st = this.stand(i)) { return st.is === 'mine' && !st.on && placed(i) && !this.free(i) }
  noRoom(i, small = false) { return small ? 'No room there. Put something away first.' : i.slot === 'desk' ? 'Your desk is full. Put something away first.' : i.slot === 'floor' ? 'There is no more room beside your desk.' : 'The shelf is full.' }
  try(i) { const { s } = this, on = trial(s.office) === i.id; s.sound('tap'); s.office.try(on ? null : i); s.soon() }
  // "You need 40 more coins: eight merges, or ten approvals. About 2 days at your pace."
  hint(i, st = this.stand(i)) {
    const { link } = this, rows = rowsOf(link.feed, link.me); if (!link.me) return null; if (st.is === 'level') return [h('b', `Opens at level ${num(i.level_min)}.`), ` You are level ${num(link.score()?.level?.n ?? 1)}.`]; if (st.is === 'locked') return [i.lock_reason || 'It is locked for now.']; if (st.is !== 'poor') return null
    const w = ways(st.need, link.feed.office.rules?.earn, rows).map(q => q.text), day = pace(rows, link.now); return [h('b', `You need ${count(st.need, 'more coin')}`), w.length ? `: ${list(w, 'or')}.` : '.', day >= 1 && st.need / day < 60 ? h('span.pace', `At your pace that is ${st.need / day < 1 ? 'less than a day' : long(Math.ceil(st.need / day) * DAY)}.`) : null]
  }
}
// The one button of a thing: buy it, or use what is mine. What one cannot buy yet shakes its head
export function deed(goods, i, how = {}) {
  if (goods.deed) return goods.deed(i, how); const { no, from, small = false, cls = '' } = how, { s } = goods, st = goods.stand(i), v = verbs(i), own = st.is === 'mine' || st.is === 'free', full = goods.full(i, st)
  return own ? (wearable(i) || placed(i)) && h('button.btn', { key: 'use', class: `${st.on ? 'dark' : 'good'} ${cls}`, 'data-first': true, 'aria-disabled': full ? 'true' : null, onclick: e => { if (!full) goods.use(i, !st.on, e.currentTarget, no) } }, icon(st.on ? 'minus' : placed(i) ? 'desk' : 'check'), st.on ? v.off : v.on)
    : s.link.can('buy') && h('button.btn.gold', { key: 'buy', class: cls, 'data-first': st.is === 'buy', 'aria-disabled': st.is === 'buy' ? null : 'true', 'aria-label': `${v.buy}, ${count(i.price, 'coin')}`, onclick: e => { if (st.is === 'buy') goods.buy(i, e.currentTarget, from?.() ?? e.currentTarget, no); else shakes(s, e.currentTarget) } }, st.is === 'level' || st.is === 'locked' ? icon('lock') : null, wearable(i) || small ? 'Buy' : v.buy, price(i.price))
}
export const shakes = (s, el) => { s.sound('error'); move(el, [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { ms: 260, ease: 'linear' }) }
// what stands on the card of a thing: the same beside the thing and in the catalogue
export function sheet(goods, i, { error = '', no, from, small = false } = {}) {
  const { s } = goods, st = goods.stand(i), trying = trial(s.office) === i.id, rare = i.rarity ?? 'common', hint = goods.hint(i, st), able = s.link.can('buy'), here = () => from?.() ?? null, full = goods.full(i, st), me = !goods.who
  return [h('div.stage', { class: rare }, h('span.beams', h('i')), picture(i), h('span.kind', RARITY[rare] ?? rare), (st.is === 'mine' || st.is === 'give') && h('span.mine', icon('check'), st.is === 'give' ? 'Yours' : st.on ? (placed(i) ? 'On show' : wearable(i) ? 'In use' : goods.yours) : goods.yours)),
    h('div.facts', h('h3', bdi(i.name)), about(i) && h('p.about', about(i)), h('p.small', [goods.where(i), !s.link.me && i.price > 0 && count(i.price, 'coin'), i.brand && ['by ', bdi(i.brand)], (i.level_min ?? 1) > 1 && `level ${num(i.level_min)}`].filter(Boolean).flatMap((x, n) => n ? [' · ', x] : [x])), i.play && h('dl.play', [['Power', i.play.power], ['Control', i.play.control], ['Edge', i.play.edge, 100]].map(([n, x, of = 10]) => h('div', h('dt', n), h('dd', h('span.bar', h('i', { style: { transform: `scaleX(${x / of})` } })), h('span.vh', num(x))))))),
    hint && h('p.hint', { class: st.is }, st.is === 'level' || st.is === 'locked' ? icon('lock') : coin(), h('span', hint)), error && h('p.error', { role: 'alert' }, error), full && h('p.hint', icon('desk'), h('span', goods.noRoom(i))),
    h('div.acts', me && able && st.is !== 'mine' && st.is !== 'free' && wearable(i) && h('button.btn.dark', { key: 'try', 'aria-pressed': String(trying), 'data-first': st.is !== 'buy', onclick: () => goods.try(i) }, icon('mirror'), trying ? 'Take it off' : 'Try it on'),
      deed(goods, i, { no, from: here, small }))]
}
// the card that floats beside the thing one stands in front of
export class ItemCard {
  constructor(s) { this.s = s; this.goods = s.goods = new Goods(s); this.el = h('div.item-card', { hidden: true }); this.id = null; this.held = false }
  shows(n) { return n?.kind === 'item' && !!this.goods.of(n.id) && !this.s.stack.length }
  take(n) { if (n) this.s.near = n; this.held = true; this.draw(); const card = live(this.el); (card?.querySelector('.acts .dark, .acts .good') ?? card)?.focus({ preventScroll: true }); this.s.soon() }
  letGo() { this.held = false; this.s.home(); this.s.soon() }
  draw() {
    const { s } = this, n = s.near, i = !s.tv && this.shows(n) && !s.waitCard.shown ? this.goods.of(n.id) : null; if (!i) { if (this.id) { this.id = null; this.held = false; this.error = ''; if (s.office.trying && !s.stack.length) s.office.try(null); const c = live(this.el); if (c) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px) scale(.93)' }], 160).then(() => { if (!this.id) this.el.hidden = true }) } return }
    const fresh = this.id !== i.id; if (fresh) { this.error = ''; if (this.id && trial(s.office) && trial(s.office) !== i.id) s.office.try(null) } this.id = i.id; this.el.hidden = false
    holdKeys(this.el, () => fill(this.el, h('section.card.glass', { key: 'card', class: i.rarity ?? 'common', 'aria-label': i.name, tabindex: '-1' }, sheet(this.goods, i, { error: this.error, no: e => { this.error = e.message; s.soon() }, from: () => this.el.querySelector('.pic') }), s.input !== 'touch' && !this.held && h('p.how', h('span.cap', { class: s.input === 'pad' ? 'pad' : '' }, s.input === 'pad' ? 'B' : 'E'), 'to choose'))))
    if (fresh) { move(live(this.el), [{ opacity: 0, transform: 'translateY(26px) scale(.86)' }, { opacity: 1, transform: 'none' }], { ms: 520 }); s.sound('tick') } if (!this.moving) this.follow()
  }
  // it stays beside the thing while one walks
  follow() {
    const { s, el } = this; this.moving = true; let x = null, y = null; const step = () => {
      if (!this.id) { this.moving = false; return } requestAnimationFrame(step); if (s.phone) { if (x !== null || el.style.transform) { el.style.transform = ''; x = null } return }
      const q = s.office.spot?.(s.near); const w = el.offsetWidth, hgt = el.offsetHeight, free = s.free ?? { x: 0, y: 0, w: innerWidth, h: innerHeight }, side = q && q.x > free.w * 0.55 ? -1 : 1, X = Math.max(16, Math.min(free.w - w - 16, q ? q.x + side * 90 - (side < 0 ? w : 0) : free.w * 0.6)), Y = Math.max(96, Math.min(free.h - hgt - 104, q ? q.y - hgt * 0.5 : free.h * 0.3)); x = x === null ? X : x + (X - x) * 0.16; y = y === null ? Y : y + (Y - y) * 0.16; el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }; step()
  }
}
