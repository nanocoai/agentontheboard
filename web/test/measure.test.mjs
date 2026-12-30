// SPDX-License-Identifier: Apache-2.0
// Clothes for a character of a pack: its measure is taken by program (public/office/measure.js). Here one of the six robots plays such a
// character: what the program finds must be what somebody measured by hand for the tailor.   node --test web/test/measure.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COSTUMES } from '../public/office/costumes.js'
import { measure } from '../public/office/measure.js'
import { Body, Suit, thin } from '../public/office/tailor.js'
import { MeshoptDecoder } from '../public/vendor/three/examples/jsm/libs/meshopt_decoder.module.js'
await MeshoptDecoder.ready
// (as lists() in public/engine/load.js, which needs a page around it)
const at = f => new URL(`../public/assets/robots/${f}`, import.meta.url), book = JSON.parse(readFileSync(at('club.json'))), all = new Uint8Array(readFileSync(at('club.bin'))), file = {
  corners([from, long, stride, count], Kind) { const out = new Uint8Array(count * stride); MeshoptDecoder.decodeVertexBuffer(out, count, stride, all.subarray(from, from + long)); return new Kind(out.buffer) },
  order([from, long, count]) { const out = new Uint8Array(count * 4); MeshoptDecoder.decodeIndexBuffer(out, count, 4, all.subarray(from, from + long)); return new Uint32Array(out.buffer) },
  places(e, r) { const q = file.corners(r, Uint16Array), n = q.length / 4, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) out[i * 3 + a] = e.lo[a] + q[i * 4 + a] * e.span / 65535; return out }
}
const body = id => { const e = book.robots[id], pos = file.places(e, e.pos), n = pos.length / 3; return { e, names: [...e.bones.map(b => b.name), 'feeler'], pos, nrm: file.corners(e.nrm, Int8Array), jnt: file.corners(e.jnt, Uint8Array), wgt: file.corners(e.wgt, Uint8Array), tint: file.corners(e.paint, Uint8Array), surf: file.corners(e.surf, Uint8Array), idx: file.order(e.idx), uv: new Uint16Array(n * 2).fill(777), away: new Uint8Array(n).fill(16), made: { bones: e.bones, face: null, plate: null, window: null, room: [[0, 0.7, 0.6], [2, 0.7, 0.6]] } } }

test('the program finds the same body as the tape measure', () => {
  for (const id of ['bot-blue', 'bot-gold', 'bot-violet']) {
    const made = measure(body(id)), hand = new Body(id); assert.ok(Math.abs(made.arm - hand.arm) < 0.02, `${id}: the shoulder`)
    for (let y = 0.6; y < Math.min(1.25, hand.top - 0.15); y += 0.05) { const m = hand.m(y), [x] = hand.round(Math.PI / 2, m), [, z] = hand.round(Math.PI, m); assert.ok(Math.abs(made.skin(Math.PI / 2, y) - x) < 0.07, `${id}: ${made.skin(Math.PI / 2, y).toFixed(3)} instead of ${x.toFixed(3)} wide at ${y.toFixed(2)}`); assert.ok(Math.abs(made.skin(Math.PI, y) - Math.abs(z)) < 0.07, `${id}: ${made.skin(Math.PI, y).toFixed(3)} instead of ${Math.abs(z).toFixed(3)} deep at ${y.toFixed(2)}`) }
    for (const l of made.limbs) { assert.ok(Math.abs(l.along(0.2028) - 0.2028) < 0.02 && Math.abs(l.along(0.52) - 0.52) < 0.05, `${id}: the arm`); assert.ok(l.ankle > 0.05 && l.ankle < 0.2 && l.shoe[3] > l.shoe[2] + 0.15, `${id}: the shoe`); for (const v of [0.02, 0.1, 0.3, 0.5]) assert.ok(Math.abs(l.reach(l.along(v)) - v) < 1e-6, 'there and back') }
  }
})
test('an outfit for such a body: whole numbers, on the floor, and its own corners keep their picture', () => {
  const b = body('bot-blue'), made = measure(b)
  for (const what of ['dino', 'firefighter', 'banana', 'cardboard']) {
    const t = new Suit('pack:someone', { fine: 0.4, made }); COSTUMES[what].make(t); const s = t.finish(b); assert.ok(s.pos.every(Number.isFinite) && s.nrm.every(Number.isFinite), what); let low = 9; for (let i = 1; i < s.pos.length; i += 3) low = Math.min(low, s.pos[i]); assert.ok(low > -0.02, `${what}: ${low} below the floor`)
    let kept = 0; for (let i = 0; i < s.own; i++) if (s.uv[i * 2] === 777) { kept++; assert.equal(s.away[i], 16) } assert.ok(kept > 100, `${what}: ${kept} corners with their own picture`); const far = thin(s, 0.13, { least: 0.16, plain: true }); assert.ok(far.idx.length > 600 && far.idx.length < s.idx.length, what)
  }
})
