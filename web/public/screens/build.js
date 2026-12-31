// SPDX-License-Identifier: Apache-2.0
// The build, in the house. Everybody's points bring planks, and a full pile is the next floor. Here is how much of it is there and
// who brought it, the three halls to pick from, what the build writes while it runs, and every floor that the office ever built.
// (In the Tower the same numbers are litres, and they fill the tank of a flight: flight.js.)
//   bar(hud)     the one bar, at the right top: "Build 4 · 369 / 380", and when all is there the button "Build"
//   Log          what the build writes: in a small window while it runs, in large letters beside the crane
//   Landed       the card after it, "The Cinema is here", also for whoever was away
//   Build        the panel: the cards to pick from, or all builds so far
import { bdi, calm, fill, h, icon, line, move } from './dom.js'
import { face, hueOf } from './face.js'
import { flightOf } from './flight.js'
import { roll } from './money.js'
import { Panel } from './panel.js'
import { sharing } from './postcard.js'
import { houseOf, kindOf } from './size.js'
import { crew, feeds, saying, until } from './sums.js'
import { doors, outside } from './doors.js'
import { DAY, ago, cap, count, day, long, num } from './words.js'
import { HALLS } from '../house/halls.js'
export const hallOf = id => HALLS[Object.hasOwn(HALLS, id ?? '') ? id : 'plain']
/** What a built floor is called: "The Arcade", and the second one "The Arcade v2". built: all of them, the oldest first. */
export const nameOf = (b, built = []) => { const v = built.filter(q => q.hall === b.hall && q.n < b.n).length + 1; return hallOf(b.hall).name + (v > 1 ? ` v${v}` : '') }
// how many floors the house has: as one sees it, else as the office counts it
const floorsOf = s => s.link.feed?.team?.velocity?.floors ?? s.office.floors?.length ?? 1
/** Into the floor that build b made: { n, hall }. */
export const goIn = (s, b) => { s.shut(); s.office.enter?.(b) }
const togo = f => Math.max(0, Math.ceil(f.goal - f.fuel))
/** The picture of a hall for its card. */
export const picture = (id, props) => { const q = hallOf(id); return h('span.shot', props, q.pic ? h('img', { src: new URL(`../assets/house/hall-${id}.webp`, import.meta.url).href, alt: '', width: '640', height: '400', draggable: 'false', decoding: 'async' }) : h('span.none', houseOf(1, { tall: 14 }))) }

// ---- the bar
export function bar({ s }) {
  const f = flightOf(s); if (!f) return null; const full = f.phase === 'ready', runs = f.phase === 'countdown' || f.phase === 'film', share = full || runs ? 1 : Math.min(1, f.fuel / (f.goal || 1)), able = s.link.can('launch') || !s.link.feed.viewer?.can
  return h('button.site', { key: 'site', class: `${f.phase} ${full && able ? 'go' : ''}`, 'aria-label': full ? 'The bar is full. Build the next floor' : runs ? 'The next floor is on its way' : `Next floor: ${num(f.fuel)} of ${num(f.goal)} points. See all builds`, onclick: () => s.toggle('flight') },
    h('span.pic', houseOf(floorsOf(s), { next: share, max: 2 })), h('span.words', h('span.n', 'Next floor'), full ? h('b.press', able ? 'Build' : 'Ready') : runs ? h('b.press', 'running') : h('span.much', h('b', roll(f.fuel)), h('span', ` / ${num(f.goal)}`))), h('span.planks', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${Math.max(0.015, share).toFixed(4)})` } })))
}

// ---- what it writes
const tone = l => /^(warning|error)/.test(l) ? 'warn' : /passed$|^ok/.test(l) ? 'ok' : l.startsWith('$') ? 'typed' : ''
export class Log {
  constructor(s) { this.s = s; this.el = h('div.build-log', { hidden: true, role: 'log', 'aria-live': 'polite', 'aria-label': 'What the build writes' }); this.n = 0 }
  draw() {
    const { s, el } = this, f = flightOf(s), log = s.office.flight?.log ?? [], on = !!f && ['countdown', 'film'].includes(f.phase) && log.length > 0; if (!on) { if (!el.hidden) { el.hidden = true; this.n = 0; fill(el) } return }
    const film = f.phase === 'film', most = film ? s.phone ? 2 : 5 : 8, from = Math.max(0, log.length - most), who = f.by && s.folk.of(f.by); el.hidden = false; el.classList.toggle('big', film); el.classList.toggle('right', film && s.office.flight.side === 'right')
    fill(el, h('div.window', { key: 'window' }, !film && h('header', { key: 'head' }, h('i'), h('i'), h('i'), h('b', `build ${num(f.number)}`), who && h('span', line`by ${s.folk.name(who)}`)), h('ol', { key: 'lines' }, log.slice(from).map((l, i) => h('li', { key: String(from + i), class: `${tone(l)} ${from + i === log.length - 1 ? 'last' : ''}` }, l))), !film && h('p', { key: 'left' }, f.left > 0 ? `The crane comes in ${num(f.left)}` : 'Here it comes')))
    if (log.length > this.n) { const l = el.querySelector('li:last-child'); if (this.n === 0 && !film) move(el.querySelector('.window'), [{ opacity: 0, transform: 'translateY(26px) scale(.95)' }, { opacity: 1, transform: 'none' }], { ms: 420 }); move(l, [{ opacity: 0, transform: film ? 'translateX(-18px)' : 'none' }, { opacity: 1, transform: 'none' }], { ms: film ? 260 : 90, ease: 'ease-out' }) } this.n = log.length
  }
}

// ---- after it
export class Landed {
  constructor(s) { this.s = s; this.was = null; s.office.on('built', b => this.show(b)) }
  // The last plank came; and which floor is the newest that somebody here has seen
  look(f) {
    const { s, was } = this, { settings, link } = s, built = link.feed.flight?.built ?? [], last = built.at(-1); if (f) this.was = { n: f.number, phase: f.phase }; if (f?.phase === 'ready' && was?.phase === 'filling' && was.n === f.number) this.full(f); if (['countdown', 'film'].includes(f?.phase)) { this.saw = f.number; return } if (!f || s.tv) return
    const seen = settings.seen('built'), n = last?.n ?? 0; if (seen === undefined) { settings.see('built', n); return } if (n <= seen || this.shown >= n) return
    // one was here while it was built: the house says when the floor is there (without the show that takes a moment), and if it does not, then this does
    if (this.saw === n) { this.timer ??= setTimeout(() => this.show(last), 12_000); return } this.shown = n; settings.see('built', n); const news = built.filter(b => b.n > seen); this.card(news.at(-1), news)
  }
  full(f) { const { s } = this, able = s.link.can('launch') || !s.link.feed.viewer?.can; s.sound('full'); const b = s.hud.right.querySelector('.site'); if (b) move(b, [{ transform: 'none' }, { transform: 'scale(1.16)' }, { transform: 'none' }], { ms: 900 }); s.say('The bar is full. The next floor can be built.'); if (s.first.on !== 'build') s.toast({ id: `full ${f.number}`, icon: 'build', tone: 'great', text: able ? 'The bar is full. Whoever presses Build picks the next floor.' : 'The bar is full: the next floor can come.', show: ['flight', {}], long: 9000 }) }
  show(b) { const { s } = this, n = b.n; clearTimeout(this.timer); this.timer = undefined; if (this.shown >= n) return; this.shown = n; s.settings.see('built', n); this.card(b) }
  /** missed: what was built while one was away. */
  card(b, missed = null) {
    this.s.first.did('build'); const { s } = this, built = s.link.feed.flight?.built ?? [], q = hallOf(b.hall), name = nameOf(b, built), who = s.folk.of(b.by), others = (missed?.length ?? 1) - 1, f = built.findIndex(x => x.n === b.n), to = (s.office.plan?.floors?.length ?? 0) - built.length + f
    s.moment({ id: `built ${b.n}`, title: missed ? line`While you were away: ${name}` : `${name} is here`, tone: 'built', sound: 'land', ms: 60_000, many: missed ? 0 : 60, art: q.pic ? picture(b.hall, { class: 'big' }) : null, text: q.line, more: h('p.by', `Build ${num(b.n)}`, who ? line` · ${cap(s.folk.name(who))} pressed it` : '', others > 0 ? ` · and ${count(others, 'more floor')}` : ''), act: s.tv ? null : { name: 'Go in', sign: 'walk', go: () => goIn(s, b) }, also: sharing(s, 'Share a picture', 'dark') })
  }
}

// ---- the panel
export class Build extends Panel {
  sign = 'build'; get key() { return 'flight' } get f() { return flightOf(this.s) } get built() { return this.link.feed.flight?.built ?? [] }
  get picks() { const f = this.f; return f?.phase === 'ready' && f.choices?.length > 0 }
  get look() { return this.picks ? 'pick-floor' : 'builds' }
  get title() { return this.picks ? 'Which floor do we build next?' : 'Our builds' }
  get sub() { const n = floorsOf(this.s); return this.picks ? 'Whoever picks first decides. You can build the other two later.' : `${kindOf(n)}, ${count(n, 'floor')}` }
  focus(el) { return this.picks ? el.querySelector('.hall') : null }
  draw() { const { f } = this; return !f ? [h('div.empty', { key: 'none' }, icon('build'), h('b', 'Nobody counts points in this office'))] : this.picks ? this.cards(f) : this.all(f) }
  // ---- three to pick from
  cards(f) {
    const able = this.link.can('launch') || !this.link.feed.viewer?.can; return [h('ul.halls', { key: 'halls' }, f.choices.map(id => { const q = hallOf(id), again = this.built.some(b => b.hall === id); return h('li', { key: id }, h('button.hall', { 'aria-label': `Build ${q.name}. ${q.line}`, 'aria-disabled': able ? null : 'true', onclick: e => this.build(id, e.currentTarget) }, picture(id), h('b', again ? `${q.name}, one more` : q.name), h('span.line', q.line), h('span.btn', { 'aria-hidden': 'true' }, 'Build this'))) })), !able && h('p.hint', { key: 'able' }, icon('lock'), h('span', 'Only people of this office can build.'))]
  }
  async build(id, el) { const { s } = this; if (this.asked) return; this.asked = true; s.sound('launch'); move(el, [{ transform: 'none' }, { transform: 'scale(.96)' }, { transform: 'none' }], { ms: 380 }); const r = await s.office.build(id); this.asked = false; if (r?.ok === false) return s.toast({ icon: 'build', tone: 'late', text: r.message }); s.first.did('build'); s.shut() }
  // ---- all of them, the newest first; and over them the one that everybody works on now
  all(f) {
    const { s, link, folk, built } = this, tank = link.feed.flight, runs = f.phase !== 'filling' && f.phase !== 'ready', by = crew(tank, 5), most = Math.max(1, ...by.map(q => q.fuel)), left = togo(f), days = until(tank, link.now), steep = link.feed.office.rules?.flight?.steeper, hue = q => q.id ? hueOf(folk.of(q.id)) : '#a9977c', last = this.last(tank)
    return [built.length ? sharing(s) : null, h('section.under-way', { key: 'now' }, h('header', h('span.pic', houseOf(floorsOf(s), { next: runs ? 1 : f.fuel / f.goal, max: 3 })), h('div', h('h3', 'Next floor'), h('p.much', h('b', roll(f.fuel)), ` of ${num(f.goal)} points`))), h('span.planks', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${Math.max(0.01, Math.min(1, f.fuel / f.goal)).toFixed(4)})` } })),
      h('p.pace', runs ? 'It is running.' : left ? [h('b', count(left, 'point')), ' to go.', days && days < 90 ? ` At this pace: ${days < 0.8 ? 'less than a day' : `about ${long(Math.ceil(days) * DAY)}`}.` : ''] : 'The bar is full.'), steep > 0 && h('p.steeper', `Each floor makes the next one ${steep}% more work, up to twice as much.`)),
      last.length ? h('section.block', { key: 'last' }, h('h4', 'What came in last'), h('ul.brought', last.map(e => { const p = folk.of(e.score.person); return h('li', { key: e.id ?? e.at }, face(p, { size: 's' }), h('span.main', h('b', folk.say(e.score.person, true)), h('small', { dir: 'auto' }, this.told(e, p))), h('b.num', `+${num(e.score.xp)}`)) }))) : null,
      by.length ? h('section.block', { key: 'by' }, h('h4', 'Who brought it'), h('ul.fillers', by.map(q => h('li', { key: q.id ?? 'rest' }, h(q.id ? 'button.filler' : 'span.filler', q.id ? { onclick: () => s.show('person', { id: q.id }) } : null, q.id ? face(folk.of(q.id), { size: 's' }) : h('span.dot', icon('people')), h('span.main', h('b', q.id ? folk.say(q.id, true) : q.many ? count(q.many, 'other') : 'Others'), h('span.bar', h('i', { style: { transform: `scaleX(${Math.max(0.02, q.fuel / most)})`, background: hue(q) } }))), h('b.num', num(q.fuel))))))) : this.empty(tank),
      h('section.block', { key: 'built' }, h('h4', built.length ? 'Built so far' : 'Nothing built yet'), built.length ? h('ol.wall-of-builds', [...built].reverse().map(b => this.row(b))) : h('p.soft', 'The first full bar becomes a floor of its own: you pick what is in it.'))]
  }
  row(b) {
    const { s, link, folk, built } = this, v = link.feed.flight?.flown?.find(x => x.number === b.n), who = folk.of(b.by), many = v?.crew_count ?? v?.crew?.length ?? 0, name = nameOf(b, built)
    return h('li', { key: String(b.n) }, h('button', { 'aria-label': `${name}, build ${b.n}. Go in`, onclick: () => goIn(s, b) }, picture(b.hall), h('span.main', h('b', name), h('small', h('i.passed', icon('check'), 'passed'), ` build ${num(b.n)} · ${b.at ? day(b.at, link.feed.office, link.now) : ''}`), h('small', who ? line`${cap(folk.name(who))} pressed it` : 'Somebody pressed it', many > 1 ? `, ${num(many)} were there` : '')), icon('next')))
  }
  // the newest things that paid, since this build began
  last(tank) { const from = Date.parse(tank?.since ?? 0); return (this.link.feed.events ?? []).filter(e => (e.score?.xp ?? 0) > 0 && !(Date.parse(e.at) < from)).slice(-3).reverse() }
  told(e, p) { const t = saying(e).replace(/[\u2066-\u2069]/g, ''), own = p && [p.name, p.name.split(' ')[0]].find(n => t.startsWith(n + ' ')); return `${cap(own ? t.slice(own.length + 1) : t)}${t ? ' · ' : ''}${ago(e.at, this.link.now)}` }
  // nothing came yet: what fills the bar, and for whoever looks after this office the way to let work fill it by itself
  empty(tank) {
    const { link } = this, l = feeds(link.feed.office.rules?.earn), door = doors(link).tools; return h('section.block', { key: 'by' }, h('h4', 'What fills the bar'), h('p.soft', l.length ? ['Finished work: ', l.map((f, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', `${/^[aeiou]/i.test(f.name) ? 'an' : 'a'} ${f.name} is `, h('b', count(f.xp, 'point'))]), '.'] : 'Every point that anybody earns.'), door && !tank?.flown?.length ? h('div.invite', { key: 'tools' }, h('p', 'Connect your code and your tasks, and it fills by itself.'), outside('a.btn.small', door, null, icon('open'), 'Connect your tools')) : null)
  }
}
export { bdi, calm }
