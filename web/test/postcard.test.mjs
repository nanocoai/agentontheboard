// SPDX-License-Identifier: Apache-2.0
// The postcard of one's office: the whole house is on it, whatever the window and however many floors; and what stands on the card.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PHOTO, frame } from '../public/house/postcard.js'
import { RISE, X0, X1, Z0, Z1 } from '../public/house/plan.js'
import { fileName, sayings } from '../public/screens/postcard.js'
const { sin, cos, tan, PI, abs, max } = Math

// where a place of the house comes out in the window, in parts of its half height
function seen([x, y, z], { at, a, b, lens, r }) {
  const d = [x - at[0], y - at[1], z - at[2]], out = [sin(a) * cos(b), sin(b), cos(a) * cos(b)], right = [cos(a), 0, -sin(a)], up = [-sin(a) * sin(b), cos(b), -cos(a) * sin(b)], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
  const deep = r - dot(d, out), k = 1 / (deep * tan(lens * PI / 360)); return [dot(d, right) * k, dot(d, up) * k]
}
test('the whole house is in the picture, and it fills it', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080], [390, 844], [844, 390], [1000, 1000]]) for (const n of [1, 5, 9, 24]) {
    const f = frame(n, w, h), { cut } = f; assert.ok(cut.x >= -1e-9 && cut.y >= -1e-9 && cut.x + cut.w <= w + 1e-6 && cut.y + cut.h <= h + 1e-6, 'the cut lies in the window'); assert.ok(abs(cut.w / cut.h - PHOTO.w / PHOTO.h) < 1e-9)
    let wide = 0, high = 0; for (const x of [X0, X1]) for (const y of [0, n * RISE + 6]) for (const z of [Z0, Z1]) { const [p, q] = seen([x, y, z], f); wide = max(wide, abs(p) / (cut.w / h)); high = max(high, abs(q) / (cut.h / h)) }
    assert.ok(wide < 1 && high < 1, `${n} floors in ${w} x ${h}: ${wide.toFixed(2)} ${high.toFixed(2)}`); assert.ok(max(wide, high) > 0.8, `${n} floors in ${w} x ${h} are not small: ${wide.toFixed(2)} ${high.toFixed(2)}`)
  }
})
test('what stands on the card', () => {
  assert.deepEqual(sayings({ office: 'Null Island Ltd.', floors: 1 }), { title: 'Null Island Ltd.', line: '1 floor', foot: 'agentontheboard.dev', stamp: null })
  assert.deepEqual(sayings({ office: 'Null Island Ltd.', floors: 7, kind: 'The Big House', last: { n: 4, name: 'The Cinema' } }), { title: 'Null Island Ltd.', line: 'The Big House · 7 floors · new: The Cinema', foot: 'agentontheboard.dev', stamp: ['BUILD 4', 'PASSED'] })
})
test('a name for the file that every computer takes', () => {
  assert.equal(fileName('Null Island, Ltd.'), 'null-island-ltd.jpg'); assert.equal(fileName('  Käse & Söhne  '), 'kase-sohne.jpg'); assert.equal(fileName('חברה'), 'חברה.jpg'); assert.equal(fileName('/../'), 'our-office.jpg'); assert.equal(fileName('x'.repeat(300)).length, 64)
})
