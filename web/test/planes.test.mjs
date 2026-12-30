// SPDX-License-Identifier: Apache-2.0
// Nothing in the house may flicker because two surfaces lie in one place: the packed shapes, as the page gets them, are searched for it
// (tools/house/planes.mjs, which also names the places), and the eye keeps the depth of the picture fine enough for the rest. No browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { among, rooms, things } from '../tools/house/planes.mjs'
const SHEET = 0.0625 /* square metres: a sheet of paper */, says = l => l.slice(0, 12).map(e => `${e.parts} at ${e.at.join(' ')}: ${e.area} cm² that look ${e.looks}, ${e.inks.join(' on ')}, ${e.apart} mm apart (all of this plane: ${e.all} cm²)`).join('\n') + (l.length > 12 ? `\nand ${l.length - 12} more (node web/tools/house/planes.mjs)` : '')

// a square of 40 cm that looks to the front, with a colour of its own
const square = (colour, z, { x = 0, y = 1, half = 0.2 } = {}) => ({ pos: Float32Array.from([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [x + a * half, y + b * half, z])), idx: Uint32Array.from([0, 1, 2, 0, 2, 3]), look: () => ({ all: colour, kind: '0', ink: colour.join() }) })
const BLACK = [0.02, 0.02, 0.02], CREAM = [0.8, 0.7, 0.6]
test('the search finds what would flicker, and only that', () => {
  const [found, ...more] = among({ wall: square(CREAM, 0), board: square(BLACK, 0.0001, { x: 0.1 }) }); assert.equal(more.length, 0); assert.equal(found.area, 1200); assert.deepEqual([found.looks, found.at[0]], ['front', 0.05])
  assert.deepEqual(among({ wall: square(CREAM, 0), board: square(BLACK, 0.003) }), [], '3 mm before the wall it stands still')
  assert.deepEqual(among({ wall: square(CREAM, 0), same: square(CREAM, 0) }), [], 'nobody sees which of two that look the same is in front')
  assert.deepEqual(among({ wall: square(CREAM, 0), board: square(BLACK, 0), before: square(CREAM, 0.05, { half: 3 }) }), [], 'behind a cupboard nobody sees it')
})
test('no two surfaces of the house lie in one place: from close by, from far away, and in a tall house', async () => {
  assert.equal(says(await rooms({ lods: ['near'], apart: 0.0002, much: SHEET })), '')
  assert.equal(says(await rooms({ lods: ['few', 'tiny'], apart: 0.0002, much: SHEET * 1.6 })), '')
})
test('and none in the furniture of the rooms of one\'s own', async () => assert.equal(says(await things({ apart: 0.0002, much: SHEET })), ''))

test('the eye tells depths in steps of less than a tenth of a millimetre, and cuts off nothing before it', async () => {
  // (the modules are found as the page finds them)
  const web = new URL('../public/', import.meta.url), { imports } = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(readFileSync(new URL('index.html', web), 'utf8'))[1]); registerHooks({ resolve(name, at, next) { const k = Object.keys(imports).find(k => k === name || k.endsWith('/') && name.startsWith(k)); return next(k ? new URL(imports[k] + name.slice(k.length), web).href : name, at) } })
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); put('location', { search: '' }); put('matchMedia', () => ({ matches: false, addEventListener() {} })); put('document', { body: { classList: { contains: () => false } }, documentElement: { dataset: {}, classList: { contains: () => true } } })
  const { Eye } = await import('../public/house/eye.js'), { PerspectiveCamera, Vector3 } = await import('../public/vendor/three/build/three.core.js')
  for (const [w, h] of [[1280, 800], [390, 844], [844, 390], [2560, 1080]]) for (const n of [1, 6, 24]) for (const [mode, near] of [['house', 0], ['floor', 0], ['floor', 0.5], ['floor', 1]]) {
    put('innerWidth', w); put('innerHeight', h); const camera = new PerspectiveCamera(), V = () => new Vector3(), eye = new Eye({ camera, view: { aside: [0, 0], to: V(), at: V(), seenAt: V(), seenTo: V(), over() {}, put() {} } }, { n, lid() {} }); eye.go(mode, { floor: 0, now: true }); eye.in = eye.inTo = near; eye.update(9); eye.update(9)
    const { r } = eye.now, step = r * r / camera.near / 2 ** 24, who = `${w} x ${h}, ${n} floors, ${mode} ${near}: the eye is ${r.toFixed(1)} m away, its front plane ${camera.near.toFixed(2)} m`
    assert.ok(step < 1e-4, `${who}: steps of ${(step * 1000).toFixed(2)} mm`); assert.ok(camera.near < Math.max(r * 0.04, r - 90) /* (the house and its yard reach not so far towards the eye) */, who)
  }
})
