// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/things-fit.test.mjs : how the things sit on the seven bodies. Nothing deep in a head, nothing that floats
// beside somebody, no two things in one place. (Who has to mend one asks web/clubs/tools/things-cuts.mjs: it lists the worst first.)
import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { cells, loose, under } from '../tools/things-cuts.mjs'
import { BODIES, page, stage } from './things-room.mjs'
const { kit, things } = await stage(), { book } = things, { BAND, GLASS } = await page('club/things-fit.js'), { max, min, hypot } = Math, mm = v => Math.round(v * 1000)
const WORN = new Set(['hat', 'back', 'shirt', 'feet', 'hands', 'neck', 'racket']), ids = Object.keys(book).filter(i => WORN.has(book[i].slot)), LO = [-1.75, -0.02, -1.6], HI = [1.75, 3.1, 1.6], FULL = { hat: 'crown', back: 'jetpack', aura: 'lightning', shirt: 'shirt-sash', feet: 'boots-gold', hands: 'wristbands', neck: 'scarf-stripes', racket: 'rk-golden' }
// A hat is wider than the head it sits on is flat, and a soft scarf lies on round shoulders: a little of them is under the skin. How much of
// two things may be in one place: a scarf under the straps of a bag. (Every one of these was looked at, from all sides.)
const DEEP = { hat: 0.062, neck: 0.042, back: 0.034 }, SHARE = 0.19, SAME = 0.11
for (const id of BODIES) test(`${id}: whatever is put on sits on it`, () => {
  const r = kit.make(id), at = new Map(); for (const name of ids) {
    const e = book[name], p = things.piece(r, name); assert.ok(p, `${name} has no place`); for (const { pos, weights: w } of p.parts) { let out = -1; for (let i = 0; i < pos.length; i++) if (!(pos[i] > LO[i % 3] && pos[i] < HI[i % 3])) out = i - i % 3; assert.equal(out, -1, `${name} is far away: ${[...pos.slice(out, out + 3)].map(mm)}`); for (let i = 0; i < w.length; i += 4) if (w[i] + w[i + 1] + w[i + 2] + w[i + 3] !== 255) assert.fail(`${name}: a corner hangs on nothing`) }
    const u = under(things, r, name), l = loose(things, r, name); assert.ok(u.deep < (DEEP[e.slot] ?? 0.004) && u.share < SHARE, `${name}: ${mm(u.deep)} mm under the skin, ${mm(u.share) / 10} % of it, at ${u.at?.map(mm)}`); assert.equal(l.n, 0, `${name}: a part of it floats at ${l.at?.map(mm)}`); at.set(name, cells(things, r, name))
  }
  for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) { const slots = [book[a].slot, book[b].slot]; if (slots[0] === slots[1] || slots.includes('shirt')) continue; const [few, many] = [at.get(a), at.get(b)].sort((x, y) => x.size - y.size); let n = 0; for (const c of few) if (many.has(c)) n++; assert.ok(n / few.size < SAME, `${a} and ${b}: ${mm(n / few.size) / 10} % of it is in the same place`) }
})
// (at an edge as thin as a feather a few do, and more of them in the few triangles of far away: there nobody can see it)
const FEW = [0.012, 0.045, 0.16]
test('no corner looks to the inside: it would be a dark dent', () => {
  for (const id of BODIES) { const r = kit.make(id); for (const name of ids) for (const { pos, nrm, order } of things.piece(r, name).parts) for (const [l, list] of order.entries()) {
    const s = new Float32Array(pos.length); for (let t = 0; t < list.length; t += 3) { const [a, b, c] = [list[t] * 3, list[t + 1] * 3, list[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]; for (const i of [a, b, c]) { s[i] += uy * vz - uz * vy; s[i + 1] += uz * vx - ux * vz; s[i + 2] += ux * vy - uy * vx } }
    let bad = 0, all = 0; for (let i = 0; i < s.length; i += 3) { const n = hypot(s[i], s[i + 1], s[i + 2]); if (n < 1e-9) continue; all++; if ((s[i] * nrm[i] + s[i + 1] * nrm[i + 1] + s[i + 2] * nrm[i + 2]) / n < -0.25) bad++ } assert.ok(bad <= all * FEW[l], `${name} on ${id}, level ${l}: ${bad} of ${all}`)
  } }
})
test('what is far away is simple, and a shirt is made at once', () => {
  // (a racket keeps what is drawn on it)
  for (const name of ids) { if (book[name].slot === 'shirt') continue; const [a, b, c] = things.shape(name).order.map(l => l.length / 3); assert.ok(b < a * 0.62 && c < b * 0.62 && c < (book[name].slot === 'racket' ? 1100 : 700), `${name}: ${a}, ${b}, ${c} triangles`) }
  for (const id of BODIES) { const [a, b] = things.piece(kit.make(id), 'shirt-classic').parts[0].order.map(l => l.length / 3); assert.ok(a < 12000 && b < 5400, `the shirt of ${id}: ${a}, ${b} triangles`) }
})
test('no colour runs into another, also far away', () => {
  // (the models of the shirts by themselves do, when they are as tall as a thumbnail; on a body a shirt is sewn in another way)
  for (const name of Object.keys(book)) { if (!book[name].at || book[name].slot === 'shirt') continue; const { tint, order } = things.shape(name); for (const [l, list] of order.entries()) { let mixed = 0; for (let t = 0; t < list.length; t += 3) for (let k = 0; k < 3; k++) if (tint[list[t] * 4 + k] !== tint[list[t + 1] * 4 + k] || tint[list[t] * 4 + k] !== tint[list[t + 2] * 4 + k]) { mixed++; break } assert.equal(mixed, 0, `${name}, level ${l}: ${mixed} of ${list.length / 3} triangles have two colours`) } }
})
test('a strap goes around the body at every distance, never through it', async () => {
  const { more } = await page('club/things-more.js'), { skin } = await page('club/things-fit.js'); for (const id of BODIES) for (const name of ['backpack', 'flag-pole']) {
    const body = things.body(kit.make(id)), [{ pos, order }] = more(body, name, book[name], null); for (const [l, list] of order.entries()) { let deep = 0; for (let t = 0; t < list.length; t += 3) { const [x, y, z] = [0, 1, 2].map(a => (pos[list[t] * 3 + a] + pos[list[t + 1] * 3 + a] + pos[list[t + 2] * 3 + a]) / 3); deep = max(deep, skin(body, y, Math.atan2(x, z)) - hypot(x, z)) } assert.ok(deep < 0.007, `${name} on ${id}, level ${l}: ${mm(deep)} mm under the skin`) }
  }
})
test('the number and the sign of the club are on the front of every shirt, below the face', async () => {
  const { measure } = await page('club/things-shirt.js'); for (const id of BODIES) { const b = things.body(kit.make(id)), m = measure(b), half = m.little / 2; assert.ok(m.chest + half < b.wide(m.small).w * 0.93, `${id}: ${mm(m.chest)} of ${mm(b.wide(m.small).w)} to the side`); assert.ok(m.small - half > m.hem && m.small + half < Math.min(m.top, b.face.lo[1]), `${id}: at ${mm(m.small)}, from ${mm(m.hem)} to ${mm(b.face.lo[1])}`) }
})
test('a full dress is two pictures more to draw, and all the shapes are one small file', () => {
  for (const id of BODIES) { const r = kit.make(id), n = () => { let c = 0; r.group.traverse(o => { if (o.isMesh && o.visible) c++ }); return c }, bare = n(); things.dress(r, FULL); assert.ok(n() - bare <= 2, `${id}: ${n()} instead of ${bare}`); things.undress(r); assert.equal(n(), bare) }
  const size = ['things.bin', 'things.json'].reduce((s, f) => s + statSync(new URL('../public/assets/things/' + f, import.meta.url)).size, 0); assert.ok(size < 2e6, `${size} bytes`)
})
test('glasses and headband: the shape and the numbers that bend it are the same', () => {
  for (const [name, g] of Object.entries(GLASS)) { const { pos } = things.shape(name); let wide = 0, back = 0; for (let i = 0; i < pos.length; i += 3) { wide = max(wide, pos[i]); back = min(back, pos[i + 2]) } assert.ok(Math.abs(wide - g.hinge[0]) < 0.012, `${name}: ${wide} wide`); assert.ok(Math.abs(back - (g.hinge[1] - g.long)) < 0.012, `${name}: its arms end at ${back}`) }
  const { pos } = things.shape('headband'); for (const [y, r] of BAND) { let near = 9; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - y) < 0.004) near = min(near, hypot(pos[i], pos[i + 2])); assert.ok(near > r - 0.004 && near < r + 0.02, `inside, at ${y}: ${near} instead of ${r}`) }
})
