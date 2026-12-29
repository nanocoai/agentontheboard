// SPDX-License-Identifier: Apache-2.0
// The journey of the club: what everybody moved together carries it on. Above, a crowd of lights, each one somebody's; how much is
// missing; and the way so far, one stop after the other. When it is full anybody rings the bell | blows the whistle: a big round
// thing one holds for a moment. Then everybody counts down together.
import { bdi, h } from '../screens/dom.js'
import { roll } from '../screens/money.js'
import { Card, head, hue, live } from './card.js'
import { Hold } from './hold.js'
import { Lights } from './lights.js'
import { lift } from './next.js'
import { track } from './numbers.js'
import { pin } from './signs.js'
import { cap, count, dayName, goal } from './words.js'
export class Journey extends Card {
  static at = 'heart'
  constructor(s, data) { super(s, data); const soccer = s.sport === 'soccer'; this.soccer = soccer; this.art = new Lights(this.now()); this.bell = new Hold({ ms: 1000, round: true, cls: 'bell', key: 'bell', sound: n => s.sound(n), tell: t => s.say(t), done: el => this.ring(el), twice: 'Press again', short: 'A little longer' }); this.bell.el.setAttribute('aria-label', soccer ? 'Blow the whistle: hold it for a second' : 'Ring the bell: hold it for a second'); this.bell.say(pin(soccer ? 'whistle' : 'bell')) }
  now() { const { club } = this, { tank: k } = club; return { sport: club.sport, by: k.by, share: k.share, ready: k.ready, me: club.me, colour: id => hue(club.person(id)) } }
  get goal() { return goal(this.club.sport, this.club.tank.number) }
  get title() { const { tank: k } = this.club; return k.phase === 'countdown' ? 'Hold on tight!' : k.phase === 'ready' ? this.soccer ? 'Sold out!' : 'The whale is awake' : this.soccer ? this.goal.name : cap(this.goal.to) } get sign() { return this.goal.sign }
  drawn(el) { if (this.seen) return; this.seen = true; const way = el.querySelector('.been'); if (way) way.scrollLeft = way.scrollWidth }
  tick() { if (this.club.tank.next) this.s.redraw() }
  draw() {
    const { club, soccer } = this, { tank: k } = club; if (!k.on) return h('div.empty', { key: 'off' }, pin('moon'), h('b', 'This club stays at home.'), h('span', 'An admin can switch the journey on.')); this.art.become(this.now())
    return [live(this.art), this.far(k), this.givers(k), this.been(k)]
  }
  far(k) {
    const { club, soccer, s } = this, by = k.next?.by ? club.person(k.next.by) : null
    if (k.next) return h('div.far', { key: 'far', class: 'full' }, s.upright && track(lift(club)), h('p', h('b', by?.me ? soccer ? 'You whistled.' : 'You rang the bell.' : by ? [bdi(by.first), soccer ? ' whistled.' : ' rang the bell.'] : soccer ? 'The whistle blew.' : 'The bell rang.'), h('span', 'Everybody who is here comes along.')))
    if (k.ready) return h('div.far', { key: 'far', class: 'full' }, h('p', h('b', soccer ? 'Every seat is taken.' : 'It is full of light.'), h('span', soccer ? 'One whistle, and Cup Night begins for everybody who is here.' : `One ring, and it carries everybody who is here ${this.goal.to}.`)))
    const left = Math.max(1, k.goal - k.fuel); return h('div.far', { key: 'far' }, track(left), h('p', h('b', left === 1 ? soccer ? 'more seat' : 'more spark' : soccer ? 'more seats' : 'more sparks'), h('span', this.goal.to)))
  }
  // whose lights are these? No order that says who gave more. A tank that ran over has no more lights than its goal: then
  // my part of them is counted, as the crowd above shows it
  givers(k) {
    const { club, soccer, s } = this, folk = k.by.filter(([, n]) => n > 0).map(([id]) => club.person(id)).filter(p => p?.human).sort((a, b) => b.me - a.me || a.first.localeCompare(b.first)), one = this.one && folk.find(p => p.id === this.one), what = soccer ? 'seat' : 'light', mine = k.fuel > k.goal ? Math.max(1, Math.round(k.mine * k.goal / k.fuel)) : k.mine, pick = id => { this.one = this.one === id ? null : id; this.art.show(this.one); s.sound('tick'); s.redraw() }
    return h('div.givers', { key: 'who' }, folk.length > 1 && h('div.faces.scroll', { key: 'faces', role: 'group', 'aria-label': `Whose ${what}s are these?` }, folk.map(p => h('button.giver', { key: p.id, class: one ? one === p ? 'on' : 'off' : '', 'aria-pressed': String(one === p), 'aria-label': p.me ? 'You' : p.first, onclick: () => pick(p.id) }, head(p, { size: 's', mood: 'happy' })))),
      h('p.dim', { key: 'say', 'aria-live': 'polite' }, one && !one.me ? [`These ${what}s are from `, h('b', bdi(one.first)), '.'] : k.mine ? [h('b', roll(mine)), ` of these ${what}s ${mine === 1 ? 'is' : 'are'} yours.`] : club.guest ? `Every ${what} is a minute that somebody moved.` : `Your first ${what} comes when you move.`))
  }
  // the way so far, and the next stop
  been(k) {
    const { club, soccer } = this, today = club.day(), l = [...k.flown].reverse(), stop = (n, cls, ...say) => { const g = goal(club.sport, n); return h('li.stop', { key: n, class: cls }, h('span.stop-pin', pin(soccer && cls !== 'then' ? 'trophy' : g.sign)), h('b', cap(g.name.replace(/^the /, ''))), ...say) }
    return h('ol.been.scroll', { key: 'been', 'aria-label': soccer ? 'The Cup Nights so far' : 'Where the club has been' }, !soccer && h('li.stop.start', { key: 0 }, h('span.stop-pin', pin('drops')), h('b', 'Home'), h('small', 'the sea')), l.map(v => { const by = v.by && club.person(v.by); return stop(v.number, '', h('small', dayName(club.day(Date.parse(v.at)), today)), by && h('small', by.me ? 'You' : bdi(by.first), soccer ? ' whistled' : ' rang')) }), stop(k.number, 'goal', h('small', 'next')), stop(k.number + 1, 'then'))
  }
  foot() {
    const { club, soccer, s } = this, { tank: k } = club; if (!k.on || k.next || club.guest && !k.ready) return []; if (!k.ready) return [h('p.foot-say', { key: 'say' }, soccer ? 'Every minute that counts takes a seat.' : 'Every minute that counts is one more light.'), h('button.go.wide.tall', { key: 'moved', 'data-first': true, onclick: e => s.show('moved', {}, { root: true, from: e.currentTarget }) }, 'I moved')]
    if (!club.can('launch')) return [h('p.foot-say', { key: 'say' }, soccer ? 'Somebody of the club blows the whistle.' : 'Somebody of the club rings the bell.')]; return [h('div.bell-box', { key: 'bell' }, live(this.bell), h('p.foot-say', soccer ? 'Hold the whistle' : 'Hold the bell'))]
  }
  // the lines that ran round the bell go on over the whole picture (count.js)
  async ring(el) { const { s } = this, r = await s.ask('launch', el, () => this.place.ring?.() ?? this.club.launch()); if (!r.ok) return; s.sound(this.soccer ? 'whistle' : 'bell'); if (!this.atop) return; s.hud.off.from = el.getBoundingClientRect(); s.shut() }
}
