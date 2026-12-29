// SPDX-License-Identifier: Apache-2.0
// Names on the court (padel/people.js). A guest's own place on the board once said "robot"; and the name of whoever stood behind somebody
// lay over the one in front.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const T = await import('three/webgpu')
globalThis.innerWidth = 1000; globalThis.innerHeight = 600
const { People } = await page('padel/people.js'), tag = () => ({ children: [{ style: {}, classList: { toggle() {} } }, { style: {}, textContent: '' }], classList: { toggle() {} }, style: {} })
// the eye stands at z = 12 and looks along the court; ana plays at z = 0, and whoever is in `home` stands at the edge of it
function court({ people, home = [], fans = [], two = false }) {
  const camera = new T.PerspectiveCamera(40, 1000 / 600, 0.1, 100); camera.position.set(0, 2, 12); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(true); const players = [0, 1, 2, 3].map(i => ({ seat: i, x: 0, y: 0, z: -30 - i, out: -1 }))
  const s = { two, live: { people }, match: { players }, view: { camera }, home: { list: home }, cast: { fans } }, p = new People(s); p.tags = [0, 1, 2, 3].map(tag); return Object.assign(p, { run(seconds = 0.5) { for (let t = 0; t < seconds; t += 1 / 60) p.heads(1 / 60, true, true) }, shown: i => !!p.tags[i].on })
}
const body = (x, z, state = 'here') => ({ state, at: new T.Vector3(x, 0, z) })

test('who plays as a guest reads "You" at the own place, and robots stay robots', () => {
  const p = court({ people: [{ seat: 0, id: null, name: '', me: true }] }); assert.deepEqual([0, 1, 2, 3].map(i => p.name(i)), ['You', '', '', ''])
  const q = court({ people: [{ seat: 0, id: null, name: '', me: true }, { seat: 1, id: null, name: '', me: true }], two: true }); assert.deepEqual([0, 1, 2].map(i => q.name(i)), ['You', 'Player 2', '']); assert.equal(court({ people: [{ seat: 0, id: 'ana', name: 'Ana', me: true }] }).name(0), 'Ana')
})
test('a name goes when somebody nearer hides its owner, and comes back', () => {
  const ana = [{ seat: 0, id: 'ana', name: 'Ana', me: false }], me = body(0, 8), p = court({ people: ana, home: [me] }), [q] = p.s.match.players; q.z = 6.6; p.run(); assert.equal(p.shown(0), false, 'right behind me')
  me.at.x = 1.6; p.run(); assert.equal(p.shown(0), true, 'beside me'); me.at.x = 0; p.run(0.1); assert.equal(p.shown(0), true, 'not for a moment only'); p.run(); assert.equal(p.shown(0), false); me.state = 'off'; p.run(); assert.equal(p.shown(0), true, 'who is not here hides nobody')
  me.state = 'here'; me.at.set(0, 0, 3); p.run(); assert.equal(p.shown(0), true, 'who stands behind her hides nothing')
})
test('a head that looks out over somebody keeps its name, also between two of them', () => {
  const p = court({ people: [{ seat: 0, id: 'ana', name: 'Ana' }], home: [body(0, 7.7)] }), [q] = p.s.match.players; q.z = -6; q.y = 1.2; p.run(); assert.equal(p.shown(0), true); p.s.home.list = [body(-1, 8), body(1, 8)]; q.y = 0; p.run(); assert.equal(p.shown(0), true)
})
test('guests on the steps and those who play hide a name too; a feeling is always to be seen', () => {
  const p = court({ people: [{ seat: 0, id: 'ana', name: 'Ana' }], fans: [{ seat: { x: 0, y: 0, z: 8 } }] }), [q, other] = p.s.match.players; q.z = 6.6; p.run(); assert.equal(p.shown(0), false); p.s.cast.fans[0].gone = true; p.run(); assert.equal(p.shown(0), true)
  other.z = 8; p.run(); assert.equal(p.shown(0), false); p.felt[0] = 1; p.run(0.1); assert.equal(p.shown(0), true); assert.equal(p.tags[0].children[1].style.display, 'none', 'the feeling, without the name')
})
