// SPDX-License-Identifier: Apache-2.0
// The flight: how full the tank is, who filled it, where it goes and where it has been; and the countdown everybody sees.
import { bdi, fill, h, icon, line, move } from './dom.js'
import { face, hueOf } from './face.js'
import { Gauge } from './gauge.js'
import { coin, roll } from './money.js'
import { Panel } from './panel.js'
import { patch, scenery } from './patch.js'
import { placeOf } from './places.js'
import { doors, outside } from './doors.js'
import { inHouse, words } from './looks.js'
import { crew, feeds, until } from './sums.js'
import { DAY, cap, count, day, long, num, when } from './words.js'
// The flight as it is now: what the world says (office.flight), or the feed alone while the world does not know it.
// → { phase: filling | ready | countdown | film | space | join, left, number, fuel, goal, by, crew, to } or null
export function flightOf(s) {
  const f = s.link.feed?.flight, w = s.office.flight; if (!f && !w) return null; const o = { phase: f?.ready ? 'ready' : 'filling', left: 0, number: f?.number ?? 1, fuel: f?.fuel ?? 0, goal: f?.goal ?? 1, by: f?.next?.by ?? null, crew: [], ...w }; if (inHouse() && o.phase === 'join' && o.crew.includes(s.link.me)) o.phase = 'space' /* I was on it, and it is still up there */; if (['space', 'join'].includes(o.phase) && f?.flown?.length) o.number = f.flown[0].number; o.to = placeOf(o.number); return o
}
// 12 to 4, big at the top, while the edges of the picture glow red. 3, 2, 1 belongs to the film.
export class Countdown {
  constructor(s) { this.s = s; this.el = h('div.count', { hidden: true, role: 'timer', 'aria-live': 'off' }); this.was = null }
  draw() {
    const { s, el } = this, f = flightOf(s), on = f?.phase === 'countdown' && f.left > 3; if (!on) { if (!el.hidden) { el.hidden = true; this.was = null } return } const fresh = el.hidden, p = f.by && s.folk.of(f.by); el.hidden = false
    fill(el, h('div.glow'), h('div.alarm', h('p', p ? line`${s.folk.name(p) === 'you' ? 'You' : p.name} pressed the button` : 'The button is pressed'), h('b.n', { key: 'n' }, num(f.left)), h('p.to', icon('flight'), h('span', line`To ${f.to.say}`)))); const n = el.querySelector('.n'); if (this.was !== f.left) { this.was = f.left; move(n, [{ transform: 'scale(1.5)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { ms: 520 }) } if (fresh) { move(el.querySelector('.alarm'), [{ transform: 'translateY(-90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 700 }); s.say(`We fly to ${f.to.say} in ${f.left} seconds.`) }
  }
}
// The two great moments of a flight. The last litre goes in: everybody hears of it, on a full screen, or as a line beside what one
// is just doing. And who flew comes home to a patch: the last flight is kept while one is up there, and shown once one is down again.
export class Landing {
  constructor(s) { this.s = s; this.up = null; this.was = null }
  look(f) {
    const { s, was } = this; if (f && f.phase !== 'film') this.was = { n: f.number, phase: f.phase }; if (f?.phase === 'ready' && was?.phase === 'filling' && was.n === f.number) this.full(f); else if (f && was && f.phase !== was.phase) { s.moments.check(); s.toasts.drop(`full ${was.n}`) } if (inHouse()) return this.after(f); if (f?.phase === 'space') { this.up = s.link.feed.flight?.flown?.[0] ?? this.up; return } if (!this.up || !f || f.phase === 'film') return; const v = this.up; this.up = null; this.show(v)
  }
  // in the house the film is the whole flight, and one is home again when it ends: then comes the patch, once
  after(f) {
    const { s, was } = this, v = s.link.feed.flight?.flown?.[0]; if (this.seen === undefined) this.seen = v?.id ?? null; if (f?.phase === 'film') { if (was?.phase === 'countdown') this.saw = true; return } if (!v || v.id === this.seen) return
    this.seen = v.id; if (this.saw || v.crew?.includes(s.link.me)) this.show(v); this.saw = false
  }
  full(f) {
    const { s } = this, { link, folk } = s, e = link.feed.events?.findLast(e => (e.score?.xp ?? 0) > 0), who = e && link.now - Date.parse(e.at) < 120_000 ? folk.of(e.score.person) : null, name = who && folk.name(who, true), can = link.can('launch') || !link.feed.viewer?.can, go = () => s.show('flight', { tab: 'now' }, { root: true })
    if (!s.tv && (s.typing || s.stack.length || s.waitCard.shown)) return s.toast({ id: `full ${f.number}`, icon: 'flight', tone: 'great', text: `The tank is full. ${can ? `One press, and ${words().flies}` : words().can} to ${f.to.say}`, show: ['flight', { tab: 'now' }], long: 12_000 })
    s.moment({ id: `full ${f.number}`, title: 'The tank is full', tone: 'gold', sign: 'flight', sound: 'full', ms: 10_000, many: 60, still: () => { const q = flightOf(s); return q?.phase === 'ready' && q.number === f.number }, text: [who && line`${!s.tv && who.id === link.me ? 'You' : name} put in the last litre. `, s.tv || !can ? `Next stop: ${f.to.say}.` : `One press, and ${words().flies} to ${f.to.say}.`], act: s.tv ? null : { name: 'To the red button', sign: 'flight', go } })
  }
  show(v) {
    const { s } = this, { link, folk } = s, to = placeOf(v.number), row = link.score()?.history?.find(r => r.rule === 'flight_gift' && Date.parse(r.at) >= Date.parse(v.at) - 60_000), mine = v.crew?.includes(link.me), gift = row?.coins ?? (mine ? link.feed.office.rules?.flight?.gift ?? 0 : 0), with_ = (v.crew ?? []).filter(id => s.tv || id !== link.me), many = (v.crew_count ?? v.crew?.length ?? 1) - (s.tv ? 0 : 1), names = with_.slice(0, many > 4 ? 3 : 4).map(id => bdi(folk.name(id)))
    s.moment({ id: `landed ${v.id}`, title: `${s.tv ? words().crew : 'You'} flew to ${to.say}`, tone: 'landed', sound: 'land', ms: 9000, many: 70, art: h('span.badge', patch(v.number, { flight: v, size: 300 })), text: many > 0 ? ['With ', names.flatMap((n, i) => i ? [i === names.length - 1 && many <= names.length ? ' and ' : ', ', n] : [n]), many > names.length ? ` and ${num(many - names.length)} more.` : '.'] : 'Flight ' + num(v.number) + ', all by yourself.', more: gift > 0 && !s.tv ? h('p.bonus', coin(), h('b', `+${num(gift)}`), h('span', 'for the crew')) : null, act: s.tv ? null : { name: 'See the patches', sign: 'flight', go: () => s.show('flight', { tab: 'patches' }, { root: true }) } })
  }
}
// ---- the panel
const PRESS = { ready: ['Fly!', 'The tank is full. Whoever presses first starts the flight: everybody who is here comes along.'], countdown: ['Hold on!', 'It starts in a moment.'], get space() { return words().space }, get join() { return words().join } }
export class Flight extends Panel {
  sign = 'flight'; tab = this.data?.tab ?? 'now'; look = 'flight'
  get key() { return 'flight' } get title() { const f = flightOf(this.s); return f ? `Flight ${num(f.number)}` : 'Flight' }
  // the red button never has the keys by itself: one press flies everybody
  focus() { return null }
  // the world makes the next place meanwhile, so that nobody waits for it when the button is pressed
  open() { this.office.flightSoon?.() }
  again(data) { this.tab = data.tab ?? this.tab } tabs() { const l = this.link.feed.flight?.flown ?? []; return this.link.feed.flight ? [{ id: 'now', name: 'The tank' }, { id: 'patches', name: 'Patches', many: l.length }] : null }
  draw() { const f = flightOf(this.s); return !f || !this.link.feed.flight ? this.free() : this.tab === 'patches' ? this.patches() : this.now(f) }
  // an office whose server does not count litres: one flies whenever one likes
  free() { return [h('div.empty', { key: 'free' }, patch(1), h('span', 'Nobody counts litres in this office. Press the button whenever you like, and up it goes.'))] }
  now(f) {
    const { s, link, folk } = this, tank = link.feed.flight, { to } = f, by = crew(tank, 7), go = f.phase === 'ready' || f.phase === 'countdown', hue = q => q.id ? hueOf(folk.of(q.id)) : '#8a7cad', left = Math.max(0, f.goal - f.fuel), days = until(tank, link.now), gift = link.feed.office.rules?.flight?.gift, most = Math.max(1, ...by.map(q => q.fuel))
    this.gauge ??= new Gauge('big'); this.gauge.set({ fuel: f.fuel, goal: f.goal, ready: go, bands: by.length > 1 ? [...by].reverse().map(q => ({ share: q.share, hue: hue(q) })) : null });
    return [h('div.voyage', { key: 'voyage' }, scenery(f.number), this.gauge.el.isConnected ? h('span.rocket.big', { own: this.gauge }) : this.gauge.el, h('div.goal', h('h3', cap(to.say)), h('p', to.line), h('p.litres', h('b', roll(f.fuel)), h('span', `of ${num(f.goal)} litres`)))),
      h('p.pace', { key: 'pace' }, go ? h('span', 'The tank is full.') : h('span', h('b', count(left, 'litre')), ' to go.', days && days < 90 ? ` At this pace that is ${days < 0.8 ? 'less than a day' : `about ${long(Math.ceil(days) * DAY)}`}.` : '')),
      h('section.block', { key: 'by' }, h('h4', by.length ? 'Who filled it' : 'What fills it'), by.length ? h('ul.fillers', by.map(q => h('li', { key: q.id ?? 'rest' }, h(q.id ? 'button.filler' : 'span.filler', q.id ? { onclick: () => s.show('person', { id: q.id }) } : null, q.id ? face(folk.of(q.id), { size: 's' }) : h('span.dot', icon('people')), h('span.main', h('b', q.id ? folk.say(q.id, true) : q.many ? `${count(q.many, 'other')}` : 'Others'), h('span.bar', h('i', { style: { transform: `scaleX(${Math.max(0.02, q.fuel / most)})`, background: hue(q) } }))), h('b.num', num(q.fuel)))))) : this.empty(tank)),
      h('section.block', { key: 'next' }, h('h4', 'And after that'), h('ul.nexts', [1, 2, 3, 4, 5].map(i => { const n = f.number + i, p = placeOf(n); return h('li', { key: String(n) }, patch(n, { dim: true }), h('span', p.name)) }))),
      h('section.block', { key: 'how' }, h('h4', 'How it works'), h('ul.facts-list', h('li', h('i.drop'), 'Every point that anybody earns is one litre.'), h('li', icon('wait'), 'Letting others wait costs points, but never fuel.'), h('li', icon('flight'), `When the tank is full, one press and everybody who is here flies${gift ? `, and gets ${count(gift, 'coin')}` : ''}.`)))]
  }
  // nothing in it yet: what fills it, and for whoever looks after this office the way to let work fill it by itself
  empty(tank) {
    const { link } = this, l = feeds(link.feed.office.rules?.earn), door = doors(link).tools, a = n => /^[aeiou]/i.test(n) ? 'an' : 'a'; return [h('p.soft', l.length ? ['Finished work. ', l.map((f, i) => [i ? (i === l.length - 1 ? ' and ' : ', ') : '', i ? `${a(f.name)} ${f.name} ` : `${cap(a(f.name))} ${f.name} is `, h('b', i ? num(f.xp) : count(f.xp, 'litre'))]), '.'] : 'Every point that anybody earns is one litre.'), door && !tank.flown?.length ? h('div.invite', { key: 'tools' }, h('p', 'Connect your code and your tasks, and it fills by itself.'), outside('a.btn.small', door, null, icon('open'), 'Connect your tools')) : null]
  }
  // ---- where we have been
  patches() {
    const { s, link, folk } = this, l = link.feed.flight.flown ?? [], next = link.feed.flight.number; if (!l.length) return [h('div.empty', { key: 'none' }, patch(1, { dim: true }), h('b', 'No patch yet'), h('span', `The first flight goes into orbit.${words().wall}`))]
    return [h('ul.patches', { key: 'patches' }, l.map(v => { const to = placeOf(v.number), there = v.crew?.includes(link.me); return h('li', { key: v.id }, h('button', { class: there ? 'there' : '', 'aria-label': `Flight ${v.number} to ${to.say}, ${day(v.at, link.feed.office, link.now)}${there ? '. You were there' : ''}`, onclick: () => s.show('trip', { id: v.id }) }, patch(v.number, { flight: v }), there && h('b.tick', icon('check')), h('b', to.name), h('small', day(v.at, link.feed.office, link.now)))) }), l.at(-1).number > 1 ? null : h('li.soon', { key: 'soon' }, patch(next, { dim: true }), h('b', placeOf(next).name), h('small', 'Next'))),
      h('p.faint.small', { key: 'say' }, icon('check'), 'means that you were there.')]
  }
  // the red button stands at the bottom, whatever one reads
  foot() {
    const { s, link } = this, f = flightOf(s), here = !!link.feed.flight, phase = here ? f.phase : 'ready', say = here ? PRESS[phase] : ['Fly!', 'Up, up and away.'], left = f ? Math.max(1, Math.ceil(f.goal - f.fuel)) : 0, able = !here || phase !== 'ready' || link.can('launch') || !link.feed.viewer?.can
    return [h('div.launch', { key: 'launch', class: phase }, h('button.dome', { 'aria-label': say ? say[0] : `The red button. ${count(left, 'litre')} to go`, 'aria-disabled': able ? null : 'true', onclick: e => this.press(e.currentTarget, phase, able) }, h('span.cup', h('span.red')), h('span.lid')), h('div', h('b', say ? say[0] : `${count(left, 'litre')} to go`), h('p', !able ? 'Only people of this office can start it.' : f?.left && phase !== 'ready' && phase !== 'filling' ? `${phase === 'countdown' ? `Up in ${num(f.left)} seconds.` : `${Math.floor(f.left / 60)}:${String(Math.floor(f.left % 60)).padStart(2, '0')} left. ${words()[phase]?.[2] ?? ''}`}` : say ? say[1] : 'Finished work fills the tank. Then this button opens.')))]
  }
  async press(el, phase, able) {
    const { s } = this; move(el.querySelector('.red'), [{ transform: 'none' }, { transform: 'translateY(7px) scale(.97)' }, { transform: 'none' }], { ms: 420, ease: 'ease-out' }); if (!able) return s.sound('error'); s.sound(phase === 'filling' ? 'error' : 'launch'); if (phase === 'filling') { move(el.querySelector('.lid'), [{ transform: 'none' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(1.600deg)' }, { transform: 'none' }], { ms: 260, ease: 'linear' }); return }
    const r = await s.office.press(); if (r?.ok === false) return s.toast({ icon: 'flight', tone: 'late', text: r.error.message }); if (phase !== 'countdown') s.shut()
  }
}
// one flight that was flown: its patch large, who was aboard, who pressed the button
export class Trip extends Panel {
  sign = 'flight'; get v() { return this.link.feed.flight?.flown?.find(v => v.id === this.id) } get title() { return this.v ? cap(placeOf(this.v.number).say) : 'A flight' } get sub() { return this.v ? `Flight ${num(this.v.number)}, ${when(this.v.at, this.link.feed.office, this.link.now)}` : null }
  draw() {
    const { s, link, folk, v } = this; if (!v) return [h('p.empty', 'Nobody remembers this flight any more.')]; const many = v.crew_count ?? v.crew.length, more = many - v.crew.length
    return [h('div.trophy', { key: 'patch' }, h('span.rays', h('i')), patch(v.number, { flight: v, size: 214 })), h('p.about', { key: 'line' }, placeOf(v.number).line), h('p.pace', { key: 'by' }, v.by && line`${cap(folk.name(v.by))} pressed the red button. `, `${count(v.fuel, 'litre')} of work went up.`), h('section.block', { key: 'crew' }, h('h4', 'The crew', h('b.sum', num(many))), h('div.row-chips', v.crew.map(id => { const p = folk.of(id); return h('button.who-chip', { key: id, disabled: !p, onclick: () => s.show('person', { id }) }, face(p, { size: 's' }), p ? bdi(p.name) : 'Somebody who left') }), more > 0 && h('span.who-chip', `and ${num(more)} more`)))]
  }
}
