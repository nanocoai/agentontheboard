// SPDX-License-Identifier: Apache-2.0
// The desk of an AI agent of mine, built from the same shop: I buy a thing for it, or give it one of mine, and it stands on its desk at once. One tap
// brings it back to me. (What an office allows: server/src/agent-desks.ts. What one sees of it in the house: house/at-desk.js)
//   mates(link)        my agents that have a desk; none where one cannot do this
//   new Theirs(s, id)  the things of the shop as they are for one of them: Goods (item.js) with other answers, and its own one button
//   whom(panel)        "For me", "For Beep": at the foot of the shop, for who has an agent
import { bdi, h, icon } from './dom.js'
import { face } from './face.js'
import { Goods, shakes } from './item.js'
import { burst, price } from './money.js'
import { room, stand } from './sums.js'
import { count, placed, wearable, whose } from './words.js'
const PAUSE = 700 // after something was done its button is another one: a double click must not press that too
export const forDesk = i => ['desk', 'floor', 'deskset', 'chair'].includes(i?.slot)
export const mates = link => !link.can('give') ? [] : link.feed.people.filter(p => p.kind === 'agent' && p.owner === link.me && p.shown !== false)
export class Theirs extends Goods {
  yours = 'Has it'; done = 0; where(i) { return { deskset: 'Its desk', chair: 'Its chair', desk: 'Stands on its desk', floor: 'Stands beside its desk' }[i.slot] }
  constructor(s, who) { super(s); this.who = who }
  get name() { return this.s.folk.of(this.who)?.name ?? 'your agent' }
  has(id, i) { return !!this.shop.inventory?.[id]?.owned?.includes(i.id) }
  /** As for me (sums.js), and one word more: 'give' is mine and could be theirs */
  stand(i) { const { link } = this, st = stand(i, { coins: link.coins, level: link.score()?.level?.n ?? 1, inventory: this.shop.inventory?.[this.who] }); return st.is !== 'mine' && this.has(link.me, i) ? { is: 'give', on: false, need: 0 } : st }
  free(i) { const [have, most] = room(this.shop, this.who)[i.slot] ?? [0, 1]; return most === undefined || have < most }
  // (the office takes no coins for a thing that has no place there)
  full(i, st = this.stand(i)) { return !st.on && placed(i) && !this.free(i) }
  noRoom(i) { return i.slot === 'desk' ? `${whose(this.name)} desk is full. Take something back first.` : `No more room beside ${whose(this.name)} desk. Take something back first.` }
  /** type: buy, give, back, show, hide, wear, unwear. from: where the coins and the sparks start */
  async does(type, i, button, { from = button, no } = {}) {
    const { s, who } = this; if (performance.now() < this.done) return { ok: false }; if (type === 'buy') s.hud.from(from); const r = await s.ask_(`item ${i.id}`, button, () => s.office.forAgent(type, i, who), { no }); if (!r.ok) return r; this.done = performance.now() + PAUSE
    if (type === 'buy' || type === 'give') { s.sound(type === 'buy' ? 'buy' : 'wear'); burst(s.fx, from ?? button, type === 'buy' ? 18 : 10, 130) } else s.sound('tap')
    // it is mine again (the feed may say so a moment later): it goes back to my own desk, if there is a place for it
    if (type === 'back') { s.toast({ icon: 'redo', tone: 'good', text: `${i.name} is yours again.` }); await new Promise(ok => setTimeout(ok, 60)); const { goods } = s, on = placed(i); if (!goods.stand(i).on && (on ? goods.free(i) : wearable(i) && !s.office.worn()[i.slot])) await (on ? s.office.show(i) : s.office.wear(i)) }
    s.soon(); return r
  }
  /** The one button: buy it for them, give them mine, and take back what they have. Do I have the same thing already, it is put away there instead. */
  deed(i, { no, from, small = false, cls = '' } = {}) {
    const { s, name } = this, st = this.stand(i), full = this.full(i, st), on = placed(i) ? 'show' : 'wear', off = placed(i) ? 'hide' : 'unwear'
    const go = (type, look, sign, say, { shut = false, label = null, more = null } = {}) => h('button.btn', { key: type, class: `${look} ${cls}`, 'data-first': !shut, 'aria-disabled': shut ? 'true' : null, 'aria-label': label, onclick: e => shut ? shakes(s, e.currentTarget) : this.does(type, i, e.currentTarget, { from: from?.() ?? e.currentTarget, no }) }, sign && icon(sign), say, more)
    if (st.is === 'mine') return !st.on && !full ? go(on, 'good', placed(i) ? 'desk' : 'check', 'Use it') : this.has(s.link.me, i) ? go(off, 'dark', 'minus', 'Put it away', { shut: !st.on }) : go('back', 'dark', 'redo', 'Take it back')
    if (st.is === 'give') return go('give', 'good', 'gift', name.length > 14 ? 'Give it' : `Give it to ${name}`, { shut: full, label: `Give it to ${name}` })
    return s.link.can('buy') && go('buy', 'gold', st.is === 'level' || st.is === 'locked' ? 'lock' : null, small || name.length > 14 ? 'Buy' : `Buy for ${name}`, { shut: full || st.is !== 'buy', label: `Buy for ${name}, ${count(i.price, 'coin')}`, more: price(i.price) })
  }
}
/** Who is it for? Only whoever has an agent is asked. panel: the shop (shop.js) */
export function whom(panel) {
  const { s, link } = panel, l = mates(link); if (!l.length) return null; const pick = (id, ...say) => h('button.pick', { key: `for ${id ?? 'me'}`, class: panel.mate === id ? 'on' : '', 'aria-pressed': String(panel.mate === id), onclick: () => panel.turn(id) }, ...say)
  return h('div.picks.whom', { key: 'whom', role: 'group', 'aria-label': 'Who is it for?' }, pick(null, face(link.person(link.me), { size: 'xs' }), 'For me'), l.map(p => pick(p.id, face(p, { size: 'xs', badge: false }), h('span', 'For ', bdi(p.name)))))
}
