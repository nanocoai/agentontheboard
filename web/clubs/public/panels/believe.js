// SPDX-License-Identifier: Apache-2.0
// "Do you believe it?": the tickets of the others, one after the other from a pile, the photo big. My yes is the stamp that comes
// down on it. Whoever is not sure writes a word, which goes to the board. Nobody is refused here: a ticket that nobody believes
// leaves by itself after some days.
import { bdi, h, leave, move } from '../screens/dom.js'
import { burst, fly } from '../screens/money.js'
import { Card, body, head } from './card.js'
import { pin } from './signs.js'
import { stamped, ticket } from './ticket.js'
import { cap, count, few, worth } from './words.js'
const wait = ms => new Promise(ok => setTimeout(ok, ms))
export class Believe extends Card {
  constructor(s, data) { super(s, data); this.past = new Set(); this.glad = []; this.turn(this.thread) }
  get title() { return this.now ? 'Do you believe it?' : this.glad.length ? 'Thank you!' : 'All seen' } get sign() { return 'clap' }
  get left() { return this.club.waiting.filter(w => !this.past.has(w.thread)) }
  extra() { const n = this.now ? this.left.filter(w => w.thread !== this.now.thread).length : 0; return n ? h('span.more', { 'aria-label': `${few(n)} more` }, this.s.phone ? `+${n}` : `${few(n)} more`) : null }
  again(data) { if (!this.done && this.now?.thread !== data.thread) this.turn(data.thread) }
  close() { this.photo?.free(); this.photo = null; this.near?.remove(); this.shut = true }
  escape() { const had = !!this.near; this.whole(false); return had }
  // the next one of the pile, with its photo and its words
  turn(thread) {
    const l = this.left, w = this.now = l.find(w => w.thread === thread) ?? l[0] ?? null, mine = () => !this.shut && this.now === w; this.photo?.free(); Object.assign(this, { photo: null, lost: false, said: '', text: '', asks: false, done: null }); if (!w) return
    if (w.photo) this.club.photo(w.thread).then(p => { if (!mine()) return p?.free(); this.photo = p; this.lost = !p; this.soon() })
    this.club.link.board?.get(w.thread).then(t => { if (mine() && t?.body) { this.said = t.body.trim(); this.soon() } }, () => {})
  }
  draw() {
    const { now: w, club, done } = this; if (!w) return this.end(); const p = club.person(w.person)
    return [h('div.claim', { key: `claim ${w.thread}`, class: w.photo ? 'with' : '' }, w.photo ? this.snap(p) : h('span.claim-by', { key: 'by' }, body(p, { mood: done ? 'joy' : 'happy' })),
      h('div.claim-say', { key: 'say' }, w.photo && head(p, { mood: done ? 'joy' : 'happy' }), h('b.big', bdi(p.first)), this.said && h('p.bubble', { dir: 'auto' }, this.said)),
      h('div.claim-pile', { key: 'pile' }, this.left.some(q => q.thread !== w.thread) && h('i.pile', { key: 'under', 'aria-hidden': 'true' }), ticket(club, { ...w, person: null }, { state: done ? 'approved' : 'ask', key: 'ticket' })))]
  }
  snap(p) { const { photo, lost } = this; return photo ? h('button.snap', { key: 'snap', 'aria-label': `The photo from ${p.first}, as large as the window`, onclick: () => this.whole(true) }, h('img', { src: photo.url, alt: '' })) : h('span.snap.empty', { key: 'snap', class: lost ? '' : 'busy' }, pin('photo'), lost && h('small', 'The photo did not come.')) }
  // the photo alone, as large as the window
  whole(on) { this.near?.remove(); this.near = null; if (!on || !this.photo) return; const { s } = this, shut = () => { this.whole(false); s.side?.querySelector('.snap')?.focus() }; this.near = h('button.whole', { 'aria-label': 'Back', 'data-keys': true, onclick: shut, onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); shut() } } }, h('img', { src: this.photo.url, alt: '' })); s.el.append(this.near); this.near.focus(); move(this.near, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { ms: 320, ease: 'ease-out' }) }
  foot() {
    const { now: w, s, done } = this; if (!w) return [h('button.go.wide.tall', { key: 'end', 'data-first': true, onclick: () => s.shut() }, 'Done')]; if (done) return [h('p.told-say', { key: 'said', role: 'status' }, done)]
    const yes = h('button.go.wide.tall', { key: 'yes', 'data-first': true, onclick: e => this.yes(e.currentTarget) }, h('span', 'Yes, I believe it')), { first } = this.club.person(w.person)
    return this.asks ? [h('textarea.field', { key: 'text', rows: 2, maxlength: 2000, dir: 'auto', placeholder: `Write ${first} a word`, 'aria-label': `A word to ${first}`, value: this.text, oninput: e => { this.text = e.currentTarget.value } }), h('div.deeds', { key: 'deeds' }, h('button.soft.tall', { key: 'only', onclick: e => this.only(e.currentTarget) }, h('span', 'Only send it')), yes)]
      : [yes, h('button.link', { key: 'word', onclick: () => { this.asks = true; s.redraw(); s.side.querySelector('.foot textarea')?.focus() } }, 'Not sure? Write a word first')]
  }
  // a word without a yes: it stands on the board, and the ticket waits on
  async only(button) { const { s, club, now: w } = this, text = this.text.trim(); if (!text) return s.side.querySelector('.foot textarea')?.focus(); const r = await s.ask(`word ${w.thread}`, button, () => club.word(w.thread, text)); if (!r.ok || r.again) return; const p = club.person(w.person); s.toast({ sign: 'board', who: p.id, text: 'reads it on the board.' }); this.past.add(w.thread); if (!this.shut) this.on() }
  async yes(button) { const { s, club, now: w } = this, r = await s.ask(`yes ${w.thread}`, button, () => club.approve(w.thread, this.text.trim() || undefined)); if (r.again || this.now !== w) return; if (this.shut) { if (r.ok) s.toast({ who: w.person, text: 'has your yes.' }); return } if (r.ok) { this.glad.push(w.person); this.counts(w) } else if (!club.waiting.some(q => q.thread === w.thread)) this.on() }
  // somebody else was faster
  news(names) { const { now: w, club } = this; if (!names.has('moved') || this.done) return; if (!w) { if (this.left.length) { this.turn(); this.come() } } else if (!this.s.once.has(`yes ${w.thread}`) && !club.waiting.some(q => q.thread === w.thread)) this.counts(w, 'Somebody was faster. It counts already.') }
  async counts(w, other) {
    const { s, club } = this, p = club.person(w.person), d = club.moved(w.person).today, n = Math.min(worth(club, w.minutes, w.photo ? 'photo' : 'peer'), d.date === w.date ? Math.max(0, d.cap - d.counted) : Infinity); this.past.add(w.thread)
    this.done = other ?? [h('b', n ? count(n, 'coin') : 'Bravo'), ' for ', bdi(p.first), club.sport === 'soccer' ? ', and the stands get fuller.' : ', and the whale glows a little more.']; s.redraw(); const t = s.side?.querySelector('.ticket'), sign = s.side?.querySelector('.head-pin .pin'), to = s.spot({ person: w.person }) ?? s.hud.el.querySelector('.tank')
    await stamped(t, s); if (this.shut) return; s.sound('clap'); move(sign, [0, 1, 0, 1, 0, 1, 0].map(k => ({ transform: k ? 'scale(1.22) rotate(-9deg)' : 'none' })), { ms: 760, ease: 'ease-in-out' }); const mark = t?.querySelector('.stamp'); burst(s.fx, mark, 16, 100); if (mark && to) fly(s.fx, mark, to, 6, { kind: 'glint', size: 24 })
    await wait(1700); if (!this.shut && this.now === w) this.on()
  }
  // this one flies off the pile, the next one lies there
  on() { const { s } = this, old = s.side?.querySelector('.claim'); if (old) { const r = old.getBoundingClientRect(), c = old.cloneNode(true); for (const [k, v] of [['left', r.x], ['top', r.y], ['width', r.width]]) c.style[k] = `${v}px`; c.classList.add('off'); c._going = false; s.fx.append(c); leave(c, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-46vw, -34vh) rotate(-24deg) scale(.5)', opacity: 0 }], 460) } this.turn(); this.come() }
  come() { const { s } = this; s.redraw(); s.sound('paper'); const el = s.side?.querySelector('.claim, .cheers'); move(el, [{ transform: 'translateY(2.5rem) rotate(2.4deg) scale(.93)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { ms: 620 }); if (s.input !== 'touch') s.side?.querySelector('[data-first]')?.focus({ preventScroll: true }) }
  end() {
    const { club, s } = this, glad = [...new Set(this.glad)].map(id => club.person(id)); if (!glad.length) return h('div.empty', { key: 'none' }, pin('clap'), h('b', 'Nobody waits for a yes.'), h('span', 'When somebody tells the club what they moved, it comes to you.'))
    return [h('div.cheers', { key: 'cheers', class: `n${Math.min(3, glad.length)}` }, glad.slice(0, 3).map(p => h('span', { key: p.id }, body(p, { mood: 'joy' })))), h('p.told-say', { key: 'say' }, glad.length === 1 ? [bdi(glad[0].first), ' is happy that you were quick.'] : `${cap(few(glad.length))} people are happy that you were quick.`)]
  }
}
