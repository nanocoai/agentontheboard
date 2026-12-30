// SPDX-License-Identifier: Apache-2.0
// "World": how fast everybody ships, from near to far.
//   Me       what my own work was worth: the receipt (score.js)
//   People   the last seven days, and who did most
//   Teams    the floors of this house beside each other
//   World    this office among the others. Only offices whose admin wants it are in there, and never anybody's name
// What stands beside each other is the velocity: points for each person who did something in the last seven days. So three people in
// a cabin can be faster than three hundred in a tower (spec/docs/velocity.md).
import { bdi, h, icon } from './dom.js'
import { doors, outside } from './doors.js'
import { Score } from './score.js'
import { houseOf, kindOf } from './size.js'
import { ranks } from './sums.js'
import { ago, count, num } from './words.js'
const FRESH = 10 * 60_000, SAYS = { paid: 'What my work was worth', week: 'Who did most in the last seven days', teams: 'Which floor ships fastest?', world: 'How fast does our office ship?', how: 'What pays how much' }
const fast = v => Number(v).toLocaleString('en', { maximumFractionDigits: 1 })
/** Up or down against the seven days before: { way: 1, 0, -1, by: '9%', say }. Nothing before: null. */
export const change = ({ velocity, before }) => { if (!(before > 0)) return null; const by = Math.round((velocity / before - 1) * 100); return { way: Math.sign(by), by: `${Math.abs(by)}%`, say: by ? `${by > 0 ? 'up' : 'down'} ${Math.abs(by)} percent against the week before` : 'as fast as the week before' } }
const arrow = o => { const c = change(o); return c ? h('span.arrow', { class: c.way > 0 ? 'up' : c.way < 0 ? 'down' : '', 'aria-label': c.say }, c.way ? h('i', { 'aria-hidden': 'true' }) : null, c.way ? c.by : 'same') : h('span.arrow', 'new') }
/** The table with our own office in it, by its newest numbers. listed: is it in there for the others too? */
export function among(offices, us) { const others = offices.filter(o => o.name !== us.name), listed = others.length < offices.length; return { listed, l: [...others, { ...us, us: true }].sort((a, b) => b.velocity - a.velocity || b.people - a.people || (a.name < b.name ? -1 : 1)) } }
export class World extends Score {
  tab = this.data?.tab ?? (this.link.score(this.link.me) ? 'paid' : 'week'); sign = 'world'; failed = false
  get mine() { return !this.data?.id || this.me } get speed() { return this.link.feed.team?.velocity ?? null }
  get title() { return this.mine ? 'World' : super.title } get sub() { return !this.mine ? super.sub : this.tab === 'week' && !ranks(this.link.feed) ? 'What people did in the last seven days' : SAYS[this.tab] }
  tabs() {
    if (!this.mine) return super.tabs(); const { feed } = this.link, v = this.speed
    return [this.link.score(this.who) && { id: 'paid', name: 'Me' }, { id: 'week', name: 'People' }, v?.teams?.length > 1 && { id: 'teams', name: 'Teams' }, v && feed.office.links?.world && { id: 'world', name: 'World' }, this.tab === 'how' && { id: 'how', name: 'What pays' }].filter(Boolean)
  }
  draw() { if (!['teams', 'world'].includes(this.tab)) return super.draw(); if (!this.speed) { this.tab = 'week'; return super.draw() } return this[this.tab]() }
  week() { const l = super.week(); return this.mine ? [...l, h('button.text-btn', { key: 'how', onclick: () => { this.tab = 'how'; this.soon() } }, 'What pays how much')] : l }
  // the one number, large: what it is, and where it goes
  much(v, what) { const c = change(v); return h('div.speed', { key: 'speed' }, h('b', fast(v.velocity)), h('p', h('span', 'points for each person who did something in the last seven days'), h('small', c ? [arrow(v), ` against the week before${what ? `, ${what}` : ''}`] : 'It is the first week.'))) }
  one(o, i, { pic, name, sub, on, best, hue, self, more }) {
    const say = `Place ${i + 1}: ${name}${more ? `, ${more}` : ''}, ${fast(o.velocity)} points for each person. ${change(o)?.say ?? 'New'}`, all = [h('b.place', num(i + 1)), pic, h('span.main', h('b', bdi(name)), h('span.bar', h('i', { style: { transform: `scaleX(${Math.max(0.02, o.velocity / (best || 1)).toFixed(3)})`, background: hue } })), h('small', sub)), h('span.fast', h('b', fast(o.velocity)), arrow(o))]
    return h('li', { key: o.id ?? o.name }, h(on ? 'button.filler' : 'div.filler', { class: self ? 'me' : '', title: more ?? null, ...(on ? { 'aria-label': say, onclick: on } : {}) }, all))
  }
  // ---- the floors of this house
  teams() {
    const { s, link: { feed } } = this, v = this.speed, wings = new Map((feed.office.layout?.wings ?? []).map(w => [w.id, w.name])), floors = s.office.floors ?? [], mine = feed.people.find(p => p.id === this.link.me)?.wing ?? '', l = [...v.teams].sort((a, b) => b.velocity - a.velocity), best = l[0]?.velocity
    return [this.much(v, 'the whole office'), h('ul.fillers.board.speeds', { key: 'teams' }, l.map((t, i) => { const f = floors.findIndex(q => q.team === t.id || !t.id && q.kind === 'team' && !wings.has(q.team)), name = wings.get(t.id) ?? floors[f]?.name ?? 'Everybody else'; return this.one(t, i, { name, best, hue: floors[f]?.dye ? `color-mix(in oklab, ${floors[f].dye} 74%, var(--soft))` : 'var(--accent)', self: t.id === mine, pic: h('span.no', { class: floors[f]?.ink ? 'edge' : '', style: { '--dye': floors[f]?.dye, '--on': floors[f]?.ink } }, f >= 0 ? num(f + 1) : icon('people')), sub: t.people ? `${count(t.people, 'person', 'people')} did something` : 'A quiet week', on: f >= 0 ? () => { s.shut(); s.office.go({ floor: f }) } : null }) })),
      h('p.hint', { key: 'why' }, icon('world'), h('span', 'For each person, so a small team is not behind because it is small. Tap a team to go to its floor.'))]
  }
  // ---- the others
  get table() { return this.s.table ?? null }
  async fetch() {
    if (this.asking || this.table && Date.now() - this.table.t < FRESH) return; this.asking = true; try { const b = await this.link.ask('/v0/world-table'); this.s.table = { ...b, offices: (b?.offices ?? []).filter(o => o && typeof o.name === 'string' && o.velocity >= 0), t: Date.now() }; this.failed = false } catch { this.failed = true } this.asking = false; this.soon()
  }
  world() {
    const { s, link: { feed } } = this, v = this.speed; if (!this.failed) this.fetch(); if (!this.table) return [this.much(v), this.failed ? h('div.empty', { key: 'none' }, icon('world'), h('b', 'The table does not answer'), h('span', 'The other offices are still out there.'), h('button.btn.dark', { onclick: () => { this.failed = false; this.fetch(); this.soon() } }, 'Try again')) : h('div.empty', { key: 'wait', role: 'status' }, icon('world'), h('span', 'Asking the other offices ...'))]
    const us = { name: feed.office.name, floors: v.floors, people: feed.people.filter(p => p.kind !== 'agent').length, velocity: v.velocity, before: v.before }, { l, listed } = among(this.table.offices, us), at = l.findIndex(o => o.us), best = l[0]?.velocity, door = doors(this.link).table
    return [this.valley(l), this.much(v), h('ul.fillers.board.speeds.offices', { key: 'offices' }, l.slice(0, 50).map((o, i) => this.line(o, i, best)), at >= 50 ? this.line(l[at], at, best) : null),
      listed ? h('p.hint', { key: 'why' }, icon('world'), h('span', `${count(l.length, 'office')}, ${ago(this.table.at, this.link.now)}. It shows offices, never people.`))
        : this.table.waits ? h('div.join', { key: 'join' }, h('b', 'Waiting for a look'), h('p', 'A person checks each new office, so that the table stays honest. This can take a day.'))
        : h('div.join', { key: 'join' }, h('b', 'The others do not see your office yet'), h('p', 'When an admin joins, and a person had a look, they see its name, its floors, its number of people and this number. Nothing else.'), door && outside('a.btn.dark', door, { key: 'yes' }, 'Join the World table'))]
  }
  line(o, i, best) { return this.one(o, i, { name: o.name, best, hue: o.us ? 'var(--accent)' : '#b99b72', self: o.us, pic: h('span.pic', houseOf(o.floors, { tall: 4, max: 16 })), sub: `${count(o.floors, 'floor')}, ${count(o.people, 'person', 'people')}`, more: kindOf(o.floors) }) }
  // all of them side by side, each with its true number of floors, the largest in the middle; ours has the flag
  valley(l) {
    const some = l.length <= 13 ? l : [...l.slice(0, 12).filter(o => !o.us), l.find(o => o.us)], big = [...some].sort((a, b) => b.floors - a.floors), row = []; big.forEach((o, i) => i % 2 ? row.push(o) : row.unshift(o))
    return h('div.valley', { key: 'valley', 'aria-hidden': 'true' }, row.map(o => h('span', { key: o.name, class: o.us ? 'us' : '' }, o.us && h('i.flag'), houseOf(o.floors, { tall: 6, max: 24 }))))
  }
}
