// SPDX-License-Identifier: Apache-2.0
// Onto the court. With the club: the court from above, and one takes a free place. Alone: three robots of three tempers. Against
// somebody (padel): the two of them on a title card, for coins or for fun. Then: a short break, and the result.
import { bdi, h, icon, move } from '../screens/dom.js'
import { burst, coin, price, roll } from '../screens/money.js'
import { Card, body, head, myself } from './card.js'
import { SIDES, court } from './court.js'
import { calls } from './next.js'
import { track } from './numbers.js'
import { poster } from './poster.js'
import { pin } from './signs.js'
import { start } from './way.js'
import { count, few, list, num } from './words.js'
const { max, min } = Math, STAKES = [0, 5, 10, 25, 50, 100]
const TEMPERS = [['easy', 'Easy', 'They let you breathe', 'bot-sky', 'asleep'], ['normal', 'Fair', 'A real game', 'bot-gold', 'happy'], ['hard', 'Hard', 'Bring your best', 'bot-coral', 'neutral']]
export class Play extends Card {
  constructor(s, data) { super(s, data); this.soccer = s.sport === 'soccer'; this.two = false; this.stake = null; this.tab = this.club.guest ? 'solo' : data.tab ?? (data.alone ? 'solo' : data.bet || data.person ? 'duel' : 'all') }
  again(data) { if (this.club.guest) return; Object.assign(this, data); if (data.bet || data.person) this.tab = 'duel' }
  get title() { const b = this.tab === 'duel' && this.the; return b ? { in: 'A match?', out: 'You asked', on: 'It is on!' }[b.way] : 'Play' } get sign() { return this.s.sport }
  tabs() { return this.club.guest ? null : [{ id: 'all', name: 'With the club' }, { id: 'solo', name: 'Alone' }, ...this.soccer ? [] : [{ id: 'duel', name: 'One on one' }]] }
  draw() { return this[this.tab]() }
  foot() { return this[`${this.tab}Foot`]?.() ?? [] }

  // ---- with the club
  get running() { return this.club.courts.filter(c => !c.bet).sort((a, b) => b.people.length - a.people.length).find(c => c.seats.includes(null)) ?? null }
  get mine() { const i = this.club.teams.findIndex(t => t.id === this.club.teamOf(this.club.me)); return i > 0 ? 1 : 0 }
  // my place: the one I chose, else the first free one on the side of my team, else any
  get spot() { const l = this.seats, S = SIDES[this.s.sport], free = i => i >= 0 && !l[i]; if (free(this.seat ?? -1)) return this.seat; const own = l.findIndex((p, i) => !p && S[i] === this.mine); return own >= 0 ? own : l.findIndex(p => !p) }
  get seats() { const { club } = this; return (this.running?.seats ?? SIDES[this.s.sport].map(() => null)).map(p => p?.me ? null : p) }
  all() {
    const { club, soccer, s } = this, c = this.running, folk = (c?.people ?? []).filter(p => !p.me), full = !c && club.courts.some(c => !c.bet), names = list([...folk.slice(0, 3).map(p => p.first), ...folk.length > 3 ? [`${few(folk.length - 3)} more`] : []])
    return [court({ sport: s.sport, seats: this.seats, mine: this.spot, me: club.person(club.me), pick: i => { this.seat = i; s.sound('tick'); s.redraw() } }),
      h('p.lead', { key: 'say' }, folk.length ? [h('b', bdi(names)), folk.length > 1 ? ' play right now.' : ' plays right now.', ' Take a place!'] : full ? [h('b', soccer ? 'The ring is full.' : 'The court is full.'), ' You begin a new game.'] : [h('b', soccer ? 'The ring is yours.' : 'The court is yours.'), ' Robots play with you until somebody comes.']), c?.score && folk.length ? h('p.score-now', { key: 'score' }, h('b.h', num(c.score[0] ?? 0)), ' : ', h('b.a', num(c.score[1] ?? 0))) : null]
  }
  allFoot() { return [h('button.go.wide.tall', { key: 'play', 'data-first': true, onclick: () => { const seat = this.spot; start(this.s, { room: 'open', team: this.club.teams[SIDES[this.s.sport][seat] ?? 0]?.id ?? null }, { seat, two: this.two }) } }, this.soccer ? 'Onto the pitch' : 'Onto the court'), this.pair()] }
  // a second person at this screen: not on a phone
  pair() { const { s } = this; return s.phone || s.input === 'touch' ? null : h('button.link.check', { key: 'two', role: 'switch', 'aria-checked': String(this.two), onclick: () => { this.two = !this.two; s.sound('tick'); s.redraw() } }, h('i.box', this.two && icon('check')), 'Two of us at this screen') }

  // ---- alone
  solo() { const many = this.soccer ? 'seven' : 'three'; return [h('div.tempers', { key: 'tempers' }, TEMPERS.map(([level, name, say, cast, mood]) => h('button.temper', { key: level, class: level, 'data-first': level === 'normal' ? true : null, onclick: () => start(this.s, { room: 'alone', level }, { two: this.two }) }, h('span.bust-box', body({ id: level, cast, colour: null }, { mood })), h('b', name), h('small', say)))), h('p.dim.lead', { key: 'say' }, this.club.guest ? `You and ${many} robots. Only the people of this club play together.` : `You and ${many} robots. No coins, no result: only the game.`)] }
  soloFoot() { return [this.pair()] }

  // ---- one on one. A person has one question open at a time, that is the club's rule
  get the() { const { bets } = this.club; return bets.find(b => b.id === this.bet) ?? bets[0] ?? null }
  get folk() { const { club } = this; return club.players.filter(p => !p.me && p.human).sort((a, b) => b.here - a.here || (b.id === club.champion) - (a.id === club.champion) || a.first.localeCompare(b.first)) }
  get other() { return this.club.person(this.person ?? '') && this.folk.find(p => p.id === this.person) || null }
  // as many coins as both have, and never more than the club allows
  get stakes() { const { club, other } = this, r = club.link.feed.matches?.rules ?? {}, most = min(club.purse.coins, other ? club.link.feed.scores?.[other.id]?.coins ?? 0 : Infinity, r.stake_max ?? 100); return STAKES.filter(n => n ? n <= most && n >= (r.stake_min ?? 1) : r.friendly !== false) }
  card(p, stake) { const me = this.club.person(this.club.me); return poster({ left: { art: [body(me, { mood: 'joy' })], name: 'You' }, right: p ? { art: [body(p, { mood: 'joy', flip: true })], name: bdi(p.first) } : { art: [h('span.po-who', '?')], name: 'Who?' }, mid: stake ? [coin(), h('b.big', { key: `n${stake}` }, num(stake))] : [pin('padel'), h('b.fun', 'for fun')] }) }
  fair(stake, p) { return h('p.lead', { key: 'fair' }, stake ? ['The winner gets ', price(stake), p ? ' from the other one.' : '.'] : 'Just for fun: no coins.', h('span.dim', ' A robot plays beside each of you.')) }
  duel() {
    const { club, s, the: b } = this; if (b) { const p = club.person(b.other), there = calls(club, this.place) === b; return [this.card(p, b.stake), there ? h('p.lead', { key: 'there' }, h('b', bdi(p.first)), ' is on the court and waits for you.') : this.fair(b.stake, p)] }
    const l = this.folk, p = this.other, stakes = this.stakes; if (!l.length) return [h('div.empty', { key: 'none' }, pin('hello'), h('b', 'Nobody else is in the club yet.'), h('span', 'As soon as a friend is here, you can play each other.'))]; if (this.stake !== null && !stakes.includes(this.stake)) this.stake = stakes.at(-1) ?? 0; const stake = this.stake ?? 0
    return [this.card(p, stake), h('div.rivals.scroll', { key: 'who', role: 'radiogroup', 'aria-label': 'Against whom?' }, l.slice(0, 24).map(q => h('button.rival', { key: q.id, role: 'radio', 'aria-checked': String(q === p), class: `${q === p ? 'on' : ''} ${q.here ? 'in' : ''}`, onclick: () => { this.person = q.id; s.sound('tick'); s.redraw() } }, head(q, { size: 'l', mood: q === p ? 'joy' : 'happy' }), q.id === club.champion && h('span.cup', pin('trophy')), h('b', bdi(q.first))))),
      h('div.picks.stakes', { key: 'stakes', role: 'radiogroup', 'aria-label': 'For how many coins?' }, stakes.map(n => h('button.pick', { key: n, role: 'radio', 'aria-checked': String(n === stake), class: n === stake ? 'on' : '', onclick: () => { this.stake = n; s.sound(n ? 'coin' : 'tick'); s.redraw() } }, n ? price(n) : 'For fun'))), this.fair(stake, p)]
  }
  duelFoot() {
    const { s, club, the: b } = this; if (b) {
      const p = club.person(b.other), name = bdi(p.first); if (b.way === 'out') return [h('p.foot-say', { key: 'wait' }, h('b', name), ' has your question. You hear it here as soon as there is an answer.')]
      if (b.way === 'on') return [h('button.go.wide.tall', { key: 'go', 'data-first': true, onclick: () => start(s, { room: b.room }) }, 'Onto the court')]
      return [h('button.go.wide.tall', { key: 'yes', 'data-first': true, onclick: e => this.answer(b, true, e.currentTarget) }, 'Yes, let us play'), h('button.link', { key: 'no', onclick: e => this.answer(b, false, e.currentTarget) }, 'Not today')]
    }
    const p = this.other; if (!this.folk.length) return []; return [h('button.go.wide.tall', { key: 'ask', 'aria-disabled': p ? null : 'true', 'data-first': p ? true : null, onclick: e => p && this.ask(p, e.currentTarget) }, p ? h('span', 'Ask ', bdi(p.first)) : 'Choose somebody')]
  }
  async ask(p, el) {
    const { s, club } = this, stake = this.stake ?? 0, r = await s.ask('challenge', el, () => club.challenge(p.id, stake), { no: (text, error) => s.toast({ sign: 'bulb', text: error?.code === 'locked' ? club.waiting.length ? 'Somebody waits for your yes. Have a look at it first, then ask again.' : `${p.first} has something to answer first. Try again a little later.` : text }) })
    if (r.ok) { const at = Date.now(); s.sound('send'); s.toast({ who: p.id, text: 'has your question.', still: () => { const b = club.bets.find(b => b.other === p.id); return b ? b.way === 'out' : Date.now() - at < 3000 } }) }
  }
  async answer(b, yes, el) { const { s, club } = this, p = club.person(b.other), r = await s.ask(`answer ${b.id}`, el, () => club.answer(b, yes)); if (!r.ok) return; if (yes) { s.sound('done'); return start(s, { room: b.room }) } s.sound('close'); s.toast({ who: p.id, text: 'hears that it is not today.' }); if (this.atop) s.shut() }
  // the champion's card, and the way there from a person's card: the one asked for is chosen already
  open() { if (this.person === undefined && !this.the && this.club.champion && this.club.champion !== this.club.me) this.person = this.club.champion }
}

// ---- a short break. The game goes on: a robot plays for whoever does nothing
export class Pause extends Card {
  stays = true; sign = 'stands'; get title() { return this.place.game?.result ? 'After the game' : 'A short break' }
  draw() {
    const { s, club, place } = this, g = place.game; if (!g) return []; const sport = s.sport, seats = g.seats.map(q => q.robot || q.me ? null : club.person(q.id)), mine = g.seats.findIndex(q => q.me), can = g.state === 'on' && !g.room.startsWith('bet:')
    return [court({ sport, seats, mine, me: myself(club), pick: can ? i => { place.seat?.(i); s.sound('tick'); s.soon() } : null }), h('p.lead', { key: 'say' }, g.room === 'alone' ? 'The robots wait for you.' : g.room.startsWith('bet:') ? 'The game goes on. When you go, an easy robot plays for you until you are back.' : ['The game goes on.', can && g.seats.some(q => q.robot) && h('span.dim', ' Tap a free place to change over.')])]
  }
  played() { if (!this.place.game) this.s.shut(true) }
  foot() {
    const { s, place } = this, two = !!place.game?.two, bet = place.game?.room.startsWith('bet:'); return [h('button.go.wide.tall', { key: 'on', 'data-first': true, onclick: () => s.shut(true) }, 'Play on'), h('div.foot-row', { key: 'row' }, h('button.link', { key: 'out', onclick: () => { s.shut(true); place.leave() } }, icon('exit'), 'Leave'), !bet && !s.phone && s.input !== 'touch' && h('button.link.check', { key: 'two', role: 'switch', 'aria-checked': String(two), onclick: () => { place.two?.(!two); s.sound('tick'); s.soon() } }, h('i.box', two && icon('check')), 'Two at this screen'), h('button.link', { key: 'sound', role: 'switch', 'aria-checked': String(s.settings.sound), onclick: () => { s.settings.set('sound', !s.settings.sound); s.redraw() } }, icon(s.settings.sound ? 'sound' : 'off'), s.settings.sound ? 'Sound on' : 'Sound off'))]
  }
}

// ---- the end of a game: who won, who was the best, what came in. One picture, and again?
export class Result extends Card {
  stays = true
  get won() { return this.result.won } get title() { return this.won === null ? 'A draw' : this.won ? 'You won!' : 'Good match!' } get sign() { return this.won ? 'trophy' : this.s.sport }
  // the best one: a seat | its number | an id: each world says it in its own way
  get best() { const { best } = this.result, seat = typeof best === 'number' ? this.seats[best] : best && typeof best === 'object' ? best : this.seats.find(q => q.id && q.id === best); return !seat ? null : seat.me ? myself(this.club) : seat.robot || !seat.id ? { name: seat.name || 'A robot', robot: true } : this.club.person(seat.id) }
  draw() {
    const { result: r, best, club, s } = this, bet = club.results?.[0], other = this.room.startsWith('bet:') && this.seats.find(q => !q.robot && !q.me), p = other && club.person(other.id), me = myself(club)
    return [h('div.end-score', { key: 'score', class: this.won ? 'won' : '' }, h('span.end-bust', body(me, { mood: this.won === false ? 'happy' : 'joy' })), h('div.end-nums', track(r.score[0]), h('i', ':'), track(r.score[1]))),
      best && h('p.end-best', { key: 'best' }, best.robot ? pin('robot') : head(best, { mood: 'joy' }), h('span', h('small', 'Best one today'), h('b', best.me ? 'You!' : bdi(best.robot ? best.name : best.first)))),
      r.coins ? h('p.end-coins', { key: 'coins', class: r.coins > 0 ? '' : 'gave' }, r.coins > 0 ? [coin(), h('b', '+', roll(r.coins))] : [h('span', `${count(-r.coins, 'coin')} went to `, p ? bdi(p.first) : 'the others', '. Next time?')]) : null]
  }
  drawn(el) { if (this.seen) return; this.seen = true; const { s } = this, c = el.querySelector('.end-coins:not(.gave) .coin'), b = el.querySelector('.end-bust'); if (b) move(b, [{ transform: 'translateY(60%)' }, { transform: 'none' }], { ms: 900, wait: 160 }); if (this.won) setTimeout(() => { if (b?.isConnected) burst(s.fx, b, 26, 170) }, 420); if (c) setTimeout(() => { if (c.isConnected) s.hud.paid(this.result.coins, c) }, 900) }
  // the next game has begun by itself
  played() { if (!this.place.game?.result) this.s.shut(true) }
  foot() { const { s, place } = this; return [h('button.go.wide.tall', { key: 'more', 'data-first': true, onclick: () => { s.shut(true); if (place.game?.result) place.play({ room: this.room }) } }, 'Once more'), h('button.link', { key: 'home', onclick: () => { s.shut(true); place.leave() } }, icon('exit'), 'Back to the club')] }
}
