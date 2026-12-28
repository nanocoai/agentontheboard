// The rooms and their light, without a browser: node --test web/test/rooms.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ORDER, make } from '../public/office/build.js'
import { packAir, packCorners, readAir, readCorners } from '../public/office/light-pack.js'
import { press } from '../public/office/press.js'
import { lightFiles } from '../tools/lib/light-files.js'

const dice = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const weights = [[1.4, 0.93, 1.18], [1.6, 1.2, 0.85], [1.1, 0.95, 0.9], [0.7, 0.46, 0.67]].map((t, k) => t.map(v => v * [0.9, 0.4, 24, 0.8][k] / 65025))
// light as rooms have it: calm, with a jump now and then
const lit = (n, sides, seed) => { const rnd = dice(seed), J = sides * 16, b = new Uint8Array(n * J), v = Array.from({ length: J }, () => 20 + rnd() * 120); for (let i = 0; i < n; i++) for (let k = 0; k < J; k++) { v[k] = Math.min(255, Math.max(0, rnd() < 0.03 ? rnd() * 255 : v[k] + (rnd() - 0.5) * 6)); b[i * J + k] = v[k] } return b }
const letters = b => b.some(v => v > 63 && (v < 128 || v > 135))

test('a room says the same about itself whether its shapes are made or not', () => {
  const say = x => JSON.stringify(x, (k, v) => typeof v === 'function' ? 'function' : v)
  for (const level of [0, 4]) for (const name of ORDER) { const whole = make(name, level).info, dry = make(name, level, { dry: true }).info; assert.equal(say(dry), say(whole), `${name} at level ${level}: a paint or a place of it throws dice, or it looks at the corners it made`) }
})

test('light: what is read is what was told, near enough for every eye, and there is never a letter in it', () => {
  for (const [n, sides, seed] of [[1, 1, 1], [700, 1, 2], [500, 2, 3]]) {
    const light = lit(n, sides, seed), told = packCorners(light, n, sides, 4, { weights, share: 0.014, own: 0.055 }), J = sides * 16, wide = J + 8, to = new Uint8Array(n * wide), at = readCorners(told, 0, n, sides, 4, { open: 6 }, to, 8, wide); assert.equal(at, told.length); assert.equal(letters(told), false)
    let worst = 0; for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) for (let c = 0; c < 3; c++) { let a = 0, b = 0; for (let k = 0; k < 4; k++) { const o = s * 16 + k * 4 + c; a += light[i * J + o] ** 2 * weights[k][c]; b += to[i * wide + 8 + o] ** 2 * weights[k][c] } if (a > 0.05) worst = Math.max(worst, Math.abs(b / a - 1)) } assert.ok(worst < 0.09, `off by ${(worst * 100).toFixed(1)} %`)
    for (let i = 0; i < n; i++) { assert.deepEqual([...to.subarray(i * wide, i * wide + 8)], Array(8).fill(0)); assert.ok(Math.abs(to[i * wide + 11] - light[i * J + 3]) <= 3) }
  }
})

test('light in the air: the same', () => {
  const [X, Y, Z] = [5, 4, 6], n = X * Y * 6 * Z, all = [0, 1, 2, 3].map(k => lit(n / 4, 1, 10 + k)), told = packAir(all, X, Y * 6, Z, X, Y, { weights, share: 0.03, own: 0.08, colour: 2 })
  told.forEach((b, k) => { assert.equal(letters(b), false); const [back, at] = readAir(b, 0, X, Y * 6, Z, X, Y, { colour: 2 }); assert.equal(at, b.length); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) assert.ok(Math.abs(back[i * 4 + c] - all[k][i * 4 + c]) <= 1 + 0.5 + 0.08 * all[k][i * 4 + c], `point ${i}`) })
})

test('the files: one for each kind and distance, every shape found again', () => {
  const kinds = ['walk0', 'gate'], n = [3, 2, 4], sets = kinds.flatMap((kind, q) => [0, 1, 4].flatMap(level => { const m = make(kind, level); return [[m.S, 1], [m.G, 2]].filter(([S]) => S.pos.length).map(([S, sides]) => ({ ...S, kind, level, sides, count: S.pos.length / 3, pos: S.pos, idx: S.idx, bytes: lit(S.pos.length / 3, sides, q * 10 + level) })) }))
  const files = lightFiles({ order: kinds, parts: ['sky', 'sun', 'lamps', 'low'].map((name, k) => ({ name, top: [0.9, 0.4, 24, 0.8][k] })), air: { n, zones: kinds.map(() => ({ from: [0, 0, 0], step: [1, 1, 1] })), points: [0, 1, 2, 3].map(k => lit(n[0] * 2 * n[1] * 6 * n[2] / 4, 1, k)) }, sets }), book = JSON.parse(files['rooms.json'])
  assert.deepEqual(Object.keys(files).sort(), ['far/gate.bin', 'far/walk0.bin', 'near/gate.bin', 'near/walk0.bin', 'phone/gate.bin', 'phone/walk0.bin', 'rooms.json'])
  for (const s of sets) { const e = book.kinds[s.kind][s.level === 0 ? 'near' : s.level === 4 ? 'phone' : 'far'], l = e.sets.find(l => l.level === s.level && l.sides === s.sides), made = press(s, s.sides, 4, (to, from, wide) => readCorners(files[e.file], l.from, s.count, s.sides, 4, e, to, from, wide)); assert.equal(l.count, s.count); assert.equal(l.order, s.idx.length); assert.equal(made.bytes.length, s.count * (8 + s.sides * 16)); assert.equal(made.order.length, s.idx.length) }
})

const at = new URL('../public/assets/light/', import.meta.url), here = existsSync(new URL('rooms.json', at))
test('the light in the folder belongs to the rooms as they are now', { skip: !here && 'no light here: tools/office-bake.sh' }, () => {
  const book = JSON.parse(readFileSync(new URL('rooms.json', at))), old = new Set(); assert.deepEqual([...book.order].sort(), [...ORDER].sort())
  for (const name of ORDER) for (const level of [0, 1, 2, 3, 4]) {
    const m = make(name, level), e = book.kinds[name]?.[level === 0 ? 'near' : level === 4 ? 'phone' : 'far']; for (const [S, sides] of [[m.S, 1], [m.G, 2]]) { const l = e?.sets.find(l => l.level === level && l.sides === sides); if (S.pos.length / 3 !== (l?.count ?? 0) || S.idx.length !== (l?.order ?? 0)) old.add(name) }
    if (e) assert.ok(existsSync(new URL(e.file, at)), e.file)
  }
  assert.deepEqual([...old], [], 'these rooms are newer than their light: run tools/office-bake.sh')
})
