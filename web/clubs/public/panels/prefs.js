// SPDX-License-Identifier: Apache-2.0
// Settings: how loud, how much moves, how fine the picture is, and who one is here. Beside it what the hands do, as a picture.
// What somebody chooses is kept on this device (../screens/settings.js) and works at once.
import { bdi, draw, h, icon } from '../screens/dom.js'
import { doors, outside } from '../screens/doors.js'
import { Card, body, myself } from './card.js'
import { REMOTE, WAYS, legend, picture } from './hands.js'
import { ball } from './shapes.js'
import { pin } from './signs.js'
import { num } from './words.js'
const FINE = [['auto', 'Automatic', 'It finds out by itself what this device can do.'], ['fine', 'Fine', 'All the light there is.'], ['fast', 'Fast', 'Less light, more pictures: for an older device.']], BARS = 12
export class Prefs extends Card {
  constructor(s, data) { super(s, data); this.tab ??= 'you'; this.way ??= s.input }
  get title() { return this.tab === 'you' ? 'Settings' : 'How to play' } get sign() { return this.tab === 'you' ? 'gear' : 'controller' } tabs() { return [{ id: 'you', name: 'Settings' }, { id: 'hands', name: 'Controls' }] }
  again(data) { Object.assign(this, data) } focus() { return null }
  draw() { return this.tab === 'you' ? this.you() : this.hands() }
  // a row of lamps that one draws up and down; behind them stands a plain slider, for the keys and for who listens
  loud() {
    const { s } = this, { settings: q } = s, v = q.sound ? q.loud : 0
    return h('div.louder', { key: 'loud' }, h('button.knob', { 'aria-label': 'Sound', 'aria-pressed': String(q.sound), onclick: () => { q.sound = !q.sound; if (q.sound && !q.loud) q.loud = 60; s.sound('tick') } }, icon(v ? 'sound' : 'mute')), h('div.fader', h('span.fader-bars', { 'aria-hidden': 'true' }, Array.from({ length: BARS }, (_, i) => h('i', { key: i, class: v > i / BARS * 100 ? 'on' : '', style: { '--i': String(i / (BARS - 1)) } }))), h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'How loud', 'aria-valuetext': v ? `${num(v)} of 100` : 'off', value: String(v), oninput: e => { const v = +e.target.value; q.loud = v || q.loud; q.sound = v > 0 }, onchange: () => s.sound('coin') })))
  }
  you() {
    const { s, club } = this, { settings: q, link } = s, { guest } = club, me = myself(club), door = doors(link), madeUp = link.about?.server?.name === 'try-it', still = q.quiet, fine = FINE.find(([id]) => id === q.quality) ?? FINE[0]
    return [h('section.pref', { key: 'sound' }, h('h3.sub', 'Sound'), this.loud()),
      h('section.pref', { key: 'calm' }, h('button.switch', { role: 'switch', 'aria-checked': String(still), onclick: () => { q.calm = still ? q.still?.matches ? 'off' : 'auto' : 'on'; s.sound('tick') } }, h('span', h('b', 'Less motion'), h('small', still ? 'The camera stands still, and nothing shakes.' : 'The camera flies, and the ground shakes a little.')), h('span.rail', h('i.ball', (this.ball ??= draw('svg', { viewBox: '-20 -20 40 40', 'aria-hidden': 'true' }, ball(s.sport, 18))).cloneNode(true))))),
      h('section.pref', { key: 'fine' }, h('h3.sub', 'Picture'), h('div.picks', { role: 'radiogroup', 'aria-label': 'Picture' }, FINE.map(([id, name]) => h('button.pick', { key: id, role: 'radio', 'aria-checked': String(id === fine[0]), class: id === fine[0] ? 'on' : '', onclick: () => { q.quality = id; s.sound('tick') } }, name))), h('p.dim.small', fine[2])),
      me && h('section.pref.whoami', { key: 'me' }, h('span.whoami-pic', { class: me.cast }, guest ? pin('hello') : body(me, { mood: 'happy' })), h('span', h('b.big', { dir: 'auto' }, guest ? 'You are a guest here.' : me.name), h('small', guest ? 'Only the people of this club play together.' : bdi(club.name))), link.about?.auth?.type === 'none' ? null : h('button.soft', { onclick: e => s.ask('sign out', e.currentTarget, async () => { await link.signOut(); return { ok: true } }) }, 'Sign out')),
      h('nav.pref.ways', { key: 'more', 'aria-label': 'More' }, !guest && door.invite && outside('a.link', door.invite, null, icon('people'), 'Invite a friend'), door.tools && outside('a.link', door.tools, null, icon('settings'), 'Admin page'), !madeUp && h('a.link', { href: link.at('/play') }, icon('tower'), 'The old app')), h('p.made-with', { key: 'about' }, 'Made with Agent on the Board. It is open source.')]
  }
  hands() {
    const { s, way } = this, two = { keys: 'Two of you at this screen? The second one plays with the arrows and Enter, or with a controller.', touch: 'It plays best with the phone on its side.', pad: 'Two controllers, two players: tick “Two of us at this screen”.' }[way]
    return [h('div.picks', { key: 'ways', role: 'radiogroup', 'aria-label': 'What do you play with?' }, WAYS.map(w => h('button.pick', { key: w.id, role: 'radio', 'aria-checked': String(w.id === way), class: w.id === way ? 'on' : '', onclick: () => { this.way = w.id; s.sound('tick'); this.soon() } }, w.name))), picture(way, s.sport), legend(way, s.sport), h('p.dim.small.two-of-us', { key: 'two' }, two), REMOTE[way] && h('p.dim.small.two-of-us', { key: 'match' }, REMOTE[way])]
  }
}
