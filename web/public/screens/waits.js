// SPDX-License-Identifier: Apache-2.0
// Somebody waits for me: who, what they ask, since when, what it costs. Yes, no, or a few words; then a stamp comes down, and
// the next one steps forward. Y, N and W answer at once; Enter alone never says yes, because no button has the keys at first.
import { joined } from '../link/who.js'
import { bdi, fill, h, holdKeys, icon, leave, line, live, move } from './dom.js'
import { bust, face, hueOf } from './face.js'
import { hourglass } from './money.js'
import { card as pingCard } from './ping.js'
import { toll } from './sums.js'
import { ago, num } from './words.js'
const KIND = { question: 'A question', ask: 'A question', review: 'A review', review_requested: 'A review', approval: 'Needs your OK', proof: 'A proof', task: 'A task' }
export class WaitCard {
  constructor(s) { this.s = s; this.el = h('div.wait-card', { hidden: true }); this.id = null; this.drafts = new Map(); this.bodies = new Map() }
  // (what I wait for lies on the same place: the card with the two pings, ping.js)
  get list() { const { waits } = this.s.office; return (this.asks ? waits?.asked : waits?.mine) ?? [] } get wait() { return this.list.find(w => w.id === this.id) ?? null } get shown() { return !!this.id && !this.leaving }
  toggle(id) { if (this.id === id) this.hide(); else this.show(id) }
  /** The card that nobody asked for: it opens by itself only where one looks at a floor or at the whole house, never over something else that is open. → did it open? */
  offer(id) { if (this.shown || !this.free) return false; this.show(id); return this.shown }
  // (a room of one's own: home/ui.js; the doors before it shut before it is open)
  get free() { const { s } = this, rooms = s.ui; return !s.stack.length && !s.filming && !s.moments.now && !s.itemCard.id && !s.tv && !rooms?.homes.on && rooms?.doors.hidden !== false }
  show(id, from = 0) {
    const { waits } = this.s.office; this.asks = !!id && !!waits?.asked.some(w => w.id === id) && !waits.mine.some(w => w.id === id); id ??= (this.list.find(w => w.choices.length) ?? this.list[0])?.id; if (!id || !this.list.some(w => w.id === id)) return; const { s } = this; if (s.stack.length) s.shut(); this.leaving = false; const same = this.id === id; this.id = id; this.error = ''; this.writing = !this.asks && (!!this.drafts.get(id) || !this.wait.choices.includes('yes') && this.wait.choices.includes('message')); this.stamped = null; this.read(this.wait); s.sound('open'); this.draw(); if (same) return
    const card = live(this.el); move(card, [{ opacity: 0, transform: from ? `translateX(${from * 60}px) rotate(${from * 3}deg)` : 'translate(-60px, -20px) scale(.9)' }, { opacity: 1, transform: 'none' }], { ms: 560 }); (s.input !== 'touch' && card.querySelector('textarea') || card).focus({ preventScroll: true }); s.soon()
  }
  hide() { if (!this.id) return; this.id = null; this.s.sound('close'); const c = live(this.el); if (c) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(-40px, -10px) scale(.95)' }], 180).then(() => { if (!this.id) this.el.hidden = true }); this.s.home(); this.s.soon() }
  // the whole text of a question on the board: the list only says its title
  async read(w) { if (this.asks || !w?.thread || this.bodies.has(w.id)) return; this.bodies.set(w.id, null); try { const t = await this.s.link.board.get(w.thread); this.bodies.set(w.id, t.thread ?? t) } catch { this.bodies.delete(w.id) } this.draw() }
  // (a tool's own words for a review are its number and the title once more)
  text(w) { const t = this.bodies.get(w.id), body = (t?.body ?? w.text ?? '').trim(); return !body || body === w.title ? '' : w.ref && body.startsWith(`Review ${w.ref}: `) ? w.ref : body }
  step(way) { const l = this.list, i = l.findIndex(w => w.id === this.id); if (l.length < 2) return; this.s.sound('tap'); this.show(l[(i + way + l.length) % l.length].id, way) }
  // ---- the answer
  // While it is on its way nothing else on the card counts, and one may close it or look at the next one: the answer goes on alone.
  async answer(choice, button) {
    const { s } = this, w = this.wait, deed = `wait ${w?.id}`; if (!w || s.once.has(deed)) return; const text = this.drafts.get(w.id) ?? '', name = s.folk.name(w.from), here = () => this.id === w.id
    if (choice === 'message' && !text.trim()) { this.error = 'Write a few words first.'; this.draw(); this.el.querySelector('textarea')?.focus(); return }
    // (the wait is gone from the list the moment the office took the answer, so the card keeps its own copy until it left)
    this.error = ''; s.hud.from(this.el.querySelector('.stamp-place') ?? this.el); this.kept = w; const r = await s.ask_(deed, button, () => s.office.answer ? s.office.answer(w.id, choice, text) : s.office.waits.answer(w.id, choice, text), { no: e => { if (here()) this.error = e.message; else s.toast({ icon: 'close', tone: 'bad', raw: true, text: [`Your answer to `, bdi(this.plain(name)), ` did not go: ${e.message}`] }) } })
    if (!r.ok) { if (this.kept === w) this.kept = null; if (here()) { this.draw(); move(live(this.el), [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { ms: 380, ease: 'linear' }) } return }
    this.drafts.delete(w.id); s.first.did('answer'); if (here()) { this.stamp(choice, name); s.hud.from(this.el); await new Promise(ok => setTimeout(ok, 950)) } else s.toast({ icon: 'check', tone: 'good', raw: true, text: ['You answered ', bdi(this.plain(name)), '.'] }); if (this.kept === w) this.kept = null; if (!here()) return s.soon()
    const left = this.list.filter(q => q.id !== w.id), next = left.find(q => q.choices.length) ?? left[0]; this.id = null; await leave(live(this.el), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-60px) rotate(-3deg)' }], 240); if (this.id) return
    if (next) this.show(next.id, 1); else { this.el.hidden = true; s.home(); if (!this.list.length && s.first.on !== 'build') s.toast({ icon: 'check', tone: 'good', raw: true, text: 'Nobody waits for you any more.' }) } s.soon()
  }
  // (whoever has just answered has nothing more to write)
  write() { const { id } = this; if (this.stamped === id || this.s.once.has(`wait ${id}`)) return; this.writing = true; this.draw(); this.el.querySelector('textarea')?.focus() }
  stamp(choice, name) {
    const say = { yes: 'Yes!', no: 'No', message: 'Sent' }[choice], card = live(this.el), place = card.querySelector('.stamp-place'), el = h('div.stamp', { class: choice, role: 'status' }, h('span', say), h('small', line`to ${name}`)); place?.append(el); this.stamped = this.id; card.classList.add('done'); this.s.sound('stamp', choice)
    move(el, [{ opacity: 0, transform: 'rotate(-3deg) scale(2.6)' }, { opacity: 1, transform: 'rotate(-9deg) scale(.94)', offset: 0.55, easing: 'ease-out' }, { opacity: 1, transform: 'rotate(-9deg) scale(1)' }], { ms: 330, ease: 'cubic-bezier(.6,0,.9,.4)', keep: true }).then(() => { move(card, [{ transform: 'none' }, { transform: 'translateY(5px) rotate(.5deg)' }, { transform: 'none' }], { ms: 260, ease: 'ease-out' }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, d = h('i.dust', { class: choice }); place?.append(d); move(d, [{ transform: 'translate(-50%, -50%) scale(1)', opacity: 0.9 }, { transform: `translate(calc(-50% + ${Math.cos(a) * 120}px), calc(-50% + ${Math.sin(a) * 58}px)) scale(.2)`, opacity: 0 }], { ms: 520, ease: 'cubic-bezier(.1,.7,.4,1)' }).then(() => d.remove()) } })
  }
  // ---- drawing
  draw() {
    const { s } = this, w = this.wait ?? (this.kept?.id === this.id ? this.kept : null); if (!this.id || !w || s.tv) { if (this.id && !w) { this.id = null; const c = live(this.el); if (c) leave(c).then(() => { if (!this.id) this.el.hidden = true }) } return } if (this.stamped === this.id) return
    if (this.asks) { this.el.hidden = false; holdKeys(this.el, () => fill(this.el, pingCard(this, w))); return }
    const p = s.folk.of(w.from), name = s.folk.name(p ?? w.from), t = toll(w.cost, s.link.feed.office.rules?.waits), l = this.list, i = l.findIndex(q => q.id === w.id), owner = p?.owner && s.folk.of(p.owner), can = c => w.choices.includes(c), text = this.text(w), draft = this.drafts.get(w.id) ?? '', forAgent = !w.to?.includes(s.link.me) && w.to?.length ? s.folk.of(w.to[0]) : null, cap = k => s.input === 'keys' && h('kbd', { 'aria-hidden': 'true' }, k)
    this.el.hidden = false; holdKeys(this.el, () => fill(this.el, h('section.card.glass', { key: 'card', role: 'dialog', 'aria-labelledby': 'wait-title', class: t.phase, tabindex: '-1', style: { '--hue': p ? hueOf(p) : '#8a7cad' }, onkeydown: e => this.key(e) },
      h('div.who', bust(p, { mood: t.phase === 'free' ? 'neutral' : 'oops', flip: true }), h('div', h('h2#wait-title', line`${name} waits for you`), h('p.sub', KIND[w.kind] ? `${KIND[w.kind]} · ` : '', joined(s.link.feed) ? '' : 'opened ', ago(w.since, s.link.now), w.pings.length ? ` · pinged you ${ago(w.pings.at(-1).at, s.link.now)}` : '', owner ? line` · works for ${s.folk.name(owner)}` : '', forAgent ? line` · asked ${s.folk.name(forAgent, true)}` : ''))),
      l.length > 1 && h('div.pages', h('button.knob', { 'aria-label': 'The one before', onclick: () => this.step(-1) }, icon('back')), h('span.num', `${num(Math.max(0, i) + 1)} of ${num(l.length)}`), h('button.knob', { 'aria-label': 'The next one', onclick: () => this.step(1) }, icon('next'))), h('button.knob.shut', { 'aria-label': 'Close', onclick: () => this.hide() }, icon('close')),
      h('div.stamp-place', h('blockquote.says', { tabindex: text.length > 260 ? '0' : null }, h('p.ask', { dir: 'auto' }, w.title), text && h('p.more', { dir: 'auto' }, text))), t.line && h('p.toll', { class: t.phase }, hourglass(t), h('span', t.line)), this.error && h('p.error', { role: 'alert' }, this.error),
      this.writing ? h('div.write', h('textarea', { rows: '3', maxlength: '1000', placeholder: `A few words to ${this.plain(name)}`, 'aria-label': `Your answer to ${this.plain(name)}`, 'data-first': true, dir: 'auto', value: draft, oninput: e => { this.drafts.set(w.id, e.target.value) }, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.answer('message', this.el.querySelector('.send')) } } }), h('div.acts', can('yes') && h('button.btn.dark', { key: 'back', onclick: () => { this.writing = false; this.draw() } }, icon('back'), 'Back'), h('button.btn.send', { key: 'send', onclick: e => this.answer('message', e.currentTarget) }, icon('send'), 'Send it')))
        : can('yes') || can('no') ? h('div.acts', can('yes') && h('button.btn.good.big', { key: 'yes', 'data-first': true, onclick: e => this.answer('yes', e.currentTarget) }, icon('yes'), 'Yes', cap('Y')), can('no') && h('button.btn.bad.big', { key: 'no', onclick: e => this.answer('no', e.currentTarget) }, icon('no'), 'No', cap('N')), can('message') && h('button.btn.dark.big', { key: 'words', onclick: () => this.write() }, icon('pen'), 'Write', cap('W')))
          : !joined(s.link.feed) && w.url ? [h('div.acts', { key: 'there' }, h('a.btn.good.big', { 'data-first': true, href: w.url, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Open it')), h('p.note', 'Answer it there. This office looks again every few minutes.')]
          : w.url ? [h('div.acts', { key: 'there' }, h('a.btn.good.big', { 'data-first': true, href: w.url, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), `${w.kind === 'review' ? 'Review it' : 'Answer it'}${/^https:\/\/github\.com\//.test(w.url) ? ' on GitHub' : ''}`)), h('p.note', 'The office sees it by itself, and they go back to work.')]
          : h('p.note', 'This one is answered where it was asked. The office sees it there, and they go back to work.'),
      h('div.links', w.thread && h('button.text-btn', { key: 'thread', onclick: () => { const id = w.thread; this.hide(); s.show('thread', { id }, { root: true }) } }, icon('board'), 'Open the thread'), w.url && !w.thread && w.choices.length > 0 && joined(s.link.feed) && h('a.text-btn', { key: 'url', href: w.url, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Open it'), p && h('button.text-btn', { key: 'person', onclick: () => { this.hide(); s.show('person', { id: p.id }, { root: true }) } }, face(p, { size: 'xs', badge: false }), h('span', line`About ${name}`))))))
  }
  // one key is enough (on a keyboard that writes other letters: the key at the same place)
  key(e) {
    if (e.target.matches('textarea, input') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '', b = { y: '.acts .good', n: '.acts .bad', w: '.acts .dark' }[k], el = b && !this.writing && this.el.querySelector(b); if (el) { e.preventDefault(); el.click() }
  }
  plain(name) { return typeof name === 'string' ? name : name.textContent }
}
