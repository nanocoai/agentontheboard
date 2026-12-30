// SPDX-License-Identifier: Apache-2.0
// Back of the browser (public/way-back.js): it does what Escape does, one layer after the other, and only then it leaves the page. node --test web/test/way-back.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Back, layers } from '../public/way-back.js'
const sleep = ms => new Promise(r => setTimeout(r, ms))
// as much of a browser as this needs: a history that moves a moment after one asks it to, and a visitor who presses Back
function browser({ open = 0 } = {}) {
  const list = [{ other: true }, { state: null }, ...Array.from({ length: open }, (_, i) => ({ state: { 'office-layers': i + 1 } }))], hear = []; let i = list.length - 1; const b = { left: false, touched: true, all: () => list.length - 1, get at() { return i - 1 }, press(d = -1) { if (!list[i + d]) return; i += d; if (list[i].other) { b.left = true; return } for (const f of hear) f({ state: list[i].state }) } }
  b.win = { addEventListener: (t, f) => { if (t === 'popstate') hear.push(f) }, navigator: { get userActivation() { return { hasBeenActive: b.touched } } }, history: { get state() { return list[i].state }, pushState(state) { list.splice(i + 1); list.push({ state }); i++ }, replaceState(state) { list[i].state = state }, go(d) { setTimeout(() => b.press(d), 1) } } }; return b
}
// an office with one floor, a room and panels
function office() {
  const said = [], s = { game: { mode: 'tower', me: { mode: 'walk' }, whole() { said.push('whole'); this.mode = 'tower' } }, launch: { film: null, skip() { said.push('skip'); this.film = null } }, office: { screens: { stack: [], waitCard: { shown: null, hide() { said.push('hide'); this.shown = null } }, moments: { now: null, skip() { said.push('moment'); this.now = null } }, itemCard: { held: false, letGo() { said.push('let go'); this.held = false } }, back() { said.push(`close ${this.stack.pop().name}`) } } } }, q = s.office.screens
  q.ui = { homes: { on: false }, leaving: false, furnishing: false, hand: { held: null }, furnish(on) { said.push('done'); this.furnishing = on }, exit() { said.push('out'); this.leaving = true; setTimeout(() => { this.homes.on = this.leaving = false }, 5) } }; return { s, q, said }
}
const start = (s, b) => { const back = new Back(s, b.win); back.win.addEventListener('popstate', e => back.went(e.state?.['office-layers'] ?? 0)); return back }

test('from the outermost to the newest: the floor, my room, its shelf, a panel and the one it opened, a question; a film is on top of all', () => {
  const { s, q } = office(), names = () => layers(s).map(l => l[0]).join(' '); assert.equal(names(), ''); s.game.mode = 'me'; q.ui.homes.on = true; q.ui.furnishing = true; q.stack.push({ name: 'market' }, { name: 'ware' }); assert.equal(names(), 'floor room shelf market ware')
  q.ui.furnishing = false; q.stack = []; q.waitCard.shown = 'w1'; assert.equal(names(), 'floor room question'); s.above = () => [['demo', () => {}]]; q.moments.now = { act: { name: 'Go in' } }; assert.equal(names(), 'floor room question demo moment'); s.launch.film = [1]; assert.equal(names(), 'floor room question demo film'); q.tv = true; assert.equal(names(), '', 'a screen on the wall has nobody who goes back')
})
test('Back closes one thing after the other, and only then the page is left', async () => {
  const { s, q, said } = office(), b = browser(), back = start(s, b); s.game.mode = 'me'; back.look(); q.ui.homes.on = true; back.look(); q.stack.push({ name: 'bigger' }); back.look(); assert.equal(b.at, 3)
  b.press(); assert.deepEqual(said, ['close bigger']); b.press(); assert.deepEqual(said, ['close bigger', 'out']); back.look(); b.press(); assert.deepEqual(said, ['close bigger', 'out', 'whole']); assert.equal(b.left, false); await sleep(10); back.look(); await sleep(5); assert.equal(b.at, 0); b.press(); assert.equal(b.left, true)
})
test('closed with its cross: the entry goes too, and no press of Back is wasted', async () => {
  const { s, q, said } = office(), b = browser(), back = start(s, b); q.stack.push({ name: 'board' }, { name: 'thread' }); back.look(); assert.equal(b.at, 2); q.stack = []; back.look(); back.look(); await sleep(8); assert.equal(b.at, 0); back.look(); await sleep(8); assert.equal(b.at, 0); assert.deepEqual(said, [], 'nothing else was closed'); b.press(); assert.equal(b.left, true)
})
test('one panel instead of another in the same moment changes nothing; a new one takes the entry of the old one', async () => {
  const { s, q } = office(), b = browser(), back = start(s, b); q.stack = [{ name: 'people' }]; back.look(); q.stack = [{ name: 'market' }]; back.look(); assert.equal(b.all(), 2); q.stack = []; back.look(); await sleep(8); q.stack = [{ name: 'news' }]; back.look(); assert.equal(b.all(), 2); assert.equal(b.at, 1)
})
test('something opens while the browser is still on its way back: it stays open', async () => {
  const { s, q, said } = office(), b = browser(), back = start(s, b); q.stack = [{ name: 'people' }]; back.look(); q.stack = []; back.look(); q.stack = [{ name: 'market' }]; await sleep(8); assert.deepEqual(said, []); assert.equal(q.stack.length, 1); back.look(); assert.equal(b.at, 1); b.press(); assert.deepEqual(said, ['close market'])
})
test('whoever has touched nothing leaves with one press', () => { const { s } = office(), b = browser(), back = start(s, b); b.touched = false; s.game.mode = 'me'; back.look(); assert.equal(b.all(), 1); b.touched = true; back.look(); assert.equal(b.at, 1) })
test('the page was opened again while something was open: the entries of before go', async () => { const { s } = office(), b = browser({ open: 3 }), back = start(s, b); s.game.mode = 'me'; back.look(); await sleep(8); back.look(); assert.equal(b.at, 1); b.press(); b.press(); assert.equal(b.left, true) })
test('what does not want to close yet (the first moment of a film) stays, and nobody is thrown out', () => { const { s } = office(), b = browser(), back = start(s, b); s.launch.film = [1]; s.launch.skip = () => {}; back.look(); b.press(); assert.equal(b.left, false); back.look(); assert.equal(b.at, 1) })
