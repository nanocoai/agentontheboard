// SPDX-License-Identifier: Apache-2.0
// Settings: what is new and where else one can go, then sound, how much moves, how numbers look, what one hears about, all keys,
// and signing out. What somebody chooses is kept on this device (settings.js) and works at once.
import { bdi, h, icon, line } from './dom.js'
import { doors, outside } from './doors.js'
import { stepsOf } from './first.js'
import { choice, choose, inHouse, look, words } from './looks.js'
import { newsFresh } from './news.js'
import { Panel } from './panel.js'
import { stalls } from './sums.js'
import { cap, count, list, num, when } from './words.js'
const TOWER = 13, LANGS = [['', 'Automatic'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['pt-BR', 'Português'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['sv', 'Svenska'], ['tr', 'Türkçe'], ['he', 'עברית'], ['ar', 'العربية'], ['hi', 'हिन्दी'], ['ja', '日本語'], ['ko', '한국어'], ['zh-CN', '中文']]
// what each hand does. The world reads the same keys (engine/hands.js, office/game.js). The house has more floors than doors: they have their own
const FLOORS = inHouse() ? { keys: [[['PgUp', 'PgDn'], 'One floor up or down'], [['F'], 'Find a floor or somebody']], touch: [[['Right edge'], 'Slide to another floor']], pad: [[['LB', 'RB'], 'One floor down or up, the next tab in a screen']] } : { keys: [], touch: [], pad: [[['LB', 'RB'], 'The next tab']] }
export const CONTROLS = {
  keys: [[['W', 'A', 'S', 'D'], 'Walk'], [['Drag'], 'Look around'], [['Wheel'], 'Closer, or farther away'], [['Shift'], 'Run'], [['Space'], 'Jump'], [['E'], inHouse() ? 'Do what the button says' : 'Do what the button says, take something, throw it'], [['Y', 'N', 'W'], 'Answer who waits: yes, no, or a few words'], [['Z'], words().seeAll], ...FLOORS.keys, [['1', '6'], 'Open the screens'], [['Tab'], 'Go through the buttons'], [['Esc'], 'Back, or these settings']],
  touch: [[['Left thumb'], 'Walk'], [['Right thumb'], 'Look around'], [['Tap'], 'Talk to somebody, look at a thing, jump'], ...FLOORS.touch],
  pad: [[['Left stick'], 'Walk'], [['Right stick'], 'Look around'], [['A'], 'Jump, or press a button'], [['B'], 'Do what the button says, or go back'], [['Y'], words().seeAll], [['View'], 'Go to the round buttons'], ...FLOORS.pad, [['Start'], 'These settings']]
}
export class Prefs extends Panel {
  title = 'Settings'; sign = 'settings'
  get key() { return 'settings' } focus() { return null }
  // one of a few: a row of small buttons
  choose(key, name, options, { say } = {}) { const { s } = this, now = s.settings[key]; return h('div.pref', { key }, h('div.main', h('b', name), say && h('small', say)), h('div.days', { role: 'radiogroup', 'aria-label': name }, options.map(([v, t]) => h('button', { key: String(v), role: 'radio', 'aria-checked': String(now === v), class: now === v ? 'on' : '', onclick: () => { s.settings[key] = v; s.sound('tick') } }, t)))) }
  // Another building: an office with so many floors is a tower already, and its admin may look at it as one. Nobody else is asked; whoever
  // is in the Tower finds the way back here. Two pictures; the page opens again in the other one
  get other() { return choice() && (!inHouse() || this.link.admin && (this.s.office.floors?.length ?? 0) >= TOWER) }
  looks() {
    const { s } = this, now = look(), card = (id, name, say) => h('button.look', { key: id, role: 'radio', 'aria-checked': String(now === id), class: now === id ? 'on' : '', onclick: () => { if (now === id) return; s.sound('tick'); choose(id, s.settings) } }, h('img', { src: new URL(`look-${id}.webp`, import.meta.url).href, alt: '', width: 320, height: 200, draggable: 'false' }), h('span.main', h('b', name), h('small', say)), now === id && h('b.tick', icon('check')))
    return h('div.looks', { key: 'looks', role: 'radiogroup', 'aria-label': 'How the office looks' }, card('house', 'The house', 'Everybody in sight'), card('tower', 'The Tower', 'A lift, a view, a rocket'))
  }
  draw() {
    const { s, link, folk } = this, { settings, office } = s, news = newsFresh(s), steps = stepsOf(s), open = steps.filter(t => !t.done).length, door = doors(link), p = link.person(link.me), row = (id, sign, name, say, go, many) => h('li', { key: id }, h('button.row.place', { onclick: go }, h('span.dot', icon(sign)), h('span.main', h('b', name), say && h('small', say)), many ? h('b.many.still', num(many)) : null, icon('next'))), other = (id, sign, name, say, href) => h('li', { key: id }, outside('a.row.place', href, null, h('span.dot', icon(sign)), h('span.main', h('b', name), h('small', say)), icon('open'))), loud = settings.sound ? settings.loud : 0
    return [h('ul.rows', { key: 'go' }, link.has('whats_new') && row('news', 'news', 'What’s new', news ? `${count(news, 'thing')} you have not seen` : 'What changed here, and what comes', () => s.show('news'), news), open > 0 && row('steps', 'bulb', 'First steps', `${num(steps.length - open)} of ${num(steps.length)} done`, () => s.show('steps')), row('places', 'floors', 'Where to?', cap(list([link.me && 'my desk', stalls(link.feed).length && (look() === 'house' ? 'the shop' : 'the shops'), 'every floor'].filter(Boolean))), () => s.show('places')), door.invite && other('invite', 'hello', 'Invite people', 'The page that you send to a colleague', door.invite), door.admin && other('tools', 'keeper', 'Admin page', 'People, tools, AI agents and rules', door.admin)),
      h('section.block', { key: 'sound' }, h('h4', 'Sound'), h('div.pref.loud', h('button.knob', { 'aria-label': settings.sound ? 'Sound off' : 'Sound on', 'aria-pressed': String(settings.sound), onclick: () => { settings.sound = !settings.sound; s.sound('tick') } }, icon(settings.sound ? 'sound' : 'mute')), h('input', { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'How loud', 'aria-valuetext': loud ? `${num(loud)} of 100` : 'off', value: loud, style: { '--at': `${loud}%` }, oninput: e => { const v = +e.target.value; settings.loud = v || settings.loud; settings.sound = v > 0 }, onchange: () => s.sound('coin') }), h('b.num', loud ? num(loud) : 'Off'))),
      h('section.block', { key: 'look' }, h('h4', 'Picture'), office.quality && this.choose('quality', 'Quality', [['auto', 'Automatic'], ['fine', 'Fine'], ['fast', 'Fast']]), this.choose('calm', 'Movement', [['auto', 'Automatic'], ['on', 'Less']]), h('label.pref', { key: 'lang' }, h('div.main', h('b', 'Numbers and dates'), h('small', bdi(`${num(1240)} · ${when(link.now, link.feed.office, 0)}`))), h('span.select', h('select', { 'aria-label': 'Language of numbers and dates', onchange: e => { settings.lang = e.target.value; s.sound('tick') } }, LANGS.map(([v, n]) => h('option', { value: v, selected: settings.lang === v }, n))), icon('down')))),
      this.other && h('section.block', { key: 'building' }, h('h4', 'Another building'), inHouse() && h('p.faint', `${count(office.floors.length, 'floor')}: that is a tower. Only you see this choice, for yourself.`), this.looks()),
      h('section.block', { key: 'news' }, h('h4', 'Short news at the edge'), this.choose('toasts', 'What shows up there', [['all', 'Everything'], ['mine', 'Only mine'], ['none', 'Nothing']], { say: 'Whoever waits for you always does' })),
      h('section.block', { key: 'keys' }, h('h4', { keys: 'Keys', touch: 'Fingers', pad: 'Controller' }[s.input]), h('dl.keys', (CONTROLS[s.input] ?? CONTROLS.keys).map(([k, t], i) => h('div', { key: String(i) }, h('dt', k.map((c, n) => [n && c === '6' ? h('i', 'to') : '', h('span.cap', c === '6' ? num(s.hud.row.length) : c)])), h('dd', t))))),
      p && link.about?.server?.name !== 'walk-in' /* (the demo: there one is nobody else, and nobody signs out) */ && h('section.block', { key: 'me' }, h('h4', 'You'), h('div.pref', h('button.who-chip', { onclick: () => s.show('person', { id: p.id }) }, bdi(folk.name(p, true))), link.about?.auth?.type === 'none' ? h('small.faint', 'In a test office everybody may be anybody') : h('button.btn.dark.small', { onclick: e => s.ask_('sign out', e.currentTarget, async () => { await link.signOut(); return { ok: true } }) }, icon('exit'), 'Sign out'))),
      h('p.faint.whose', { key: 'about' }, line`${link.feed.office.name}, ${words().about}`)]
  }
}
