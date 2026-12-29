// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/padel-nets.test.mjs : is the skin round a form whole, does it look outwards, does it lie on the form?
import test from 'node:test'
import assert from 'node:assert/strict'
import { page } from './things-room.mjs'
const { egg, melt, skin, stem, tubes } = await page('padel/nets.js')
const form = (x, y, z) => melt(egg(x, y, z, { c: [0.3, 0, 0], r: [0.5, 0.8, 0.45], a: 0.3 }), melt(egg(x, y, z, { c: [-0.35, 0.2, 0.1], r: [0.45, 0.5, 0.5] }), stem(x, y, z, [0, 0.4, 0, 0.1, 1.2, 0, 0.2, 0.12]), 0.15), 0.2)
test('the skin is whole, lies on the form and looks outwards', () => {
  const g = skin(form, [-1.3, -1.3, -1.1], [1.3, 1.6, 1.1], 0.07), p = g.attributes.position.array, n = g.attributes.normal.array, idx = g.index.array, edges = new Map(); assert.ok(p.length / 3 > 800)
  for (let i = 0; i < p.length; i += 3) { assert.ok(Math.abs(form(p[i], p[i + 1], p[i + 2])) < 0.012, `corner ${i / 3} is ${form(p[i], p[i + 1], p[i + 2])} away`); assert.ok(form(p[i] + n[i] * 0.05, p[i + 1] + n[i + 1] * 0.05, p[i + 2] + n[i + 2] * 0.05) > 0) }
  let wrong = 0; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = idx.slice(t, t + 3), at = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], [A, B, C] = [a, b, c].map(at), u = B.map((v, i) => v - A[i]), v = C.map((w, i) => w - A[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (m[0] * n[a * 3] + m[1] * n[a * 3 + 1] + m[2] * n[a * 3 + 2] < 0) wrong++; for (const [q, r] of [[a, b], [b, c], [c, a]]) { const k = q < r ? `${q} ${r}` : `${r} ${q}`; edges.set(k, (edges.get(k) ?? 0) + 1) } }
  assert.ok(wrong < idx.length / 3 * 0.01, `${wrong} triangles look inwards`); assert.ok([...edges.values()].every(k => k === 2), 'there is a hole')
})
test('a tube knows how far each corner is along the way', async () => { const T = await page('padel/three.js').catch(() => null) ?? await import('../../public/vendor/three/build/three.webgpu.js'), way = Array.from({ length: 12 }, (_, i) => new T.Vector3(i * 0.5, 0, 0)), g = tubes([{ points: way, wide: () => 0.1, tag: 3 }], 6), h = g.attributes.how.array, p = g.attributes.position.array; for (let i = 0; i < p.length / 3; i++) { assert.ok(Math.abs(h[i * 4] - p[i * 3]) < 1e-5); assert.ok(Math.abs(Math.hypot(p[i * 3 + 1], p[i * 3 + 2]) - 0.1) < 1e-6); assert.equal(h[i * 4 + 3], 3) } })
