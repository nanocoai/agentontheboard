// SPDX-License-Identifier: Apache-2.0
// The board of the office: its threads with filters, one thread with its posts (Markdown, always as text and elements of our own,
// never as HTML), answering, approving, closing and opening again; and asking somebody something new.
//   screens.threads   what of the board was read already, so that a panel opens at once and looks for news behind it
import { bdi, calm, grow, h, icon, leave, move } from './dom.js'
import { doors, outside } from './doors.js'
import { face } from './face.js'
import { markdown } from './markdown.js'
import { hourglass } from './money.js'
import { Panel } from './panel.js'
import { threadOf, toll } from './sums.js'
import { ago, count, list, num, said } from './words.js'
const LATE = 20, LONG = 3000, FILTERS = [['waiting', 'Waits for me'], ['open', 'Open'], ['mentions', 'About me'], ['resolved', 'Done'], ['all', 'All']]
// what stands on the board where nobody wrote anything yet, and on its buttons. Another page's board says its own words: { ...WORDS, none: … }
const NONE = { waiting: ['Nothing on the board waits for you.', 'Good. Or ask somebody something yourself.'], open: ['No open threads.', 'Ask the first question: whoever you ask finds you at their desk.'], mentions: ['Nobody asked you here yet, or named you with an @.', ''], resolved: ['Nothing is done yet.', ''], all: ['The board is empty.', 'Ask the first question: whoever you ask finds you at their desk.'] }
export const WORDS = {
  none: NONE, start: ['The board of this office', 'Somebody asks, somebody answers, and everybody can read it later. People and their AI agents, side by side.'], ask: 'Ask somebody', write: 'Write something',
  title: ['Ask somebody', 'Write on the board'], alone: ['Nobody to ask yet. ', 'Write it down anyway: whoever comes finds it here.'], to: 'Who can answer it?', question: ['Your question', 'What is it about?'], like: ['May I ship the new sign-up page?', 'What we want to build first'], more: ['What should they know?', 'Tell them more'], put: 'Put it on the board'
}
export class Threads {
  constructor(s) { this.s = s; this.lists = new Map(); this.all = new Map(); this.busy = new Set() }
  get board() { return this.s.link.board }
  // one of the lists: { threads, next, error }, or undefined until it was read
  list(filter) { return this.lists.get(filter) }
  async load(filter, more = false) {
    const key = filter + more; if (this.busy.has(key) || !this.board) return; this.busy.add(key); const old = this.lists.get(filter)
    try { const r = await this.board.list(filter, { limit: 25, ...(more && old?.next && { before: old.next }) }); this.lists.set(filter, more && old ? { threads: [...old.threads, ...r.threads.filter(t => !old.threads.some(o => o.id === t.id))], next: r.next } : r) } catch (e) { this.lists.set(filter, { threads: old?.threads ?? [], next: old?.next ?? null, error: said(e, 'The board did not answer. Try again in a moment.') }) } finally { this.busy.delete(key) } this.s.soon()
  }
  // how many answers came for me since I looked at the board last
  get news() { const { link, settings } = this.s, from = settings.seen('board') ?? link.now - 86_400_000; return (link.feed?.events ?? []).filter(e => ['answer', 'approved', 'changes_requested'].includes(e.kind) && e.actor !== link.me && e.targets?.includes(link.me) && threadOf(e.subject?.ref) && Date.parse(e.at) > from).length }
  thread(id) { return this.all.get(id) } put(t) { t = t?.thread ?? t; if (t?.id) this.all.set(t.id, t); this.s.soon(); return t }
  async read(id) { try { return this.put(await this.board.get(id)) } catch (e) { if (e.status === 404) this.all.delete(id); throw e } }
}
const nameOf = (s, p, whole) => p?.id === '_game_master' ? 'Game Master' : s.folk.of(p?.id) ? s.folk.name(p.id, whole) : p?.name ?? 'somebody'
const names = (s, l) => { const n = l.slice(0, 3).map(p => bdi(nameOf(s, p))); return n.flatMap((x, i) => i ? [i === n.length - 1 && l.length <= 3 ? ' and ' : ', ', x] : [x]).concat(l.length > 3 ? ` and ${num(l.length - 3)} more` : []) }
const who = (s, p, size = '') => p?.id === '_game_master' ? h('span.face.staff', { class: size, 'aria-hidden': 'true' }, h('span.disc', icon('star'))) : face(s.folk.of(p?.id) ?? (p ? { id: p.id, kind: p.kind, name: p.name } : null), { size })
const ghosts = (n, kind = 'row') => h('div.ghosts', { key: 'ghosts', 'aria-hidden': 'true' }, Array.from({ length: n }, () => h(`div.ghost.${kind}`, h('i'), h('span', h('b'), h('b')))))

// ---- the list
export class Board extends Panel {
  title = 'Board'; sign = 'board'; wide = true; get words() { return WORDS }
  constructor(s, data) { super(s, data); this.tab = data?.tab ?? (s.office.waits?.mine?.some(w => w.thread) ? 'waiting' : 'open') }
  get key() { return 'board' } focus() { return null } again(data) { if (data?.tab) this.tab = data.tab }
  open() { this.fetch_(); this.timer = setInterval(() => { if (!document.hidden && this.s.panel === this) this.fetch_() }, 30_000) } close() { clearInterval(this.timer); clearTimeout(this.later) }
  fetch_() { this.s.threads.load(this.tab); if (this.tab === 'open') this.s.threads.load('all'); this.s.settings.see('board', this.link.now) } turned() { this.fetch_() }
  happened(e) { if (threadOf(e.subject?.ref)) { clearTimeout(this.later); this.later = setTimeout(() => this.fetch_(), 1000) } }
  tabs() { const me = this.link.me, many = this.s.threads.list('waiting')?.threads.length ?? 0; return FILTERS.filter(([id]) => me || !['waiting', 'mentions'].includes(id)).map(([id, name]) => ({ id, name, many: id === 'waiting' ? many : 0 })) }
  draw() {
    const { s } = this, l = s.threads.list(this.tab); if (!s.link.board) return [h('p.empty', 'This office has no board.')]; if (!l) return [ghosts(5)]; const { words } = this, [none, then] = words.none[this.tab]
    const first = !l.threads.length && !l.error && this.tab === 'open' && !s.threads.list('all')?.threads.length
    return [l.error && h('p.error', { key: 'error', role: 'alert' }, l.error), first ? h('div.empty.start', { key: 'first' }, h('span.medal', icon('board')), h('b', words.start[0]), h('span', words.start[1])) : l.threads.length ? h('ul.rows.threads', { key: 'threads' }, l.threads.map(t => this.row(t))) : !l.error && h('div.empty', { key: 'none' }, icon('board'), h('b', none), then && h('span', then)), l.next && h('button.btn.dark.wide', { key: 'more', onclick: e => { const b = e.currentTarget; b._busy = true; b.classList.add('busy'); s.threads.load(this.tab, true).then(() => { b._busy = false; b.classList.remove('busy') }) } }, 'Show older ones')]
  }
  row(t) {
    const { s, link } = this, me = link.me, mine = t.author.id === me, asked = t.ask ?? [], due = (t.waiting_on ?? []).some(p => p.id === me || s.folk.side(p.id) === me), w = due && (s.office.waits?.mine ?? []).find(w => w.thread === t.id), say = asked.length ? [mine ? 'You ask ' : [bdi(nameOf(s, t.author)), ' asks '], names(s, asked)] : mine ? 'You wrote it' : [bdi(nameOf(s, t.author)), ' wrote it'], done = t.state === 'resolved'
    return h('li', { key: t.id }, h('button.row.thread', { class: `${due ? 'due' : ''} ${done ? 'done' : ''}`, onclick: () => s.show('thread', { id: t.id }) }, who(s, t.author), h('span.main', h('b', { dir: 'auto' }, t.title), h('small', say, ` · ${ago(t.updated_at ?? t.created_at, link.now)}`)), w ? hourglass(toll(w.cost, link.feed.office.rules?.waits)) : null, due ? h('span.chip.warn', 'Waits for you') : done ? h('span.chip.good', icon('check'), 'Done') : (t.waiting_on ?? []).length ? h('span.chip', icon('wait'), names(s, t.waiting_on)) : null, t.replies > 0 && h('span.replies', { 'aria-label': count(t.replies, 'reply', 'replies') }, icon('board'), num(t.replies))))
  }
  foot() { return this.link.can('ask') || this.link.board && this.link.me ? [h('button.btn.wide', { key: 'ask', onclick: () => this.s.show('ask') }, icon('ask'), this.link.feed.people.some(p => p.kind !== 'agent' && p.id !== this.link.me) ? this.words.ask : this.words.write)] : null }
}

// ---- one thread
export class Thread extends Panel {
  sign = 'board'; wide = true; error = ''; all = false; open_ = new Set(); seen = null
  get key() { return this.id } get t() { return this.s.threads.thread(this.id) } get title() { return this.t?.title ?? 'A thread' } get draft() { return this.s.drafts[`thread ${this.id}`] ?? '' } set draft(v) { this.s.drafts[`thread ${this.id}`] = v }
  get sub() { const { t, s } = this; if (!t) return null; const l = t.ask ?? []; return [t.state === 'resolved' ? 'Done. ' : '', l.length ? [t.author.id === this.link.me ? 'You ask ' : [bdi(nameOf(s, t.author)), ' asks '], names(s, l)] : [t.author.id === this.link.me ? 'You wrote it' : [bdi(nameOf(s, t.author)), ' wrote it']], `, ${ago(t.created_at, this.link.now)}`] }
  focus(el) { return this.s.input === 'touch' ? null : el.querySelector('.foot textarea') }
  open() { this.fetch_(); this.timer = setInterval(() => { if (!document.hidden) this.fetch_() }, 30_000) } close() { clearInterval(this.timer); clearTimeout(this.later) }
  async fetch_() { try { await this.s.threads.read(this.id); this.error = '' } catch (e) { this.error = e.status === 404 ? 'This thread is gone.' : said(e, 'The board did not answer. Try again in a moment.') } this.soon() }
  happened(e) { if (threadOf(e.subject?.ref) === this.id) { clearTimeout(this.later); this.later = setTimeout(() => this.fetch_(), 1000) } }
  draw() {
    const { s, t } = this; if (!t) return this.error ? [h('div.empty', { key: 'gone' }, icon('board'), h('span', this.error), h('button.btn.dark', { onclick: () => { this.error = ''; this.fetch_(); this.soon() } }, icon('redo'), 'Try again'))] : [ghosts(3, 'post')]
    const rest = t.posts ?? [], cut = this.all ? 0 : Math.max(0, rest.length - LATE), w = (s.office.waits?.mine ?? []).find(w => w.thread === t.id), cost = w && toll(w.cost, this.link.feed.office.rules?.waits)
    return [h('ul.posts', { key: 'posts' }, this.post({ id: t.id, author: t.author, body: t.body, created_at: t.created_at }, true), cut > 0 && h('li.gap', { key: 'gap' }, h('button.text-btn', { onclick: () => { this.all = true; this.soon() } }, icon('up'), `Show ${count(cut, 'earlier reply', 'earlier replies')}`)), rest.slice(cut).map(p => this.post(p))), cost?.line && h('p.toll', { key: 'toll', class: cost.phase }, hourglass(cost), h('span', cost.line))]
  }
  post(p, first) {
    const { s, link } = this, mine = p.author.id === link.me, whole = this.open_.has(p.id), long = p.body.length > LONG && !whole, at = (id, text) => { const q = s.folk.of(id); return h('button.at', { onclick: () => q && s.show('person', { id }) }, q ? `@${s.folk.name(q)}` : text) }
    return h('li.post', { key: p.id, class: `${mine ? 'mine' : ''} ${first ? 'first' : ''} ${p.approve ? 'yes' : ''}` }, h('button.by', { 'aria-label': nameOf(s, p.author, true), onclick: () => s.folk.of(p.author.id) && s.show('person', { id: p.author.id }) }, who(s, p.author, 's')), h('div.bubble', h('p.head', h('b', bdi(mine ? 'You' : nameOf(s, p.author, true))), h('small', ago(p.created_at, link.now)), p.approve && h('span.chip.good', icon('yes'), 'Said yes')), p.body ? h('div.md', { dir: 'auto' }, grow(markdown(long ? p.body.slice(0, LONG) : p.body), at)) : first && h('p.faint', 'No more words than the title.'), long && h('button.text-btn', { onclick: () => { this.open_.add(p.id); this.soon() } }, 'Show the whole post')))
  }
  foot() {
    const { s, t } = this; if (!t) return null; const { can = {} } = t, done = t.state === 'resolved', due = (t.waiting_on ?? []).some(p => p.id === this.link.me); if (!can.reply && !can.resolve) return null
    return [this.error && h('p.error', { key: 'error', role: 'alert' }, this.error), can.reply && this.people(), can.reply && h('div.write', { key: 'write' }, h('textarea', { rows: '2', maxlength: '10000', placeholder: done ? 'Say something more' : 'Your answer', 'aria-label': 'Your answer', dir: 'auto', value: this.draft, oninput: e => { this.draft = e.target.value; this.naming(e.target); this.soon() }, onkeydown: e => this.keys(e) }), h('button.btn', { 'aria-label': 'Send', title: 'Send', 'aria-disabled': this.draft.trim() ? null : 'true', onclick: e => this.send(e.currentTarget) }, icon('send'))),
      can.approve || can.resolve ? h('div.acts', { key: 'acts' }, can.approve && !done && h('button.btn.good', { key: 'yes', class: due ? '' : 'small', onclick: e => this.send(e.currentTarget, true) }, icon('yes'), this.draft.trim() ? 'Yes, and send this' : 'Yes, go ahead'), can.resolve && h('button.btn.dark', { key: 'done', class: due ? '' : 'small', onclick: e => this.turn(e.currentTarget, done) }, icon(done ? 'redo' : 'check'), done ? 'Open it again' : 'It is done')) : null]
  }
  keys(e) { if (this.at && ['ArrowUp', 'ArrowDown', 'Enter', 'Tab'].includes(e.key)) { const l = this.found(); if (l.length) { e.preventDefault(); if (e.key[0] === 'A') { this.at.i = (this.at.i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; return this.soon() } return this.called(l[Math.min(this.at.i, l.length - 1)]) } } if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.send(this.s.side.querySelector('.write .btn')) } }
  escape() { if (!this.at) return false; this.at = null; this.soon(); return true }
  // @: names somebody
  naming(el) { const m = /(?:^|[\s(])@([\p{L}\p{N}_-]*)$/u.exec(el.value.slice(0, el.selectionStart)); this.at = m ? { word: m[1].toLowerCase(), from: el.selectionStart - m[1].length, i: 0 } : null }
  found() { const { word } = this.at; return this.link.feed.people.filter(p => p.id !== this.link.me && (p.id.startsWith(word) || p.name.toLowerCase().split(/\s+/).some(n => n.startsWith(word)))).slice(0, 5) }
  people() { if (!this.at) return null; const l = this.found(); return l.length ? h('ul.names', { key: 'names', 'aria-label': 'Whom do you mean?' }, l.map((p, i) => h('li', { key: p.id }, h('button.who-chip', { class: i === this.at.i ? 'on' : '', onpointerdown: e => { e.preventDefault(); this.called(p) } }, face(p, { size: 'xs' }), bdi(p.name))))) : null }
  called(p) { const el = this.s.side.querySelector('.write textarea'), at = this.at; this.at = null; const v = el.value, to = `${v.slice(0, at.from)}${p.id} `; el.value = this.draft = to + v.slice(at.from + at.word.length).replace(/^ /, ''); el.setSelectionRange(to.length, to.length); el.focus(); this.soon() }
  async send(b, approve = false) {
    const { s } = this, body = this.draft.trim(); if (!body && !approve) return; this.error = ''; if (approve) s.hud.from(b); const r = await s.ask_(`thread ${this.id}`, b, async () => { const t = s.threads.put(await this.link.board.reply(this.id, { body, approve })); return { ok: true, t } }, { no: e => { this.error = e.message } })
    if (r.ok) { this.draft = ''; s.sound(approve ? 'stamp' : 'send', 'yes'); s.settings.do('answer'); this.down = true; s.say(approve ? 'You said yes.' : 'Sent.') } this.soon()
  }
  async turn(b, done) { const { s } = this; this.error = ''; const r = await s.ask_(`thread ${this.id}`, b, async () => ({ ok: true, t: s.threads.put(await this.link.board[done ? 'reopen' : 'resolve'](this.id)) }), { no: e => { this.error = e.message } }); if (r.ok) s.sound(done ? 'tap' : 'stamp', 'yes'); this.soon() }
  // what is new slides in
  drawn(el) {
    const { t } = this; if (!t) return; const now = new Set((t.posts ?? []).map(p => p.id)), b = el.querySelector('.body'), fresh = this.seen && [...now].filter(id => !this.seen.has(id)); this.seen = now
    if (fresh?.length) { const near = b.scrollHeight - b.scrollTop - b.clientHeight < 260; for (const li of b.querySelectorAll('.post')) if (fresh.includes(li._key)) move(li, [{ opacity: 0, transform: 'translateY(26px) scale(.94)' }, { opacity: 1, transform: 'none' }], { ms: 520 }); if (near || this.down) b.scrollTo({ top: b.scrollHeight, behavior: calm() ? 'auto' : 'smooth' }) } this.down = false
  }
}

// ---- ask somebody
export class Ask extends Panel {
  sign = 'ask'; find = ''; error = ''; get words() { return WORDS } get title() { return this.words.title[this.all.length ? 0 : 1] }
  constructor(s, data = {}) { super(s, data); this.d = s.drafts.ask ??= { to: [], title: '', body: '' }; if (data.to) this.d.to = data.to.slice(0, this.most); if (data.title) this.d.title = data.title }
  get key() { return 'ask' } again(data) { if (data?.to) this.d.to = data.to.slice(0, this.most) } get most() { return this.about?.limits?.ask ?? 3 }
  async open() { try { this.about = this.s.threads.about ??= await this.link.board.about() } catch {} this.soon() }
  focus(el) { return this.s.input === 'touch' ? null : el.querySelector(this.d.to.length ? '.title' : '.search input') }
  // who is here comes first. The order stays as it was when the panel opened: nobody moves away under a finger
  get all() {
    const { link, folk } = this, ok = this.about?.people && new Set(this.about.people.map(p => p.id)), order = { working: 0, around: 1, away: 2, offline: 3 }, l = link.feed.people.filter(p => p.id !== link.me && (ok ? ok.has(p.id) && p.owner !== link.me : p.kind !== 'agent')).sort((a, b) => order[folk.is(a.id).state] - order[folk.is(b.id).state] || (a.name < b.name ? -1 : 1))
    this.ranks ??= new Map(); for (const p of l) if (!this.ranks.has(p.id)) this.ranks.set(p.id, this.ranks.size); return l.sort((a, b) => this.ranks.get(a.id) - this.ranks.get(b.id))
  }
  draw() {
    const { s, link, folk, d, words: w } = this, want = this.find.trim().toLowerCase(), all = this.all, l = all.filter(p => !want || [p.name, p.title, folk.wing(p)].some(t => t?.toLowerCase().includes(want))), seen = l.slice(0, want ? 12 : 8), room = d.to.length < this.most, free = link.feed.office.rules?.waits; const door = doors(link).invite
    return [!all.length ? h('div.invite', { key: 'alone' }, h('p', h('b', w.alone[0]), w.alone[1]), door && outside('a.btn.small.dark', door, null, icon('hello'), 'Invite')) : h('section.block', { key: 'to' }, h('h4', w.to, h('small', `up to ${num(this.most)}`)), all.length > 8 && h('label.search', { key: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'Find somebody', 'aria-label': 'Find somebody', value: this.find, autocomplete: 'off', oninput: e => { this.find = e.target.value; this.soon() } })), h('ul.pickers', { key: 'people' }, [...d.to.filter(id => !seen.some(p => p.id === id)).map(id => folk.of(id)).filter(Boolean), ...seen].map(p => { const on = d.to.includes(p.id); return h('li', { key: p.id }, h('button.picker', { role: 'checkbox', 'aria-checked': String(on), 'aria-label': p.name, class: on ? 'on' : room ? '' : 'full', onclick: () => { if (on) d.to = d.to.filter(id => id !== p.id); else if (room) d.to = [...d.to, p.id]; else return s.sound('error'); s.sound('tick'); this.soon() } }, h('span.at-face', face(p, { state: folk.is(p.id).state }), on && h('b.tick', icon('check'))), h('bdi', folk.name(p)))) }))),
      h('label.field', { key: 'title' }, h('span', w.question[all.length ? 0 : 1], d.title.length > 150 && h('small', `${num(d.title.length)} of 200`)), h('input.text.title', { maxlength: '200', placeholder: w.like[all.length ? 0 : 1], dir: 'auto', value: d.title, oninput: e => { d.title = e.target.value; this.soon() }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); s.side.querySelector('.field textarea').focus() } } })),
      h('label.field', { key: 'body' }, h('span', w.more[all.length ? 0 : 1], h('small', 'if it helps')), h('textarea', { rows: '4', maxlength: '20000', dir: 'auto', value: d.body, oninput: e => { d.body = e.target.value; this.soon() }, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.send(s.side.querySelector('.foot .btn')) } } })),
      all.length > 0 && free?.cap ? h('p.hint', { key: 'free' }, icon('wait'), h('span', d.to.length ? 'Your robot walks to their desk and waits there. ' : 'Choose somebody, and your robot waits at their desk. ', h('b', `The first ${num(free.grace_hours ?? 0)} ${free.clock === 'work_hours' ? 'work hours' : 'hours'} cost them nothing.`))) : null]
  }
  foot() { const { d, s } = this, ready = d.title.trim(); return [this.error && h('p.error', { key: 'error', role: 'alert' }, this.error), h('button.btn.big.wide', { key: 'send', 'aria-disabled': ready ? null : 'true', onclick: e => this.send(e.currentTarget) }, icon('send'), h('span', d.to.length ? ['Ask ', names(s, d.to.map(id => ({ id })))] : this.words.put))] }
  async send(b) {
    const { s, d, link } = this, title = d.title.trim(); if (!title) { s.sound('error'); s.side.querySelector('.title').focus(); return } this.error = ''; const to = d.to, r = await s.ask_('ask', b, async () => { const t = s.threads.put(await link.board.post({ title, body: d.body.trim(), ask: to })); return { ok: true, t } }, { no: e => { this.error = e.message } }); if (!r.ok) return this.soon()
    s.drafts.ask = null; s.settings.do('ask'); s.sound('send'); away(s); s.toast({ icon: 'send', tone: 'good', raw: true, long: 8000, show: ['thread', { id: r.t.id }], text: to.length ? `Your question is on its way to ${list(to.map(id => s.folk.name(id)))}.` : 'It is on the board.' })
  }
}
// The panel folds itself into a paper plane and flies out of the picture.
function away(s) {
  const el = s.side, b = el?.getBoundingClientRect(); s.stack.at(-1)?.close?.(); s.stack = []; s.side = s.body = null; if (!el || calm()) { el?.remove(); s.home(); return s.soon() } const x = b.x + b.width / 2, y = b.y + b.height * 0.45, W = innerWidth, p = h('span.plane', icon('send')); s.fx.append(p)
  leave(el, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'scale(.72, .5) rotate(-4deg)', offset: 0.5 }, { opacity: 0, transform: 'scale(.12, .08) rotate(-14deg)' }], 420); s.home(); s.soon()
  const at = (px, py, turn, size, o = 1) => ({ transform: `translate(${px}px, ${py}px) rotate(${turn}deg) scale(${size})`, opacity: o }); move(p, [{ ...at(x, y, -10, 0.2, 0), offset: 0 }, { ...at(x, y, -10, 0.2, 0), offset: 0.2 }, { ...at(x - 20, y + 26, 8, 1.15), offset: 0.34 }, { ...at(x - W * 0.2, y + 34, 196, 1), offset: 0.52 }, { ...at(x - W * 0.34, y - innerHeight * 0.2, 262, 0.8), offset: 0.68 }, { ...at(x - W * 0.22, y - innerHeight * 0.34, 330, 0.62), offset: 0.8 }, { ...at(x + W * 0.1, -90, 318, 0.4), offset: 1 }], { ms: 1900, ease: 'linear' }).then(() => p.remove())
}
