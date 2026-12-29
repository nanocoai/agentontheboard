// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-hands.test.mjs : every key, every button of a controller and every touch button of the ring does what the
// panels say, from the first game of a visit on. The page's own hands (engine/hands.js) and the game's own reading of them, without a picture.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const ears = {}, listen = (name, fn) => (ears[name] ??= []).push(fn), tell = (name, e) => { for (const fn of ears[name] ?? []) fn({ preventDefault() {}, ...e }) }; let pads = []
Object.assign(globalThis, { addEventListener: listen, innerWidth: 1440, innerHeight: 810 }); document.addEventListener = () => {}; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true })
const { Hands } = await page('engine/hands.js'), { Game } = await page('soccer/game.js'), WISHES = ['kick', 'jump', 'dash', 'power'], pad = (...on) => ({ connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: +on.includes(i) })) })
// what soccer/main.js leaves of the hands while a panel has the keys
const HANDS_OFF = { move: [0, 0], look: [0, 0], act: false, calm: false, press: false, codes: new Set(), hits: new Set(), pad: null, pointers: [] }
// a game just begun, on a page just opened: nobody has ever asked for a second person
const begun = () => { for (const k in ears) delete ears[k]; pads = []; const stage = { hands: new Hands({ addEventListener() {} }), signs: { held: {} }, eye: { wish: (x, y) => [x, y] } }, game = { stage, live: { game: { players: [{}, {}] }, seats: [0, 1], say() {} }, thumbs: new Map(), pulse: [{}, {}], swap() {} }, wishes = (input, who) => { const h = Game.prototype.read.call(game, input, 1 / 60, who); return WISHES.filter(k => h[k]) }; return { stage, now: () => ({ game, input: stage.hands.read(1 / 60) }), read: () => wishes(stage.hands.read(1 / 60), 0), both: () => { const input = stage.hands.read(1 / 60); return [0, 1].map(who => wishes(input, who)) }, rest: () => { for (let i = 0; i < 20; i++) { const input = stage.hands.read(1 / 60); for (const who of [0, 1]) if (!who || input.second) Game.prototype.read.call(game, input, 1 / 60, who) } } } }

test('the keys of the first game', () => { const g = begun(); for (const [code, wish] of [['Space', 'jump'], ['KeyJ', 'kick'], ['ShiftLeft', 'dash'], ['KeyE', 'power'], ['Enter', 'kick'], ['ShiftRight', 'dash']]) { tell('keydown', { code }); assert.deepEqual(g.read(), [wish], code); tell('keyup', { code }); g.rest(); assert.deepEqual(g.read(), [], `${code} let go`) } })
test('the touch buttons of the first game', () => { const g = begun(); for (const wish of WISHES) { g.stage.signs.held[wish] = true; assert.deepEqual(g.read(), [wish]); g.stage.signs.held[wish] = false; g.rest(); assert.deepEqual(g.read(), [], `${wish} let go`) } })
test('the controller of the first game', () => { const g = begun(); for (const [button, wish] of [[0, 'jump'], [2, 'kick'], [1, 'dash'], [3, 'power']]) { pads = [pad(button)]; assert.deepEqual(g.read(), [wish], `button ${button}`); pads = [pad()]; g.rest(); assert.deepEqual(g.read(), [], `button ${button} let go`) } })
test('the browser\'s quick search stays shut while a game runs: it would take all the keys', () => {
  const g = begun(), { hands } = g.stage, shut = (code, key, more) => { let k = false; tell('keydown', { code, key, preventDefault() { k = true }, ...more }); tell('keyup', { code }); return k }, field = { target: { closest: () => ({}) } }
  // it goes by what a key writes: on a Hebrew keyboard the two are where one runs
  const opens = [['Slash', '/'], ['Quote', "'"], ['KeyQ', '/'], ['KeyW', "'"]]; hands.playing = () => true; for (const [code, key] of opens) { assert.equal(shut(code, key), true, code); assert.equal(shut(code, key, field), false, 'somebody writes'); assert.equal(shut(code, key, { ctrlKey: true }), false) }
  assert.equal(shut('KeyJ', 'j'), false); assert.equal(shut('Slash', '.'), false); hands.playing = () => false; for (const o of opens) assert.equal(shut(...o), false, 'no game: the search is the browser\'s'); delete hands.playing; assert.equal(shut('Slash', '/'), false); assert.equal(shut('Space', ' '), true)
})
test('two people at one screen, and a card lies over the game: both have their hands off, and the game goes on', () => {
  const g = begun(); g.stage.hands.two = true; tell('keydown', { code: 'Enter' }); const { game, input } = g.now(); for (const second of [null, undefined]) for (const who of [0, 1]) { const h = Game.prototype.read.call(game, { ...input, ...HANDS_OFF, second }, 1 / 60, who); assert.deepEqual([h.x, h.y, ...WISHES.filter(k => h[k])].map(v => v || 0), [0, 0]) } tell('keyup', { code: 'Enter' })
})
test('two people at one screen: everybody has all of it, and nobody has the hands of the other one', () => {
  const g = begun(); g.stage.hands.two = true; for (const [who, code, wish] of [[0, 'Space', 'jump'], [0, 'KeyJ', 'kick'], [0, 'ShiftLeft', 'dash'], [0, 'KeyE', 'power'], [1, 'Period', 'jump'], [1, 'Enter', 'kick'], [1, 'ShiftRight', 'dash'], [1, 'Slash', 'power']]) { tell('keydown', { code }); const all = g.both(); assert.deepEqual(all[who], [wish], code); assert.deepEqual(all[1 - who], [], `${code} is not for the other one`); tell('keyup', { code }); g.rest() }
  // one controller belongs to the second person, and with two of them everybody has one
  for (const [button, wish] of [[0, 'jump'], [2, 'kick'], [1, 'dash'], [3, 'power']]) { pads = [pad(button)]; assert.deepEqual(g.both(), [[], [wish]], `one controller, button ${button}`); pads = [pad()]; g.rest(); pads = [pad(button), pad()]; assert.deepEqual(g.both(), [[wish], []], `two controllers, button ${button}`); pads = [pad(), pad()]; g.rest() }
})
