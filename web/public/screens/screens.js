// SPDX-License-Identifier: Apache-2.0
// Everything that is text and buttons. It knows the world only as `office` (web/DESIGN.md, "The office for the screens"):
//   const screens = new Screens(office).open()        after the line is open; the page needs nothing else
//   screens.busy          true while somebody types or a panel holds the keys: the world then takes no keys and no controller
//   screens.free          { x, y, w, h }: the part of the window (CSS points) that no panel covers, for whoever aims a camera
//   screens.show('board') one of: people person ask market board thread score flight news settings places steps
//   screens.shut()        closes what is open               screens.toast({ icon, text, who, tone })
//   screens.moment({ title, text, sign, tone, ms })         big words in the middle for a great moment
// What the world may do for the screens, if it can: office.sound?.(name) for each thing one does (open close tap tick coin spend
// buy stamp send error level full launch land), office.use?.(n) when somebody presses the button on the screen instead of E.
import { Folk } from './people.js'
import { fill, h, holdKeys, icon, leave, listen, move } from './dom.js'
import { Once, colour, inkOn, readable, stalls } from './sums.js'
import { Settings } from './settings.js'
import { Hud } from './hud.js'
import { Pad } from './pad.js'
import { Toasts } from './toasts.js'
import { Moments } from './moments.js'
import { WaitCard } from './waits.js'
import { mates } from './for-agent.js'
import { ItemCard, itemPictures } from './item.js'
import { People, Person, Places } from './person.js'
import { Ask, Board, Thread, Threads } from './board.js'
import { Card, Market, Ware } from './shop.js'
import { Score, Why } from './score.js'
import { Countdown, Flight, Landing, Trip, flightOf } from './flight.js'
import { Build, Landed, Log } from './build.js'
import { World } from './world.js'
import { Ears } from './ping.js'
import { FirstSteps, Steps } from './first.js'
import { News } from './news.js'
import { Postcard } from './postcard.js'
import { choice, inHouse, visit } from './looks.js'
import { portraits } from './face.js'
import { Design, drops } from './looks-door.js'
import { Prefs } from './prefs.js'
import { MyRoom, enter, homeOf } from './home.js'
import { arrived } from './kits.js'
import { Ended } from './ended.js'
import { num, said } from './words.js'
// Another page that is made from these parts (its own class on top of Screens) says its own panels, parts and styles: the `get` lines
// at the top of the class. What it does not say is the Office's.
export const PANELS = { people: People, person: Person, places: Places, flight: Flight, trip: Trip, score: Score, why: Why, market: Market, ware: Ware, card: Card, board: Board, thread: Thread, ask: Ask, news: News, settings: Prefs, steps: Steps, postcard: Postcard, home: MyRoom, design: Design }
export const PARTS = { FirstSteps, Hud, Ended, Toasts, Moments, WaitCard, Countdown, Landing, ItemCard, Pad }
// (in the house everybody's points build floors; in the Tower they are the fuel of a flight)
export const HOUSE = { panels: { ...PANELS, flight: Build, score: World }, parts: { ...PARTS, Countdown: Log, Landing: Landed } }
export const STYLES = ['look.css', 'hud.css', 'panels.css', 'shop.css', ...inHouse() ? ['build.css'] : []].map(name => new URL(name, import.meta.url).href)
const TYPES = 'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable]'
const styled = styles => Promise.all(styles.map(href => { let l = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href === href); if (l?.sheet) return 0; return new Promise(ok => { const seen = l; l ??= h('link', { rel: 'stylesheet', href }); l.addEventListener('load', ok); l.addEventListener('error', ok); if (!seen) document.head.append(l); setTimeout(ok, 4000) }) }))
// what a button of a list belongs to, whatever stands on it now
const idOf = e => e._key ?? e.dataset?.id ?? e.closest('li')?._key ?? null
export class Screens {
  get panels() { return inHouse() ? HOUSE.panels : PANELS } get parts() { return inHouse() ? HOUSE.parts : PARTS } get styles() { return STYLES }
  constructor(office, { root = document.body, ask = new URLSearchParams(location.search) } = {}) {
    Object.assign(this, { office, link: office.link, root, ask, near: null, stack: [], drafts: {}, tv: ask.has('tv') && ask.get('tv') !== '0', loudly: ask.has('sound') }); this.folk = new Folk(this.link, !this.tv); this.settings = new Settings(this); this.threads = new Threads(this); this.once = new Once(); this.broken = new Set(); this.ways = new WeakMap() /* a panel → where one was in it when one went deeper */; office.screens = this; portraits(p => office.stage?.looks?.portrait?.(p)); this.input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'
  }
  open() {
    const { link, office, root, parts: P } = this; this.settings.start(); itemPictures(office.items ?? null)
    this.el = h('div.scr#screens', { class: this.tv ? 'tv' : '', lang: 'en', dir: 'ltr' }); this.first = new P.FirstSteps(this); this.hud = new P.Hud(this); this.ended = new P.Ended(this); this.toasts = new P.Toasts(this); this.moments = new P.Moments(this); this.waitCard = new P.WaitCard(this); this.countdown = new P.Countdown(this); this.landing = new P.Landing(this); this.itemCard = new P.ItemCard(this); this.pad = new P.Pad(this)
    this.veil = h('div.veil', { hidden: true, onpointerdown: () => this.shut() }); this.fx = h('div.fx', { 'aria-hidden': 'true' })
    this.el.append(this.hud.el, this.itemCard.el, this.veil, this.sides = h('div.sides'), this.waitCard.el, this.countdown.el, this.toasts.el, this.moments.el, this.fx, this.ended.el, this.voice = h('p.vh', { role: 'status', 'aria-live': 'polite' })); this.colours(); this.el.classList.add('wait')
    styled(this.styles).then(() => { this.el.classList.remove('wait'); this.draw(); this.hud.enter(); const room = this.ask.get('home'), desk = this.ask.get('desk'); if (room && homeOf(this, room)) enter(this, room) /* ?home=ada: somebody's room */; else if (desk && mates(link).some(p => p.id === desk)) this.show('market', { tab: 'desk', who: desk }) /* ?desk=beep: I build the desk of an agent of mine */ }); root.append(this.el)
    // what we listen to
    this.ears = new Ears(this); this.offs = [link.on('feed', names => { this.folk.look(); if (names.has('office')) this.colours(); if (names.has('homes')) arrived(this); this.hud.news(names); this.soon() }), link.on('event', e => { this.toasts.happened(e); this.stack.at(-1)?.happened?.(e) }), link.on('state', () => this.soon()), office.waits?.on('change', () => { this.ears.look(); this.soon() }), office.on('near', n => { this.near = n; if (n?.kind === 'sit') this.first.did('desk'); this.soon() }), office.on('seated', on => { if (on) this.first.did('desk') }), office.on('menu', () => this.panel ? this.back() : this.show('settings', {}, { root: true })), this.settings.on(k => this.tune(k)), office.on('use', n => this.use(n)), office.on('toast', t => this.toasts.add(t.icon === 'hello' && t.who && office.wave ? { ...t, back: true, long: 11_000 } : t)), office.on('where', w => { if (w?.shop) this.first.did('shop'); this.soon() }), office.on('flight', () => this.soon()), office.on('build', () => this.show('flight', {}, { root: true })), office.on('trying', i => { this.panel?.chosen?.(i); this.soon() })]
    this.keys = e => this.key(e); addEventListener('keydown', this.keys, true); for (const t of ['keydown', 'keyup', 'keypress']) listen(this.el, t, e => this.inside(e)); listen(this.el, 'click', e => { if (e.target.closest('button, a')) this.touched = performance.now() })
    this.pointers = e => this.by(e.pointerType === 'touch' ? 'touch' : 'keys'); addEventListener('pointerdown', this.pointers, true); this.sized = () => this.soon(); addEventListener('resize', this.sized); this.undrop = drops(this); this.timer = setInterval(() => { this.look(); if (!document.hidden) this.soon() }, 15_000); this.seen = () => { this.look(); if (!document.hidden) { this.toasts.later(); this.moments.go(); this.soon() } }; document.addEventListener('visibilitychange', this.seen); if (inHouse()) this.rides(); this.draw(); this.tune(); return this
  }
  // the house may have a hundred floors: a finger that stays on "up" or "down" goes on from floor to floor, faster and faster
  rides() { for (const e of ['up', 'down'].map(id => document.getElementById(id))) { if (!e) continue; let t = 0, n = 0; const stop = () => clearTimeout(t), on = () => { n++; e.click(); t = setTimeout(on, Math.max(70, 260 - n * 14)) }; e.addEventListener('pointerdown', () => { stop(); n = 0; t = setTimeout(on, 420) }); for (const w of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(w, stop); e.addEventListener('contextmenu', w => w.preventDefault()); e.addEventListener('click', w => { if (!w.isTrusted || !n) return; n = 0; w.stopImmediatePropagation() /* the press that held is over: it went far enough */ }, true) } }
  // Was somebody away? The page looks at the clock now and then; after a long gap (a hidden tab, a computer that slept) one is back.
  look() { const now = Date.now(); if (now - (this.looked ?? now) > 50_000) this.back_ = now; if (!document.hidden) this.looked = now }
  get away() { this.look(); return Date.now() - (this.back_ ?? 0) < 120_000 }
  // what the world takes from the settings, if it can: how loud, how fine
  tune(k) { const { settings: q, office } = this; if (!k || k === 'sound' || k === 'loud') office.loud?.(q.sound && !(this.tv && !this.loudly) ? q.loud / 100 : 0); if (!k || k === 'quality') office.quality?.(q.quality) }
  close() { for (const off of this.offs ?? []) off?.(); this.undrop?.(); removeEventListener('keydown', this.keys, true); removeEventListener('pointerdown', this.pointers, true); removeEventListener('resize', this.sized); document.removeEventListener('visibilitychange', this.seen); clearInterval(this.timer); this.pad.close(); this.el.remove() }
  // ---- how it looks: the office's own colour, and what one can read on it
  colours() { let c = colour(this.link.feed?.office?.theme?.accent); const s = document.documentElement.style, house = inHouse(); if (house && c === '#ff7a4a') c = '#c04f27'; s.setProperty('--accent', c); s.setProperty('--on-accent', inkOn(c)); if (house) { s.setProperty('--say-day', readable(c, '#f6ecdd')); s.setProperty('--say-evening', readable(c, '#453a30')) } }
  get phone() { return innerWidth < 700 || innerHeight < 520 } get upright() { return innerWidth < 700 && innerHeight > innerWidth }
  // panels come up from below where the window is higher than wide: phones, and tablets that stand
  get rises() { return this.upright || innerWidth < 1060 && innerHeight > innerWidth * 1.1 }
  // ---- drawing: once for all changes of a moment
  soon() { if (this.waiting) return; this.waiting = true; const go = () => { if (!this.waiting) return; this.waiting = false; this.draw() }; if (document.hidden) setTimeout(go, 200); else { requestAnimationFrame(go); setTimeout(go, 300) } }
  draw() {
    if (!this.link.feed) return this.hud.draw(); this.el.classList.toggle('phone', this.phone); this.el.classList.toggle('upright', this.upright); this.el.classList.toggle('rises', this.rises); this.el.dataset.input = this.input
    const f = flightOf(this); this.film(f?.phase === 'film'); for (const go of [() => this.landing.look(f), () => this.countdown.draw(), () => this.hud.draw(), () => this.itemCard.draw(), () => this.waitCard.draw(), () => this.redraw(), () => this.toasts.draw(), () => this.first.draw(), () => this.ended.draw()]) this.part(go); const { classList: c } = document.body; c.toggle('asked', !!(this.hud.shown.offer || this.first.key)); c.toggle('reads', !!this.side || this.waitCard.shown); this.named()
  }
  // one part that breaks never stops the others, and says once what it was
  part(go, other = null) { try { return go() } catch (e) { const t = String(e?.stack ?? e).slice(0, 600); if (!this.broken.has(t)) { this.broken.add(t); console.error(e) } return other } }
  // the tab of the browser says it too when somebody waits for me: people keep the office open behind their work
  named() { const n = this.tv ? 0 : this.office.waits?.mine?.length ?? 0, t = `${n ? `(${num(n)}) ` : ''}${this.link.feed.office.name}`; if (document.title !== t) document.title = t }
  // While the film of a flight runs nothing of this is to be seen, except what somebody writes just now. What is open without any
  // words in it closes: nobody wants the shop back in front of the first look at Mars.
  film(on) { const keep = on && this.written; this.el.classList.toggle('film', on); this.el.classList.toggle('keep', keep); if (on === this.filming) return; this.filming = on; if (on) this.moments.skip(); else { this.toasts.later(); this.moments.go(); this.first.from = performance.now(); setTimeout(() => this.soon(), 3300) } if (on && !keep) { this.waitCard.hide(); this.shut(); if (this.itemCard.held) this.itemCard.letGo() } for (const e of [this.hud.el, this.itemCard.el, this.toasts.el]) e.inert = on; if (on && !keep && this.el.contains(document.activeElement)) this.home() }
  get written() { return [this.side, this.waitCard.shown && this.waitCard.el].some(b => b && [...b.querySelectorAll('textarea, input:not([type=search])')].some(e => e.value.trim())) }
  // for who listens instead of looking
  say(text) { this.voice.textContent = ''; setTimeout(() => { this.voice.textContent = text }, 60) }
  sound(name, more) { if (this.settings.sound) this.office.sound?.(name, more) }
  by(input) { if (this.input === input) return; this.input = input; this.el.dataset.input = input; this.soon() }
  // ---- panels, one at a time: the newest on top, and the way back
  get panel() { return this.stack.at(-1) ?? null }
  show(name, data = {}, { root = false } = {}) {
    if (name === 'market' && data.shop === 'scoredesk') [name, data] = ['score', {}]; if (name === 'home') this.first.did('room'); const P = this.panels[name]; if (!P || P.instead?.(this, data) /* (whoever has a room of their own goes in) */) return null; if (name === 'market' && !stalls(this.link.feed).length) { this.toast({ icon: 'market', text: 'The shops are closed in this office.' }); return null } const was = this.panel, p = new P(this, data); p.name = name; if (was && was.key === p.key && was.name === name) { was.again?.(data); this.redraw(); return was }
    if (was) this.ways.set(was, { scroll: this.body?.scrollTop ?? 0, stop: this.stopOf(document.activeElement) }); if (root || !was) { for (const q of this.stack) q.close?.(); this.stack = [p]; const a = document.activeElement; this.opener ??= { to: a?.matches?.(':focus-visible') ? a : null } } else this.stack.push(p)
    this.waitCard.hide(); if (['market', 'ware', 'card'].includes(name)) this.first.did('shop'); if (name === 'flight') this.first.did('tank'); if (name === 'person' && data.id !== this.link.me) this.first.did('hello'); p.open?.(); this.sound('open'); this.put(was ? (root ? 'other' : 'deeper') : 'new'); return p
  }
  toggle(name) { if (this.stack[0]?.name === name) this.shut(); else this.show(name, {}, { root: true }) }
  back() { if (this.stack.length < 2) return this.shut(); this.stack.pop().close?.(); this.sound('close'); this.put('back') }
  shut() {
    if (!this.stack.length) return; for (const p of this.stack) p.close?.(); this.stack = []; const el = this.side; this.side = this.body = null; this.sound('close'); if (el) leave(el, this.rises ? [{ opacity: 1, transform: 'none' }, { opacity: 0.4, transform: 'translateY(60%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(60px) scale(.98)' }], 200)
    const to = this.opener?.to; this.opener = null; this.home(to); this.soon()
  }
  // where the keys go when nothing is open any more: to the button that opened it, when it was pressed with a key; else to the world
  home(to) { const v = document.getElementById('view'); if (this.input === 'keys' && to && to !== document.body && to.isConnected && to.offsetParent) to.focus({ preventScroll: true }); else if (v) v.focus({ preventScroll: true }); else document.activeElement?.blur?.() }
  frame(p) {
    const title = this.part(() => p.title, ''), sub = this.part(() => p.sub), tabs = this.part(() => p.tabs?.()), body = this.part(() => p.draw(), h('div.empty', { key: 'broken' }, icon('redo'), h('b', 'This did not work.'), h('span', 'Close it and open it again.'))), foot = this.part(() => p.foot?.()?.flat?.(3).filter(Boolean))
    return h('section.side.glass', { class: `${p.wide ? 'wide' : ''} ${p.look ?? ''} p-${p.name}`, role: 'dialog', 'aria-labelledby': 'side-title', tabindex: '-1' },
      p.bare ? h('header.over', { key: 'over' }, h('h2#side-title', title), this.stack.length > 1 ? h('button.knob.back', { 'aria-label': 'Back', onclick: () => this.back() }, icon('back')) : null, h('button.knob.shut', { 'aria-label': 'Close', onclick: () => this.shut() }, icon('close'))) : h('header.top', { key: 'top' }, this.stack.length > 1 && h('button.knob.back', { 'aria-label': 'Back', onclick: () => this.back() }, icon('back')), h('span.sign', icon(p.sign)), h('div.titles', h('h2#side-title', title), sub && h('p.sub', sub)), h('span.extra', p.extra?.()), h('button.knob.shut', { 'aria-label': 'Close', onclick: () => this.shut() }, icon('close'))),
      tabs && h('div.tabs', { role: 'tablist', 'aria-label': title }, tabs.map(t => h('button', { key: t.id, id: `tab-${t.id}`, role: 'tab', 'aria-controls': 'side-body', 'aria-selected': String(t.id === p.tab), class: t.id === p.tab ? 'on' : '', tabindex: t.id === p.tab ? '0' : '-1', onclick: () => { p.tab = t.id; p.turned?.(); this.sound('tap'); this.redraw(); this.body.scrollTop = 0; move(this.body, [{ opacity: 0.2, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { ms: 260, ease: 'ease-out' }) } }, t.icon && icon(t.icon), h('span', t.name), t.many ? h('b.many', String(t.many)) : null))),
      h('div.body#side-body', { tabindex: '-1', key: 'body', role: tabs ? 'tabpanel' : null, 'aria-labelledby': tabs ? `tab-${p.tab}` : null, onscroll: e => this.side?.classList.toggle('down', e.currentTarget.scrollTop > 150) }, body), foot?.length ? h('footer.foot', { key: 'foot' }, foot) : null)
  }
  put(how) {
    const p = this.panel, el = this.frame(p); if (this.side) this.side.replaceWith(el); else this.sides.append(el); this.side = el; this.body = el.querySelector('.body'); this.body.scrollTop = how === 'back' ? this.ways.get(p)?.scroll ?? 0 : 0
    if (how === 'new') move(el, this.rises ? [{ transform: 'translateY(70%)', opacity: 0.4 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateX(90px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 520 }); else move(this.body, [{ transform: `translateX(${how === 'back' ? -34 : 34}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 330 })
    const first = p.focus ? p.focus(el) : (this.input === 'touch' ? null : el.querySelector('[data-first]') ?? el.querySelector('.body button:not([disabled]), .body a, .body input, .body textarea')); const again = how === 'back' && this.input !== 'touch' ? this.stopAt(this.ways.get(p)?.stop) : null; (again ?? (this.input === 'keys' && this.touched && performance.now() - this.touched < 400 ? el : first ?? el)).focus({ preventScroll: true }); p.drawn?.(el); this.soon()
  }
  // the thing in a panel that one pressed to go deeper: on the way back the keys are there again, also when the list was drawn anew
  get stops() { return [...this.side?.querySelectorAll('.body button, .body a[href], .foot button') ?? []] }
  stopOf(e) { const i = this.stops.indexOf(e); return i < 0 ? null : { i, id: idOf(e), text: e.textContent } }
  stopAt(q) { if (!q) return null; const l = this.stops, like = e => e && (e.textContent === q.text || q.id && idOf(e) === q.id); return like(l[q.i]) ? l[q.i] : l.find(like) ?? null }
  redraw() { const p = this.panel; if (!p || !this.side) return this.covers(); const now = this.frame(p), { side } = this; side.className = now.className + (this.body.scrollTop > 150 ? ' down' : ''); holdKeys(side, () => fill(side, ...now.childNodes)); this.body = side.querySelector('.body'); p.drawn?.(side); this.covers() }
  // how much of the window the open panel takes: the rest of what is on the screen moves over
  covers() {
    const el = this.panel?.look === 'pick-floor' ? null /* it lies in the middle, and the picture stays */ : this.side, r = el ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 0, h: 0 }, up = this.rises; this.el.classList.toggle('has-side', !!el); document.documentElement.style.setProperty('--side', `${el && !up ? r.w + 16 : 0}px`); this.veil.hidden = !(el && up); const free = { x: 0, y: 0, w: innerWidth - (el && !up ? r.w + 16 : 0), h: innerHeight - (el && up ? r.h : 0) }
    if (JSON.stringify(free) !== JSON.stringify(this.free)) { this.free = free; this.office.room?.(free) } this.hud.fit(free.w)
    const m = this.moments, b = m.now?.tone === 'built' ? m.box : null; this.office.cardAt?.(!b ? [0, 0] : this.upright ? [0, innerHeight - b.offsetTop + 12] : [b.offsetLeft + b.offsetWidth + 14, 0])
  }
  // the picture of the whole tower from outside: a button of the world does it
  get canSeeAll() { return !!this.office.whole || !!document.getElementById('whole') } seeAll() { this.sound('tap'); this.shut(); if (this.office.whole) this.office.whole(); else document.getElementById('whole')?.click(); this.home() }
  // ---- E, a tap or button A on something in the world: open what belongs to it
  use(n = this.near) {
    if (!n) return; const wait = id => (this.office.waits?.mine ?? []).find(w => w.id === id || w.from === id || this.folk.side(w.from) === id)
    if (n.kind === 'wait' || n.kind === 'person' && wait(n.id)) { const w = wait(n.id); return w ? this.waitCard.show(w.id) : this.show('person', { id: n.id }, { root: true }) }
    if (n.kind === 'item') return this.itemCard.take(n); const to = { person: ['person', { id: n.id }], score: ['score', {}], board: ['board', {}], podium: ['score', { tab: 'week' }], patches: ['flight', { tab: 'patches' }], button: ['flight', {}], lift: ['places', {}], keeper: ['market', { shop: n.id }], card: ['market', { tab: 'cards', card: n.id }], upgrade: ['market', { tab: 'upgrades', upgrade: n.id }] }[n.kind]; if (to) this.show(...to, { root: true })
  }
  // the button on the screen: the world hears it like E, if it wants to
  press() { if (!this.near) return; this.sound('tap'); if (this.office.use) this.office.use(this.near); else this.use(this.near) }
  // an answer to what I pressed just now: a phone shows it also over an open panel
  toast(t) { this.toasts.add({ now: true, mine: true, ...t }) } moment(m) { this.moments.add(m) }
  // ---- keys
  get typing() { const a = document.activeElement; return !!a?.matches?.(TYPES) } // (also into the field of the sign: web/demo/page.mjs)
  get busy() { if (this.filming && !this.written) return false; const a = document.activeElement, holds = this.side ?? this.waitCard.shown; if (this.typing || this.moments.holds || this.ended.holds) return true; if (this.input === 'pad') return !!holds || this.itemCard.held || this.pad.on || this.pad.took; return !!a && a !== document.body && !!(this.side?.contains(a) || this.waitCard.el.contains(a) || this.itemCard.held && this.itemCard.el.contains(a)) }
  // First of all listeners: what the screens take, the world does not hear.
  key(e) {
    if (e.defaultPrevented || e.metaKey || e.altKey) return; this.by('keys'); const mine = () => { e.preventDefault(); e.stopImmediatePropagation() }; if (this.ended.holds) { if (e.key === 'Tab') { this.ended.focus(); mine() } return }
    if (e.key === 'Escape') { if (this.moments.skip()) return mine(); if (this.typing && this.panel?.escape?.()) return mine(); if (this.waitCard.shown) { this.waitCard.hide(); return mine() } if (this.stack.length) { this.back(); return mine() } if (this.itemCard.held) { this.itemCard.letGo(); return mine() } if (this.el.contains(document.activeElement)) { this.home(); return mine() } return }
    // Tab goes through the buttons, as everywhere (the whole tower has Z)
    if (e.key === 'Tab') { if (!this.side && !this.waitCard.shown && this.moments.take() || this.ring(e)) mine(); else e.stopImmediatePropagation(); return }
    // a key that is held down presses a button once, not thirty times a second
    if (e.repeat && ['Enter', ' '].includes(e.key) && !this.typing && this.el.contains(document.activeElement)) return mine()
    if (this.typing || e.ctrlKey || e.repeat) return; const n = '1234567'.indexOf(e.key); if (n >= 0 && !e.shiftKey && this.hud.row[n]) { this.toggle(this.hud.row[n].id); return mine() }
    // F finds a floor, or somebody: in the house everything is on a floor
    if (e.code === 'KeyF' && !e.shiftKey && inHouse() && !this.side && !this.waitCard.shown && !this.ui?.homes.on) { this.show('places', {}, { root: true }); return mine() }
    // a letter in an open panel looks for something there
    if (this.side?.contains(document.activeElement) && /^\p{L}$/u.test(e.key)) { const f = this.side.querySelector('.search input'); if (f) return f.focus() }
    if (this.el.contains(document.activeElement) && /^Arrow/.test(e.key) && !e.target.matches('input[type=range], select') && !this.ui?.steers(e)) { if (this.pad.go({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key])) mine() }
  }
  // keys that somebody presses inside: they never reach the world, except to walk on after a button of the edge was pressed
  inside(e) { if (this.busy || this.typing) return e.stopPropagation(); if (['Enter', ' ', 'Tab'].includes(e.key) || /^Arrow/.test(e.key)) e.stopPropagation() }
  // Tab stays in what is open, and goes round there
  ring(e) { const box = this.waitCard.shown ? this.waitCard.el : this.side; if (!box?.contains(document.activeElement)) return false; const l = [...box.querySelectorAll('a[href], button, input, textarea, select, [tabindex="0"]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null); if (!l.length) return false; const a = document.activeElement, end = e.shiftKey ? l[0] : l.at(-1); if (a !== end && a !== box) return false; (a === box && !e.shiftKey ? l[0] : e.shiftKey ? l.at(-1) : l[0]).focus(); return true }
  // ---- small helpers for all panels
  // does something at the office and says what it answered: { ok } or its words. The button shows that it works. id: what it is
  // about ("wait 7"): whatever else is pressed for the same thing meanwhile does nothing, not even another button of the card
  async ask_(id, button, work, { ok, no } = {}) {
    if (!this.once.start(id)) return { ok: false, again: true }; if (button) { button._busy = true; button.classList.add('busy') } let r; try { r = await work() } catch (e) { r = { ok: false, error: { code: e.code ?? 'error', message: said(e) } } } finally { this.once.end(id); if (button) { button._busy = false; button.classList.remove('busy') } } r ??= { ok: true }; if (r.ok) ok?.(r); else { this.sound('error'); if (no) no(r.error); else this.toast({ icon: 'close', tone: 'bad', text: r.error?.message ?? 'That did not work.' }) } this.soon(); return r
  }
}
