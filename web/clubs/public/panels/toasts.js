// SPDX-License-Identifier: Apache-2.0
// Short lines about what happens in the club just now: a face or a sign, one sentence, sometimes one button. Two stand at most.
// Never a score (nobody hears it before the ball), never what somebody did not do.
import { bdi, fill, h, leave, move } from '../screens/dom.js'
import { coin } from '../screens/money.js'
import { head } from './card.js'
import { pin } from './signs.js'
import { MIN, num } from './words.js'
// what the feed tells of others, and the sign for it. The server wrote the sentence, with the names in it
const KINDS = { __proto__: null, purchase: 'shop', level_up: 'trophy', joined: 'hello', proof_approved: 'clap', approved: 'clap', gm_reward: 'medal', challenge_done: 'medal' }
export class Toasts {
  constructor(s) { this.s = s; this.el = h('div.toasts', { role: 'log', 'aria-live': 'polite', 'aria-label': 'What happens in the club' }); this.list = []; this.n = 0 }
  happened(e) {
    const { s } = this, { club } = s; if (document.hidden || s.filming || club.now - Date.parse(e.at) > 2 * MIN) return
    // somebody says hello to me: I can say it back at once
    if (e.kind === 'hello' && e.targets?.includes(club.me) && e.actor !== club.me) return this.add({ who: e.actor, text: 'says hello!', long: 12_000, tone: 'mine', act: ['Hello!', async b => { const r = await s.ask(`hello ${e.actor}`, b, () => club.hello(e.actor)); if (r.ok) s.sound('tick') }], coins: e.data?.coins })
    if (e.actor === club.me || !KINDS[e.kind]) return; this.add({ who: e.actor, sign: KINDS[e.kind], text: e.text, raw: true })
  }
  // { who, sign, text, act: [name, fn], coins, long, tone, still: () => true as long as it is so }     from the world: { icon, who, text }
  add(t) {
    t = { at: Date.now(), id: ++this.n, tone: '', ...t, sign: t.sign ?? t.icon }; const twin = this.list.find(q => q.text === t.text && q.who === t.who); if (twin) { twin.at = t.at; return } this.list.push(t); while (this.list.length > (this.s.phone ? 1 : 2)) this.list.shift(); this.s.soon(); clearInterval(this.timer); this.timer = setInterval(() => this.tidy(), 500)
  }
  tidy() { const now = Date.now(), l = this.list.filter(t => now - t.at < (t.long ?? 5200) && t.still?.() !== false); if (l.length !== this.list.length) { this.list = l; this.draw() } if (!l.length) clearInterval(this.timer) }
  gone(t) { this.list = this.list.filter(q => q !== t); this.draw() }
  line(t) {
    const p = t.who ? this.s.club.person(t.who) : null; return h('div.toast.plate', { key: t.id, class: t.tone }, p ? head(p, { size: 's', mood: 'joy' }) : pin(t.sign ?? 'bulb'), h('p', p && !t.raw && [bdi(p.first), ' '], t.text), t.coins ? h('b.price', `+${num(t.coins)}`, coin()) : null, t.act && h('button.go', { onclick: async e => { const b = e.currentTarget; await t.act[1](b); this.gone(t) } }, t.act[0]))
  }
  draw() {
    const { el } = this, keep = new Set(this.list.map(t => String(t.id))); for (const c of [...el.children]) if (!keep.has(c._key) && !c._going) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-2rem) scale(.95)' }], 200)
    const had = new Set([...el.children].map(c => c._key)); fill(el, this.list.map(t => this.line(t))); for (const c of el.children) if (!had.has(c._key)) move(c, [{ opacity: 0, transform: 'translateX(-3rem) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 520 })
  }
}
