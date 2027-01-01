// SPDX-License-Identifier: Apache-2.0
// People: the list of everybody, the card of one person or agent, my own card with my things, and where one can go.
import { bdi, calm, h, icon, line, move } from './dom.js'
import { doors, outside } from './doors.js'
import { bust, face, hueOf, moodOf } from './face.js'
import { mates } from './for-agent.js'
import { coin, hourglass, ring } from './money.js'
import { picture } from './item.js'
import { inHouse, words } from './looks.js'
import { kindOf } from './size.js'
import { mayDesign, takeAway } from './looks-door.js'
import { Panel } from './panel.js'
import { MyRoom, enter, hasHomes, homeOf } from './home.js'
import { agentsAre, banter, crowd, joined } from '../link/who.js'
import { before, bookOf, daily, ranking, ranks, rowsOf, stalls, streak, told, toll, weekOf } from './sums.js'
import { STATE, ago, cap, clock, count, few, list, num, placed, signed, verbs, wearable, weekday, when } from './words.js'
import { planOf } from '../office/plan-feed.js'
const ORDER = { working: 0, around: 1, away: 2, offline: 3 }
// the building as it stands: who has a desk on which floor. (The house says it itself: its floors are others than the Tower's)
const building = s => (inHouse() ? s.office.stage?.plan : null) ?? planOf(s.link.feed)

// ---- everybody
export class People extends Panel {
  title = 'People'; sign = 'people'; find = ''; most = 40
  constructor(s, data) { super(s, data); const l = this.others; this.tab = this.here && (l.some(p => this.folk.awake(p.id)) || !l.length) ? 'here' : 'all' }
  // (a look from outside does not know who is here)
  get here() { return joined(this.link.feed) }
  // the people besides me; agents are not counted
  get others() { return this.link.feed.people.filter(p => p.kind !== 'agent' && p.id !== this.link.me) }
  focus() { return null }
  tabs() { const l = this.link.feed.people, here = l.filter(p => this.folk.awake(p.id)).length, agents = l.filter(p => p.kind === 'agent'); return [this.here && { id: 'here', name: 'Here now', many: here }, { id: 'all', name: 'Everybody' }, agents.length > 0 && { id: 'agents', name: agentsAre(agents) }].filter(Boolean) }
  turned() { this.most = 40 }
  row(p, mine) { const { s, link, folk, here } = this, st = folk.is(p.id), doing = here ? folk.doing(p.id) : '', w = mine.has(p.id); return h('li', { key: p.id }, h('button.row', { class: w ? 'due' : '', onclick: () => s.show('person', { id: p.id }) }, face(p, { state: here ? st.state : null, mood: w ? 'neutral' : moodOf(st) }), h('span.main', h('b', bdi(p.name), p.id === link.me && h('span.chip', 'You')), h('small', w ? 'Waits for you' : doing ? bdi(doing) : here && p.kind === 'agent' && p.owner ? line`Works for ${folk.name(p.owner, p.owner !== link.me)}` : p.title || (here ? STATE[st.state] : ''))), w ? icon('wait') : here && h('span.state', { class: st.state }, STATE[st.state]))) }
  draw() {
    const { link, folk } = this, mine = new Set((this.s.office.waits?.mine ?? []).map(w => w.from)), want = this.find.trim().toLowerCase(), all = link.feed.people, by = (a, b) => mine.has(b.id) - mine.has(a.id) || (b.id === link.me) - (a.id === link.me) || (this.here ? ORDER[folk.is(a.id).state] - ORDER[folk.is(b.id).state] || (a.name < b.name ? -1 : 1) : a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1), list = l => h('ul.rows', { key: 'rows' }, l.slice(0, this.most).map(p => this.row(p, mine)))
    const search = all.length > 6 && h('label.search', { key: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'Find somebody', 'aria-label': 'Find somebody', value: this.find, autocomplete: 'off', oninput: e => { this.find = e.target.value; this.most = 40; this.soon() } })); let l = [...all]
    if (want) l = l.filter(p => [p.name, p.title, folk.wing(p), folk.of(p.owner)?.name].some(t => t?.toLowerCase().includes(want))); else if (this.tab === 'here') l = l.filter(p => folk.awake(p.id) || mine.has(p.id)); else if (this.tab === 'agents') l = l.filter(p => p.kind === 'agent'); l.sort(by)
    // the first day: nobody else yet, or nobody else is here right now. Then the AI agents show at once
    const { others } = this, agents = all.filter(p => p.kind === 'agent').sort(by), crowd = !want && this.tab === 'here' && !others.some(p => folk.awake(p.id) || mine.has(p.id))
    if (crowd) return [search, this.agents(all), this.alone(others.length), agents.length > 0 && h('section.block', { key: 'agents' }, h('h4', agents.every(p => p.owner === link.me) ? (agents.length > 1 ? 'Your AI agents' : 'Your AI agent') : agentsAre(agents)), h('ul.rows', agents.slice(0, 12).map(p => this.row(p, mine))))]
    return [search, !want && this.agents(all), l.length ? list(l) : h('p.empty', { key: 'empty' }, face(null, { size: 'l' }), h('span', want ? line`Nobody here is called ${this.find.trim()}.` : 'No AI agent works here yet.')), l.length > this.most && h('button.btn.dark.wide', { key: 'more', onclick: () => { this.most += 60; this.soon() } }, `Show ${num(Math.min(60, l.length - this.most))} more`)]
  }
  // the AI agents that are mine: how they look is up to me
  agents(all) {
    const { s, link } = this, l = all.filter(p => p.kind === 'agent' && p.owner === link.me && mayDesign(link, p)); if (!l.length) return null; const p = l.length === 1 ? l[0] : null
    return h('section.block', { key: 'own' }, p ? h('button.row.own', { onclick: () => s.show('design', { id: p.id }) }, face(p), h('span.main', h('b', bdi(p.name)), h('small', 'Your agent')), h('span.btn.dark.small', icon('brush'), 'Change the look'))
      : [h('h4', 'Your agents, your faces'), h('div.own-ones', l.slice(0, 12).map(p => h('button.own-one', { key: p.id, onclick: () => s.show('design', { id: p.id }), 'aria-label': `Change the look of ${p.name}` }, face(p, { size: 'l', badge: false }), h('b', bdi(p.name)), h('span.brush', icon('brush')))))])
  }
  // I stand there, and beside me there is room for more
  alone(others) {
    const { link } = this, me = link.person(link.me), door = doors(link).invite, room = cast => h('span.room-for', bust({ id: cast, avatar: { cast } }, { mood: 'neutral' }), h('b', icon('plus')))
    return h('div.alone', { key: 'alone' }, h('div.team', { 'aria-hidden': 'true' }, room('bot-coral'), me ? bust(me, { mood: 'joy' }) : null, room('bot-blue')), h('h3', others ? 'Nobody else is here right now' : 'You are the first one here'), h('p', others ? `They sit asleep at their desks. ${words().wakes}` : `${words().grows}: a desk of their own, a floor, ${words().more}.`),
      others ? h('button.btn.dark', { onclick: () => { this.tab = 'all'; this.soon() } }, icon('people'), 'Show everybody') : door ? outside('a.btn.big', door, null, icon('hello'), 'Invite people') : h('p.faint', 'Whoever set this office up can invite more people.'))
  }
}

// ---- one of them
export class Person extends Panel {
  sign = 'people'; look = 'person'; bare = true; gift = 0
  get key() { return this.id } get p() { return this.folk.of(this.id) } get me() { return this.id === this.link.me }
  get title() { const { p } = this; return this.me ? 'My card' : p ? `About ${p.name}` : 'Card' }
  focus() { return null }
  draw() {
    const { s, link, folk, p, id, me } = this; if (!p) return [h('p.empty', 'This person is not in the office any more.')]; const agent = p.kind === 'agent', here = joined(link.feed), score = link.score(id), st = folk.is(id), rows = rowsOf(link.feed, id), zone = link.feed.office, doing = folk.doing(id), hello = folk.fresh(p), waits = (s.office.waits?.mine ?? []).filter(w => w.from === id), wing = folk.wing(p), owner = p.owner && folk.of(p.owner), seat = this.place(id)
    return [
      h('div.hero', { key: 'hero', style: { '--hue': hueOf(p) } }, h('span.halo'), bust(p, { mood: this.heard ? 'joy' : waits.length ? 'neutral' : st.state === 'offline' || st.state === 'away' ? 'asleep' : 'happy', flip: true }), this.heard && h('span.hey', { key: 'heard', role: 'status' }, this.heard), h('div.name', h('h3', bdi(p.name)), h('p', agent && (here || !p.title) ? (owner ? line`AI agent of ${folk.name(owner, true)}` : p.title || 'AI agent') : p.title || wing || 'A person of this office'), h('span.chips', here && h('span.chip', { class: { working: 'good', around: 'sky', away: 'warn' }[st.state] ?? '' }, h('i.pulse', { class: st.state }), STATE[st.state]), wing && !agent && p.title && h('span.chip', wing))), score?.level && h('span.level', { title: `${num(score.xp)} points` }, ring(score.level.progress ?? 0, h('b', h('span.vh', 'Level '), num(score.level.n))), h('small', score.level.name))),
      (doing || st.last_active_at || st.here) && h('p.doing', { key: 'doing' }, icon(doing ? 'pen' : 'bell'), h('span', doing && !here ? ['Open pull request: ', h('b', bdi(doing))] : doing ? [st.state === 'working' ? 'Works on ' : 'Last on ', h('b', bdi(doing)), st.task?.until ? ` until ${clock(st.task.until, zone)}` : ''] : st.here ? words().here : here && ['working', 'around'].includes(st.state) && st.since ? `${st.state === 'working' ? 'At work' : 'Around'} since ${link.now - Date.parse(st.since) < 16 * 3_600_000 ? clock(st.since, zone) : when(st.since, zone, link.now)}` : `${here ? 'Last seen' : 'Last active'} ${ago(st.last_active_at, link.now)}`)),
      !me && waits.length ? h('button.banner.waits', { key: 'waits', onclick: () => { s.waitCard.show(waits[0].id) } }, hourglass(toll(waits[0].cost, link.feed.office.rules?.waits)), h('div', h('b', line`${folk.name(p)} waits for you`), h('p', bdi(waits[0].title))), h('span.btn.small', 'Answer')) : null,
      h('div.deeds', { key: 'deeds' }, this.deeds(p, { hello, seat })), this.saying && hello && !folk.greeted(p) && h('div.gift', { key: 'gift' }, this.hello(p)),
      agent ? this.work(p) : [this.week(rows, zone), this.lately(rows)], this.waiting(p), !agent && this.crew(p), me && link.has('shop') && this.things(), p.tagline && h('p.tagline', { key: 'tag' }, bdi(p.tagline)), takeAway(s, p)
    ]
  }
  place(id) { try { return building(this.s).seats.get(id) } catch { return null } }
  // ---- what I can do with them
  deeds(p, { hello }) {
    const { s, link, folk } = this, { office } = s, deed = (id, sign, name, go, more = {}) => h('button.deed', { key: id, class: more.class ?? '', onclick: go, 'aria-disabled': more.off ? 'true' : null, title: more.title }, h('span.dot', icon(sign)), h('span', name)); const design = name => mayDesign(link, p) && deed('design', 'brush', name, () => s.show('design', { id: p.id })); if (this.me) return [design('My look'), deed('desk', 'desk', 'To my desk', () => { office.go('desk'); if (s.phone) s.shut() }, { class: 'go' }), deed('score', 'score', 'My score', () => s.show('score')), stalls(link.feed).length > 0 && deed('market', 'market', 'Shop', () => s.show('market')), hasHomes(s) && deed('home', 'room', 'My room', () => MyRoom.open(s)), link.board && deed('board', 'board', 'Board', () => s.show('board'))]
    const late = (s.office.waits?.asked ?? []).filter(w => w.to?.some(t => folk.side(t) === folk.side(p.id)) && w.cost.late), can = !!link.me && (link.can('ask') || !!link.board)
    return [design('Change the look'), stalls(link.feed).includes('things') && mates(link).some(a => a.id === p.id) && deed('build', 'desk', 'Build its desk', () => s.show('market', { tab: 'desk', who: p.id })), deed('go', 'walk', 'Go there', () => { office.go({ person: p.id }); if (s.phone) s.shut() }, { class: 'go' }), hello && link.can('hello') && !folk.greeted(p) ? deed('hello', 'hello', 'Say hello', () => this.greet(), { class: this.saying ? 'on' : '' }) : office.wave && folk.sees(p) && deed('wave', 'hello', 'Wave', e => this.wave(p, e.currentTarget)), link.can('clap') && deed('clap', 'clap', 'Clap', e => this.clap(p, e.currentTarget)), hasHomes(s) && homeOf(s, p.id) && s.ui?.at !== p.id && deed('home', 'room', 'Visit the room', () => enter(s, p.id)), can && p.kind !== 'agent' && deed('ask', 'ask', 'Ask', () => s.show('ask', { to: [p.id] })),
      link.has('smack') && late.length ? deed('smack', 'smack', 'Smack', () => { s.sound('smack'); office.smack(p.id) }, { class: 'bad', title: 'You have waited long enough' }) : null]
  }
  wave(p, el) { const { s } = this; s.sound('tap'); s.settings.do('hello'); s.office.wave(p.id); this.fling('hello', el, 1); this.says('Hello!') }
  // their face answers, as soon as the hand is there
  says(word) { if (!banter(this.link.feed)) return; clearTimeout(this.quiet); this.quiet = setTimeout(() => { this.heard = word; this.soon(); this.quiet = setTimeout(() => { this.heard = null; this.soon() }, 2400) }, 620) }
  async clap(p, el) { const { s } = this; s.sound('clap'); const r = await s.ask_(`clap ${p.id}`, null, () => s.office.clap(p.id)); if (r.ok) { this.fling('clap', el, 5); if (this.folk.sees(p)) this.says('Thank you!') } }
  // a few small hands fly from the button to their face
  fling(sign, el, n) { const { s } = this, to = s.side?.querySelector('.bust'); if (to && el) for (let i = 0; i < n; i++) { const a = el.getBoundingClientRect(), b = to.getBoundingClientRect(), e = h('span.fly.hand', { style: { '--size': '30px' } }, icon(sign)); s.fx.append(e); const x = b.x + b.width * (0.2 + Math.random() * 0.6), y = b.y + b.height * (0.2 + Math.random() * 0.5); move(e, [{ transform: `translate(${a.x + a.width / 2}px, ${a.y + 20}px) scale(.4)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${x}px, ${y}px) scale(1.1) rotate(${(Math.random() - 0.5) * 60}deg)`, opacity: 1, offset: 0.75 }, { transform: `translate(${x}px, ${y - 40}px) scale(.8)`, opacity: 0 }], { ms: 900, wait: i * 70, ease: 'ease-out' }).then(() => e.remove()) } }
  // The first press opens the row with the gift. While it is open, the round button only points at it: whoever presses twice
  // must not lose what they chose
  greet() { const { s } = this, open = this.saying; this.saying = true; s.sound(open ? 'tick' : 'tap'); s.redraw(); const row = s.side?.querySelector('.gift'); if (!row) return; row.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); if (open) move(row, [{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: 0.4 }, { transform: 'none' }], { ms: 420 }) }
  hello(p) {
    const { s, link, folk } = this, most = Math.min(link.feed.office.rules?.gifts?.hello_max ?? 0, link.coins), all = [0, 5, 10, 25, 50, 100].filter(n => n <= most); this.gift = Math.min(this.gift, most)
    return [h('p', h('span', line`A gift for ${folk.name(p)} with your hello? They are new here.`), h('button.knob.shut', { 'aria-label': 'No hello now', onclick: () => { this.saying = false; s.sound('close'); this.soon() } }, icon('close'))), h('div.coins', { role: 'radiogroup', 'aria-label': 'How many coins' }, all.map(n => h('button', { key: n, role: 'radio', 'aria-checked': String(n === this.gift), class: n === this.gift ? 'on' : '', onclick: () => { this.gift = n; s.sound('tick'); this.soon() } }, n ? [coin(), num(n)] : 'No gift'))), h('button.btn.good.wide', { onclick: async e => { const n = this.gift; if (n) s.hud.from(s.side.querySelector('.bust')); const r = await s.ask_(`hello ${p.id}`, e.currentTarget, () => s.office.hello(p.id, n)); if (r.ok || r.error?.code === 'invalid') { folk.hi.add(p.id); this.saying = false } if (r.ok) { s.settings.do('hello'); s.sound('send'); s.toast({ icon: 'hello', tone: 'good', raw: true, text: n ? `You gave ${this.folk.name(p)} ${count(n, 'coin')} for a good start.` : `You said hello to ${this.folk.name(p)}.` }) } } }, icon('hello'), this.gift ? ['Say hello with ', num(this.gift)] : 'Say hello')]
  }
  // ---- what they did
  week(rows, zone) {
    if (!joined(this.link.feed)) return null /* a public source has only the last things: no sum of a week */; const { link } = this, l = daily(rows, link.now, zone), old = before(l, link.score(this.id)?.week), top = Math.max(8, ...l.map(d => d.xp), old ? old.xp / old.days : 0), sum = weekOf(link.score(this.id), l.reduce((a, d) => a + d.xp - d.lost, 0)), run = streak(rows, link.now, zone, link.feed.office.work_hours?.days), place = ranks(link.feed) && ranking(link.feed, link.now).find(r => r.id === this.id); if (l.every(d => !d.xp && !d.lost)) return null // seven empty days say nothing
    const bar = (kind, high, n, say, wide = 1) => h('span', { class: kind, style: wide > 1 ? { 'grid-column': `span ${wide}` } : null }, h('i', { style: { transform: `scaleY(${Math.max(0.035, high / top)})` } }), h('b', { style: { transform: `translateY(${Math.round((1 - high / top) * 72)}px)` } }, n ? num(n) : ''), h('small', say))
    const span = way => old.days > 1 ? `${weekday(l[0].day, way)}${way === 'long' ? ' to ' : ' – '}${weekday(l[old.days - 1].day, way)}` : weekday(l[0].day, way) // (the days that the receipt does not reach any more are one wide bar, as high as they were on average)
    return h('section.block', { key: 'week' }, h('h4', 'The last seven days', h('b.sum', signed(sum))), h('div.bars', { role: 'img', 'aria-label': [old && `${span('long')} together ${num(old.xp)}`, ...l.slice(old?.days ?? 0).map(d => `${weekday(d.day, 'long')} ${num(d.xp)}`)].filter(Boolean).join(', ') }, old && bar('old', old.xp / old.days, old.xp, span('narrow'), old.days), l.map((d, i) => i >= (old?.days ?? 0) && bar(i === 6 ? 'today' : '', d.xp, d.xp, weekday(d.day, 'narrow')))), h('p.small', run.days > 1 && h('span.chip.warn', icon('fire'), `${cap(few(run.days))} days in a row`), place?.xp > 0 && h('span.chip', icon('crown'), `Place ${num(place.place)} this week`)))
  }
  // a look from outside shows where it knows something from: one can read it there
  there(url, text) { return !joined(this.link.feed) && /^https:\/\//.test(url ?? '') ? outside('a.source', url, null, text) : text }
  // what it was, in words that people know: the event behind a line knows the title of its thread or its task
  line_(r, book, number) { const { text, title, url } = told(r, book); return h('li', { key: r.event ?? r.at }, h('span.what', { dir: 'auto' }, this.there(url, text)), h('small', title && [bdi(title), ' · '], ago(r.at, this.link.now)), number) }
  lately(rows) { const good = rows.filter(r => (r.xp ?? 0) !== 0).slice(0, 5), book = bookOf(this.link.feed); return h('section.block', { key: 'lately' }, h('h4', 'Lately'), good.length ? h('ul.lines', good.map(r => this.line_(r, book, h('b', { class: r.xp < 0 ? 'bad' : 'good' }, signed(r.xp))))) : h('p.faint', this.me ? 'Your first points come with the first thing you finish.' : joined(this.link.feed) ? 'No points yet. That can change today.' : 'Nothing finished lately.')) }
  // an agent earns nothing for itself: what it did stands in the events
  work(p) { const { feed } = this.link, l = feed.events.filter(e => e.actor === p.id).slice(-6).reverse(), book = bookOf(feed); if (!l.length && !joined(feed)) return null; return h('section.block', { key: 'work' }, h('h4', 'Lately'), l.length ? h('ul.lines', l.map(e => this.line_({ event: e.id, text: e.text, at: e.at }, book))) : h('p.faint', 'Nothing in the last seven days.')) }
  waiting(p) {
    const { s, folk } = this, w = s.office.waits ?? {}, all = [...(w.mine ?? []), ...(w.others ?? [])], here = folk.side(p.id), l = all.filter(w => w.from === p.id || w.to?.some(t => t === p.id || !this.me && folk.side(t) === here && t === p.id)).slice(0, 5); if (!l.length) return null
    return h('section.block', { key: 'waiting' }, h('h4', 'Who waits for whom'), h('ul.waits', l.map(w => { const t = toll(w.cost, this.link.feed.office.rules?.waits); return h('li', { key: w.id }, face(folk.of(w.from), { size: 's' }), hourglass(t), h('span.faces', (w.to ?? []).slice(0, 3).map(id => face(folk.of(id), { size: 's' }))), h('span.main', h('b', { dir: 'auto' }, this.there(w.url, w.title)), h('small', line`${folk.name(w.from, true)}, ${joined(this.link.feed) ? '' : 'opened '}${ago(w.since, this.link.now)}`))) })))
  }
  crew(p) { const l = this.folk.agents(p.id); return l.length ? h('section.block', { key: 'crew' }, h('h4', this.me ? (l.length > 1 ? 'My AI agents' : 'My AI agent') : l.length > 1 ? 'Their AI agents' : 'Their AI agent'), h('div.row-chips', l.map(a => h('button.who-chip', { key: a.id, onclick: () => this.s.show('person', { id: a.id }) }, face(a, { size: 's', state: joined(this.link.feed) ? this.folk.is(a.id).state : null }), bdi(a.name))))) : null }
  // ---- my things
  things() {
    const { s, link } = this, { goods } = s, inv = link.feed.shop?.inventory?.[link.me], l = (inv?.owned ?? []).map(id => goods.of(id)).filter(Boolean); return h('section.block', { key: 'things' }, h('h4', 'My things', h('b.sum', num(l.length))), l.length ? h('ul.things', l.map(i => { const st = goods.stand(i), can = wearable(i) || placed(i), v = verbs(i); return h('li', { key: i.id }, h('button.thing', { class: `${i.rarity ?? 'common'} ${st.on ? 'on' : ''}`, 'aria-pressed': can ? String(st.on) : null, 'aria-label': `${i.name}. ${can ? (st.on ? v.off : v.on) : ''}`, onclick: e => { if (can) goods.use(i, !st.on, e.currentTarget) } }, picture(i), h('span', bdi(i.name)), st.on && h('b.tick', icon('check')))) })) : h('p.faint', words().first))
  }
}

// ---- where one can go
export class Places extends Panel {
  title = 'Where to?'; sign = 'floors'; find = ''; get sub() { const n = inHouse() ? this.s.office.floors?.length : 0; return n ? `${kindOf(n)}, ${count(n, 'floor')}` : '' }
  draw() {
    const { s, link, folk } = this, plan = building(s), here = s.office.where ?? {}, on = new Map(), open = stalls(link.feed); for (const [id, seat] of plan.seats) { if (!on.has(seat.f)) on.set(seat.f, []); on.get(seat.f).push(id) } const go = to => { s.sound('tap'); s.office.go(to); s.shut() }, home = plan.seats.get(link.me)?.f
    const row = (key, sign, name, sub, to, more, now) => h('li', { key }, h('button.row.place', { class: now ? 'here' : '', onclick: () => go(to), 'aria-current': now ? 'location' : null }, h('span.dot', typeof sign === 'number' ? h('b', num(sign)) : icon(sign)), h('span.main', h('b', name), sub && h('small', sub)), more, now && h('span.chip.good', 'You')))
    if (inHouse()) return this.house({ plan, here, on, open, home, row, go })
    return [h('ul.rows', link.me && home !== undefined && row('desk', 'desk', 'My desk', line`Floor ${num(home + 1)}, ${plan.floors[home].name}`, 'desk'), row('roof', 'flight', 'Roof Garden', words().roof, 'roof', null, here.floor === plan.floors.length), s.canSeeAll && h('li', { key: 'all' }, h('button.row.place', { onclick: () => s.seeAll() }, h('span.dot', icon(words().icon)), h('span.main', h('b', words().all), h('small', words().from))))), h('h4.head', 'Floors'), h('ul.rows', plan.floors.map((f, i) => { const l = (on.get(i) ?? []).filter(id => folk.of(id)?.kind !== 'agent'), awake = l.filter(id => ORDER[folk.is(id).state] < 2); return row(`f${i}`, i + 1, f.name, f.kind === 'lobby' ? cap(list([link.board && 'the board', 'the podium', link.feed.flight && 'the patches'].filter(Boolean))) : f.kind === 'market' ? open.includes('things') ? 'Hats, wings, pets and more' : open.length ? cap(list(open.map(q => ({ cards: 'cards to collect', rooms: 'quiet rooms', upgrades: 'things for everybody' }[q])))) : 'The shops are closed in this office' : `${count(l.length, 'person', 'people')}${awake.length ? `, ${num(awake.length)} here now` : ''}`, f.kind === 'team' ? { floor: i } : f.kind, l.length ? h('span.faces', [...awake, ...l.filter(x => !awake.includes(x))].slice(0, 3).map(id => face(folk.of(id), { size: 's', state: null, badge: false }))) : null, here.floor === i) }).reverse())]
  }
  // the house, from its roof down. Where there are many floors one looks for a name: of a floor, or of somebody who works there
  house({ plan, here, on, open, home, row, go }) {
    const { s, link, folk } = this, known = joined(link.feed) /* who is here now */, { floors, seats } = plan, want = this.find.trim().toLowerCase(), has = t => !!t?.toLowerCase().includes(want), many = floors.length > 9, at = i => `Floor ${num(i + 1)}, ${floors[i].name}`
    // what one looks for: the number itself comes first, then the names from below ("Research", "Research 2" …). Without a word: from the roof down
    const is = i => want === String(i + 1) || want === `floor ${i + 1}`, found = floors.map((f, i) => ({ f, i })).filter(({ f, i }) => !want || has(f.name) || is(i)), nth = found.findIndex(q => is(q.i)), l = !want ? found.reverse() : nth > 0 ? [found[nth], ...found.filter((_, k) => k !== nth)] : found, who = want ? link.feed.people.filter(p => has(p.name) && seats.has(p.id)).slice(0, 12) : []
    // (what the office built has no desks: there stands who built it, and who is there just now)
    const hall = (f, i) => { const by = folk.of(link.feed.flight?.built?.find(b => b.n === f.n)?.by), there = s.office.there?.(i) ?? []; return row(`f${i}`, i + 1, f.name, h('span', by ? line`Built by ${folk.name(by)}` : 'Built together', known && there.length ? `. ${num(there.length)} there now` : ''), { floor: i }, there.length > 0 && l.length < 25 ? h('span.faces', there.slice(0, 3).map(p => face(folk.of(p.soul.id), { size: 's', state: null, badge: false }))) : null, here.floor === i) }
    const level = ({ f, i }) => { if (f.kind === 'hall') return hall(f, i); const ids = (on.get(i) ?? []).filter(id => folk.of(id)), staff = ids.filter(id => folk.of(id).kind !== 'agent'), all = staff.length ? staff : ids, awake = staff.filter(id => ORDER[folk.is(id).state] < 2), [n, are] = crowd(ids.map(id => folk.of(id))); return row(`f${i}`, i + 1, f.name, `${num(n)} ${are}${known && awake.length ? `, ${num(awake.length)} here now` : ''}`, { floor: i }, all.length && l.length < 25 ? h('span.faces', [...awake, ...all.filter(x => !awake.includes(x))].slice(0, 3).map(id => face(folk.of(id), { size: 's', state: null, badge: false }))) : null, here.floor === i) }
    const those = who.length > 0 && h('ul.rows', { key: 'who' }, who.map(p => h('li', { key: p.id }, h('button.row.place', { onclick: () => go({ person: p.id }) }, face(p, { state: known ? folk.is(p.id).state : null }), h('span.main', h('b', bdi(p.name)), h('small', at(seats.get(p.id).f)))))))
    return [many && h('label.search', { key: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'Find a floor or somebody', 'aria-label': 'Find a floor or somebody', value: this.find, autocomplete: 'off', enterkeyhint: 'go', oninput: e => { this.find = e.target.value; this.soon() }, onkeydown: e => { if (e.key !== 'Enter' || !this.find.trim()) return; s.redraw(); s.body?.querySelector('.rows button')?.click() } })), // (Enter: the first one)
      !want && h('ul.rows', { key: 'go' }, link.me && home !== undefined && row('desk', 'desk', 'My desk', at(home), 'desk'), s.canSeeAll && h('li', { key: 'all' }, h('button.row.place', { onclick: () => s.seeAll() }, h('span.dot', icon(words().icon)), h('span.main', h('b', words().all), h('small', words().from)))), row('roof', 'tree', 'Roof Garden', words().roof, 'roof', null, here.floor === floors.length), open.includes('things') && row('shop', 'mirror', 'Dress up', 'The mirror, and the shop beside it', 'market')),
      nth < 0 && those,
      !want && h('h4.head', { key: 'head' }, 'Floors', many && h('b.sum', num(floors.length))), l.length > 0 && h('ul.rows', { key: 'floors' }, l.map(level)), nth >= 0 && those, want && !l.length && !who.length && h('p.empty', { key: 'none' }, line`Nothing here is called “${this.find.trim()}”.`)]
  }
}
