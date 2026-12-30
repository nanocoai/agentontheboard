// SPDX-License-Identifier: Apache-2.0
// What work was worth: the receipt (what paid, what did not, and why), the week and who leads it, what pays how much, the levels;
// and "Ask why", a question to the office about one's own score. The receipt of somebody else opens from their card.
import { joined } from '../link/who.js'
import { bdi, h, icon, line, move } from './dom.js'
import { bust, face, hueOf } from './face.js'
import { coin, ring } from './money.js'
import { Panel } from './panel.js'
import { bookOf, daily, ranking, ranks, rowsOf, stalls, streak, told, weekOf, worth } from './sums.js'
import { inHouse, words } from './looks.js'
import { DID, cap, clock, count, day, dayOf, did, few, list, num, signed, when } from './words.js'
const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
export class Score extends Panel {
  sign = 'score'; tab = this.data?.tab ?? 'paid'; most = 30
  get who() { return this.id ?? this.link.me } get me() { return !!this.who && this.who === this.link.me } get key() { return `score ${this.id ?? ''}` }
  get title() { return !this.link.me && !this.data?.id ? 'Scores' : this.me || !this.who ? 'My score' : `${this.folk.name(this.who, true)}` } get sub() { return this.me || !this.who ? null : 'What their work was worth' }
  again(data) { this.tab = data.tab ?? this.tab } turned() { this.most = 30 }
  tabs() { return this.link.score(this.who) ? [{ id: 'paid', name: 'Receipt' }, { id: 'week', name: 'The week' }, { id: 'how', name: 'What pays' }] : [{ id: 'week', name: 'The week' }, { id: 'how', name: 'What pays' }] }
  draw() { if (this.tab === 'paid' && !this.link.score(this.who)) this.tab = 'week'; return this[{ paid: 'receipt', week: 'week', how: 'pays' }[this.tab] ?? 'receipt']() }
  focus() { return null }
  // ---- the receipt
  receipt() {
    const { s, link, folk, who, me } = this, { feed } = link, sc = link.score(who), zone = feed.office, rows = rowsOf(feed, who), week = daily(rows, link.now, zone), sum = d => d.xp - d.lost, run = streak(rows, link.now, zone, zone.work_hours?.days), lv = sc.level ?? { n: 1, name: '', progress: 0 }, next = zone.levels?.[lv.n], groups = [], book = bookOf(feed)
    const whole = new Map(); for (const r of rows) { const d = dayOf(r.at, zone); whole.set(d, (whole.get(d) ?? 0) + worth(r)) } // (a day's sum counts the lines that are not drawn yet, too)
    for (const r of rows.slice(0, this.most)) { const d = dayOf(r.at, zone); if (groups.at(-1)?.d !== d) groups.push({ d, at: r.at, rows: [] }); groups.at(-1).rows.push(r) }
    return [h('div.standing', { key: 'standing' }, ring(lv.progress ?? 1, h('b', h('span.vh', 'Level '), num(lv.n))), h('div', h('h3', lv.name), h('p', next && lv.next_xp ? line`${count(lv.next_xp - sc.xp, 'point')} to ${next.name}` : 'There is no higher level.')), h('button.text-btn', { onclick: () => { this.tab = 'how'; this.soon() } }, 'All levels')),
      h('ul.stats', { key: 'stats' }, [[signed(sum(week.at(-1))), 'today'], [signed(weekOf(sc, week.reduce((a, d) => a + sum(d), 0))), 'in seven days'], [num(run.days), run.days === 1 ? 'day with points' : 'days in a row']].map(([n, t], i) => h('li', { key: String(i), class: i === 2 && run.days > 1 ? 'hot' : '' }, h('b', i === 2 && run.days > 1 && icon('fire'), n), h('small', t)))),
      h('div.paper', { key: 'paper' },
        h('header', h('b', bdi(zone.name)), h('p', 'Receipt for ', bdi(folk.name(who, true))), h('small', when(link.now, zone, link.now))),
        groups.length ? groups.map(g => h('section', { key: String(g.d) }, h('h5', h('span', day(g.at, zone, link.now)), h('span', signed(whole.get(g.d)))), h('ul', g.rows.map((r, i) => this.row(r, i, zone, book))))) : h('p.none', me ? 'Nothing here yet. Your first line comes with the first thing you finish.' : 'Nothing here yet.'),
        rows.length > this.most && h('button.text-btn', { key: 'more', onclick: () => { this.most += 60; this.soon() } }, 'Show earlier lines'),
        h('dl.totals', { key: 'totals' }, this.total('Points from work', sc.earned ?? sc.xp), sc.penalties > 0 && this.total('Others waited too long', -sc.penalties), sc.gifts > 0 && this.total('Gifts', sc.gifts, true), sc.spent > 0 && this.total('Spent', -sc.spent, true), h('div.due', h('dt', 'Coins now'), h('dd', coin(), num(sc.coins)))),
        sc.not_paid?.length ? h('section.unpaid', { key: 'unpaid' }, h('h5', h('span', 'Did not pay this week')), h('ul', sc.not_paid.map((r, i) => h('li', { key: r.event ?? `n${i}` }, h('span.what', { dir: 'auto' }, r.redacted ? 'Something you may not read' : r.text ? r.text : r.count ? `${num(r.count)} posts and replies` : did(r.rule)), h('small', { dir: 'auto' }, cap(r.why)))))) : null,
        h('i.bars-code', { 'aria-hidden': 'true' }), h('p.thanks', me ? 'Thank you for your work.' : 'Thank you.'))]
  }
  row(r, i, zone, book) {
    const w = worth(r), points = (r.xp ?? 0) !== 0, { text, title, thread } = told(r, book), what = r.redacted ? 'Something you may not read' : text || cap(did(r.rule)), sub = r.open ? 'It grows until you answer' : title
    return h('li', { key: `${r.event ?? r.at} ${r.rule} ${i}`, class: r.open ? 'open' : '' }, h('small', clock(r.at, zone)), h('span.what', { dir: 'auto' }, thread && this.link.board ? h('button', { onclick: () => this.s.show('thread', { id: thread }) }, what) : what, sub && h('em', { dir: 'auto' }, sub)), h('b', { class: w < 0 ? (points ? 'lost' : 'gone') : points ? 'won' : 'got' }, signed(w), points ? null : coin()))
  }
  total(name, n, coins) { return h('div', { key: name }, h('dt', name), h('dd', signed(n), coins && coin())) }
  // ---- the week: who did most
  week() {
    const { s, link, folk } = this, { feed } = link, order = ranks(feed), all = ranking(feed, link.now), l = all.filter(r => r.xp > 0), top = l.slice(0, 3), rest = l.slice(3), mine = all.find(r => r.id === link.me), best = l[0]?.xp || 1, why = r => { const k = [...r.kinds].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([rule, n]) => { const e = feed.office.rules?.earn?.find(q => q.id === rule); return `${num(n)} ${did(e?.on ?? rule, n)}` }); return k.length ? list(k) : '' }
    if (!l.length) return [h('div.empty', { key: 'none' }, icon('crown'), h('b', order ? 'Nobody has points this week yet' : 'A quiet week'), h('span', order ? 'The first one who finishes something stands on top.' : 'Nothing was finished in the last seven days.'), h('button.btn.dark', { onclick: () => { this.tab = 'how'; this.soon() } }, 'See what pays'))]
    if (!order) return [h('p.faint.small', { key: 'span' }, `${joined(feed) ? 'What people did in' : 'What is public of'} the last seven days, the newest first. Nobody has a place here.`), h('ul.fillers', { key: 'did' }, l.map(r => ({ r, t: Math.max(...rowsOf(feed, r.id).map(q => Date.parse(q.at) || 0)) })).sort((a, b) => b.t - a.t).map(({ r }) => { const p = folk.of(r.id); return h('li', { key: r.id }, h('button.filler', { class: r.id === link.me ? 'me' : '', onclick: () => s.show('person', { id: r.id }) }, face(p, { size: 's' }), h('span.main', h('b', folk.say(p, true)), h('small', why(r))), h('b.num', signed(r.xp)))) }))]
    return [h('ol.podium', { key: 'podium', class: `of-${top.length}` }, top.map((r, i) => { const p = folk.of(r.id); return h('li', { key: r.id, class: `p${i + 1}`, style: { '--hue': hueOf(p) } }, h('button', { 'aria-label': `Place ${r.place}: ${folk.name(p, true)}, ${count(r.xp, 'point')}`, onclick: () => s.show('person', { id: r.id }) }, i === 0 && h('span.crown', icon('crown')), bust(p, { mood: i ? 'happy' : 'joy' }), h('span.stair', h('b', num(r.place)), h('bdi', folk.name(p, r.id === link.me)), h('small', num(r.xp))))) })),
      h('p.faint.small', { key: 'span' }, 'Points of the last seven days. It never starts at zero on a Monday.'),
      rest.length > 0 && h('ul.fillers.board', { key: 'rest' }, rest.map(r => { const p = folk.of(r.id); return h('li', { key: r.id }, h('button.filler', { class: r.id === link.me ? 'me' : '', onclick: () => s.show('person', { id: r.id }) }, h('b.place', num(r.place)), face(p, { size: 's' }), h('span.main', h('b', folk.say(p, true)), h('span.bar', h('i', { style: { transform: `scaleX(${Math.max(0.02, r.xp / best)})`, background: hueOf(p) } })), h('small', why(r))), h('b.num', num(r.xp)))) })),
      mine && mine.xp <= 0 && h('p.hint', { key: 'mine' }, icon('score'), h('span', h('b', 'You are not on it yet.'), ' One finished thing is enough.'))]
  }
  // ---- what pays how much
  pays() {
    const { link } = this, { feed } = link, o = feed.office, r = o.rules ?? {}, w = r.waits ?? {}, g = r.gifts ?? {}, xp = link.score()?.xp ?? 0, earn = (r.earn ?? []).filter((e, i, l) => l.findIndex(q => q.on === e.on && !!q.variable === !!e.variable) === i), my = link.score()?.level?.n ?? 0
    return [earn.length ? h('ul.pays', { key: 'earn' }, earn.sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0)).map(e => h('li', { key: e.id }, h('b', e.variable ? '+?' : signed((e.xp ?? 0) + (e.coins ?? 0))), h('span', DID[e.on]?.[2] ?? cap(did(e.on)), h('small', [e.variable ? 'As much as it is worth' : '', e.max_per_day ? `At most ${few(e.max_per_day)} a day` : ''].filter(Boolean).join('. ')))))) : h('p.faint', 'This office has not said yet what pays.'),
      h('ul.facts-list', { key: 'facts' }, h('li', coin(), h('span', 'Every point is also a coin. ', h('b', 'Spending never costs you points'), ' or your level.')), feed.flight ? h('li', inHouse() ? icon('build') : h('i.drop'), words().points) : null,
        w.cap ? h('li', icon('wait'), h('span', `When somebody waits for you, the first ${few(w.grace_hours ?? 0)} ${w.clock === 'work_hours' ? 'work hours' : 'hours'} are free. Then each hour costs ${count(w.per_hour ?? 1, 'point')}, at most ${num(w.cap)}${w.cap_shared && w.cap_shared !== w.cap ? ` (${num(w.cap_shared)} when they asked more than one)` : ''}. Your answer stops it.`)) : null,
        g.welcome ? h('li', icon('gift'), `${count(g.welcome, 'coin')} for everybody who is new${g.weekly ? `, and ${num(g.weekly)} for everybody every ${DAYS[g.weekly_day] ?? 'week'}` : ''}.`) : null, g.hello_max && link.has('hello') ? h('li', icon('hello'), `Say hello to somebody new and give them up to ${count(g.hello_max, 'coin')} of yours.`) : null),
      o.levels?.length ? h('section.block', { key: 'levels' }, h('h4', 'Levels'), h('ol.ladder', o.levels.map((l, i) => { const n = i + 1, opens = this.opens(n); return h('li', { key: String(n), class: n === my ? 'now' : n < my ? 'done' : '', 'aria-current': n === my ? 'step' : null }, h('b', n < my ? icon('check') : num(n)), h('span.main', h('strong', bdi(l.name)), h('small', [opens.things ? `opens ${count(opens.things, 'thing')} in the shops` : '', opens.rooms ? `${opens.things ? '' : 'opens '}the quiet rooms` : ''].filter(Boolean).join(' and ') || (n === 1 ? 'Where everybody starts' : 'To be proud of'))), h('span.num', n === my + 1 ? `${num(l.xp - xp)} to go` : num(l.xp))) }))) : null]
  }
  opens(n) { const { feed } = this.link, l = n > 1 ? stalls(feed) : []; return { things: l.includes('things') ? feed.shop.catalog.filter(i => (i.level_min ?? 1) === n).length : 0, rooms: l.includes('rooms') && feed.rooms.some(r => r.level_min === n) } }
  // a question about one's own score
  foot() { const { link, me } = this, sc = link.score(); if (!me || this.tab !== 'paid' || !link.has('ask_why') || !link.can('ask_why')) return null; const open = sc?.asks?.some(a => a.state === 'waiting'); return [h('button.btn.dark.wide', { onclick: () => this.s.show('why') }, icon('ask'), sc?.asks?.length ? (open ? 'The office looks at your question' : 'Your questions about this') : 'Does something look wrong? Ask why')] }
}
// ---- Ask why: a talk with the office about one's own score
export class Why extends Panel {
  title = 'Ask why'; sign = 'ask'; text = this.s.drafts.why ?? ''; error = ''
  get sub() { const n = this.link.score()?.asks_left; return n === undefined ? null : n ? `${cap(few(n))} more ${n === 1 ? 'question' : 'questions'} today` : 'No more questions today' }
  focus(el) { return el.querySelector('textarea') }
  draw() {
    const { link } = this, l = link.score()?.asks ?? [], me = link.person(link.me); return [h('p.faint', { key: 'say' }, 'Ask in your own words why something paid, or why it did not. The office looks it up in its own books.'),
      h('ul.talk', { key: 'talk' }, l.flatMap(a => [h('li.mine', { key: a.id }, h('p', { dir: 'auto' }, a.question), face(me, { size: 's' })), a.state === 'answered' ? h('li', { key: `${a.id} a` }, h('span.dot', icon('score')), h('p', { dir: 'auto' }, a.answer)) : h('li.busy', { key: `${a.id} w` }, h('span.dot', icon('score')), h('p', h('span.vh', 'The office is looking it up'), h('i'), h('i'), h('i')))])),
      !l.length && h('div.row-chips', { key: 'ideas' }, ['Why did my last merge not pay?', 'Where did my points go this week?', 'What would pay most today?'].map(t => h('button.who-chip', { key: t, onclick: () => { this.text = t; this.soon(); this.s.side.querySelector('textarea').focus() } }, t)))]
  }
  foot() { const left = this.link.score()?.asks_left ?? 1; return [this.error && h('p.error', { role: 'alert', key: 'error' }, this.error), h('div.write', { key: 'write' }, h('textarea', { rows: '2', maxlength: '300', placeholder: left ? 'Your question' : 'Tomorrow you can ask again', 'aria-label': 'Your question', disabled: !left, value: this.text, oninput: e => { this.text = this.s.drafts.why = e.target.value; this.soon() }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(this.s.side.querySelector('.write .btn')) } } }), h('button.btn', { 'aria-label': 'Send', 'aria-disabled': this.text.trim() && left ? null : 'true', onclick: e => this.send(e.currentTarget) }, icon('send')))] }
  async send(b) { const { s } = this, text = this.text.trim(); if (!text) return; this.error = ''; const r = await s.ask_('why', b, () => this.link.act('ask_why', { text }), { no: e => { this.error = e.message } }); if (r.ok) { this.text = s.drafts.why = ''; s.sound('send'); s.say('Sent. The answer shows here in a minute or two.') } this.soon() }
  drawn(el) { const n = this.link.score()?.asks?.length ?? 0; if (n !== this.many) { this.many = n; const b = el.querySelector('.body'), last = b.querySelector('.talk')?.lastElementChild; if (last && n) { b.scrollTop = b.scrollHeight; move(last, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { ms: 420 }) } } }
}
