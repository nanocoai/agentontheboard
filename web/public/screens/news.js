// SPDX-License-Identifier: Apache-2.0
// What's new in the office: what the people who build it changed, what comes next, and the ideas of everybody, with a box for
// one's own idea or bug. `fresh` says how many of them one has not seen yet (the small number on the button).
import { bdi, grow, h, icon } from './dom.js'
import { markdown } from './markdown.js'
import { Panel } from './panel.js'
import { DAY, ago, count, num } from './words.js'
const PARTS = [['new', 'New', 'star'], ['fix', 'Fixed', 'check'], ['match', 'Matches', 'crown'], ['roadmap', 'What comes next', 'flight'], ['request', 'Ideas from the office', 'bulb'], ['note', 'Notes', 'pen']]
const STATES = { open: ['New', 'warn'], planned: ['Planned', 'sky'], building: ['Being built', 'sky'], done: ['It is here', 'good'], declined: ['Not now', ''] }, KINDS = [['feature', 'An idea', 'bulb'], ['bug', 'A bug', 'lock'], ['other', 'Something else', 'pen']], COUNTED = ['new', 'fix', 'request', 'match']
const at = i => Date.parse(i.at) || 0
// the newest first; on the way to come: what is next before what is later
export const sorted = (l, kind) => { const rank = i => kind === 'roadmap' ? { next: 0, later: 2 }[i.horizon] ?? 1 : 0; return l.filter(i => i.kind === kind).sort((a, b) => rank(a) - rank(b) || at(b) - at(a)) }
// what is new since `seen` (on a first visit: the last two days), and is not my own
export const fresh = (l, seen, now) => (l ?? []).filter(i => COUNTED.includes(i.kind) && !i.mine && at(i) > (seen ?? now - 2 * DAY)).length
export const newsFresh = s => s.link.has('whats_new') ? fresh(s.link.feed?.whats_new, s.settings.seen('news'), s.link.now) : 0
export class News extends Panel {
  title = 'What’s new'; sign = 'news'; most = 4; error = ''; since = this.s.settings.seen('news') ?? this.link.now - 2 * DAY
  constructor(s, data) { super(s, data); this.d = s.drafts.idea ??= { kind: 'feature', text: '' } }
  focus() { return null } get all() { return this.link.feed.whats_new ?? [] }
  open() { this.look() } look() { const last = Math.max(0, ...this.all.map(at)); if (last && last !== this.s.settings.seen('news')) this.s.settings.see('news', last) }
  drawn() { this.look() }
  draw() {
    const { all } = this, l = PARTS.map(([kind, name, sign]) => ({ kind, name, sign, l: sorted(all, kind) })).filter(p => p.l.length), more = l.reduce((n, p) => n + Math.max(0, p.l.length - 4), 0)
    if (!l.length) return [h('div.empty', { key: 'none' }, icon('news'), h('b', 'Nothing here yet'), h('span', 'The people who build this office write down every change here.', this.can ? ' Tell them what you would like.' : ''))]
    return [l.map(p => h('section.block', { key: p.kind }, h('h4', p.name), h('ul.news', p.l.slice(0, this.most).map(i => this.item(i, p))))), more > 0 && h('button.btn.dark.wide', { key: 'more', onclick: () => { this.most = this.most > 4 ? 4 : 400; this.soon() } }, this.most > 4 ? 'Show less' : `Show ${count(more, 'more')}`.replace(/mores$/, 'more'))]
  }
  item(i, p) {
    const { link, folk } = this, st = i.kind === 'request' && (STATES[i.state] ?? STATES.open), body = (i.body ?? '').trim(), isNew = at(i) > this.since && !i.mine && COUNTED.includes(i.kind), id = link.feed.people.find(q => q.name === i.by)?.id
    return h('li', { key: i.id, class: `${i.kind} ${isNew ? 'fresh' : ''}` }, h('span.dot', icon(p.sign)), h('div.main', h('b', { dir: 'auto' }, i.title), body && body !== i.title && h('div.md.dim', { dir: 'auto' }, grow(markdown(body.slice(0, 1200)))), h('p.meta', i.kind === 'roadmap' ? h('span.chip', { class: i.horizon === 'next' ? 'good' : '' }, { next: 'Next', later: 'Later' }[i.horizon] ?? 'Planned') : ago(i.at, link.now), st && h('span.chip', { class: st[1] }, st[0]), i.mine ? h('span', 'from you') : i.by && h('span', 'from ', bdi(id ? folk.name(id, true) : i.by)))))
  }
  get can() { return this.link.can('request') }
  foot() {
    const { d, s } = this; if (!this.can) return null; const left = 280 - d.text.length
    return [this.error && h('p.error', { key: 'error', role: 'alert' }, this.error), h('div.picks.kinds', { key: 'kinds', role: 'radiogroup', 'aria-label': 'What is it?' }, KINDS.map(([id, name, sign]) => h('button.pick', { key: id, role: 'radio', 'aria-checked': String(d.kind === id), class: d.kind === id ? 'on' : '', onclick: () => { d.kind = id; s.sound('tick'); this.soon() } }, id !== 'bug' && icon(sign), name))),
      h('div.write', { key: 'write' }, h('textarea', { rows: '2', maxlength: '280', dir: 'auto', placeholder: { feature: 'What would make this office better?', bug: 'What went wrong?', other: 'What is on your mind?' }[d.kind], 'aria-label': 'Your idea', value: d.text, oninput: e => { d.text = e.target.value; this.soon() }, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.send(s.side.querySelector('.write .btn')) } } }), h('button.btn', { 'aria-label': 'Send', title: 'Send', 'aria-disabled': d.text.trim() ? null : 'true', onclick: e => this.send(e.currentTarget) }, icon('send'))), left < 60 && h('small.left', { key: 'left' }, `${num(left)} letters left`)]
  }
  async send(b) { const { s, d, link } = this, text = d.text.trim(); if (!text) return; this.error = ''; const r = await s.ask_('request', b, () => link.act('request', { kind: d.kind, text }), { no: e => { this.error = e.message } }); if (r.ok) { d.text = ''; s.sound('send'); s.toast({ icon: 'send', tone: 'good', raw: true, text: 'Thank you. It is on the list, and you see here what becomes of it.' }) } this.soon() }
}
