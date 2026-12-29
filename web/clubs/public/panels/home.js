// SPDX-License-Identifier: Apache-2.0
// What is always there, and small: who I am and what I have, what the club moved together, the one thing worth doing now, and the
// bar with the ring of today in its middle. The ring is the heart of the page: twenty lamps, one for each minute that makes an
// active day. It is also the button one presses after moving.
import { doors, outside } from '../screens/doors.js'
import { bdi, calm, draw, fill, h, icon, leave, listen, move } from '../screens/dom.js'
import { bump, coin, fly, rise, roll } from '../screens/money.js'
import { full } from '../screens/words.js'
import { body, head } from './card.js'
import { Count } from './count.js'
import { calls, callsYou, lift, offers, tankSays } from './next.js'
import { lamps } from './numbers.js'
import { bar, gauge, tank } from './shapes.js'
import { pin } from './signs.js'
import { steps } from './steps.js'
import { Way, see, start } from './way.js'
import { cap, count, few, goal, list, num, today } from './words.js'
const DOCK = [['play', 'Play', null], ['match', 'Match', 'match'], ['moved', 'I moved', 'moved'], ['shop', 'Shop', 'shop'], ['people', 'Club', null]]
// a guest has no minutes to tell: the game stands in the middle
const AROUND = [['journey', 'Journey', null], ['match', 'Match', 'match'], ['play', 'Play', null], ['shop', 'Shop', 'shop'], ['people', 'Club', null]], SETTINGS = ['prefs', 'Settings', 'gear']
export class Home {
  constructor(s) {
    this.s = s; this.away = new Set(); this.owed = 0; this.off = new Count(s); this.way = new Way(s); this.shape = draw('svg', { class: 'beam', 'aria-hidden': 'true' }); this.el = h('div.home', this.top = h('div.tops'), this.box = h('div.next'), this.off.el, this.nav = h('nav.dock', { 'aria-label': 'What to do' }, this.shape, this.row = h('div.dock-row')))
    listen(this.el, 'click', e => { if (e.target.closest('button')) this.s.touched = performance.now() }); this.was = this.count(); this.tank = this.fuel(); this.duels = this.asked(); this.caller = calls(s.club, s.place)?.id ?? null
  }
  // what the controller reaches with its small button: the bar; in a game the break, and at a match its buttons
  get dock() { const { mode, tv } = this.s; return mode === 'play' ? this.way.el : mode === 'watch' && tv ? tv.el : this.nav }
  count() { const { club } = this.s; return { coins: club.purse.coins, level: club.purse.level.n, today: club.moved().today.counted, day: club.moved().today.date } }
  // something is new: my minutes, my coins. What came in arrives one after the other, and is never just another number
  news(names) {
    if (names.has('bets')) this.answered(); if (names.has('courts') || names.has('bets')) this.called(); const later = names.has('tank') ? this.filled() : 0; if (!names.has('moved') && !names.has('purse')) return; const { s, was } = this, now = this.count(); this.was = now; if (now.day !== was.day) return
    if (now.today > was.today) { const { goal, cap } = s.club.moved().today; s.sound('spark'); if (was.today < goal && now.today >= goal) this.closed(); else if (was.today < cap && now.today >= cap) s.moment({ id: `cap ${now.day}`, title: 'What a day', text: 'Everything that counts is in. Now rest.', art: this.medal('rest'), sound: 'done', many: 20, ms: 3600 }) }
    const more = now.coins - was.coins - later; if (more > 0 && !this.quiet) this.paid(more, this.from ?? this.nav.querySelector('.today'))
    if (now.level > was.level) { const { level } = s.club.purse; s.moment({ id: `level ${level.n}`, title: level.name, text: `Level ${num(level.n)}. The club has something new for you in the shop.`, art: this.medal('trophy'), many: 60 }) }
  }
  // a question for a match comes, or mine has an answer, while something is open: at home the card says it, and in a game nothing does
  asked() { return new Map((this.s.club.link.feed.matches?.challenges ?? []).map(c => [c.id, c])) }
  answered() {
    const { s, duels: was } = this, now = this.duels = this.asked(), { me } = s.club, busy = s.mode === 'play' || s.filming || s.panel?.name === 'play', open = (name, c) => [name, () => s.show('play', { bet: c.id }, { root: true })]; if (busy) return
    for (const c of now.values()) {
      const old = was.get(c.id)?.state; if (c.to === me && c.state === 'open' && !old && s.panel) s.toast({ who: c.from, text: c.stake ? `asks for a match, ${count(c.stake, 'coin')} each.` : 'asks for a match, just for fun.', tone: 'mine', long: 12_000, act: open('Answer', c) })
      if (c.from !== me || old !== 'open') continue; if (c.state === 'accepted' && s.panel) s.toast({ who: c.to, text: 'says yes!', tone: 'mine', long: 15_000, act: open('Play', c), still: () => this.hears && s.club.bets.some(b => b.id === c.id && b.way === 'on') && calls(s.club, s.place)?.id !== c.id && !s.place.game?.room.endsWith(c.id) }); if (c.state === 'declined') s.toast({ who: c.to, text: 'cannot play today. Another day!' })
    }
  }
  // the other one of my match stands on the court and waits: at home the card says it, first of all. Whoever has something open, or
  // plays elsewhere, hears of it once, with the way there; nobody does in a film (after it the card is there)
  called() {
    const { s } = this, call = calls(s.club, s.place), id = call?.id ?? null, was = this.caller; if (id === was) return; this.caller = id; s.toasts.tidy(); if (!call) { this.gone = { id: was, at: performance.now() }; this.away.delete(`calls ${was}`); return }
    if (this.gone?.id === id && performance.now() - this.gone.at < 20_000 || s.filming) return /* (their line only broke for a moment) */; if (s.mode === 'play') return this.way.call(); if (!this.hears || s.panel?.name === 'play' && s.panel.the?.id === id) return s.sound('call')
    s.sound('call'); s.toast({ who: call.other, text: callsYou(call), tone: 'mine', long: 20_000, act: ['Go', () => start(s, { room: call.room })], still: () => this.hears && calls(s.club, s.place)?.id === id })
  }
  // whether home's own card does not say it: something is open, or one is elsewhere
  get hears() { const { s } = this; return !!s.panel || s.mode !== 'home' }
  medal(sign) { return h('span.medal', pin(sign)) }
  fuel() { const { tank: k } = this.s.club; return { n: k.number, ready: k.ready, last: k.flown[0]?.id ?? null } }
  // the tank: the last light goes in, and everybody hears of it; and after the flight, where we were and who was there. An update
  // may bring the landing a moment before the world begins its film, so it waits a little: in a film the great words wait anyway.
  // Answers how many coins come with those words
  filled() {
    const { s, tank: was } = this, { club, sport } = s, now = this.tank = this.fuel(), soccer = sport === 'soccer', [v] = club.tank.flown, late = s.panel?.name === 'moved' ? 5200 : 900
    if (now.ready && !was.ready && !club.tank.next) setTimeout(() => s.moment({ id: `full ${now.n}`, title: soccer ? 'Sold out!' : 'The whale is awake', text: soccer ? 'Every seat is taken. Who blows the whistle?' : 'It is full of light. Who rings the bell?', art: this.medal(soccer ? 'whistle' : 'bell'), sound: 'full', many: 50, ms: 6400, act: { name: soccer ? 'Blow it' : 'Ring it', go: () => s.show('journey', {}, { root: true }) }, still: () => this.heard !== now.n && club.tank.ready && !club.tank.next && club.tank.number === now.n }), late)
    if (v && now.last !== was.last && club.now - Date.parse(v.at) < 3 * 60_000 && v.crew?.includes(club.me)) { setTimeout(() => this.landed(v), 1800); return club.office.rules?.flight?.gift ?? 0 } return 0
  }
  landed(v) {
    const { s } = this, { club, sport } = s, g = goal(sport, v.number), gift = club.office.rules?.flight?.gift ?? 0, folk = v.crew.filter(id => id !== club.me).map(id => club.person(id).first), more = (v.crew_count ?? v.crew.length) - 1 - Math.min(3, folk.length), names = list([...folk.slice(0, 3), ...more > 0 ? [`${few(more)} more`] : []]), art = this.medal(g.sign)
    s.moment({ id: `landed ${v.id}`, title: sport === 'soccer' ? 'What a night!' : `We flew ${g.to}`, text: `${sport === 'soccer' ? `${g.name}, ` : ''}${names ? `with ${names}` : `you had the whole ${sport === 'soccer' ? 'ring' : 'whale'} for yourself`}.`.replace(/^./, cap), art, sound: 'land', many: 70, ms: 6400, more: gift ? h('p.gift', coin(), h('b', `+${num(gift)}`)) : null }); if (gift) setTimeout(() => { if (art.isConnected) this.paid(gift, art.parentNode.querySelector('.gift .coin') ?? art) }, 1500)
  }
  // the ring of today closes (whoever told it just now sees the stamp first)
  closed() { const { s } = this, days = s.club.moved().week; setTimeout(() => s.moment({ id: `day ${this.was.day}`, title: 'An active day', text: days.days >= days.goal ? 'That is a whole active week.' : `${full(`Day ${num(days.days)} of ${num(days.goal)} this week`)}`, art: h('span.medal.closed', lamps({ sport: s.sport, n: 20 }), pin(s.sport)), sound: 'done', many: 34, ms: 3800 }), s.panel?.name === 'moved' ? 1700 : 0) }
  // coins fly home, and the number rolls when they land
  paid(n, from) { const { s } = this, to = this.el.querySelector('.me .coin'); if (s.filming) { this.owed += n; return } if (!from || !to || document.hidden) return; s.sound('coin'); fly(s.fx, from, to, Math.min(12, Math.max(3, Math.round(n / 4))), { land: i => { if (i % 3 === 0) s.sound('tick'); bump(to, 1.5) } }).then(() => rise(s.fx, to, `+${num(n)}`)) }
  // after a film: what came in meanwhile
  settle() { const n = this.owed; this.owed = 0; if (n) setTimeout(() => this.paid(n, this.nav.querySelector('.today')), 700) }
  // the world shows itself how coins or a thing arrive, and says where
  got(g) { if (!g) return; const at = g.at ?? g; if (g.coins) { this.quiet = true; setTimeout(() => { this.quiet = false }, 1500); this.paid(g.coins, { x: at.x ?? innerWidth / 2, y: at.y ?? innerHeight / 2 }) } }
  // somebody of the club moved: a light goes into the tank
  spark({ person, minutes }) { const { s } = this, art = this.el.querySelector('.tank'); if (document.hidden || !art || s.mode !== 'home') return; const from = s.spot({ person }) ?? (person === s.club.me ? this.nav.querySelector('.today') : null); if (!from) return; fly(s.fx, from, art, Math.min(8, Math.max(2, Math.round(minutes / 8))), { kind: 'glint', size: 22, land: () => bump(art, 0.3) }) }
  // ---- the dock
  get ways() { const { club } = this.s; return !club.guest ? DOCK : club.tank.on ? AROUND : [SETTINGS, ...AROUND.slice(1)] }
  press(n) { const { s } = this, d = this.ways[n]; if (!d || s.mode === 'watch' && d[0] !== 'match') return; const b = this.nav.querySelectorAll('button')[n]; s.toggle(d[0], { from: b }) }
  enter() { if (calm()) return; const { el } = this, up = (q, from, wait) => { const e = el.querySelector(q); if (e) move(e, [{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { ms: 900, wait }) }; up('.me', 'translate(-6rem, -1rem)', 100); up('.club-top', 'translate(6rem, -1rem)', 180); up('.dock', 'translateY(9rem)', 0) }
  // everything here is quiet while a ball is in play, in a film, and on a phone under an open panel
  get free() { return this.s.mode === 'home' }
  get asks() { return this.free && !this.s.panel ? this.now : null }
  played() { this.way.played() }
  tick() { this.way.tick(); const { tank, fixture } = this.s.club; if (tank.next || this.off.on || fixture.next && Date.parse(fixture.next.at) - this.s.club.now < 16 * 60_000) this.draw() }
  draw() {
    const { s } = this, { club, sport } = s, { guest } = club, me = !guest && club.person(club.me), { coins, level } = club.purse, { today: t } = club.moved(), { tank: k } = club, [big, small] = tankSays(club, s.upright), here = club.players.filter(p => p.here && !p.me), said = today({ counted: t.counted, goal: t.goal, cap: t.cap }), left = k.next ? lift(club) : null
    fill(this.top,
      guest && h('button.me.guest', { key: 'guest', 'aria-label': 'You are a guest here. Settings', onclick: e => s.toggle('prefs', { from: e.currentTarget }) }, h('span.me-pic', h('span.me-disc'), pin('hello')), h('span.me-say.plate', h('b.big', 'Welcome!'), h('span.price', 'Guest'))),
      me && h('button.me', { key: 'me', 'aria-label': `${me.first}: level ${num(level.n)}, ${level.name}, ${count(coins, 'coin')}. My robot`, onclick: e => s.toggle('me', { from: e.currentTarget }) }, h('span.me-pic', h('span.me-disc'), gauge(level.progress, 46.500), h('span.me-cut', body(me, { mood: t.active ? 'joy' : 'happy' })), h('b.me-level', num(level.n))), h('span.me-say.plate', h('b.big', bdi(me.first)), h('span.price', coin(), roll(coins)))),
      h('div.club-top', { key: 'top' },
        k.on && h('button.tank.plate', { key: 'tank', class: k.phase, 'aria-label': `The journey of the club. ${typeof big === 'number' ? num(big) : `${big}.`} ${small}`, onclick: e => s.toggle('journey', { from: e.currentTarget }) }, tank({ sport, share: k.share, ready: k.ready }), h('span.tank-say', left !== null ? [h('b.big', { key: 'n' }, num(left)), h('span', { key: 's' }, sport === 'soccer' ? 'seconds to go' : 'seconds to lift-off')] : [typeof big === 'number' ? h('b.big', { key: 'r' }, roll(big)) : h('b.big.word', { key: 'w' }, big), h('span', { key: 't' }, small)])),
        h('button.here.plate', { key: 'here', 'aria-label': here.length ? `${count(here.length + 1, 'person', 'people')} here now. The club` : 'The club', onclick: e => s.toggle('people', { from: e.currentTarget }) }, here.length ? [h('span.stack', { key: 'l' }, here.slice(0, 4).map(p => head(p, { size: 's', mood: 'happy' }))), h('span', { key: 't' }, here.length > 4 ? `and ${few(here.length - 4)} more` : here.length === 1 ? [bdi(here[0].first), ' is here'] : `${few(here.length)} are here`)] : h('span', { key: 'n' }, bdi(club.name)))))
    const pic = { play: sport, people: `crest${sport}`, journey: sport === 'soccer' ? 'trophy' : 'planet' }; fill(this.row, this.ways.map(([id, name, sign], i) => i === 2 && guest ? h('button.today.game', { key: id, class: s.stack[0]?.name === id ? 'open' : '', 'aria-label': name, onclick: () => this.press(2) }, lamps({ sport, n: 20 }), h('span.today-say', pin(sport)), h('span.today-do', name)) : i === 2 ? h('button.today', { key: id, class: `${t.active ? 'active' : ''} ${s.panel?.name === id ? 'open' : ''}`, 'aria-label': `I moved. Today ${count(t.counted, 'minute')} of ${num(t.goal)}. ${said}`, onclick: () => this.press(2) }, lamps({ sport, n: t.counted, goal: t.goal, cap: t.cap }), h('span.today-say', h('b.big', { key: 'n' }, roll(t.counted)), h('span', { key: 's' }, t.active ? 'min today' : `of ${num(t.goal)} min`)), h('span.today-do', name)) : h('button.dk', { key: id, class: s.stack[0]?.name === id ? 'open' : '', 'aria-expanded': String(s.stack[0]?.name === id), onclick: e => this.press([...this.nav.querySelectorAll('button')].indexOf(e.currentTarget)) }, pin(sign ?? pic[id]), h('span', name))))
    if (k.ready && s.stack[0]?.name === 'journey') this.heard = k.number; this.fit(); this.off.draw(); this.way.draw(); this.offer()
  }
  // the bar is as wide as its buttons, and swells round the ring
  fit() {
    const { nav, shape, s } = this, w = nav.clientWidth, H = nav.clientHeight; s.el.classList.toggle('tight', !s.upright && (innerWidth - w) / 2 < (s.low ? 230 : w * 0.54)); const ring = nav.querySelector('.today'); if (!w || !ring) return; const r = ring.offsetWidth / 2 + (s.upright ? 7 : 9), y = ring.offsetTop + ring.offsetHeight / 2, key = [w, H, r, y, s.upright].join(); if (key === this.fitted) return; this.fitted = key
    const { top, whole } = bar(w, H, { r, y, round: s.upright ? 26 : Math.min(38, H / 2.1), flat: w >= innerWidth }); shape.setAttribute('viewBox', `0 0 ${w} ${H}`)
    shape.replaceChildren(draw('defs', {}, draw('clipPath', { id: 'bar-in' }, draw('path', { d: whole })), draw('linearGradient', { id: 'bar-fill', x1: 0, y1: 0, x2: 0.25, y2: 1 }, draw('stop', { offset: 0, class: 'p0' }), draw('stop', { offset: 1, class: 'p1' })), draw('linearGradient', { id: 'bar-end', x1: 0, y1: 6, x2: 0, y2: H - 6, gradientUnits: 'userSpaceOnUse' }, draw('stop', { offset: 0, 'stop-color': '#fff' }), draw('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 })), draw('mask', { id: 'bar-fade', maskUnits: 'userSpaceOnUse', x: 0, y: -r - 20, width: w, height: H + r + 20 }, draw('rect', { x: 0, y: -r - 20, width: w, height: H + r + 20, fill: 'url(#bar-end)' }))), draw('path', { d: whole, fill: 'url(#bar-fill)', class: 'body' }), draw('g', { 'clip-path': 'url(#bar-in)', mask: 'url(#bar-fade)', class: 'lanes' }, ...[['c', 22], ['x', 17.500], ['b', 13.500], ['x', 9], ['a', 5]].map(([c, width]) => draw('path', { d: top, class: c, 'stroke-width': width }))))
  }

  // On a phone: the piece of the window that is free. The world puts the faces there. It stands: between what is above and what is below.
  // It lies: beside the card. Places are read without what moves just now, and a card that leaves is gone already
  between() { const { top, box, nav } = this, card = this.off.on ? null : [...box.children].find(c => !c._going); if (!this.s.upright) { const x = card ? box.offsetLeft + card.offsetWidth : 0; return { x, y: 0, w: innerWidth - x, h: innerHeight } } const end = q => { const e = top.querySelector(q); return e ? e.offsetTop + e.offsetHeight : 0 }, y = Math.max(end('.me'), end('.tank')), low = this.off.on ? this.off.box.offsetTop : card ? box.offsetTop + box.offsetHeight - card.offsetHeight : nav.offsetTop + (nav.querySelector('.today')?.offsetTop ?? 0); return { x: 0, y, w: innerWidth, h: Math.max(120, low - y) } }

  // ---- the next thing worth doing, one at a time
  get list() { const { s } = this; return offers(s.club, { place: s.place, put: this.away, steps: steps(s), seen: m => s.settings.did(`match ${m.id}`), invite: doors(s.link).invite }) }
  offer() {
    const { s, box } = this, l = this.list, quiet = s.stack.length || !this.free || s.moments.now || s.moments.line.length || this.off.on, o = quiet ? null : l[0] ?? null, id = o?.id ?? null; this.now = o; if (id === this.shown) { if (o) fill(box.lastElementChild, ...this.words(o, l.length).childNodes); return } this.shown = id; s.soon() // (the world hears how much room is left)
    for (const c of [...box.children]) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(-2rem, 1rem) scale(.96)' }], 200); if (!o) return
    const el = this.words(o, l.length); box.append(el); s.say(el.querySelector('p').textContent); if (calm()) return; move(el, [{ opacity: 0, transform: s.upright ? 'translateY(3rem) scale(.94)' : 'translateX(-5rem) scale(.94)' }, { opacity: 1, transform: 'none' }], { ms: 620, wait: 140 }); const cut = el.querySelector('.next-pic > *'); if (cut) move(cut, [{ transform: 'translateY(70%)' }, { transform: 'none' }], { ms: 760, wait: 260 })
  }
  words(o, many) {
    const { s } = this, p = o.who ? s.club.person(o.who) : null, l = o.line, mark = i => /^[.,!?]/.exec(l[i] ?? '')?.[0], text = l.map((x, i) => typeof x === 'string' ? i && mark(i) ? x.slice(1) : x : x.said ? h('q', { dir: 'auto' }, x.said) : h('b', { class: x.side ?? '' }, bdi(x.person ? s.club.person(x.person)?.first ?? 'Somebody' : x.team), mark(i + 1))) // (a full stop stays with its name)
    return h('section.offer.plate', { class: o.hot ? 'hot' : '', 'aria-label': 'Now' }, h('span.stripes', { 'aria-hidden': 'true' }, h('i.a'), h('i.b'), h('i.c')), h('span.next-pic', { class: p ? 'cut' : 'sign' }, p ? body(p, { mood: 'happy' }) : pin(o.sign)), h('p', text), o.href ? outside('a.go', o.href, { 'data-first': true, onclick: () => { this.away.add(o.id); s.sound('tap'); this.draw() } }, o.act) : h('button.go', { 'data-first': true, onclick: e => { const b = e.currentTarget; if (o.once) this.away.add(o.id); if (o.live && see(s, o.live)) return; if (o.court) return start(s, { room: o.court }); if (typeof o.go === 'function') return o.go(b); s.show(o.go[0], o.go[1], { root: true, from: b }) } }, o.act), h('button.knob.later', { 'aria-label': 'Later', title: 'Later', onclick: () => { this.away.add(o.id); o.later?.(); s.sound('tap'); this.draw() } }, icon('close')))
  }
}
