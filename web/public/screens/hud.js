// SPDX-License-Identifier: Apache-2.0
// What is always there, small, at the edges: me with my level and coins, my points of the week and my place, what everybody brings together (in the house the next floor,
// build.js; in the Tower the fuel of a rocket), who waits for me, where I am, the
// row of round buttons, what one can do right here (E), and a word when the line to the office is not good.
import { joined } from '../link/who.js'
import { bar } from './build.js'
import { bdi, fill, h, icon, line, live, move } from './dom.js'
import { face, moodOf } from './face.js'
import { Gauge } from './gauge.js'
import { bump, coin, fly, hourglass, ring, rise, roll, rollTo } from './money.js'
import { ranks, stalls, standing, toll } from './sums.js'
import { ago, count, full, nth, num } from './words.js'
import { flightOf } from './flight.js'
import { inHouse, words } from './looks.js'
import { newsFresh } from './news.js'
import { hasHomes } from './home.js'
import { waiting } from './kits.js'
import { asked } from './ping.js'
import { kindOf, nextKind } from './size.js'
const SAY = { person: 'Talk', wait: 'Answer', item: 'Look at it', card: 'Look at the card', upgrade: 'Give coins for it', score: 'Look at my score', board: 'Read the board', podium: 'See who leads', get patches() { return words().patches }, get button() { return words().button }, lift: 'Take the lift', slide: 'Slide down', keeper: 'Ask the shopkeeper' }
export class Hud {
  constructor(s) {
    this.s = s; this.buttons = [['people', 'people', 'People'], ['market', 'market', words().shop], ['home', 'room', 'My room'], ['board', 'board', 'Board'], ['score', inHouse() ? 'star' : 'score', words().score], ...inHouse() ? [] /* the bar at the top leads there */ : [['flight', 'flight', words().flight]], ['settings', 'settings', 'Settings']].map(([id, sign, name]) => ({ id, sign, name })); this.shown = {}
    this.purse = roll(0); this.gauge = new Gauge('small'); this.el = h('div.hud', this.left = h('div.left'), this.top = h('div.middle'), this.right = h('div.right'), this.low = h('div.low', this.prompt = h('div.prompt', { 'aria-live': 'polite' }), s.first.el, this.dock = h('nav.dock', { 'aria-label': 'Screens' })), this.front = h('div.front'))
  }
  // (on an upright window the name of the office stands where the top row goes: it leaves first)
  enter() { const wait = inHouse() && innerHeight * 10 > innerWidth * 11 ? 450 : 0; for (const [el, from] of [[this.left, 'translate(-40px, -20px)'], [this.top, 'translateY(-50px)'], [this.right, 'translate(40px, -20px)'], [this.dock, 'translateY(70px)']]) move(el, [{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { ms: 800, wait }) }
  // ---- money: when it changes, coins fly
  news(names) { if (names.has('scores') || names.has('shop')) this.count() }
  count() {
    if (this.s.filming && this.coins !== undefined) return /* they fly home when the film is over */; const { link } = this.s, now = link.coins, was = this.coins, level = link.score()?.level?.n; if (was === undefined) { this.coins = now; this.level = level; rollTo(this.purse, now); return }
    if (level > this.level && !this.s.tv) { const l = link.score().level; this.s.moment({ id: `level ${l.n}`, title: `Level ${num(l.n)}`, text: l.name, sign: 'crown', tone: 'gold', sound: 'level' }) } this.level = level; if (now === was) return; this.coins = now; const at = this.source && performance.now() - this.source.t < 6000 ? this.source.box : null; this.source = null
    const pill = this.left.querySelector('.purse'); if (!pill || this.s.tv) return rollTo(this.purse, now); const d = Math.abs(now - was), { fx } = this.s
    if (now > was) { this.s.sound('coin', d); fly(fx, at ?? { x: innerWidth / 2, y: innerHeight * 0.52 }, pill.querySelector('.coin') ?? pill, Math.min(14, d), { land: (i, n) => { rollTo(this.purse, Math.round(was + (now - was) * (i + 1) / n)); bump(pill, 0.5); if (i === 0) rise(fx, pill, `+${num(d)}`, '', inHouse() ? 86 : 0 /* (beside the chips of who waits, not on them) */) } }).then(() => rollTo(this.purse, this.coins)) }
    else { this.s.sound('spend', d); rollTo(this.purse, now); if (at) fly(fx, pill, at, Math.min(12, Math.ceil(d / 4)), { land: () => {} }); rise(fx, pill, `−${num(d)}`, 'bad', inHouse() ? 86 : 0) }
  }
  // the next change of coins starts (or ends) here
  from(el) { this.source = { box: el?.getBoundingClientRect?.() ?? el, t: performance.now() } }
  // points of somebody: planks for the next floor, or litres for the rocket. All that comes in one moment flies as one
  paid(e, mine) { const n = e.score?.xp ?? 0; if (!(n > 0) || !this.s.link.feed.flight) return; const p = this.pour ??= (setTimeout(() => { this.pour = null; this.drops(p.n, p.mine, p.who) }, 60), { n: 0, mine: false, who: e.actor }); p.n += n; p.mine ||= mine }
  drops(n, mine, who) {
    const { s } = this, { fx, filming } = s; if (document.hidden || filming) return; if (inHouse()) return this.planks(n, mine ? s.link.me : who); const from = mine ? this.left.querySelector('.me') : { x: innerWidth * (0.3 + Math.random() * 0.4), y: innerHeight * 0.62 }, many = Math.min(5, Math.ceil(n / 3))
    fly(fx, from, this.gauge.el, many, { kind: 'drop', size: 22, land: i => { if (!i) { this.gauge.shake(); rise(fx, this.gauge.el, `+${num(n)} l`, 'fuel') } } })
  }
  // planks, from whoever earned them; from somewhere else in the house they come straight to the bar
  planks(n, who) {
    const { s } = this, site = this.right.querySelector('.site'), from = s.office.whereIs?.(who), land = i => { bump(site, 0.35); if (!i) { s.sound('plank'); rise(s.fx, site, `+${num(n)}`, 'plank') } }; if (!site) return; if (from) fly(s.fx, from, site.querySelector('.pic') ?? site, Math.min(7, Math.ceil(n / 2) + 1), { kind: 'plank', size: 24, land }); else land(0)
  }
  // the buttons that lead somewhere in this office: their numbers are the keys 1, 2, 3 …
  get row() { const { link } = this.s, shops = stalls(link.feed).length > 0; return this.buttons.filter(b => b.id === 'board' ? link.board && link.me : b.id === 'home' ? hasHomes(this.s) && link.me : b.id !== 'market' || shops) }
  // ---- drawing
  draw() {
    const { s } = this, { link } = s, { feed } = link; if (!feed) return; this.count()
    // (in the house the place stands beside my card: the floor's own sign hangs in the middle, and nothing covers it)
    const me = link.me ? this.me() : this.guest(), side = inHouse() && !s.tv; fill(this.left, side ? h('div.top-row', { key: 'top' }, me, link.me && this.week(), this.place()) : me, this.queue(), asked(this)); fill(this.top, this.state(), !side && this.place()); fill(this.right, this.flight()); if (!s.tv) fill(this.dock, this.row.map((b, i) => this.button(b, i))); fill(this.front, this.nameplate()); this.offer()
  }
  /** Beside the house, while one looks at all of it: what this office is called, how big it is, and how far it is to the next name. */
  nameplate() {
    const { s } = this, n = s.office.floors?.length, next = nextKind(n); if (!inHouse() || s.tv || s.phone || !n || !s.office.where?.whole || s.stack.length || s.waitCard.shown) return null
    return h('div.nameplate', { key: 'name' }, h('b', bdi(s.link.feed.office.name)), h('span', `${kindOf(n)}, ${count(n, 'floor')}`), next && h('small', `${count(next.floors - n, 'more floor')} to ${next.name}`))
  }
  // The top row never covers itself. With less room it says less, in this order: what fuel is, the name of the place, my name;
  // and the middle leans to the side that has room.
  fit(free) {
    const { el, s } = this; if (inHouse()) { s.el.classList.toggle('slim', !s.phone && free < 1000); s.el.classList.toggle('thin', !s.phone && free < 660) } /* (house.css: what stands beside the round buttons goes over them) */ if (s.tv || s.upright) { if (this.fits) { delete el.dataset.tight; el.style.removeProperty('--lean') } this.fits = ''; return } const key = `${free} ${innerWidth} ${this.left.firstChild?.textContent} ${this.top.textContent.length} ${this.right.textContent.length}`; if (key === this.fits) return; this.fits = key
    const wide = e => e ? e.getBoundingClientRect().width : 0, gap = parseFloat(getComputedStyle(el).getPropertyValue('--gap')) || 18
    for (let n = 0; n < 5; n++) { if (n) el.dataset.tight = '1234'.slice(0, n); else delete el.dataset.tight; const a = wide(this.left.firstChild), b = wide(this.top.querySelector('.line') ?? this.top.firstChild), c = wide(this.right.firstChild), side = free / 2 - b / 2 - gap - 12; if (Math.max(a, c) <= side) { el.style.removeProperty('--lean'); return } el.style.setProperty('--lean', `${((a - c) / 2).toFixed(1)}px`); if (a + b + c + 2 * gap + 24 <= free) return }
  }
  me() {
    const { s } = this, { link } = s, p = link.person(link.me), l = link.score()?.level; if (!p) return null; const say = `${p.name}${l ? `, level ${l.n}, ${l.name}` : ''}, ${count(link.coins, 'coin')}`
    return h('button.me', { key: 'me', 'aria-label': `Me: ${say}`, onclick: () => s.show('person', { id: p.id }, { root: true }) }, ring(l?.progress ?? 0, face(p, { mood: 'happy', size: 'fill' })), h('span.plate', h('bdi.name', p.name), h('span.purse', coin(), this.pursed())), l && h('b.level', { title: l.name }, h('span.vh', 'Level '), num(l.n)))
  }
  /**
   * My points of the last seven days, and my place among everybody: in sight, without a press. Who did how much is behind it.
   * An office without places (features.ranks) shows the points only; one where nothing paid yet shows nothing.
   */
  week() {
    const { s } = this, { feed, me, now } = s.link, q = standing(feed, me, now); if (!q || s.tv) return null; const order = ranks(feed), place = order && q.xp > 0 && q.of > 1 ? q.place : 0
    if (q.xp > this.points && !s.filming) queueMicrotask(() => { const el = this.left.querySelector('.my-week'); if (el) bump(el, 0.5) }) /* (when the new number is in it) */; this.points = q.xp
    return h('button.my-week', { key: 'week', title: 'The last seven days', 'aria-label': `My score of the last seven days: ${count(q.xp, 'point')}${place ? `, place ${num(place)} of ${num(q.of)}` : ''}. ${order ? 'See everybody' : 'See what paid'}.`, onclick: () => s.show('score', { tab: order ? 'week' : 'paid' }, { root: true }) }, icon('star'), h('b', roll(q.xp)), h('span.unit', q.xp === 1 ? 'point' : 'points'), place > 0 && h('span.nth', { class: place < 4 ? `p${place}` : '' }, nth(place)))
  }
  pursed() { const r = roll(this.purse._own.value); if (this.purse.isConnected) return r; return this.purse }
  guest() { const { s } = this; return s.link.about?.auth?.type === 'none' ? null : h('button.btn.small', { key: 'guest', onclick: () => s.link.signIn() }, icon('exit'), 'Sign in') }
  // ---- who waits for me
  queue() {
    const { s } = this, rules = s.link.feed.office.rules?.waits, room = s.phone ? 3 : 5, by = new Map(); for (const w of s.office.waits?.mine ?? []) by.has(w.from) ? by.get(w.from).push(w) : by.set(w.from, [w]); const l = [...by.values()]; if (!l.length || s.tv) return null; const most = l.length > room ? room - 1 : room, rest = l.slice(most).reduce((n, q) => n + q.length, 0)
    return h('ul.queue', { key: 'queue', 'aria-label': 'Who waits for you' }, l.slice(0, most).map(q => { const [w] = q, p = s.folk.of(w.from), t = toll(w.cost, rules), name = s.folk.name(p ?? w.from), on = q.find(w => w.id === s.waitCard.id); return h('li', { key: w.from }, h('button.waiter', { class: `${t.phase} ${on ? 'on' : ''} ${q.some(w => w.pings.length) ? 'pinged' : ''}`, 'aria-label': `${name} waits for you${q.length > 1 ? ` with ${num(q.length)} questions` : ''}: ${full(w.title)} ${t.line}`, onclick: () => s.waitCard.toggle((on ?? w).id) }, h('span.who', face(p, { mood: t.phase === 'free' ? 'neutral' : 'oops' }), hourglass(t), q.length > 1 && h('b.many', num(q.length))), h('span.tell', h('bdi', name), h('small', joined(s.link.feed) ? ago(w.since, s.link.now).replace(' ago', '') : w.ref)))) }), l.length > most && h('li', { key: 'more' }, h('button.waiter.more', { 'aria-label': count(rest, 'more question'), onclick: () => s.waitCard.show(l[most][0].id) }, `+${num(rest)}`)))
  }
  // ---- the next floor, or the flight
  flight() {
    if (inHouse()) return bar(this); const { s } = this, f = flightOf(s); if (!f) return null; const { to, phase } = f, go = phase === 'ready' || phase === 'countdown', left = Math.max(0, f.goal - f.fuel), clock = `${Math.floor(f.left / 60)}:${String(Math.floor(f.left % 60)).padStart(2, '0')}`; this.gauge.set({ fuel: phase === 'filling' ? f.fuel : f.goal, goal: f.goal, ready: go })
    const w = words(), say = { ready: [`Flight ${f.number} to ${to.say}: the tank is full. Press the red button.`, w.ready], countdown: [`Flight ${f.number} to ${to.say} starts in ${f.left} seconds`, w.hold], space: [`${w.up[0]} ${clock}`, clock, w.up[1]], join: [`${w.after[0]} ${clock}`, w.after[1], `${clock} left`] }[phase]
    return h('button.tank', { key: 'tank', class: `${go ? 'ready' : ''} ${phase}`, 'aria-label': say ? say[0] : `Flight ${f.number} to ${to.say}: ${num(f.fuel)} of ${num(f.goal)} litres`, onclick: () => s.toggle('flight') }, h('span.words', h('span.to', h('span', `Flight ${num(f.number)} to`), h('b', to.say)), say ? h('b.go', say[1]) : h('span.litres', h('b', roll(f.fuel)), h('span', ` / ${num(f.goal)} l`)), say ? say[2] && h('small', say[2]) : h('small', left > f.goal * 0.25 ? 'Points are fuel' : `${num(left)} to go`)), this.gauge.el.isConnected ? h('span.rocket.small', { own: this.gauge }) : this.gauge.el)
  }
  // ---- where I am: a button that goes elsewhere
  place() { const { s } = this, w = s.office.where; if (!w?.name || s.tv) return s.tv ? h('b.office', { key: 'office' }, s.link.feed.office.name) : null; return h('div.line', { key: 'where' }, h('button.where', { 'aria-label': `You are here: ${w.name}. Go somewhere else.`, onclick: () => s.toggle('places') }, h('span.floor', w.roof ? icon(inHouse() ? 'tree' : 'flight') : num(w.floor + 1)), h('span', w.name), icon('down')), s.canSeeAll && h('button.all', { 'aria-label': words().seeAll, title: words().all, onclick: () => s.seeAll() }, icon(words().icon))) }
  state() {
    const { s } = this, st = s.link.state; if (!['offline', 'polling'].includes(st)) { this.bad = null; return null } this.bad ??= performance.now(); if (performance.now() - this.bad < 2500) { setTimeout(() => s.soon(), 2600); return null }
    return h('span.line-state', { key: 'state', class: st, role: 'status' }, icon(st === 'polling' ? 'redo' : 'off'), st === 'offline' ? 'No line to the office. Trying again…' : 'The line is slow')
  }
  // ---- the round buttons
  button(b, i) {
    const { s } = this, on = s.stack[0]?.name === b.id, name = b.id === 'score' && !s.link.me && !inHouse() ? 'Scores' : b.name, n = b.id === 'board' ? s.threads.news : b.id === 'settings' ? newsFresh(s) : b.id === 'home' ? waiting(s) : 0
    return h('button', { key: b.id, class: `${b.id} ${on ? 'on' : ''}`, 'aria-label': n ? `${name}, ${n} new` : name, 'aria-pressed': String(on), 'aria-keyshortcuts': String(i + 1), onclick: () => s.toggle(b.id) }, h('span.dot', icon(b.sign)), h('span.tip', name, s.input === 'keys' && h('kbd', num(i + 1))), n ? h('b.many', num(n)) : null)
  }
  // ---- what one can do right here
  offer() {
    const { s } = this, n = s.near, key = n ? `${n.kind} ${n.id ?? ''}` : ''; if (s.tv) return; if (!n || s.itemCard.shows(n)) { if (this.shown.offer) { this.shown.offer = ''; fill(this.prompt) } return }
    const p = n.kind === 'person' || n.kind === 'wait' ? s.folk.of(n.kind === 'wait' ? (s.office.waits?.mine ?? []).find(w => w.id === n.id)?.from ?? n.id : n.id) : null, waits = p && (s.office.waits?.mine ?? []).some(w => w.from === p.id), does = waits ? 'Answer ' : joined(s.link.feed) ? 'Talk to ' : 'Look at ', say = p ? line`${does}${s.folk.say(p)}` : n.say || SAY[n.kind] || 'Look'
    const words = p ? [does, bdi(s.folk.name(p))] : say, cap = s.input === 'touch' ? h('span.tap', icon('hand')) : h('span.cap', { class: s.input === 'pad' ? 'pad' : '' }, s.input === 'pad' ? 'B' : 'E'), el = h('button.offer.glass', { key, tabindex: '-1', onclick: () => s.press() }, p ? face(p, { size: 's', mood: waits ? 'neutral' : moodOf(s.folk.is(p.id)) }) : null, cap, h('span', words))
    fill(this.prompt, el); if (this.shown.offer !== key) { this.shown.offer = key; move(live(this.prompt), [{ opacity: 0, transform: 'translateY(18px) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 420 }) }
  }
}
