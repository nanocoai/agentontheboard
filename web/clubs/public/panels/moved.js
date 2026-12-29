// SPDX-License-Identifier: Apache-2.0
// "I moved": one tells the club. Minutes on a dial, what it was, which day; a photo and a word if one likes. Then the ticket says
// honestly what happens now: it counts, or somebody of the club says yes first. What one told last time stands there again, so that
// the usual case is: open, look, tell.
import { bdi, h, icon, move } from '../screens/dom.js'
import { bump, coin, fly, roll } from '../screens/money.js'
import { KINDS } from '../club/club.js'
import { Card, head, live } from './card.js'
import { Dial, Reel } from './dial.js'
import { small } from './photo.js'
import { pin } from './signs.js'
import { stamped, ticket } from './ticket.js'
import { count, dayName, num, weekday, worth, DAY } from './words.js'
const KEY = 'aob.club.told', QUICK = [20, 30, 45, 60, 90], old = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
// my tickets that still wait: those that count already stay in the list for a while
export const open = club => club.told.filter(t => ['held', 'checking'].includes(t.state ?? 'held'))
export class Moved extends Card {
  constructor(s, data) {
    super(s, data); const { club, sport } = s, was = old(), first = [...new Set([sport, ...(was.kinds ?? []), 'running', 'walking', 'cycling', 'strength', 'swimming', ...Object.keys(KINDS)])].filter(k => KINDS[k] && k !== (sport === 'padel' ? 'soccer' : 'padel')); this.was = was
    this.date = club.day(); this.kind = KINDS[was.kinds?.[0]] ? was.kinds[0] : sport; this.minutes = 0; this.text = ''; this.photo = null; this.done = null
    this.dial = new Dial({ sport, value: this.start ?? was.minutes ?? 45, turned: (n, from) => this.spun(n, from) }); this.reel = new Reel({ label: 'What was it?', items: first.map(id => ({ id, name: KINDS[id], art: pin(id) })), value: this.kind, turned: id => { this.kind = id; s.sound('tick'); this.soon() } })
    club.days(7).then(l => { this.had = l; this.aim(); this.soon() })
  }
  get title() { const d = this.done; return !d ? 'I moved' : d.state === 'approved' ? 'It counts!' : d.state === 'checking' ? 'One moment' : d.state === 'rejected' ? 'Not this time' : 'Told!' } get sign() { return 'moved' } get look() { return this.done ? 'told' : '' }
  close() { this.photo?.free(); clearInterval(this.timer) }
  drawn() { this.reel.ready() }
  focus(el) { return this.done ? el.querySelector('[data-first]') : this.s.input === 'touch' ? null : this.dial.el }
  // ---- what it brings: a day holds only so much
  day(date = this.date) { const { today } = this.club.moved(); return date === today.date ? today : { ...today, ...(this.had?.find(d => d.date === date) ?? { counted: 0, active: false }) } }
  get per() { return this.club.office.rules?.sport?.per_minute ?? 1 }
  gain(n = this.minutes) { const d = this.day(); return Math.min(worth(this.club, n), Math.max(0, d.cap - d.counted) * this.per) }
  // the lamp on the dial: so many minutes close the ring of this day
  aim() { const d = this.day(), one = worth(this.club, 1000) / this.per / 1000 || 1; this.need = d.active ? null : Math.ceil((d.goal - d.counted) / one); this.dial.lamp(this.need) }
  spun(n, from) { this.minutes = n; const { s } = this; if (!this.dial) return // (for people who like it calm it stands on its number before it is even here)
    if (this.need && from < this.need && n >= this.need && this.dial.held) { s.sound('spark'); navigator.vibrate?.(12) } else if (Math.floor(n / 5) !== Math.floor(from / 5)) { s.sound('tick'); if (this.dial.held && s.input === 'touch') navigator.vibrate?.(4) } this.soon() }
  word() {
    const d = this.day(), day = dayName(this.date, this.club.day()), mine = day === 'Today' ? 'your ring of today' : day === 'Yesterday' ? 'your ring of yesterday' : `your ring of ${day}`, full = d.cap - d.counted <= 0
    return full ? `${day === 'Today' ? 'Today' : day} is full: everything that counts is in.` : this.need && this.minutes < this.need ? [h('b', num(this.need)), ` close ${mine}.`] : this.need ? `This closes ${mine}.` : worth(this.club, this.minutes) > (d.cap - d.counted) * this.per ? `${num(d.cap)} minutes count on one day.` : 'Every minute makes your robot stronger.'
  }
  // ---- the panel
  draw() { return this.done ? this.answer() : [
    h('div.dial-box', { key: 'dial' }, live(this.dial), h('span.dial-coins', { key: 'coins', 'aria-hidden': 'true' }, coin(), roll(this.gain()))), h('p.dial-word', { key: 'word', 'aria-live': 'polite' }, this.word()),
    h('div.picks.quick', { key: 'quick', 'aria-label': 'Minutes' }, QUICK.map(n => h('button.pick', { key: n, class: this.minutes === n ? 'on' : '', 'aria-label': count(n, 'minute'), onclick: () => this.dial.set(n, 520) }, num(n)))),
    live(this.reel), this.days(), h('p.hint', { key: 'app' }, pin('phone'), h('span', 'Minutes from the phone app count by themselves, and in full.'))] }
  days() {
    const { club } = this, today = club.day(), l = [...club.open_days].reverse(); if (l.length < 2) return null
    return h('div.week', { key: 'week', role: 'radiogroup', 'aria-label': 'Which day was it?' }, l.map(d => { const on = d === this.date, had = d === today ? club.moved().today : this.had?.find(q => q.date === d); return h('button.day', { key: d, role: 'radio', 'aria-checked': String(on), 'aria-label': `${dayName(d, today)}${had?.active ? ', an active day' : ''}`, class: `${on ? 'on' : ''} ${had?.active ? 'active' : had?.counted ? 'some' : ''}`, onclick: () => { this.date = d; this.aim(); this.s.sound('tick'); this.soon() } }, h('i.day-lamp'), h('span', d === today ? 'Today' : weekday(Date.parse(d) / DAY, 'short'))) }))
  }
  // the big button, and beside it a photo and a word for whoever likes: a photo often makes it count at once
  send() {
    const { photo, s } = this; return h('div.send', { key: 'send' }, h('input.vh#moved-photo', { key: 'file', type: 'file', accept: 'image/*', tabindex: '-1', 'aria-hidden': 'true', onchange: e => this.pick(e.currentTarget) }),
      photo ? h('button.add.print', { key: 'print', 'aria-label': 'Take the photo away', onclick: () => { this.photo.free(); this.photo = null; s.sound('tap'); this.soon() } }, h('img', { src: photo.url, alt: '' }), h('i', icon('close'))) : h('button.add', { key: 'photo', class: this.reads ? 'busy' : '', 'aria-label': 'Add a photo', title: 'Add a photo', onclick: () => s.el.querySelector('#moved-photo')?.click() }, pin('photo')),
      h('button.add', { key: 'word', class: this.writes ? 'on' : '', 'aria-label': 'Say a word about it', title: 'Say a word about it', 'aria-expanded': String(!!this.writes), onclick: () => { this.writes = !this.writes; s.sound('tap'); s.redraw(); s.side.querySelector('.foot textarea')?.focus() } }, pin('board')),
      h('button.go.tall', { key: 'tell', onclick: e => this.tell(e.currentTarget) }, h('span', 'Tell the club')))
  }
  async pick(input) { const file = input.files?.[0]; input.value = ''; if (!file) return; const { s } = this; this.reads = true; this.soon(); try { const p = await small(file); this.photo?.free(); this.photo = p; s.sound('photo') } catch (e) { s.toast({ sign: 'photo', text: e.said ? e.message : 'This picture did not work. Try another one.' }) } this.reads = false; this.soon() }
  foot() {
    if (this.done) return [h('button.go.wide.tall', { key: 'done', 'data-first': true, onclick: () => this.s.shut() }, 'Done'), h('button.soft.wide', { key: 'more', onclick: () => this.afresh() }, 'Tell of something else')]
    return [h('p.foot-say', { key: 'say' }, this.photo ? 'With a photo it often counts at once.' : this.club.alone ? 'The first friend who joins can say yes to it.' : 'A teammate’s yes makes it count.'), this.writes && h('textarea.field', { key: 'text', rows: 2, maxlength: 2000, dir: 'auto', placeholder: 'How was it?', 'aria-label': 'A word about it', value: this.text, oninput: e => { this.text = e.currentTarget.value } }), this.send()]
  }
  // ---- telling, and what happens then
  async tell(button) {
    this.dial.rest(); const { s, club, minutes, kind, date, text, photo } = this, coins = this.gain(), said = { minutes, kind, date, coins }; if (!club.can('reply') && club.state === 'signed-out') return club.link.signIn()
    const r = await s.ask('moved', button, () => club.tellClub({ minutes, kind, date, text, photo: photo?.data })); if (!r.ok || r.again) return
    try { localStorage.setItem(KEY, JSON.stringify({ minutes, kinds: [kind, ...(this.was.kinds ?? []).filter(k => k !== kind)].slice(0, 5) })) } catch {}
    s.settings.do('moved'); this.photo?.free(); this.photo = null; this.done = { ...said, thread: r.thread, state: r.state, why: r.why, photo: !!photo, coins }; if (!this.atop) { if (r.state !== 'approved') s.toast({ sign: 'moved', text: 'Told! The club has it.' }); return } s.say(this.title); s.redraw(); s.body.scrollTop = 0; this.arrive(); clearInterval(this.timer); if (r.state === 'checking') this.timer = setInterval(() => this.look_(), 4000)
  }
  arrive() { const { s, done } = this, t = s.side.querySelector('.ticket'); if (!t) return; move(t, [{ transform: 'translateY(-60%) rotate(-9deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 720 }); s.sound('paper'); if (done.state === 'approved') setTimeout(() => this.counts(), 520) }
  counts() { const { s, done } = this, t = s.side?.querySelector('.ticket'); if (!t) return; stamped(t, s).then(() => { const to = s.hud.el.querySelector('.tank'); if (to && !s.upright) fly(s.fx, t.querySelector('.stamp'), to, 5, { kind: 'glint', size: 24, land: () => bump(to, 0.3) }) }); s.hud.from = t; setTimeout(() => { s.hud.from = null }, 4000); s.say(`${count(done.coins, 'coin')} are yours.`) }
  // the photo is being looked at: the feed says when it is decided
  look_() { const { done, club } = this; if (done?.state !== 'checking') return clearInterval(this.timer); const w = club.told.find(t => t.thread === done.thread); this.be(w ? w.state ?? 'checking' : done.seen ? 'approved' : 'checking'); if (w) done.seen = true }
  be(state) { const { done, s } = this; if (!done || done.state === state) return; done.state = state; s.redraw(); if (state === 'approved') this.counts() }
  news(names) { if (names.has('moved') && this.done?.thread && this.done.state !== 'approved') { const w = this.club.told.find(t => t.thread === this.done.thread); if (w) { this.done.seen = true; if (w.state && w.state !== this.done.state) this.be(w.state) } else if (this.done.seen) this.be('approved') } }
  afresh() { this.done = null; this.text = ''; this.writes = false; clearInterval(this.timer); this.aim(); this.s.redraw(); this.s.body.scrollTop = 0; this.dial.el.focus({ preventScroll: true }) }
  answer() {
    const { club, done: d } = this, wait = open(club).length, coins = count(d.coins, 'coin'), others = club.players.filter(p => !p.me).sort((a, b) => b.here - a.here).slice(0, 5), here = others.filter(p => p.here).slice(0, 2)
    const text = { approved: [h('b', `${coins} ${d.coins === 1 ? 'is' : 'are'} yours`), club.sport === 'soccer' ? `, and ${count(d.coins, 'more seat')} in the stands ${d.coins === 1 ? 'is' : 'are'} taken.` : ', and the whale glows a little more.'], checking: ['Your photo is being looked at. You can close this, ', h('b', coins), ' come by themselves.'], rejected: 'This one does not count. Ask an admin on the board what was wrong with it.', held: [d.photo ? 'The photo needs a second look. ' : club.alone ? 'You are the first one here. ' : '', club.alone ? 'The first friend who joins can say yes, then ' : 'Now somebody of the club says yes, then ', h('b', coins), ` ${d.coins === 1 ? 'is' : 'are'} yours.`] }[d.state] ?? ''
    return [ticket(club, d, { state: d.state, key: 'mine' }), h('p.told-say', { key: 'say' }, text), d.state === 'held' && others.length ? h('div.told-who', { key: 'who' }, h('span.stack', others.map(p => head(p, { size: 's', mood: 'happy' }))), h('span', here.length ? [here.flatMap((p, i) => [i ? ' and ' : '', bdi(p.first)]), here.length === 1 ? ' is here now.' : ' are here now.'] : 'They see it when they come in.')) : null,
      wait > 1 || wait && d.state !== 'held' ? h('p.hint', { key: 'more' }, pin('board'), h('span', wait === 1 ? 'One ticket of yours waits for a yes.' : `${count(wait, 'ticket')} of yours wait for a yes.`)) : null]
  }
}
