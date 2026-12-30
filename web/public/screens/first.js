// SPDX-License-Identifier: Apache-2.0
// The first day: what to do next. Nothing here is a tour. A step is done when the office knows it (somebody came, a thing was
// bought) or when one did it on this device, and it stays done.
//   todo({ feed, me, … })    all steps with what is done, worked out from the feed (pure: web/test/screens.test.mjs)
//   path({ feed, … })        the house has ONE way through the first minute: somebody is answered, the bar gets full, a floor is built, and then once what coins are for.
//                            Whoever runs an office in which nothing has been built yet connects GitHub first and invites the team: until then nothing comes in
//   FirstSteps               the small line over the round buttons: the next of three, one at a time, until they are done
//   Steps                    the whole list, as a panel
import { built, company, hears, joined } from '../link/who.js'
import { calm, draw, fill, h, icon, line, move } from './dom.js'
import { doors, outside } from './doors.js'
import { Panel } from './panel.js'
import { flightOf } from './flight.js'
import { hasHomes } from './home.js'
import { inHouse, visit, words as looks } from './looks.js'
import { stalls } from './sums.js'
import { count, num } from './words.js'
const AWAKE = { working: 0, around: 1 }
// who is the best one to greet: somebody who is here, and new people first
export function greet(feed, me, now = Date.now()) {
  const at = p => feed.presence?.[p.id] ?? {}, here = p => at(p).watching || at(p).state in AWAKE, l = (feed.people ?? []).filter(p => p.kind !== 'agent' && p.id !== me); if (!l.length) return null
  const rank = p => (here(p) ? 0 : 4) + (Date.parse(p.new_until ?? '') > now ? 0 : 2) + (at(p).watching ? 0 : 1); return [...l].sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1))[0]
}
/** house: there whoever runs the office finds what only they can do at the top. */
export function todo({ feed, me, now, admin = false, invite = null, house = false, did = () => false }) {
  const own = feed.shop?.inventory?.[me]?.owned?.length ?? 0, sc = feed.scores?.[me], who = greet(feed, me, now), l = [{ id: 'desk', done: did('desk') }]
  if (stalls(feed).includes('things')) l.push({ id: 'shop', done: own > 0, seen: own > 0 || did('shop') }); if (who) l.push({ id: 'hello', who, done: did('hello') || !!sc?.history?.some(r => r.rule === 'hello_given') }); if (feed.flight) l.push({ id: 'tank', done: did('tank') })
  const to = invite ? [{ id: 'invite', done: company(feed, me) }] : [], agent = { id: 'agent', done: (feed.people ?? []).some(p => p.owner === me) }, tools = { id: 'tools', done: hears(feed) }; if (admin && house) l.unshift(tools, ...to, agent); else l.push(...to, ...admin ? [agent, tools] : [])
  return l.map(t => ({ ...t, seen: t.seen ?? t.done }))
}
/** The house: [{ id, seen, done, wait, full }]. wait: the first who waits for me and can be answered here. The bar is a step until one has looked at it, and again when it is full for the first time.
 *  runs: this person runs the office. A step on another page is behind one as soon as one went there; done says whether the office knows it. */
export function path({ feed, me = null, wait = null, homes = false, runs = false, did = () => false }) {
  const f = feed.flight, l = [], there = (id, done) => ({ id, done, seen: done || did(id) }); if (runs && !built(feed)) l.push(there('tools', hears(feed)), there('invite', company(feed, me))); if (wait || did('answer')) l.push({ id: 'answer', wait, seen: did('answer') }); if (f) l.push({ id: 'build', full: !!f.ready, seen: did('build') || !f.ready && did('tank') }); if (homes) l.push({ id: 'room', seen: did('room') }); return l
}
// the three for the small line: my desk, then somebody to greet (or the shops, where nobody is), then the tank
export const three = l => { const of = id => l.find(t => t.id === id); return [of('desk'), of('hello') ?? of('shop'), of('tank')].filter(Boolean) }

// what stands on a step, and what it does when one presses it
function words(s, t) {
  const { link, folk, office } = s, coins = link.coins, door = doors(link), fuel = link.feed.flight; return {
    answer: () => ({ sign: 'hello', title: !t.wait ? 'You answered' : t.seen ? line`You answered ${folk.name(t.wait.from)}` : line`${folk.name(t.wait.from)} waits for you`, say: 'Press here and answer', go: () => s.waitCard.show(t.wait.id) }),
    build: { sign: 'build', title: !t.full ? 'Fill the bar, get a floor' : t.seen ? 'You built a floor' : 'All there: time to build', yes: t.full ? 'Done!' : 'Good to know', say: t.full ? 'Press here and pick your next floor' : fuel ? `${num(fuel.fuel)} of ${num(fuel.goal)}. Finished work fills it.` : '', go: () => s.show('flight', {}, { root: true }) },
    room: { sign: 'room', title: 'Your coins buy a room of your own', yes: 'Have fun', say: `You have ${count(coins ?? 0, 'coin')}. Have a look`, go: () => s.show('home', {}, { root: true }) },
    desk: { sign: 'desk', title: 'Find your desk', say: s.input === 'touch' ? 'Tap here: your robot knows the way' : 'Press here: your robot knows the way', go: () => office.go('desk') },
    hello: () => ({ sign: 'hello', title: link.can('hello') && folk.fresh(t.who) ? line`Say hello to ${folk.name(t.who)}` : office.wave && folk.sees(t.who) ? line`Wave to ${folk.name(t.who)}` : line`Meet ${folk.name(t.who)}`, say: !joined(link.feed) ? 'See what they did lately' : folk.awake(t.who.id) ? 'They are here right now' : 'Have a look at who works here', go: () => folk.awake(t.who.id) ? office.go({ person: t.who.id }) : s.show('people', {}, { root: true }) }),
    shop: { sign: 'market', title: t.done || !coins ? looks().look : 'Buy your first thing', say: coins ? `You have ${count(coins, 'coin')} to spend` : 'Hats, wings, pets and more', go: () => s.show('market', { shop: 'hats' }, { root: true }) },
    tank: { sign: inHouse() ? 'build' : 'flight', title: inHouse() ? 'Look at your next floor' : 'Look at the tank', say: !fuel ? '' : inHouse() ? fuel.ready ? 'All there. One press, and the crane comes' : `${count(Math.ceil(fuel.goal - fuel.fuel), 'point')}, and the crane comes` : fuel.ready ? 'It is full. One press, and up it goes' : `${num(fuel.goal - fuel.fuel)} litres, and ${looks().flies}`, go: () => s.show('flight', {}, { root: true }) },
    invite: { sign: 'people', title: inHouse() ? 'Invite your team' : 'Invite a colleague', yes: 'Somebody is here', say: inHouse() ? 'One link. Everybody gets a robot and a desk.' : looks().grows, href: door.invite },
    agent: { sign: 'bot', title: 'Connect your AI agent', say: 'It gets a desk beside yours, asks and answers on the board', href: door.agents },
    tools: { sign: inHouse() ? 'merge' : 'settings', title: inHouse() ? 'Connect GitHub' : 'Connect your tools', yes: 'It is connected', say: inHouse() ? 'Then every merged pull request fills your bar.' : looks().fills, href: door.tools }
  }[t.id]
}
const wordsOf = (s, t) => { const w = words(s, t); return typeof w === 'function' ? w() : w }
export const stepsOf = s => { const { link, settings } = s; return link.feed && link.me ? todo({ feed: link.feed, me: link.me, now: link.now, admin: link.admin, invite: doors(link).invite, house: inHouse(), did: what => settings.did(what) }) : [] }

// (the sign of the made-up office asks something just now: one thing at a time)
const asks = () => !!document.querySelector('#madeup-card:not([hidden])')

// ---- the small line
export class FirstSteps {
  constructor(s) { this.s = s; this.el = h('div.first'); this.from = performance.now(); this.key = '' }
  // which steps there are, what stands on one ({ sign, title, say, go }), its picture, and the kind word at the end: another page has its own
  steps() { const { s } = this; return inHouse() ? s.link.feed ? path({ feed: s.link.feed, me: s.link.me, runs: s.link.admin && !visit(), wait: s.office.waits?.mine?.find(w => w.choices.length), homes: hasHomes(s), did: w => this.has(w) }) : [] : three(stepsOf(s)) } words(t) { return wordsOf(this.s, t) } mark(name) { return icon(name) } get end() { const { feed, admin } = this.s.link; return inHouse() ? ['That is the whole trick', admin && !visit() && !hears(feed) ? 'Connect GitHub, ship work, and it grows.' : 'Ship work. Your office grows.'] : ['That is all you need to know', 'Have a good first day!'] }
  // somebody did it: the world says so, or a panel that was opened
  did(what) { const { s } = this; if (this.has(what)) return; if (visit()) this.here.add(what); else s.settings.do(what); s.soon() }
  // (the made-up office begins again with every visit, and so do these)
  here = new Set(); has(what) { return visit() ? this.here.has(what) : this.s.settings.did(what) }
  get gone() { return this.has('first') }
  /** The step that is next, whether one sees it already or not. */
  get on() { return this.gone || !this.s.link.me ? null : this.steps().find(t => !t.seen)?.id ?? null }
  away() { this.did('first'); this.s.sound('close'); this.s.soon() }
  // everything that is more important goes first: somebody who waits, a thing one looks at, a flight
  get free() { const { s } = this; return !s.tv && !!s.link.me && (!s.office.waits?.mine?.length || inHouse() && this.on === 'answer') && !s.itemCard.id && !s.waitCard.shown && !s.moments.now && !asks() && !(s.phone && s.stack.length) && ['filling', 'ready', undefined].includes(flightOf(s)?.phase) && !s.office.where?.space }
  // a new step waits until one has looked around, and until nothing is offered here (in the house it has a corner of its own)
  get may() { const { s } = this; return this.free && !this.gone && (!s.near || inHouse() && !s.phone && !s.el.classList.contains('thin')) && performance.now() - this.from > 3200 }
  draw() {
    const { s, el } = this; if (!this.ready) { this.ready = true; setTimeout(() => s.soon(), 3300) } const l = this.steps(), open = l.filter(t => !t.seen), next = open[0] ?? null, was = this.now
    // one of them was done just now: it gets its check mark first, and at the end a kind word. Both wait until one can see them. (Who only went to the page of a step has not done it yet)
    if (was && !this.cheer && !this.gone && l.some(t => t.id === was.id && t.seen && t.done !== false)) { this.cheer = { ...was, seen: true }; this.timer = 0 } if (!next && !this.cheer) { if (this.gone && !this.bye) return this.clear(); if (!this.shown) { this.did('first'); return this.clear() } this.bye = true }
    if (this.cheer || this.bye ? !this.free : !this.may) return this.clear(); const t = this.cheer ?? next; this.shown = true; if (!this.cheer) this.now = t
    if (this.cheer && !this.timer) { s.sound('done'); this.timer = setTimeout(() => { this.cheer = this.now = null; this.timer = 0; s.soon() }, 1500) } else if (!this.cheer && this.bye && !this.timer) this.timer = setTimeout(() => { this.bye = false; this.did('first'); s.soon() }, 3600)
    const w = t && this.words(t), done = l.filter(q => q.seen).length, key = this.bye && !this.cheer ? 'bye' : `${t.id} ${this.cheer ? 'done' : ''}`, ring = h('span.trio-ring', { 'aria-hidden': 'true' }, this.arcs(l), this.mark(key === 'bye' ? 'star' : this.cheer ? 'yes' : w.sign))
    fill(el, h('div.step-line.glass', { key: 'line', class: this.cheer || key === 'bye' ? 'done' : '', role: 'status' }, key === 'bye' ? h('span.step', { key }, ring, h('span.main', h('b', this.end[0]), h('small', this.end[1]))) : this.step(t, w, `First steps, ${this.cheer ? done : done + 1} of ${l.length}`, ring), key !== 'bye' && !this.cheer && h('button.knob.shut', { key: 'away', 'aria-label': 'Put the first steps away', title: 'Put this away', onclick: () => this.away() }, icon('close'))))
    if (key !== this.key) { const box = el.firstChild; if (!this.key) move(box, [{ opacity: 0, transform: 'translateY(30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 560 }); else { move(box.querySelector('.main'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { ms: 420 }); move(box.querySelector('.trio-ring'), [{ transform: 'scale(1.35)' }, { transform: 'none' }], { ms: 520 }); if (this.cheer || key === 'bye') this.sparks(box) } this.key = key }
  }
  // what one presses: something in here, or a page beside the office (then the line goes on to the next step meanwhile)
  step(t, w, label, ring) {
    const { s } = this, inside = [ring, h('span.main', h('b', w.title), h('small', this.cheer ? w.yes ?? 'Done!' : w.say))]; if (!w.href || this.cheer) return h('button.step', { key: t.id, 'aria-label': label, onclick: () => { if (this.cheer) return; s.sound('tap'); w.go?.() } }, inside)
    return outside('a.step', w.href, { key: t.id, 'aria-label': `${label}: ${w.title}, in a new tab`, onclick: () => { s.sound('tap'); this.did(t.id) } }, inside)
  }
  clear() { if (this.key) { this.key = ''; fill(this.el) } }
  // three parts of a ring, green when done
  arcs(l) { const n = l.length, r = 21, round = 2 * Math.PI * r, part = round / n; return draw('svg', { viewBox: '0 0 48 48' }, l.map((t, i) => draw('circle', { cx: 24, cy: 24, r, class: t.seen ? 'done' : 'open', 'stroke-dasharray': `${(part - 7).toFixed(1)} ${(round - part + 7).toFixed(1)}`, transform: `rotate(${(-90 + 360 / n * i + 9).toFixed(1)} 24 24)` }))) }
  sparks(box) { if (calm()) return; const b = box.querySelector('.trio-ring').getBoundingClientRect(), { fx } = this.s; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, e = h('i.spark', { style: { '--c': i % 2 ? '#ffd76a' : '#5fe3a8' } }), x = b.x + b.width / 2, y = b.y + b.height / 2; fx.append(e); move(e, [{ transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 1 }, { transform: `translate(${x + Math.cos(a) * 62}px, ${y + Math.sin(a) * 62}px) scale(1) rotate(90deg)`, opacity: 0 }], { ms: 640, ease: 'cubic-bezier(.1,.7,.4,1)' }).then(() => e.remove()) } }
}

// ---- the whole list
export class Steps extends Panel {
  title = 'First steps'; sign = 'bulb'
  focus() { return null } get sub() { const l = stepsOf(this.s), n = l.filter(t => t.done).length; return n === l.length ? 'All done' : `${num(n)} of ${num(l.length)} done` }
  draw() {
    const { s } = this, l = stepsOf(s), row = t => { const w = wordsOf(s, t), inside = [h('span.dot', icon(t.done ? 'yes' : w.sign)), h('span.main', h('b', h('span', w.title)), h('small', t.done ? 'Done' : w.say)), !t.done && icon(w.href ? 'open' : 'next')], cls = { class: t.done ? 'done' : '' }; return h('li', { key: t.id }, w.href ? outside('a.row.todo', w.href, cls, inside) : h('button.row.todo', { ...cls, onclick: () => { s.sound('tap'); w.go(); if (s.panel === this) s.shut() } }, inside)) }
    return [h('span.bar.steps-bar', { key: 'bar', 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${l.length ? l.filter(t => t.done).length / l.length : 0})` } })), h('ul.rows', { key: 'steps' }, l.map(row)), l.every(t => t.done) && h('p.hint', { key: 'all' }, icon('star'), h('span', h('b', looks().know), ' From here on it is your office.'))]
  }
}
