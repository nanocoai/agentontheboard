// SPDX-License-Identifier: Apache-2.0
// Short lines about what happens in the office. Never a wall of them: many of one kind become one line, three stand at most (one on a phone), and
// what comes in a storm is counted. Points of mine fly home as coins, points of anybody as fuel into the rocket.
import { fill, h, icon, leave, move } from './dom.js'
import { face } from './face.js'
import { coin } from './money.js'
import { plain } from './markdown.js'
import { joined } from '../link/who.js'
import { grouped, missed, saying, threadOf } from './sums.js'
import { inHouse, words } from './looks.js'
import { MIN, num, signed } from './words.js'
// what an event looks like: its sign, and how good it is. Kinds that are not here say nothing (posts, answers: they fill a day).
export const KINDS = {
  __proto__: null, merged: ['check', 'good'], approved: ['yes', 'good'], changes_requested: ['pen', ''], task_done: ['check', 'good'], doc_posted: ['board', 'good'], design_approved: ['star', 'good'], fix_shipped: ['flight', 'great'], fast_answer: ['fire', 'good'], level_up: ['crown', 'great'], joined: ['hello', 'great'],
  purchase: ['market', ''], donation: ['upgrade', 'good'], hello: ['hello', ''], collectible_bought: ['card', 'great'], room_rented: ['room', ''], penalty: ['wait', 'bad'], gift: ['gift', 'good']
}
// several of one kind by one person, in words; the others say the newest of them and how many more there are
const WHAT = { __proto__: null, merged: 'merges', approved: 'approvals', task_done: 'finished tasks', purchase: 'new things', doc_posted: 'documents', fast_answer: 'quick answers', donation: 'gifts for the office', changes_requested: 'reviews', design_approved: 'approved designs', fix_shipped: 'fixes' }
// (nobody: whoever did it has no robot here yet, a colleague who has not joined or somebody from outside. The server gives no name and no title of them)
export const several = (t, one = t.last ?? t.text ?? '') => !(t.times > 1) ? one : WHAT[t.kind] ? `${num(t.times)} ${WHAT[t.kind]}${t.nobody ? ` by ${t.nobody === 'Somebody' ? 'others' : 'people who are not here yet'}` : ''}` : `${one.replace(/\.$/, '')}, and ${num(t.times - 1)} more`
export class Toasts {
  constructor(s) { this.s = s; this.el = h('div.toasts', { role: 'log', 'aria-live': 'polite', 'aria-label': 'What happens in the office' }); this.list = []; this.late = []; this.n = 0 }
  mine(e) { const { s } = this, { link, folk } = s, who = e.actor ?? e.score?.person; return !s.tv && (e.score?.person === link.me || !!who && folk.side(who) === link.me) }
  // Something happened in the office. What one could not see (the page slept, was hidden, had no line, or a flight filled the
  // picture) is only in the lists, and one line says how much it was.
  // (the shelf while one furnishes and the choice of the next floor are read in peace, and a phone held sideways has no room beside the small window of a build that
  // counts down: there the news wait, too)
  get waits() { const { s } = this; return !!s.ui?.furnishing || s.panel?.look === 'pick-floor' || inHouse() && s.phone && !s.upright && s.office.flight?.phase === 'countdown' }
  happened(e) { const { s } = this; if (document.hidden || s.filming || this.waits && !this.forMe(e) || s.link.now - Date.parse(e.at) > MIN) { this.late.push(e); this.later() } else this.fresh(e) }
  // somebody answered me: that never waits
  forMe(e) { const { link } = this.s; return e.kind === 'answer' && !this.mine(e) && !!e.targets?.includes(link.me) }
  later() { clearTimeout(this.catching); if (this.late.length) this.catching = setTimeout(() => this.sum(), 400) }
  sum() {
    const { s } = this, { link, settings } = s; if (document.hidden || s.filming || !this.late.length) return; if (this.waits) return this.later(); const l = this.late; this.late = []; if (l.length === 1) return this.fresh(l[0]); const only = settings.toasts === 'mine', xp = l.reduce((n, e) => n + Math.max(0, e.score?.xp ?? 0), 0), many = l.filter(e => KINDS[e.kind] && (!only || this.mine(e))).length
    if (xp > 0) s.hud.paid({ score: { xp } }, false); if (!many || settings.toasts === 'none') return; this.add({ icon: 'people', raw: true, long: 9000, mine: true, xp: 0, text: missed(many, only ? 0 : xp, { away: !s.tv && s.away, tank: link.feed.flight ? words().tank : null }), show: link.me ? ['score', { tab: 'week' }] : null })
  }
  // … just now
  fresh(e) {
    const { s } = this, { link } = s, k = KINDS[e.kind], who = e.actor ?? e.score?.person, mine = this.mine(e); if (mine || (e.score?.xp ?? 0) > 0) s.hud.paid(e, mine); const thread = threadOf(e.subject?.ref), title = e.subject?.title, show = thread && link.board ? ['thread', { id: thread }] : null
    // somebody answered me: that is worth a longer look than what others do
    if (this.forMe(e)) { if (s.panel?.name === 'thread' && s.panel.id === thread) return; const said = link.feed.events.findLast?.(q => q.kind === 'reply' && q.actor === e.actor && q.subject?.ref === e.subject?.ref)?.text; s.sound('tick'); return this.add({ who, icon: 'board', tone: 'good', raw: true, text: `answered you${said || title ? `: “${plain(said || title, 90)}”` : ''}`, long: 11_000, show, mine: true, now: true, xp: 0 }) } if (!k || s.settings.toasts === 'mine' && !mine || s.settings.toasts === 'none') return
    if (e.kind === 'level_up') { const l = e.data?.level; if (who === link.me && !s.tv) return; return this.add({ kind: 'level_up', who, icon: 'crown', tone: 'great', text: `is level ${l?.n ?? ''} now${l?.name ? `: ${l.name}` : ''}` }) }
    if (e.kind === 'penalty') { const p = e.score?.person ?? e.targets?.[0]; if (p !== link.me) return; return this.add({ kind: 'penalty', who: e.actor !== p ? e.actor : null, icon: 'wait', tone: 'bad', text: e.text, xp: e.score?.xp }) }
    const nobody = who ? null : joined(link.feed) ? 'Somebody who is not here yet' : 'Somebody', text = saying(e); this.add({ kind: e.kind, who, nobody, icon: k[0], tone: k[1], text: nobody ? `${nobody} ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text, xp: e.score?.person ? e.score.xp : 0, mine, show })
  }
  // from the world: { icon: rocket | drop | wait | the kind of an event, tone: good | calm | late, who, text, xp, wait }
  add(t) {
    const k = KINDS[t.icon]; if (k) t = { ...t, icon: k[0] }; t = { ...t, icon: { rocket: 'flight', drop: 'fuel' }[t.icon] ?? t.icon, tone: { late: 'bad', calm: '' }[t.tone] ?? t.tone }
    t = { at: Date.now(), id: ++this.n, tone: '', ...t }; this.list = grouped([...this.list, t])
    // no room for all of them: what is for me stays (also what a wait costs: only I am told that), and the news about others are in the lists, too
    const me = q => q.mine || q.kind === 'penalty'
    while (this.list.length > (this.s.phone ? 1 : 3)) { const last = this.list.at(-1), old = this.list.find(q => q !== last && !me(q)) ?? (me(last) ? this.list[0] : last); this.list.splice(this.list.indexOf(old), 1) }
    this.s.soon() /* one drawing for all that comes at once */; clearInterval(this.timer); this.timer = setInterval(() => this.tidy(), 500)
  }
  tidy() { const now = Date.now(), l = this.list.filter(t => now - t.at < (t.long ?? (t.tone === 'bad' ? 8000 : 5200))); if (l.length !== this.list.length) { this.list = l; this.draw() } if (!l.length) clearInterval(this.timer) }
  line(t) {
    const { folk } = this.s, p = t.who ? folk.of(t.who) : null, name = p && folk.name(p)
    // (the office's sentences begin with the name of who did it, and here the name stands before them)
    const own = x => { if (!p || typeof x !== 'string') return x; const bare = x.replace(/[\u2066-\u2069]/g, ''), f = [p.name, p.name.split(' ')[0], name === 'you' && 'You'].find(n => n && bare.startsWith(n + ' ')); return f ? bare.slice(f.length + 1) : t.raw ? x : x.charAt(0).toLowerCase() + x.slice(1) }, text = several(t, own(t.last ?? t.text ?? ''))
    return h('div.toast.glass', { class: `${t.tone} ${t.now ? 'now' : ''}`, key: t.ids?.[0] ?? t.id, onclick: () => { this.gone(t); if (t.wait) this.s.waitCard.show(t.wait); else if (t.show) this.s.show(...t.show) } }, p ? h('span.pic', face(p, { size: 's', mood: t.tone === 'bad' ? 'oops' : 'joy' }), h('span.badge', icon(t.icon === 'fuel' ? 'drop' : t.icon ?? 'dot'))) : h('span.pic.only', t.icon === 'fuel' ? h('i.drop') : icon(t.icon ?? 'dot')), h('span.what', p && h('bdi.who', name === 'you' ? 'You' : name), p && ' ', h('span', text)), t.back ? h('button.btn.small', { onclick: e => { e.stopPropagation(); this.gone(t); this.s.sound('tap'); this.s.settings.do('hello'); this.s.office.wave(t.who) } }, icon('hello'), 'Wave back') : t.answer ? h('button.btn.small', { onclick: e => { e.stopPropagation(); this.gone(t); this.s.waitCard.show(t.wait) } }, 'Answer') : t.act ? h('button.btn.small', { onclick: e => { e.stopPropagation(); t.act[1]() } }, t.act[0]) : t.xp ? h('b.xp', { class: t.xp < 0 ? 'bad' : '' }, signed(t.xp), t.mine ? coin() : inHouse() ? null : h('i.drop')) : null)
  }
  gone(t) { this.list = this.list.filter(q => q !== t); this.draw() }
  drop(id) { const t = this.list.find(q => q.id === id); if (t) this.gone(t) }
  draw() {
    const { el } = this, keep = new Set(this.list.map(t => String(t.ids?.[0] ?? t.id))); for (const c of [...el.children]) if (!keep.has(c._key) && !c._going) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px) scale(.96)' }], 200)
    const had = new Set([...el.children].map(c => c._key)); fill(el, this.list.map(t => this.line(t))); for (const c of el.children) if (!had.has(c._key)) move(c, [{ opacity: 0, transform: 'translateY(26px) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 480 })
  }
}
