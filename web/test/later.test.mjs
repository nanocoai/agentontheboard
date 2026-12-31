// SPDX-License-Identifier: Apache-2.0
// What comes only when somebody needs it: the styles of a room of one's own and of the designer (web/public/screens/dom.js: style), and scripts (web/public/engine/load.js: again).
// A line that breaks for a moment must not leave a window without its style, or a floor without its things, until the page is opened again.
//   node --test web/test/later.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, before, beforeEach, test } from 'node:test'
import { all, paper, press, says } from './dom.mjs'
import { style } from '../public/screens/dom.js'
import { Design } from '../public/screens/looks-door.js'
import { Toasts } from '../public/screens/toasts.js'
const web = new URL('../public/', import.meta.url), three = { three: 'build/three.webgpu.js', 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }; registerHooks({ resolve: (name, at, next) => next(three[name] || name.startsWith('three/addons/') ? new URL(`vendor/three/${three[name] ?? name.replace('three/addons', 'examples/jsm')}`, web).href : name, at) })
let free; const links = [], turn = () => new Promise(r => setTimeout(r, 0))
before(() => { free = paper('house'); const make = document.createElement; document.head = { append: l => links.push(l) }; document.querySelectorAll = () => links
  document.createElement = t => Object.defineProperties(Object.assign(make(t), { on: {}, addEventListener(k, f) { (this.on[k] ??= []).push(f) }, remove() { links.splice(links.indexOf(this), 1) }, tell(k) { if (k === 'load') this.sheet = {}; for (const f of this.on[k]) f({}) } }), { href: { get() { return this.getAttribute('href') } } }) })
after(() => free()); beforeEach(() => links.splice(0))

test('a style comes once, whoever needs it', async () => {
  const one = style('a.css'), two = style('a.css'); assert.equal(links.length, 1); links[0].tell('load'); await Promise.all([one, two]); await style('a.css'); assert.equal(links.length, 1, 'it is there already'); style('b.css'); assert.deepEqual(links.map(l => l.href), ['a.css', 'b.css'])
})
test('one that did not arrive is asked for again', async () => {
  const one = style('a.css'), two = style('a.css', 4000); links[0].tell('error'); await assert.rejects(one, /a\.css did not arrive/); await assert.rejects(two); assert.equal(links.length, 0, 'nothing is kept of it'); const next = style('a.css'); assert.equal(links.length, 1); links[0].tell('load'); await next
})
test('on a slow line one goes on without it, and it still comes', async () => { await style('a.css', 1); assert.equal(links[0].sheet, undefined); links[0].tell('load'); await style('a.css'); assert.equal(links.length, 1) })
test('the designer that came without its style says so, and is asked for again', async () => {
  const s = { link: { on() {} }, soon() {}, panel: null }, first = new Design(s, {}); assert.equal(links.length, 1); links[0].tell('error'); for (let i = 0; i < 40 && !first.gone; i++) await turn(); assert.match(says(first.draw()), /did not arrive\. Close it and open it again/)
  const again = new Design(s, {}); links[0].tell('error'); for (let i = 0; i < 40 && !again.gone; i++) await turn(); assert.equal(says(again.draw()), 'This still did not arrive. Load the page again'); assert.ok(all(again.draw(), 'button.btn')[0])
  const second = new Design(s, {}); assert.equal(links.length, 1); assert.match(links[0].href, /looks-design\.css$/); links[0].tell('load'); for (let i = 0; i < 40; i++) await turn(); assert.equal(second.gone, undefined)
})
test('a script is asked for again after a second, after two, four … and in the end every half a minute; after some minutes one gives up', async t => {
  Object.assign(globalThis, { location: new URL('http://localhost/house/'), matchMedia: () => ({ matches: false }) }); const { again } = await import('../public/engine/load.js'), waits = []; t.mock.method(globalThis, 'setTimeout', (f, ms) => { waits.push(ms / 1000); queueMicrotask(f) })
  let n = 0; assert.equal(await again(async () => { if (++n < 4) throw Error('the line broke'); return 'here' }), 'here'); assert.deepEqual(waits.splice(0), [1, 2, 4]); assert.equal(await again(async () => 'at once'), 'at once'); assert.deepEqual(waits, [])
  n = 0; await assert.rejects(again(async () => { n++; throw Error('never') }), /never/); assert.equal(n, 14); assert.deepEqual(waits.slice(0, 7), [1, 2, 4, 8, 16, 30, 30]); assert.ok(waits.reduce((a, b) => a + b) > 240); waits.splice(0); n = 0; await assert.rejects(again(async () => { n++; throw Error('never') }, 4)); assert.equal(n, 4, 'the crane has twelve seconds'); assert.deepEqual(waits, [1, 2, 4])
})
test('a message can carry a button of its own', () => {
  let n = 0; const t = Object.assign(Object.create(Toasts.prototype), { s: { folk: {} } }).line({ id: 1, icon: 'close', tone: 'bad', text: 'This room still does not open.', act: ['Load the page again', () => n++] }), [button] = all(t, 'button.btn'); assert.equal(says(t), 'This room still does not open. Load the page again'); press(button); assert.equal(n, 1)
})
