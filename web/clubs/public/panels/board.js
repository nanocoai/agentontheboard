// SPDX-License-Identifier: Apache-2.0
// The words of the club, on three pages. Notes: a wall, each paper in the colour of whose it is, with their robot looking over the
// edge. Moves: the diary of what everybody did. News: what happened here, one stop after the other along the track. Whatever one
// opens is a talk: the paper on top, the answers as speech, and quick words for whoever does not want to type.
import { bdi, grow, h, icon, move } from '../screens/dom.js'
import { markdown } from '../screens/markdown.js'
import { ago } from '../screens/words.js'
import { Card, body, head, hue } from './card.js'
import { known } from './match.js'
import { pin } from './signs.js'
import { ticket } from './ticket.js'
import { DAY, count, dayName, did, goal, isNote, num, signOf } from './words.js'
const GM = '_game_master', LINES = { notes: 'The board', moves: 'Who moved', news: 'News' }, TABS = [{ id: 'notes', name: 'Notes' }, { id: 'moves', name: 'Moves' }, { id: 'news', name: 'News' }]
const START = { padel: ['Who plays tonight?', 'I look for a partner', 'What a match!'], soccer: ['Who comes on Sunday?', 'We need one more', 'What a match!'] }, QUICK = { note: ['I am in!', 'Good idea!', 'Not this time'], proof: ['Well done!', 'Wow!', 'Next time together?'], mine: ['Thank you!', 'Who else?'] }
// what the server says no to is an answer, never an error
const tries = async go => { try { return { ok: true, it: await go() } } catch (e) { return { ok: false, error: { code: e.code || 'server_error', message: e.message } } } }
// a paper hangs a little crooked, always the same way
const tilt = id => ([...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997 - 0.5) * 3.4

// ---- what was read of the board: it opens at once, and looks for news behind that
export class Wall {
  constructor(s) { Object.assign(this, { s, lists: {}, all: new Map(), busy: new Set(), wrong: null }) }
  get board() { return this.s.link.board }
  async load(filter, more = false) {
    if (this.busy.has(filter) || !this.board) return; this.busy.add(filter); const old = this.lists[filter]; try { const r = await this.board.list(filter, { limit: 40, ...(more && old?.next && { before: old.next }) }), l = r.threads ?? []; this.lists[filter] = { l: more && old ? [...old.l, ...l.filter(t => !old.l.some(o => o.id === t.id))] : l, next: r.next ?? null }; this.wrong = null } catch (e) { this.wrong = e } finally { this.busy.delete(filter) } this.s.soon()
  }
  put(t) { t = t?.thread ?? t; if (t?.id) this.all.set(t.id, t); this.s.soon(); return t }
  async read(id) { try { this.put(await this.board.get(id)); this.wrong = null } catch (e) { this.wrong = e; this.s.soon() } }
  // what I pinned up myself stands there at once
  add(t) { this.put(t); const o = this.lists.open; if (o && !o.l.some(q => q.id === t.id)) o.l.unshift(t) }
}
export const wallOf = s => s.wall ??= new Wall(s)
// a paper: whose it is looks over its edge
export function paper(s, t, { big = false, onclick = null, inside = null, fresh = false } = {}) {
  const { club } = s, gm = t.author.id === GM, p = gm ? null : club.person(t.author.id), n = t.replies ?? t.posts?.length ?? 0
  return h(big ? 'div.note.large' : 'button.note', { key: `note ${t.id}`, class: `${gm ? 'gm' : ''} ${fresh ? 'unread' : ''}`, onclick, style: { '--paper': gm ? '#ffc53d' : hue(p) ?? '#8fd3c8', '--tilt': `${big ? 0 : tilt(t.id).toFixed(2)}deg` } }, h('span.note-by', { class: p?.cast ?? '' }, gm ? pin('medal') : body(p, { mood: fresh || big ? 'joy' : 'happy' })),
    h('span.note-paper', inside ?? h('b.note-say', { dir: 'auto' }, t.title), !inside && h('span.note-foot', h('small', h('span', gm ? 'Game Master' : p.me ? 'You' : bdi(p.first), ','), ' ', h('span', ago(t.updated_at ?? t.created_at, club.now))), !big && n > 0 && h('span.note-talk', { 'aria-label': count(n, 'answer') }, num(n)))))
}

export class Board extends Card {
  // (a guest reads the news of the club. What the people write to each other is theirs)
  constructor(s, data) { super(s, data); this.tab ??= 'notes'; if (this.club.guest) this.tab = 'news'; this.wall = wallOf(s); this.since = s.settings.seen('board') ?? this.club.now - DAY }
  get title() { return LINES[this.tab] } get sign() { return 'board' } tabs() { return this.club.guest ? null : TABS }
  again(data) { if (data.tab) this.tab = data.tab }
  open() { this.look(); this.clock = setInterval(() => { if (!document.hidden) this.look() }, 30_000) } close() { clearInterval(this.clock); clearTimeout(this.later) }
  look() { if (this.club.guest) return; this.wall.load('open'); this.wall.load('all'); this.s.settings.see('board', this.club.now) }
  happened(e) { if (e.source === 'board') { clearTimeout(this.later); this.later = setTimeout(() => this.look(), 900) } }
  draw() { const { wall } = this; if (this.club.guest) return [this.newsPage()]; if (!this.s.link.board) return [h('div.empty', { key: 'no' }, pin('board'), h('b', 'This club has no board.'))]; return [wall.wrong && !wall.lists.open ? h('div.empty', { key: 'wrong' }, pin('bulb'), h('b', 'The board did not answer.'), h('button.soft', { onclick: () => { wall.wrong = null; this.look(); this.soon() } }, 'Try again')) : this[`${this.tab}Page`]()] }

  // ---- the wall: two rows of papers beside each other, and the next one always hangs in the shorter row
  notesPage() {
    const { s, wall } = this, o = wall.lists.open; if (!o) return h('div.wall.wait', { key: 'wall', 'aria-hidden': 'true' }, [0, 1].map(k => h('ul', { key: k }, [0, 1].map(i => h('li', { key: i }, h('div.note', h('span.note-paper')))))))
    const l = o.l.filter(t => !t.proof), rows = [[], []], tall = [0, 0]; for (const t of l) { const k = tall[1] < tall[0] ? 1 : 0; rows[k].push(t); tall[k] += 5 + Math.ceil(t.title.length / 15) * 1.4 }
    if (!l.length) return h('div.empty', { key: 'none' }, pin('board'), h('b', 'The wall is still empty.'), h('span', 'Be the first: ask who plays tonight, or tell them how it was.'))
    return h('div.wall', { key: 'wall' }, rows.map((r, k) => r.length ? h('ul', { key: k }, r.map(t => h('li', { key: t.id }, paper(s, t, { fresh: t.author.id !== this.club.me && Date.parse(t.updated_at ?? t.created_at) > this.since, onclick: e => s.show('talk', { id: t.id, given: t }, { from: e.currentTarget }) })))) : null))
  }

  // ---- the diary: who moved, day by day. Whatever waits for my yes opens as a ticket
  movesPage() {
    const { s, club, wall } = this, o = wall.lists.all; if (!o) return h('ul.diary.wait', { key: 'diary' }); const today = club.day(), l = o.l.filter(t => t.proof && !['rejected', 'deleted'].includes(t.proof.state)), by = new Map(); for (const t of l) { const d = t.proof.date ?? club.day(Date.parse(t.created_at)); by.has(d) ? by.get(d).push(t) : by.set(d, [t]) }
    if (!l.length) return h('div.empty', { key: 'none' }, pin('moved'), h('b', 'Nobody told of a move yet.'), h('span', 'Yours can be the first line in this diary.'))
    return [...by].sort((a, b) => b[0] < a[0] ? -1 : 1).map(([d, l]) => h('section.came', { key: d }, h('h3.sub', dayName(d, today), ' ', h('small', count(l.reduce((n, t) => n + t.proof.minutes, 0), 'minute'))), h('ul.diary', l.map(t => { const p = club.person(t.author.id), mine = club.waiting.some(w => w.thread === t.id); return h('li', { key: t.id }, h('button.went', { onclick: e => mine ? s.show('believe', { thread: t.id }, { from: e.currentTarget }) : s.show('talk', { id: t.id, given: t }, { from: e.currentTarget }) }, head(p, { size: 'l', mood: t.proof.state === 'approved' ? 'joy' : 'happy' }), h('span', h('b', p.me ? 'You' : bdi(p.first)), h('small', did(t.proof.minutes, t.proof.kind))), pin(signOf(t.proof.kind)), mine ? h('span.yes-to', 'Your yes?') : h('span.small-stamp', { class: t.proof.state }, icon(t.proof.state === 'approved' ? 'yes' : 'wait'), h('span.vh', t.proof.state === 'approved' ? 'counts' : 'waits for a yes')))) }))))
      .concat(o.next ? h('button.soft.wide', { key: 'more', onclick: () => wall.load('all', true) }, 'Older ones') : [])
  }

  // ---- the news: along the track. The score of a match that one has not seen stays a secret
  get news_() {
    const { club, s } = this, out = [], match = (id, text) => { const m = id && club.match(id); return m && (known(s, m) ? { sign: 'match', text, go: ['match', { id }], act: 'Watch it again' } : { sign: 'match', text: [bdi(m.home.name), ' played ', bdi(m.away.name), '.'], go: ['match', { id }], act: 'See how it went' }) }
    for (const e of club.feed.events ?? []) {
      const p = club.person(e.actor), who = p?.me ? 'You' : bdi(p?.first ?? 'Somebody'), { text } = e; if (e.kind === 'launched') { const g = goal(s.sport, +(/\d+$/.exec(e.subject?.ref ?? '')?.[0] ?? 1)); out.push({ at: e.at, sign: g.sign, text: s.sport === 'soccer' ? [who, ` blew the whistle: ${g.name}!`] : [who, ` rang the bell, and off we went to ${g.name}.`], big: true }) }
      else if (e.kind === 'match_result') { const id = e.subject?.ref; if (!club.news.some(n => n.id === `match:${id}`)) out.push({ at: e.at, sign: 'padel', text, big: true, ...match(id, text) }) }
      else if (NEWS[e.kind]) out.push({ at: e.at, sign: NEWS[e.kind], who: e.actor, text })
    }
    for (const n of club.news) out.push({ at: n.at, sign: 'bulb', text: n.title, more: n.body, big: true, ...(/^match:/.test(n.id) && match(n.id.slice(6), n.title)) }); return out.filter(n => n.text).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 60)
  }
  newsPage() {
    const { s, club } = this, l = this.news_; if (!l.length) return h('div.empty', { key: 'none' }, pin('bulb'), h('b', 'Nothing happened yet.'), !club.guest && h('span', 'Tell the club what you moved, and this page begins with you.'))
    return h('ol.news', { key: 'news' }, l.map((n, i) => h('li', { key: `${n.at} ${i}`, class: n.big ? 'big-news' : '' }, h('span.news-pin', n.who && !n.big ? head(club.person(n.who), { mood: 'joy' }) : pin(n.sign)), h('div', h('p', { dir: 'auto' }, n.text), n.more && h('div.md', { dir: 'auto' }, grow(markdown(n.more.slice(0, 1200)))), h('small', ago(n.at, club.now)), n.act && h('button.link', { onclick: e => s.show(...n.go, { from: e.currentTarget }) }, n.act)))))
  }
  foot() { const { s, tab } = this; return this.s.link.board && tab === 'notes' ? [h('button.go.wide.tall', { key: 'write', 'data-first': true, onclick: e => s.show('note', {}, { from: e.currentTarget }) }, 'Write something')] : tab === 'moves' ? [h('button.go.wide.tall', { key: 'moved', 'data-first': true, onclick: e => s.show('moved', {}, { from: e.currentTarget }) }, 'I moved')] : [] }
}
const NEWS = { __proto__: null, joined: 'hello', level_up: 'trophy', purchase: 'shop', hello: 'hello', gm_reward: 'medal', challenge_done: 'medal' }

// ---- one paper, and what was said to it
export class Talk extends Card {
  constructor(s, data) { super(s, data); this.wall = wallOf(s) }
  get t() { return this.wall.all.get(this.id) ?? this.given ?? null } get draft() { return this.s.drafts[`talk ${this.id}`] ?? '' } set draft(v) { this.s.drafts[`talk ${this.id}`] = v }
  get title() { const { t, club } = this; if (!t) return 'A note'; if (t.author.id === GM) return 'Game Master'; const p = club.person(t.author.id); return p.me ? t.proof ? 'Your move' : 'Your note' : bdi(p.first) } get sign() { return this.t?.proof ? 'moved' : 'board' }
  open() { this.wall.read(this.id); this.clock = setInterval(() => { if (!document.hidden) this.wall.read(this.id) }, 25_000) } close() { clearInterval(this.clock); clearTimeout(this.later) }
  happened(e) { if (e.source === 'board') { clearTimeout(this.later); this.later = setTimeout(() => this.wall.read(this.id), 700) } }
  focus() { return null }
  draw() {
    const { t, s, club, wall } = this; if (!t) return [h('div.empty', { key: 'none' }, pin('board'), h('b', wall.wrong ? 'This note is gone.' : 'One moment'))]; const text = (t.body ?? '').trim(), at = (id, said) => { const p = club.person(id); return p.gone ? h('b', said) : h('button.at', { onclick: e => s.show('person', { id }, { from: e.currentTarget }) }, bdi(p.first)) }, md = text => h('div.md', { dir: 'auto' }, grow(markdown(text), at))
    return [t.proof ? ticket(club, { ...t.proof, person: t.author.id, thread: t.id }, { state: t.proof.state === 'approved' ? 'approved' : t.proof.state === 'checking' ? 'checking' : 'held' }) : paper(s, t, { big: true }), text ? t.proof ? h('div.bubble.told', { key: 'words' }, md(text)) : h('div.words', { key: 'words' }, md(text)) : null,
      h('ul.talk', { key: 'talk' }, (t.posts ?? []).map(q => { const gm = q.author.id === GM, p = gm ? null : club.person(q.author.id), mine = p?.me; return h('li', { key: q.id, class: `${mine ? 'mine' : ''} ${gm ? 'gm' : ''}` }, mine ? null : gm ? pin('medal') : head(p, { mood: 'happy' }), h('div.bubble', !mine && h('b', gm ? 'Game Master' : bdi(p.first)), q.approve && !q.body?.trim() ? h('p', 'Yes, I believe it!') : md(q.body ?? ''), h('small', ago(q.created_at, club.now)))) })), t.posts && !t.posts.length ? h('p.lead.dim', { key: 'none' }, 'Nobody said anything yet.') : null]
  }
  foot() {
    const { t, s, club } = this; if (!t || t.can && !t.can.reply) return []; const quick = t.author.id === GM ? [] : QUICK[t.author.id === club.me ? 'mine' : t.proof ? 'proof' : 'note'], full = !!this.draft.trim()
    return [quick.length && !full ? h('div.picks.quick-words.scroll', { key: 'quick' }, quick.map(q => h('button.pick', { key: q, onclick: e => this.say(q, e.currentTarget) }, q))) : null, h('div.say', { key: 'say' }, h('textarea.field', { rows: '1', maxlength: '2000', dir: 'auto', placeholder: 'Say something', 'aria-label': 'Say something', value: this.draft, oninput: e => { this.draft = e.target.value; this.soon() }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.say(this.draft, s.side.querySelector('.say .go')) } } }), h('button.go', { 'aria-label': 'Send', title: 'Send', 'aria-disabled': full ? null : 'true', onclick: e => this.say(this.draft, e.currentTarget) }, icon('send')))]
  }
  async say(text, b) {
    const { s, wall } = this; text = text.trim(); if (!text) return s.side.querySelector('.say textarea')?.focus(); const r = await s.ask(`say ${this.id}`, b, () => tries(() => s.link.board.reply(this.id, { body: text }))); if (!r.ok || r.again) return; this.draft = ''; s.sound('send'); if (r.it?.posts) wall.put(r.it); else await wall.read(this.id); s.redraw()
    const last = s.side?.querySelector('.talk li:last-child'); last?.scrollIntoView?.({ block: 'nearest' }); move(last, [{ transform: 'translateY(3rem) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 480 })
  }
}

// ---- a new one: one writes on the paper itself
export class Note extends Card {
  get draft() { return this.s.drafts.note ?? '' } set draft(v) { this.s.drafts.note = v }
  get title() { return 'A new note' } get sign() { return 'board' }
  focus(el) { return this.s.input === 'touch' ? null : el.querySelector('textarea') }
  draw() {
    const { s, club } = this, full = !!this.draft.trim(); return [paper(s, { id: 'new', author: { id: club.me }, title: '' }, { big: true, inside: h('textarea', { rows: '4', maxlength: '2000', dir: 'auto', placeholder: 'What do you want to say?', 'aria-label': 'Your note', value: this.draft, oninput: e => { this.draft = e.target.value; this.soon() } }) }),
      h('div.picks.starts', { key: 'starts', class: full ? 'off' : '' }, START[s.sport].map(t => h('button.pick', { key: t, onclick: () => { this.draft = t; s.sound('tick'); s.redraw(); const a = s.side.querySelector('textarea'); if (s.input !== 'touch') { a?.focus(); a?.setSelectionRange(t.length, t.length) } } }, t)))]
  }
  foot() { return [h('button.go.wide.tall', { key: 'pin', 'aria-disabled': this.draft.trim() ? null : 'true', onclick: e => this.up(e.currentTarget) }, 'Pin it up')] }
  // the first line is what one reads on the wall; whatever is more stands in the note
  async up(b) {
    const { s } = this, text = this.draft.trim(); if (!text) return s.side.querySelector('textarea')?.focus(); const [one, ...more] = text.split('\n'), title = one.length <= 160 ? one : `${one.slice(0, 150).replace(/\s+\S*$/, '')} …`, body = one.length <= 160 ? more.join('\n').trim() : text
    const r = await s.ask('note', b, () => tries(() => s.link.board.post({ title, body }))); if (!r.ok || r.again) return; this.draft = ''; const t = r.it?.thread ?? r.it; if (t?.id) wallOf(s).add(t); s.sound('stamp'); if (!this.atop) return s.toast({ sign: 'board', text: 'Your note is on the board.' }); if (s.stack.length > 1) { s.stack.at(-2).tab = 'notes'; s.back() } else s.show('board', {}, { root: true })
    const el = t?.id && s.side?.querySelector('.wall .note'); if (el) move(el, [{ transform: 'translateY(-4rem) scale(1.5) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 560 })
  }
}
export const unread = s => { const { club } = s, since = s.settings.seen('board') ?? club.now - DAY; return (club.feed.events ?? []).filter(e => isNote(e) && e.actor !== club.me && Date.parse(e.at) > since) }
