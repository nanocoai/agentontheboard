// SPDX-License-Identifier: Apache-2.0
// The padel club on a phone: thin lists of triangles over the corners of the club, its robots and its guests (tools/padel-thin.mjs), and the
// light of the corners that are left. Three files and the club's own script must belong together, or the club stands there without light.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chain, dome, keep, named, net } from '../public/engine/few.js'
process.env.TIER = 'phone'; const { page } = await import('./things-room.mjs'), { json, pack } = await page('engine/load.js'), book = await json('padel-few.json'), file = await pack('padel-few.bin'), lists = l => l.map(o => file.order(o)), sum = l => l.reduce((a, b) => a + b, 0)

test('few triangles: the lists, the light and the club belong together', async () => {
  const { build } = await page('padel/build.js'), { sets } = build({ fine: 0.5 }), light = await json('light/padel-small.json'); let eye = 0, soft = 0
  assert.deepEqual(Object.keys(book.sets).sort(), Object.keys(sets).sort())
  for (const [name, S] of Object.entries(sets)) {
    const n = S.pos.length / 3, l = lists(book.sets[name]), lit = light.sets.find(s => s.name === name), left = named(n, l), K = keep(S, l); assert.equal(l.length, 2, name)
    assert.equal(lit.of, n, `${name}: the light is older than the club. Bake it again`); assert.equal(lit.count, left.length, `${name}: the light is older than the lists. Run padel-thin.mjs`)
    assert.equal(K.pos.length / 3, left.length); for (const [i, [from, many]] of K.levels.entries()) { assert.equal(many, l[i].length); for (let q = 0; q < many; q += 97) { const a = K.idx[from + q] * 3, b = l[i][q] * 3; assert.deepEqual([...K.pos.slice(a, a + 3)], [...S.pos.slice(b, b + 3)].map(Math.fround)) } }
    eye += l[0].length / 3; soft += l[1].length / 3; assert.ok(l[1].length < l[0].length && l[0].length <= S.idx.length, name)
  }
  assert.ok(eye < 160e3 && soft < 60e3, `the club has ${eye} triangles for the eye and ${soft} for the glass floor`)
})

test('few triangles: every robot has a list for each distance, and every guest has one of them', async () => {
  const club = await json('robots/club.json'), shapes = await pack('robots/club.bin'), { guests } = await page('padel/cast.js')
  for (const [id, { body, face }] of Object.entries(book.robots)) { const l = lists(body), e = club.robots[id], n = shapes.places(e, e.pos).length / 3; assert.equal(l.length, book.far.length, id); l.forEach((list, i) => { assert.ok(list.length && list.length % 3 === 0 && list.every(v => v < n)); if (i) assert.ok(list.length < l[i - 1].length, `${id}: list ${i} is no shorter`) }); assert.equal(lists(face).length, 2) }
  assert.equal(book.guests.length, guests().length); assert.ok(book.guests.every(i => i >= 0 && i < book.far.length))
})

test('few triangles: the whale of a phone is whole', () => {
  const raw = readFileSync(new URL('../public/assets/padel-whale-small.bin', import.meta.url)), at = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), [n, many, soft] = new Uint32Array(at, 0, 3), I = new Uint32Array(at, 16 + n * 12, many + soft)
  assert.equal(at.byteLength, 16 + n * 12 + (many + soft) * 4); assert.ok(soft > 0 && soft < many && many / 3 < 25e3 && I.every(v => v < n)); assert.equal(new Set(I.subarray(0, many)).size, n)
})

test('few triangles: a half ball has no hole and looks outward, and a net is every triangle of its rows', () => {
  const { pos, lists: [fine, rough] } = dome([3, 20], [2, 10]), P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
  for (const [l, sides] of [[fine, 20], [rough, 10]]) {
    const edges = new Map(); let area = 0; for (let i = 0; i < l.length; i += 3) { const [a, b, c] = [l[i], l[i + 1], l[i + 2]], [A, B, C] = [a, b, c].map(P), up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); assert.ok(up > 0); area += up / 2; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? `${p} ${q}` : `${q} ${p}`; edges.set(k, (edges.get(k) ?? 0) + 1) } }
    const once = [...edges].filter(([, n]) => n === 1); assert.equal(once.length, sides); assert.ok([...edges.values()].every(n => n < 3)); for (const [k] of once) for (const v of k.split(' ')) assert.ok(Math.abs(P(+v)[2]) < 1e-6) // only the rim is open
    assert.ok(Math.abs(area - sides / 2 * Math.sin(Math.PI * 2 / sides)) < 1e-6) // seen from the front: the whole disc, once
  }
  assert.deepEqual(net(5, 2, [0, 1]), [5, 8, 6, 6, 8, 9, 6, 9, 7, 7, 9, 10]); assert.deepEqual(net(0, 2, [0, 2], 2), [0, 6, 2, 2, 6, 8])
  const { idx, levels } = chain([[7, 8, 9], [9, 8, 7, 7, 8, 9]]); assert.deepEqual(levels, [[0, 3], [3, 6]]); assert.equal(sum([...idx]), 72)
})
