// SPDX-License-Identifier: Apache-2.0
// The club is an album: every member a card, the two teams on their pages. A card opens large: how strong somebody is, what they
// wear, and what one can do for them. Whoever is new gets a hello from everybody, once each, with coins if one likes.
import { bdi, h } from '../screens/dom.js'
import { doors, outside } from '../screens/doors.js'
import { burst, price } from '../screens/money.js'
import { unread } from './board.js'
import { Card, body } from './card.js'
import { picture } from './shop.js'
import { pin } from './signs.js'
import { FOUR, playerCard, sideOf, sticker, turns } from './sticker.js'
import { count, few, num } from './words.js'
const DOORS = [['journey', 'Journey', 'planet'], ['board', 'Board', 'board'], ['prefs', 'Settings', 'gear']], GIFTS = [0, 5, 10, 25, 50]
export const greeted = (s, id) => s.settings.did(`hello ${id}`)
export class People extends Card {
  get title() { return bdi(this.club.name) } get sign() { return `crest${this.s.sport}` }
  get fresh() { return this.club.guest ? [] : this.club.players.filter(p => p.fresh && !p.me && !greeted(this.s, p.id)) }
  open_(p, el) { this.s.show(p.me ? 'me' : 'person', p.me ? {} : { id: p.id }, { from: el }) }
  draw() {
    const { club, s } = this, all = club.players, l = [...all].sort((a, b) => b.me - a.me || b.here - a.here || club.level(b.id).n - club.level(a.id).n || a.first.localeCompare(b.first)), pages = club.teams.map(t => [t, l.filter(p => p.team === t.id)]).filter(([, l]) => l.length), rest = l.filter(p => !pages.some(([, l]) => l.includes(p))), [n] = this.fresh, new_ = this.fresh.length, { invite } = doors(s.link)
    if (club.guest && !all.length) return [h('div.empty', { key: 'none' }, pin('hello'), h('b', 'Nobody plays here yet.'))]; if (all.length < 2 && !club.guest) return [h('ul.album.solo', { key: 'one' }, all.map(p => h('li', { key: p.id }, sticker(club, p, { onclick: e => this.open_(p, e.currentTarget) })))), h('div.empty', { key: 'alone' }, h('b', 'You are the first one here.'), h('span', 'Every friend who joins gets a card in this album.'), invite && outside('a.go', invite, { 'data-first': true }, 'Invite them'))]
    return [n && h('button.newone.plate', { key: 'new', onclick: e => this.open_(n, e.currentTarget) }, h('span.cut-in', body(n, { mood: 'joy' })), h('span', h('b', bdi(n.first), new_ > 1 ? h('span.dim', ` and ${few(new_ - 1)} more`) : null), h('small', new_ > 1 ? 'are new here. Say hello!' : 'is new here. Say hello!')), h('i.tri')),
      ...[...pages, ...rest.length ? [[null, rest]] : []].map(([t, l], i) => h('section', { key: t?.id ?? 'rest', class: t && l[0] ? sideOf(club, l[0]) : '' }, t && h('h3.page-of', bdi(t.name), h('span', { 'aria-hidden': 'true' })), h('ul.album', l.map(p => h('li', { key: p.id }, sticker(club, p, { onclick: e => this.open_(p, e.currentTarget) }))))))]
  }
  foot() { const { s } = this; return [h('nav.doors', { key: 'doors', 'aria-label': 'More of the club' }, DOORS.filter(([id]) => (id !== 'journey' || this.club.tank.on) && s.rooms[id]).map(([id, name, sign]) => h('button.door', { key: id, class: id === 'board' && !this.club.guest && unread(s).length ? 'has-new' : '', onclick: e => s.show(id, {}, { from: e.currentTarget }) }, pin(id === 'journey' && s.sport === 'soccer' ? 'trophy' : sign), h('span', id === 'board' && this.club.guest ? 'News' : name))))] } // (what the people write to each other is theirs)
}

export class Person extends Card {
  gift = 0; asks = false
  // the eye goes to them, and home again
  open() { if (this.s.mode === 'home') this.place.go?.({ person: this.id }) } close() { if (this.s.mode === 'home' && this.place.where === 'person') this.place.go('home') }
  get p() { return this.club.person(this.id) } get hi() { const { p, s, club } = this; return p.fresh && !greeted(s, p.id) && club.can('hello') }
  get title() { return this.hi ? 'New in the club' : bdi(this.p.name) } get sign() { return this.hi ? 'hello' : `crest${this.s.sport}` }
  draw() {
    const { p, club, s } = this, { week, today } = club.moved(p.id), worn = [...new Set(Object.values(p.worn ?? {}))].map(id => club.thing(id)).filter(Boolean), duels = club.results.filter(r => (r.winner === p.id && r.loser === club.me) || (r.loser === p.id && r.winner === club.me)), mine = duels.filter(r => r.winner === club.me).length
    const st = club.stats(p.id); return [playerCard(club, p, { mood: p.here || this.hi ? 'joy' : 'happy', four: !s.low }), h('div.about', { key: 'about' }, s.low && h('ul.fourline', { key: 'four' }, FOUR.map(([k, name]) => h('li', { key: k, title: name }, pin(k), h('span.vh', name), h('b', num(st[k]))))), this.hi ? h('p.lead', { key: 'new' }, h('b', bdi(p.first)), ' came just now. A hello from you, and nobody starts alone.') : h('p.lead', { key: 'say' }, p.here ? 'Is here right now. ' : '', today.active ? 'Active today!' : week.days ? `${count(week.days, 'active day')} this week.` : ''),
      duels.length ? h('p.lead.dim', { key: 'duels' }, 'You against each other: ', h('b.duel', `${num(mine)} : ${num(duels.length - mine)}`)) : null, worn.length ? h('div.wears', { key: 'wears', 'aria-label': `Wears: ${worn.map(t => t.name).join(', ')}` }, worn.slice(0, 6).map(t => h('span.wear', { key: t.id, title: t.name }, picture(t)))) : null)]
  }
  drawn(el) { turns(el) }
  foot() {
    const { p, s, club, hi } = this; if (p.gone || p.bot || club.guest) return []; if (hi) { const most = Math.min(club.purse.coins, club.office.rules?.gifts?.hello_max ?? 50), l = GIFTS.filter(n => n <= most); return [this.asks && l.length > 1 && h('div.picks.stakes', { key: 'gift', role: 'radiogroup', 'aria-label': 'With a gift?' }, l.map(n => h('button.pick', { key: n, role: 'radio', 'aria-checked': String(n === this.gift), class: n === this.gift ? 'on' : '', onclick: () => { this.gift = n; s.sound(n ? 'coin' : 'tick'); s.redraw() } }, n ? price(n) : 'No gift'))), h('div.send', { key: 'hi' }, l.length > 1 ? h('button.add', { key: 'gift', class: this.asks ? 'on' : '', 'aria-label': 'With a gift', title: 'With a gift', 'aria-expanded': String(this.asks), onclick: () => { this.asks = !this.asks; if (!this.asks) this.gift = 0; s.sound('tap'); s.redraw() } }, pin('gift')) : null, h('button.go.tall', { key: 'go', 'data-first': true, onclick: e => this.hello(e.currentTarget) }, h('span', 'Say hello'), this.gift ? price(this.gift) : null))] }
    const clap = main => h(main ? 'button.go.wide.tall' : 'button.link', { key: 'clap', 'data-first': main ? true : null, onclick: e => this.clap(e.currentTarget) }, main ? null : pin('clap'), h('span', 'Clap for ', bdi(p.first))); if (s.sport === 'soccer') return [clap(true)]
    return [h('button.go.wide.tall', { key: 'play', 'data-first': true, onclick: () => s.show('play', { person: p.id, tab: 'duel' }) }, 'Play each other'), clap(false)]
  }
  async hello(b) {
    const { s, club, p, gift } = this, r = await s.ask(`hello ${p.id}`, b, () => club.hello(p.id, gift), { more: { need: Math.max(1, gift - club.purse.coins) } }), old = r.error?.code === 'invalid'; if (!r.ok && !old) return
    s.settings.do(`hello ${p.id}`); if (r.ok) { s.sound(gift ? 'spend' : 'smack'); const at = s.spot({ person: p.id }) ?? this.s.side?.querySelector('.pc-art'); if (this.atop) burst(s.fx, s.side.querySelector('.pc-art'), 22, 150); s.toast({ who: p.id, sign: 'hello', text: 'waves back!' }); if (at) s.place.mood?.('joy') } this.asks = false; this.gift = 0; s.redraw()
  }
  async clap(b) { const { s, club, p } = this; s.sound('clap'); const r = await s.ask(`clap ${p.id}`, null, () => club.cheer(p.id), { no: (text, e) => { if (e?.code !== 'rate_limited') s.toast({ sign: 'bulb', text }) } }); if (r.ok && this.atop) burst(s.fx, s.side.querySelector('.pc-art'), 14, 120) }
}
