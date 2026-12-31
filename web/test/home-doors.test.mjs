// SPDX-License-Identifier: Apache-2.0
// The doors of a room of one's own (web/public/home/ui.js: go, exit). They shut, the room is made behind them, they open. Whoever presses something else meanwhile (the room of
// somebody else, "Back", their own room) gets there right after: never two rooms at once, and the doors never shut and open at the same time. No browser here: doors and rooms
// only write down what happens to them, and complain when it is not their turn.
//   node --test web/test/home-doors.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, before, test } from 'node:test'
import { paper } from './dom.mjs'
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href
registerHooks({ resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at) })
Object.assign(globalThis, { location: { search: '?tier=desk', href: 'http://localhost/' }, self: globalThis, innerWidth: 1000, innerHeight: 1000, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }), document: { createElement: () => ({ getContext: () => null }), body: { dataset: {} } }, fetch: () => new Promise(() => {}), Image: class {}, Worker: class { postMessage() {} terminate() {} } })
const { Ui } = await import('../public/home/ui.js'), nap = (ms = 3) => new Promise(r => setTimeout(r, ms))
let free; before(() => { free = paper('house') }); after(() => free())

// me, bo and cy have a room; the one of dee does not open. (The clock runs fast: nobody waits for the shortest time that the doors stay shut)
function street(t) {
  let clock = 0, shut = false, moves = false; t.mock.method(performance, 'now', () => clock += 700)
  const said = [], homes = Object.fromEntries(['me', 'bo', 'cy', 'dee'].map(p => [p, { size: 'container', readme: '', things: [1, 2, 3, 4] }])), link = { me: 'me', feed: { homes, office: { name: 'The office' }, shop: { homes: { sizes: [{ id: 'container', name: 'The Container' }], things: [] } } }, person: id => ({ id }), on: () => () => {} }
  const door = (to, name) => async () => { assert.equal(moves, false, 'the doors do one thing after the other'); assert.equal(shut, !to, `they ${name} and are it already`); moves = true; said.push(name); await nap(); moves = false; shut = to }
  const rooms = { stage: {}, on: false, person: null, room: null, homeOf: p => homes[p] ?? null, color: () => '#888', arrive() {},
    async open(p) { assert.ok(shut && !this.room && !this.on, 'one room at a time, and behind the doors'); this.person = p; const room = this.room = { view: {} }; await nap(); if (p === 'dee') throw Error('does not open'); assert.equal(this.room, room); room.made = true },
    enter() { assert.ok(shut && this.room?.made && !this.on); this.on = true; said.push(this.person) }, leave() { assert.ok(shut, 'nobody sees how it goes'); if (this.on) { this.on = false; this.close() } }, close() { this.room = null } }
  const ui = Object.assign(Object.create(Ui.prototype), { homes: rooms, link, s: { link, folk: { name: p => p.id }, say() {}, shut() {}, home() {}, soon() {} }, el: { hidden: true, style: { setProperty() {} } }, tool: {}, words: [], doors: { style: { setProperty() {} } }, doorName: { replaceChildren() {} }, doorLine: {}, furnishing: false, tools() {}, draw() {}, soon() {}, shutDoors: door(true, 'shut'), openDoors: door(false, 'open') })
  return { ui, news: () => said.splice(0).join(' '), get closed() { return shut || moves } }
}

test('into a room, into the next one, and out', async t => {
  const { ui, news } = street(t); await ui.exit(); assert.equal(news(), '', 'whoever is in no room stays where they are'); await ui.go('bo'); assert.equal(news(), 'shut bo open'); await ui.go('bo'); assert.equal(news(), '', 'I am here already'); await ui.go('me'); assert.equal(news(), 'shut me open'); assert.equal(ui.at, 'me'); await ui.exit(); assert.equal(news(), 'shut open'); assert.equal(ui.at, null)
})
test('whoever presses another room while the doors still move gets there right after, at whatever moment', async t => {
  for (let late = 0; late < 16; late += 2) { const s = street(t), { ui } = s, first = ui.go('bo'); await nap(late); const next = ui.go('me'); await Promise.all([first, next]); assert.equal(s.news(), 'shut bo open shut me open', `${late} ms later`); assert.equal(ui.at, 'me'); assert.equal(s.closed, false); t.mock.restoreAll() }
})
test('"Back" while the next room is being made: out of it again as soon as it is there; and twice is once', async t => {
  const { ui, news } = street(t); await ui.go('me'); news(); const on = ui.go('bo'); await Promise.all([on, ui.exit(), ui.exit()]); assert.equal(news(), 'shut bo open shut open'); assert.equal(ui.at, null); await Promise.all([ui.go('cy').then(() => ui.exit()), nap(8).then(() => ui.go('me'))]); assert.ok(['me', null].includes(ui.at)); assert.equal(ui.homes.on, ui.at === 'me')
})
test('a room that does not open says so, and the next one opens', async t => {
  const { ui, news } = street(t), lost = ui.go('dee'), next = ui.go('cy'); await assert.rejects(lost, /does not open/); await next; assert.equal(news(), 'shut open shut cy open'); assert.equal(ui.at, 'cy')
})
test('the first evening in a new room does not hold the doors: one can leave in the middle of it', async t => {
  const { ui, news } = street(t), { goes } = ui; ui.goes = async (...a) => ({ ...await goes.apply(ui, a), film: new Promise(() => {}) }); ui.go('me'); await nap(30); assert.equal(news(), 'shut me open'); await ui.exit(); assert.equal(news(), 'shut open'); assert.equal(ui.at, null)
})
test('the style of the rooms did not arrive: one is told, the next press asks again, and whoever is told twice may load the page again', async t => {
  const { enter } = await import('../public/screens/home.js'), { ui, news } = street(t), links = [], told = [], s = { ui, shut() {}, toast: q => told.push([q.text, q.act?.[0]]) }, make = document.createElement; t.mock.method(console, 'error', () => {}); document.head = { append: l => links.push(l) }; document.querySelectorAll = () => links
  document.createElement = q => Object.assign(make(q), { on: {}, addEventListener(k, f) { this.on[k] = f }, remove() { links.splice(links.indexOf(this), 1) } }); const press = async how => { const way = enter(s, 'bo'); await nap(); assert.equal(links.length, 1, 'it is asked for'); links[0].on[how](); await way }, SOON = ['This room does not open. Try again in a moment.', undefined]
  try {
    await press('error'); assert.deepEqual(told.splice(0), [SOON]); assert.equal(news(), '', 'the doors never shut'); assert.equal(ui.at, null); await press('error'); assert.deepEqual(told.splice(0), [['This room still does not open.', 'Load the page again']])
    await press('load'); assert.deepEqual(told, []); assert.equal(ui.at, 'bo'); assert.equal(news(), 'shut bo open'); await ui.exit(); links.splice(0); await press('error'); assert.deepEqual(told, [SOON], 'and that was long ago')
  } finally { document.createElement = make }
})
