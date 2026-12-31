// SPDX-License-Identifier: Apache-2.0
// The current of a floor (web/public/house/house.js, power): while it is off the water of the ponds stands still, and with it on it runs, from the first picture
// on. And the shadows have nothing to do with it: a floor that comes later throws one, whatever somebody has switched off. No browser and no graphics card here.
//   node --test web/test/current.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href
registerHooks({ resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at) })
const pen = () => new Proxy(() => {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : pen(), apply: () => pen(), set: () => true })
Object.assign(globalThis, { location: { search: '?tier=desk&plain', href: 'http://localhost/' }, self: globalThis, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }), document: { createElement: () => ({ getContext: pen }), body: { dataset: {} }, documentElement: { classList: { contains: () => false } } } })
const renderer = new Proxy({ domElement: { height: 800 }, backend: { isWebGPUBackend: true }, getClearColor: c => c }, { get: (o, k) => o[k] ?? (() => null), set: (o, k, v) => { o[k] = v; return true } })
const T = await import('three/webgpu'), { Light } = await import('../public/engine/light.js'), { House } = await import('../public/house/house.js'), { planOf } = await import('../public/house/plan.js')

test('the water runs from the first picture on, stands still without current, and runs again', () => {
  const stage = { time: 0, scene: new T.Scene(), light: new Light({}), picture: { renderer } }, house = new House(stage, planOf({ office: { id: 'o', name: 'Test Office', layout: { wings: [] } }, people: [] })), flat = new T.DataTexture(new Uint8Array(4), 1, 1), eye = new T.PerspectiveCamera(30, 1.6, 0.1, 200)
  Object.assign(house, { shapes: {}, sky: new T.Data3DTexture(new Uint8Array(4), 1, 1, 1), prints: flat }); house.build(); eye.position.set(0, 6, 30); eye.updateMatrixWorld(); const at = t => { stage.time = t; house.see(eye); return house.wet.value }
  assert.equal(at(2), 2, 'it runs'); house.power(0, 0); assert.equal(at(5), 2, 'no current'); const later = {}; house.shapes.later = { solid: new T.BufferGeometry() }
  for (const k of [0, 1]) { house.power(0, k); house.throws('later'); later[k] = house.casts.later[0].material; assert.ok(later[k]?.isMaterial, `a floor that comes later has a shadow (current: ${k})`) } assert.equal(later[0], later[1]); assert.equal(at(9), 9, 'and it runs again')
})
