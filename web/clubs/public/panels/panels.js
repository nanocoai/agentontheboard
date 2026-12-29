// SPDX-License-Identifier: Apache-2.0
// Everything that is text and buttons in a club, for both sports. It speaks to two things only: `club` (../club/club.js: all numbers,
// all deeds) and `place` (web/clubs/DESIGN.md: the world behind it). The server is asked through the club, never around it.
//   const panels = new Panels(place, club).open()
//   panels.busy           somebody types, or a panel holds the keys: then the world takes none
//   panels.show('shop')   one of rest.js                 panels.shut()      closes what is open
//   panels.toast({ sign, who, text, tone })              panels.moment({ title, text, sign })   big words for a great moment
import { calm, fill, h, holdKeys, icon, leave, listen, move } from '../screens/dom.js'
import { Moments } from '../screens/moments.js'
import { Pad } from '../screens/pad.js'
import { Settings } from '../screens/settings.js'
import { Once, contrast, inkOn } from '../screens/sums.js'
import { Home } from './home.js'
import { Toasts } from './toasts.js'
import { headLines } from './shapes.js'
import { pin } from './signs.js'
import { why } from './words.js'
import { Wrong } from './wrong.js'
export const STYLES = ['look.css', 'home.css'].map(name => new URL(name, import.meta.url).href), LATER = ['panels.css', 'rooms.css'].map(name => new URL(name, import.meta.url).href)
const TYPES = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, select, [contenteditable]'
// what one turns (the dial, a row of signs) takes left and right for itself, on the keys and on the controller
class Hands extends Pad { go(d) { const a = document.activeElement?.closest?.('.dial, .reel, [data-turns]')?._own; return !!a?.turn?.(d) || super.go(d) } }
const styled = (all = STYLES) => Promise.all(all.map(href => new Promise(ok => { let l = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href === href); if (l?.sheet) return ok(); if (!l) document.head.append(l = h('link', { rel: 'stylesheet', href })); l.addEventListener('load', ok); l.addEventListener('error', ok); setTimeout(ok, 4000) })))
// a team's own colour as it can be read on the dark glass: lighter until it stands out enough
export const readable = (c, on) => { let v = /^#[0-9a-f]{6}$/i.test(c ?? '') ? c.toLowerCase() : '#ffb45c'; for (let i = 0; i < 12 && contrast(v, on) < 4; i++) v = '#' + [1, 3, 5].map(k => Math.round(parseInt(v.slice(k, k + 2), 16) * 0.88 + 255 * 0.12).toString(16).padStart(2, '0')).join(''); return v }

// Home waits for none of the panels: they come quietly some seconds after it stands, or at once when somebody opens one
let rest = null
const others = () => rest ??= Promise.all([import('./rest.js'), styled(LATER)]).then(([m]) => m, e => { rest = null; throw e })

// a row that goes on beyond its edge fades there: data-more says where (panels.css)
const edge = r => { const all = r.scrollWidth - r.clientWidth, x = r.scrollLeft, more = all < 4 ? '' : [x > 3 && 'left', x < all - 3 && 'right'].filter(Boolean).join(' '); r._keep ??= new Set(['data-more']); if (!more) r.removeAttribute('data-more'); else if (r.dataset.more !== more) r.dataset.more = more }
export class Panels {
  constructor(place, club, { root = document.body } = {}) {
    Object.assign(this, { place, club, link: club.link, sport: club.sport, root, stack: [], drafts: {}, broken: new Set(), once: new Once(), ways: new WeakMap(), input: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', filming: false }); this.settings = new Settings(this)
    // what pad.js asks for and a club does not have
    this.waitCard = { shown: false, hide() {}, el: null }; this.itemCard = { held: false, letGo() {}, el: null }; this.ended = new Wrong(this)
  }
  open() {
    const { club, place, root, sport } = this; document.body.dataset.sport = sport; this.settings.start()
    this.el = h('div.club#club', { lang: 'en', dir: 'ltr', class: 'wait' }); this.hud = new Home(this); this.toasts = new Toasts(this); this.moments = new Moments(this)
    this.veil = h('div.veil', { hidden: true, onpointerdown: () => this.shut() }); this.fx = h('div.fx', { 'aria-hidden': 'true' }); this.voice = h('p.vh', { role: 'status', 'aria-live': 'polite' })
    this.el.append(this.hud.el, this.hud.way.el, this.veil, this.sides = h('div.sides'), this.toasts.el, this.ended.line, this.moments.el, this.fx, this.voice, this.ended.el); this.pad = new Hands(this); this.colours(); root.append(this.el)
    styled().then(() => { this.el.classList.remove('wait'); this.draw(); this.hud.enter(); setTimeout(() => this.all().catch(() => {}), 2500) })
    this.offs = [club.on('change', names => { if (names.has('matches') || names.has('people')) this.colours(); this.hud.news(names); this.panel?.news?.(names); this.soon() }), club.on('event', e => { this.toasts.happened(e); this.panel?.happened?.(e) }), club.on('state', () => this.soon()), club.on('line', () => this.soon()), club.on('spark', m => this.hud.spark(m)),
      place.on?.('where', () => this.soon()), place.on?.('mode', () => this.moded()), place.on?.('game', () => { this.panel?.played?.(); this.hud.played?.(); this.soon() }), place.on?.('match', m => { this.tv?.moment(m); this.soon() }), place.on?.('use', n => this.use(n)), place.on?.('toast', t => this.toasts.add(t)), place.on?.('menu', () => this.menu()), place.on?.('got', g => this.hud.got(g)), this.settings.on(k => this.tune(k))]
    this.el.addEventListener('scroll', e => { if (e.target !== this.body && e.target.matches?.('.scroll')) edge(e.target) }, { capture: true, passive: true }); this.keys = e => this.key(e); addEventListener('keydown', this.keys, true); for (const t of ['keydown', 'keyup', 'keypress']) listen(this.el, t, e => { if (this.busy || this.typing || ['Enter', ' ', 'Tab'].includes(e.key) || /^Arrow/.test(e.key)) e.stopPropagation() })
    this.pointers = e => this.by(e.pointerType === 'touch' ? 'touch' : 'keys'); addEventListener('pointerdown', this.pointers, true); this.sized = () => this.soon(); addEventListener('resize', this.sized); this.seen = () => { if (!document.hidden) { this.moments.go(); this.soon() } }; document.addEventListener('visibilitychange', this.seen)
    // once a second; while the club counts down, just when its number changes
    const beat = () => { const left = club.tank.next?.left; this.timer = setTimeout(beat, left > 0 ? left % 1000 + 15 : 1000); if (document.hidden) return; this.hud.tick(); this.ended.tick(); this.panel?.tick?.() }; beat(); this.draw(); this.tune(); return this
  }
  close() { for (const off of this.offs ?? []) off?.(); removeEventListener('keydown', this.keys, true); removeEventListener('pointerdown', this.pointers, true); removeEventListener('resize', this.sized); document.removeEventListener('visibilitychange', this.seen); clearTimeout(this.timer); this.pad.close(); this.el.remove() }
  // how loud and how fine: the world does it
  tune(k) { const { settings: q, place } = this; if (!k || k === 'sound' || k === 'loud') place.loud?.(q.sound ? q.loud / 100 : 0); if (!k || k === 'quality') place.quality?.(q.quality) }
  // the two teams give the club its colours, and my own team's is mine
  colours() {
    const { club, el } = this, [home, away] = club.teams, on = this.sport === 'soccer' ? '#2a1f5e' : '#0c3a47', a = readable(home?.colour ?? '#ff9d4d', on), b = readable(away?.colour ?? '#4a8dff', on), mine = club.teamOf(club.me) === away?.id && away ? b : a
    for (const [k, v] of [['--home', a], ['--away', b], ['--mine', mine], ['--on-mine', inkOn(mine)], ['--on-home', inkOn(a)], ['--on-away', inkOn(b)]]) el.style.setProperty(k, v)
  }

  // ---- drawing: once for all changes of a moment. A part that breaks never stops the others, and says once what it was
  // With the next picture, or a moment later when no picture comes: whichever is first, and never both
  soon() { if (this.waiting) return; this.waiting = true; let f = 0, t = 0; const go = () => { cancelAnimationFrame(f); clearTimeout(t); this.waiting = false; this.draw() }; if (!document.hidden) f = requestAnimationFrame(go); t = setTimeout(go, document.hidden ? 200 : 300) }
  part(go, other = null) { try { return go() } catch (e) { const t = String(e?.stack ?? e).slice(0, 600); if (!this.broken.has(t)) { this.broken.add(t); console.error(e) } return other } }
  // what goes on. The eye on its way from one place to the next ('fly') is still at home
  get mode() { const m = this.place.mode ?? 'home'; return m === 'fly' ? 'home' : m }
  get low() { return innerHeight < 520 } get phone() { return innerWidth < 760 || this.low } get upright() { return innerHeight > innerWidth * 1.05 && innerWidth < 900 }
  draw() {
    const { el, mode } = this, { classList: c } = document.body; el.classList.toggle('phone', this.phone); el.classList.toggle('upright', this.upright); el.classList.toggle('low', this.low); el.dataset.input = this.input; el.dataset.mode = mode
    if (this.moments.now?.yet?.() === false) this.moments.skip(); for (const go of [() => this.hud.draw(), () => this.redraw(), () => this.toasts.draw(), () => this.ended.draw()]) this.part(go); c.toggle('reads', !!this.side); c.toggle('asked', this.upright && !!this.hud.asks)
  }
  // a film has the whole window: what is open goes (what one has typed stays), and what happens meanwhile is told after it
  moded() { const { mode } = this, film = mode === 'film'; if (film !== this.filming) { this.filming = film; if (film) { this.moments.skip(); this.shut(true) } else { this.hud.settle(); this.moments.go() } } if (mode === 'play' && this.panel && !this.panel.stays) this.shut(true); this.panel?.moded?.(mode); this.tv?.moded(mode); this.soon() }
  // for who listens instead of looking
  say(text) { this.voice.textContent = ''; setTimeout(() => { this.voice.textContent = text }, 60) }
  sound(name) { if (this.settings.sound) this.place.sound?.(name) }
  by(input) { if (this.input === input) return; this.input = input; this.soon() }
  toast(t) { this.toasts.add(t) }
  // (the card of home steps aside while great words stand, and comes back after them). still(): they come only while this is true,
  // and go at once when it is not true any more
  moment(m) { this.moments.add({ ...m, yet: m.still, still: () => { this.soon(); return m.still?.() ?? true }, done: () => { m.done?.(); this.soon() } }); this.soon() }
  // where something of the world is on the screen now
  spot(what) { try { return this.place.spot?.(what) ?? null } catch { return null } }

  // ---- panels, one at a time: the newest on top, and the way back. from: what it comes out of (an element, or a point)
  get panel() { return this.stack.at(-1) ?? null }
  async all() { const { PANELS, Tv } = await others(); if (!this.rooms) { this.rooms = PANELS; this.tv = new Tv(this); this.veil.before(this.tv.el); this.tv.moded(this.mode) } return this.rooms }
  show(name, data = {}, { root = false, from = null } = {}) {
    if (!this.rooms) { this.all().then(() => this.show(name, data, { root, from }), () => this.toast({ sign: 'bulb', text: 'There is a newer page of the club. Open it again.', act: ['Open', () => location.reload()] })); return null }
    const P = this.rooms[name]; if (!P) return null; const was = this.panel; if (was?.name === name && (was.id ?? null) === (data.id ?? null) && !root) { was.again?.(data); this.redraw(); return was } const p = new P(this, data); p.name = name
    if (was) this.ways.set(was, { scroll: this.body?.scrollTop ?? 0 }); if (root || !was) { for (const q of this.stack) q.close?.(); this.stack = [p]; const a = document.activeElement; this.opener ??= { to: a?.matches?.(':focus-visible') ? a : null } } else this.stack.push(p)
    p.open?.(); if (this.stack.length === 1 && P.at !== undefined && ['home', 'watch'].includes(this.mode)) this.place.go?.(P.at); this.sound('open'); this.put(was ? (root ? 'other' : 'deeper') : 'new', from); return p
  }
  toggle(name, how) { if (this.stack[0]?.name === name) this.shut(); else this.show(name, {}, { root: true, ...how }) }
  back() { if (this.panel?.escape?.()) return; if (this.stack.length < 2) return this.shut(); this.stack.pop().close?.(); this.sound('close'); this.put('back') }
  // stay: the eye stays where it is (a game begins)
  shut(stay = false) {
    if (!this.stack.length) return; for (const p of this.stack) p.close?.(); this.stack = []; const el = this.side; this.side = this.body = null; this.sound('close'); if (el) leave(el, this.upright ? [{ opacity: 1, transform: 'none' }, { opacity: 0.5, transform: 'translateY(70%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(4rem) scale(.97)' }], 210)
    if (stay !== true && this.mode === 'home' && this.place.where !== 'home') this.place.go?.('home'); const to = this.opener?.to; this.opener = null; this.home(to); this.soon()
  }
  // where the keys go when nothing is open any more: to the button that opened it, if a key pressed it; else to the world
  home(to) { const v = document.getElementById('view'); if (this.input === 'keys' && to && to !== document.body && to.isConnected && to.offsetParent) to.focus({ preventScroll: true }); else if (v) v.focus({ preventScroll: true }); else document.activeElement?.blur?.() }
  frame(p) {
    const title = this.part(() => p.title, ''), body = this.part(() => p.draw(), h('div.empty', { key: 'broken' }, pin('bulb'), h('b', 'This did not work.'), h('span', 'Close it and open it again.'))), foot = this.part(() => p.foot?.()?.flat?.(3).filter(Boolean)), tabs = this.part(() => p.tabs?.()), deep = this.stack.length > 1
    return h('section.side.plate', { class: `p-${p.name} ${p.look ?? ''} ${deep ? 'deep' : ''} ${tabs ? 'tabbed' : ''}`, role: 'dialog', 'aria-labelledby': 'side-title', tabindex: '-1', 'data-keys': true },
      h('header.head', { key: 'head' }, headLines(this.sport, 460), deep ? h('button.knob.back', { key: 'back', 'aria-label': 'Back', onclick: () => this.back() }, icon('back')) : h('span.head-pin', { key: 'pin' }, pin(p.sign)), h('h2.big#side-title', { class: (n => n > 20 ? 'long' : n > 15 ? 'mid' : '')(String(title?.textContent ?? title).length) }, title), h('span.extra', { key: 'extra' }, this.part(() => p.extra?.())), h('button.knob.shut', { key: 'shut', 'aria-label': 'Close', onclick: () => this.shut() }, icon('close'))),
      tabs && h('div.tabs.scroll', { key: 'tabs', class: tabs.length < 5 ? 'few' : '', role: 'tablist', 'aria-label': title }, tabs.map(t => h('button.tab', { key: t.id, id: `tab-${t.id}`, role: 'tab', 'aria-controls': 'side-body', 'aria-selected': String(t.id === p.tab), class: t.id === p.tab ? 'on' : '', tabindex: t.id === p.tab ? '0' : '-1', onclick: e => { if (p.tab === t.id) return; p.tab = t.id; p.turned?.(); this.sound('tap'); this.body.scrollTop = 0; this.redraw(); e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' }); move(this.body, [{ opacity: 0.2, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { ms: 260, ease: 'ease-out' }) } }, t.sign && pin(t.sign), h('span', t.name)))),
      h('div.body.scroll#side-body', { tabindex: '-1', key: 'body', role: tabs ? 'tabpanel' : null }, body), foot?.length ? h('footer.foot', { key: 'foot' }, foot) : null)
  }
  put(how, from) {
    const p = this.panel, el = this.frame(p); if (this.side) this.side.replaceWith(el); else this.sides.append(el); this.side = el; this.body = el.querySelector('.body'); this.body.scrollTop = how === 'back' ? this.ways.get(p)?.scroll ?? 0 : 0; el.classList.add('fresh')
    if (how === 'new') { // it grows out of the thing it belongs to
      const r = el.getBoundingClientRect(), o = from?.getBoundingClientRect?.() ?? from, at = o ? [o.x + (o.width ?? 0) / 2 - r.x, o.y + (o.height ?? 0) / 2 - r.y] : null; if (at) el.style.transformOrigin = `${at[0]}px ${at[1]}px`
      move(el, this.upright ? [{ transform: 'translateY(80%)', opacity: 0.3 }, { transform: 'none', opacity: 1 }] : at ? [{ transform: 'scale(.12)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateX(6rem) scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: this.upright ? 480 : 560 })
    } else move(this.body, [{ transform: `translateX(${how === 'back' ? -34 : 34}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 330 })
    const first = p.focus ? p.focus(el) : this.input === 'touch' ? null : el.querySelector('[data-first]') ?? el.querySelector('.body button:not([disabled]), .body a, .body input, .body textarea'); (this.input === 'touch' ? el : first ?? el).focus({ preventScroll: true }); p.drawn?.(el); this.edges(); this.grip(el); this.soon()
  }
  redraw() { const p = this.panel; if (!p || !this.side) return this.covers(); const now = this.frame(p), { side } = this; side.className = `${now.className}${side.classList.contains('fresh') ? ' fresh' : ''}`; holdKeys(side, () => fill(side, ...now.childNodes)); this.body = side.querySelector('.body'); p.drawn?.(side); this.edges(); this.covers() }
  edges() { for (const r of this.side.querySelectorAll('.scroll')) if (r !== this.body) edge(r) }
  // on a phone the sheet goes down with the finger that pulls at its head
  grip(el) { const head = el.querySelector('.head'); let from = null; head.addEventListener('pointerdown', e => { if (!this.upright || e.target.closest('button')) return; from = { y: e.clientY, at: performance.now() }; head.setPointerCapture?.(e.pointerId) }); head.addEventListener('pointermove', e => { if (from) el.style.transform = `translateY(${Math.max(0, e.clientY - from.y)}px)` }); const end = e => { if (!from) return; const d = e.clientY - from.y, fast = d / Math.max(1, performance.now() - from.at); from = null; if (d > 110 || fast > 0.6 && d > 24) return this.shut(); el.style.transform = ''; if (d > 2) move(el, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], { ms: 380 }) }; head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end) }
  // which part of the window no panel covers: the world aims at the middle of that
  covers() {
    const { side: el, upright } = this, r = el ? { w: el.offsetWidth + 20, h: el.offsetHeight } : { w: 0, h: 0 }; this.el.classList.toggle('has-side', !!el); this.el.classList.toggle('crowded', !!el && !upright && innerWidth - r.w < this.hud.nav.offsetWidth + 30); this.el.style.setProperty('--side', `${el && !upright ? r.w : 0}px`); this.veil.hidden = !(el && upright)
    const free = !el && upright && this.hud.free ? this.hud.between() : { x: 0, y: 0, w: innerWidth - (el && !upright ? r.w : 0), h: innerHeight - (el && upright ? r.h : 0) }; if (JSON.stringify(free) !== JSON.stringify(this.free)) { this.free = free; this.place.room?.(free) }
  }
  // ---- something in the world was tapped, or E on it: open what belongs to it, out of where it is
  use(n) {
    if (!n || this.mode === 'play') return; const at = this.spot(n.kind === 'person' ? { person: n.id } : n.kind), from = at ? { x: at.x, y: at.y } : null, to = { person: n.id === this.club.me ? ['me', {}] : ['person', { id: n.id }], heart: ['journey', {}], shop: ['shop', {}], court: ['play', {}], board: ['board', {}], match: ['match', { id: n.id }] }[n.kind]; if (to) this.show(to[0], to[1], { root: true, from })
  }
  menu() { if (this.panel) return this.back(); if (this.mode === 'play') return this.show('pause', {}, { root: true }); if (this.mode === 'watch') return this.show('match', {}, { root: true }); this.show('prefs', {}, { root: true }) }

  // ---- keys
  get typing() { const a = document.activeElement; return !!a && this.el.contains(a) && a.matches(TYPES) }
  get busy() { if (this.filming) return false; if (this.typing || this.moments.holds || this.ended.holds) return true; if (this.input === 'pad') return !!this.side || this.pad.on || this.pad.took; const a = document.activeElement; return !!a && a !== document.body && !!this.side?.contains(a) }
  // First of all listeners: what the panels take, the world does not hear.
  key(e) {
    if (e.defaultPrevented || e.metaKey || e.altKey) return; this.by('keys'); const mine = () => { e.preventDefault(); e.stopImmediatePropagation() }
    if (e.key === 'Escape') { if (this.moments.skip()) return mine(); if (this.stack.length) { this.back(); return mine() } if (this.el.contains(document.activeElement)) { this.home(); return mine() } return }
    if (this.mode === 'play' && !this.side) return
    if (e.key === 'Tab') { if (!this.side && this.moments.take() || this.ring(e)) mine(); else e.stopImmediatePropagation(); return }
    if (e.repeat && ['Enter', ' '].includes(e.key) && !this.typing && this.el.contains(document.activeElement)) return mine()
    if (this.typing || e.ctrlKey || e.repeat) return; const n = '12345'.indexOf(e.key); if (n >= 0 && !e.shiftKey && !e.target.closest?.('[role=slider]')) { this.hud.press(n); return mine() }
    if (this.el.contains(document.activeElement) && /^Arrow/.test(e.key) && !e.target.matches('input[type=range], select')) { if (this.pad.go({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key])) mine() }
  }
  // Tab stays in what is open, and goes round there
  ring(e) { const box = this.side; if (!box?.contains(document.activeElement)) return false; const l = [...box.querySelectorAll('a[href], button, input, textarea, select, [tabindex="0"]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null); if (!l.length) return false; const a = document.activeElement, end = e.shiftKey ? l[0] : l.at(-1); if (a !== end && a !== box) return false; (a === box && !e.shiftKey ? l[0] : e.shiftKey ? l.at(-1) : l[0]).focus(); return true }

  // Does something at the club and says what it answered. The button shows that it works. id: what it is about ("buy cap"): whatever
  // else is pressed for the same thing meanwhile does nothing. more: what why() may want to know
  async ask(id, button, work, { ok, no, more } = {}) {
    if (!this.once.start(id)) return { ok: false, again: true }; if (button) { button._busy = true; button.classList.add('busy') } let r; try { r = await work() } catch (e) { console.error(e); r = { ok: false, error: { code: e.code ?? 'error' } } } finally { this.once.end(id); if (button) { button._busy = false; button.classList.remove('busy') } }
    r ??= { ok: true }; if (r.ok) ok?.(r); else { this.sound('error'); const text = why(r.error, more); if (no) no(text, r.error); else this.toast({ sign: 'bulb', text }) } this.soon(); return r
  }
}
