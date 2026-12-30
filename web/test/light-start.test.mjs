// SPDX-License-Identifier: Apache-2.0
// node --test web/test/light-start.test.mjs : a first visit loads nothing that its screen cannot show, and nothing that no page asks for.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { KEEP, less, pieces } from '../tools/robots-box.mjs'
import { half, ppm, shares, surfaces, WIDE } from '../tools/skin-phone.mjs'
const web = fileURLToPath(new URL('..', import.meta.url)), SKINS = ['public/assets/skin/', 'clubs/public/assets/skin/'].map(d => web + d)
// how wide and high a WebP picture is, from its first bytes (lossy, lossless or extended)
const size = file => { const b = readFileSync(file), kind = b.toString('latin1', 12, 16); if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, (n >> 14 & 0x3fff) + 1] } return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] }

test('each surface that is larger than a phone paints it has a small one, and only those', () => {
  for (const dir of SKINS) {
    const all = readdirSync(dir), large = surfaces(all).filter(f => Math.max(...size(dir + f)) > WIDE), small = existsSync(dir + 'phone') ? readdirSync(dir + 'phone').sort() : []
    assert.deepEqual(small, large, dir); for (const f of small) assert.deepEqual(size(`${dir}phone/${f}`), [WIDE, WIDE], f)
    // engine/load.js knows by the name which ones are small enough
    for (const f of surfaces(all)) assert.equal(/^(?:bark|soil)/.test(f), !large.includes(f), `${f}: skin() of engine/load.js asks a phone for the wrong one`)
  }
})
test('a small surface is the mean of the large one', () => {
  for (const [a, b] of [[1024, 512], [826, 512], [3, 2]]) { const l = shares(a, b); assert.equal(l.length, b); for (const p of l) assert.ok(Math.abs(p.reduce((n, [, s]) => n + s, 0) - 1) < 1e-9); const seen = new Set(l.flat().map(([k]) => k)); assert.equal(seen.size, a) }
  const { w, h, at } = ppm(Buffer.concat([Buffer.from('P6\n2 2\n255\n'), Buffer.from([0, 10, 255, 255, 10, 255, 0, 30, 255, 255, 30, 255])])); assert.deepEqual([w, h], [2, 2])
  // numbers are averaged as they are, colours as light: half black and half white is a light grey
  assert.deepEqual([...half({ w, h, at }, 1).at], [128, 20, 255]); assert.deepEqual([...half({ w, h, at }, 1, true).at], [188, 22, 255])
})

const box = web + 'public/assets/robots/', book = JSON.parse(readFileSync(box + 'club.json')), bin = readFileSync(box + 'club.bin')
const scripts = ['public', 'clubs/public'].flatMap(d => readdirSync(web + d, { recursive: true }).filter(f => f.endsWith('.js') && !/^(?:vendor|assets)\//.test(f)).map(f => readFileSync(`${web}${d}/${f}`, 'utf8')))
// Five smackers lie in the robots' file, so that everybody can tap at once. Every later one has a file of its own (assets/items/one),
// which only comes when somebody in sight carries it
const own = Object.entries(JSON.parse(readFileSync(web + 'public/assets/items/items.json')).items).filter(([, e]) => e.alone).map(([id]) => id), smackers = scripts.flatMap(s => [...s.matchAll(/^\s+'(smack-[\w-]+)': \{/gm)].map(m => m[1]))
test('the robots\' file has exactly the things that a page takes out of it', () => {
  const asked = new Set(scripts.flatMap(s => [...s.matchAll(/kit\.(?:thing\(|props\[)'([\w-]+)'/g)].map(m => m[1])).concat(smackers.filter(id => !own.includes(id))))
  assert.deepEqual(Object.keys(book.items).sort(), [...asked].sort()); assert.deepEqual(Object.keys(KEEP).sort(), [...asked].sort())
})
test('a smacker that is not in it has a file of its own, and no file is there for nothing', () => {
  for (const id of smackers) assert.ok(id in book.items !== own.includes(id), id); for (const id of own) assert.ok(existsSync(`${web}public/assets/items/one/${id}.bin`), id)
  assert.deepEqual(readdirSync(web + 'public/assets/items/one').map(f => f.replace('.bin', '')).sort(), own.sort())
})
test('and no byte that nothing names', () => {
  const all = [...new Map(pieces(book).map(([l, long]) => [l[0], long]))].sort((a, b) => a[0] - b[0]); let end = 0
  for (const [from, long] of all) { assert.ok(from >= end && from - end < 4, `${from - end} bytes before ${from}`); end = from + long } assert.ok(bin.length - end < 4 && end <= bin.length)
})
test('taking things out moves the others and changes none', () => {
  const now = less({ book, bin }, ['jetpack']), at = (f, [from], long) => f.bin.subarray(from, from + long), a = pieces({ ...book, items: { jetpack: book.items.jetpack } }), b = pieces(now.book); assert.deepEqual(Object.keys(now.book.items), ['jetpack']); assert.equal(a.length, b.length); assert.ok(now.bin.length < bin.length)
  a.forEach(([l, long], i) => { assert.deepEqual(b[i][0].slice(1), l.slice(1)); assert.ok(at({ bin }, l, long).equals(at(now, b[i][0], long))) }); assert.throws(() => less({ book, bin }, ['sofa']), /sofa/)
})
