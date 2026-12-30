// SPDX-License-Identifier: Apache-2.0
// A 3D model of one's own (public/looks): what comes in is measured and made one of ours, what lies is refused with a plain sentence, and
// how a thing without legs moves. No browser: the pictures on a model are looked at with web/tools and by eye.
//   node --test web/test/own-model.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { MeshoptSimplifier } from '../public/vendor/three/examples/jsm/libs/meshopt_simplifier.module.js'
import { Wrong, sized } from '../public/looks/glb.js'
import { BONES, MOST, convert, large, moved, packed } from '../public/looks/model.js'
import { ownId, stands } from '../public/looks/parts.js'
import { MOVES, humanMoves, toyMoves } from '../public/looks/toy.js'
import { BACK, HAT, fits, shape, unshape } from '../public/office/fit.js'
import { found, isModel, isPicture, refuse } from '../public/screens/looks-model.js'
import { CALLED, Maker, box, boxes, figure, glb, person, png } from './made-glb.mjs'

const item = name => new Uint8Array(readFileSync(new URL(`../../packs/default/${name}.glb`, import.meta.url))), simplifier = MeshoptSimplifier
const near = (a, b, far = 0.02) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= far), fine = l => { for (const v of l) if (!Number.isFinite(v)) return false; return true }
const span = m => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < m.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]) } return { lo, hi } }

test('somebody with a skeleton stands like us, whatever program made them: arms out, legs down, on the floor, 1.6 m tall', async () => {
  const first = await convert(person()); assert.equal(first.kind, 'human'); assert.deepEqual(first.bones.map(b => b.name), BONES.map(b => b[0]))
  assert.ok(Math.abs(first.tall - 1.6) < 1e-3); const { lo, hi } = span(first); assert.ok(Math.abs(lo[1]) < 0.01 && Math.abs(hi[1] - 1.6) < 0.02 && hi[0] > 0.6, 'the arms are out')
  for (const how of [...Object.keys(CALLED).map(names => ({ names })), { arms: 45 }, { arms: 80 }, { back: true }, { size: 100 }, { names: 'blender', arms: 60, back: true, size: 0.01 }]) {
    const m = await convert(person(how)); assert.equal(m.kind, 'human', JSON.stringify(how)); for (const [i, b] of m.bones.entries()) assert.ok(near(b.at, first.bones[i].at), `${JSON.stringify(how)}: ${b.name} is at ${b.at}`)
    // (whoever looked away looks at us now: the toes are in front)
    const toes = m.pos.filter((v, i) => i % 3 === 2 && m.pos[i - 1] < 0.05); assert.ok(Math.max(...toes) > -Math.min(...toes), `${JSON.stringify(how)}: the toes`)
  }
})

test('a thing stands on the floor, in the middle, and is not larger than we are, whatever its size was', async () => {
  for (const [w, h, d] of [[30, 40, 20], [0.01, 0.02, 0.01], [4, 0.5, 1], [0.1, 9, 0.1], [2, 0, 1], [9, 0.02, 0.4]]) {
    const m = await convert(boxes([{ size: [w, h, d], at: [100, 50, -7] }])), { lo, hi } = span(m), say = `${w} x ${h} x ${d}`; assert.equal(m.kind, 'toy', say)
    assert.ok(Math.abs(lo[1]) < 1e-3, `${say}: on the floor`); assert.ok(Math.abs(lo[0] + hi[0]) < 1e-3 && Math.abs(lo[2] + hi[2]) < 1e-3, `${say}: in the middle`); assert.ok(hi[1] <= 2.4 + 1e-3 && Math.max(hi[0], hi[2]) <= 0.6, `${say}: ${hi}`)
  }
  const chair = await convert(item('items/racing-chair')); assert.ok(chair.tall > 1.2 && chair.tall <= 1.3)
})

test('a file that says it is packed already is measured all the same', async () => {
  const m = await convert(boxes([{ size: [1, 1, 1] }])); for (const k of [300, 0.5]) { const pos = m.pos.map((v, i) => i % 3 ? v : v * k), again = await convert(packed({ ...m, pos }, null)), { lo, hi } = span(again); assert.equal(again.kind, 'toy'); assert.ok(hi[0] - lo[0] <= 1.2 && hi[1] <= 1.3, `${k} times as wide: ${hi}`); assert.ok(again.tall >= 0.4) }
})

test('one of our own characters stays what it is, and does all that we do', async () => {
  const m = await convert(item('cast/bot-mint/bot-mint'), { simplifier }); assert.equal(m.kind, 'kit'); assert.ok(m.face, 'its face lives'); assert.ok(m.order.length / 3 <= MOST.near)
})

test('a very fine model is thinned out: for near, and for three distances of the crowd', async () => {
  // a ball of 90,000 triangles
  const n = 300, pos = [], idx = []; for (let i = 0; i <= n / 2; i++) for (let j = 0; j <= n; j++) { const a = i / (n / 2) * Math.PI, b = j / n * 2 * Math.PI; pos.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); if (i && j) { const q = i * (n + 1) + j; idx.push(q, q - 1, q - n - 1, q - 1, q - n - 2, q - n - 1) } }
  const k = new Maker(); k.doc.meshes = [{ primitives: [{ attributes: { POSITION: k.list(Float32Array.from(pos), 'VEC3') }, indices: k.list(Uint32Array.from(idx), 'SCALAR') }] }]; k.doc.nodes = [{ mesh: 0 }]; k.doc.scenes[0].nodes = [0]
  const m = await convert(k.file(), { simplifier }); assert.equal(m.facts.triangles, 90_000); for (const [l, most] of [[m.order, MOST.near], [m.close, MOST.close], [m.middle, MOST.middle], [m.far, MOST.far]]) assert.ok(l.length / 3 <= most && l.length / 3 > most * 0.5, `${l.length / 3} of ${most}`)
  const { lo, hi } = span(m); assert.ok(Math.abs(hi[1] - m.tall) < 0.02 && Math.abs(hi[0] + lo[0]) < 0.02, 'and it is a ball still')
})

test('what we send to the office is read there as the same model', async () => {
  for (const f of [item('items/rubber-duck'), item('cast/corgi/corgi'), item('cast/bot-sky/bot-sky'), person({ arms: 45, back: true })]) {
    const m = await convert(f, { simplifier }), again = await convert(await packed(m, null), { simplifier }); assert.deepEqual([again.kind, again.order.length, again.count], [m.kind, m.order.length, m.count]); assert.ok(Math.abs(again.tall - m.tall) < 0.01)
    for (const [i, b] of again.bones.entries()) assert.ok(near(b.at, m.bones[i].at, 1e-3), b.name); assert.equal(!!again.face, !!m.face); assert.ok(near([...again.tint.slice(0, 400)], [...m.tint.slice(0, 400)], 1), 'its colours')
  }
})

test('a file that lies is refused with a sentence, or it is harmless. Never a number that is none, never a long wait', async () => {
  const plain = { size: [1, 1, 1] }, list = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), one = (change, corners = list) => { const k = new Maker(); k.doc.meshes = [{ primitives: [{ attributes: { POSITION: k.list(corners, 'VEC3') } }] }]; k.doc.nodes = [{ mesh: 0 }]; k.doc.scenes[0].nodes = [0]; change?.(k); return k.file() }
  const lies = {
    'a corner that is no number': one(null, Float32Array.from([0, 0, 0, 1, 0, 0, NaN, 1, 0])), 'a corner at 1e38 m, and it says 1 m': one(k => Object.assign(k.doc.accessors[0], { min: [0, 0, 0], max: [1, 1, 1] }), Float32Array.from([0, 0, 0, 1e38, 0, 0, 0, 1e38, 0])),
    'a triangle whose corner is not there': one(k => { k.doc.meshes[0].primitives[0].indices = k.list(Uint16Array.from([0, 1, 999]), 'SCALAR') }), 'a list longer than the file': one(k => { k.doc.accessors[0].count = 4e9 }), 'a piece 1e300 times as large': one(k => { k.doc.nodes[0].scale = [1e300, 1e300, 1e300] }),
    'the same piece 100,000 times': one(k => { k.doc.scenes[0].nodes = Array(100_000).fill(0) }), 'pieces in a ring': one(k => { k.doc.nodes = [{ children: [1], mesh: 0 }, { children: [0] }] }), 'a paint, a picture and a scene that are not there': one(k => { k.doc.meshes[0].primitives[0].material = 77; k.doc.materials = [{ normalTexture: { index: 55 } }]; k.doc.textures = [{ source: 99 }]; k.doc.scene = 12 }),
    'a lamp of 1e38': boxes([plain], k => { Object.assign(k.doc.materials[0], { emissiveFactor: [1e38, -1e38, 0], extensions: { KHR_materials_emissive_strength: { emissiveStrength: 1e38 } } }) }), 'thousands of panes in one place': one(k => { k.doc.nodes = [{ children: Array.from({ length: 5000 }, (_, i) => i + 1) }, ...Array.from({ length: 5000 }, () => ({ mesh: 0 }))] }),
    'bones that are no numbers': person().length && (() => { const f = person(), t = Buffer.from(f).toString('latin1').replace('"translation":[0,0.95,0]', '"translation":["a",null]'.padEnd(24)); return new Uint8Array(Buffer.from(t, 'latin1')) })(), 'nothing to see': one(null, new Float32Array(9)), 'nothing in it': glb({ asset: { version: '2.0' } }), 'not a model at all': new Uint8Array(Buffer.from('<svg onload=alert(1)>')), 'its first half': person().slice(0, 9000)
  }
  for (const [name, f] of Object.entries(lies)) {
    const t = performance.now(); let m = null; try { m = await convert(f, { simplifier }) } catch (e) { assert.ok(e instanceof Wrong, `${name}: ${e.stack}`); assert.match(e.message, /^[A-Z].{10,160}\.$/s, name) } assert.ok(performance.now() - t < 8000, `${name}: it took ${performance.now() - t} ms`)
    if (m) { assert.ok(fine(m.pos) && fine(m.bones.flatMap(b => b.at)) && fine([m.tall]), `${name}: a number that is none`); assert.ok(m.tall > 0 && m.tall <= 2.4 && Math.max(...m.pos.map(Math.abs)) <= 2.5, `${name}: ${m.tall}`) }
  }
  await assert.rejects(convert(lies['thousands of panes in one place']), /on top of each other/); await assert.rejects(convert(lies['a corner that is no number']), /damaged/)
})

test('whatever its bones do, no corner gets farther and no triangle larger than we reckoned', async () => {
  let seed = 11; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, turn = () => { const q = [dice() - 0.5, dice() - 0.5, dice() - 0.5, dice() - 0.5], l = Math.hypot(...q); const [x, y, z, w] = q.map(v => v / l); return ([a, b, c]) => { const [p, q, r] = [y * c - z * b, z * a - x * c, x * b - y * a].map(v => v * 2); return [a + w * p + y * r - z * q, b + w * q + z * p - x * r, c + w * r + x * q - y * p] } }
  for (const [file, wild] of [[person(), false], [figure(), false], [person({ names: 'vrm' }), true], [figure({ tied: 9 }), true]]) {
    const m = await convert(file), list = m.order; assert.notEqual(m.kind, 'toy'); if (wild) for (let i = 0; i < m.count; i++) { const cut = [dice(), dice()].sort().map(v => Math.round(v * 255)); m.wgt.set([cut[0], cut[1] - cut[0], 255 - cut[1], 0], i * 4); for (let q = 0; q < 3; q++) m.jnt[i * 4 + q] = 1 + Math.floor(dice() * 12) } // (corners on any three bones)
    const { reach, most: [most] } = moved(m, [list]), rest = []; m.bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at : b.at.map((v, k) => v + rest[b.up][k]) }); let far = 0, large = 0
    for (let pose = 0; pose < 60; pose++) {
      const at = [], R = []; m.bones.forEach((b, i) => { const own = turn(), up = b.up; if (up < 0) { at[i] = [0, 0, 0]; R[i] = v => v } else { const p = R[up](b.at); at[i] = p.map((v, k) => v + at[up][k]); R[i] = v => R[up](own(v)) } })
      const P = Array.from({ length: m.count }, (_, i) => { const o = [0, 0, 0]; for (let q = 0; q < 4; q++) { const w = m.wgt[i * 4 + q] / 255, b = m.jnt[i * 4 + q]; if (w) R[b]([0, 1, 2].map(k => m.pos[i * 3 + k] - rest[b][k])).forEach((v, k) => { o[k] += (v + at[b][k]) * w }) } return o }); let sum = 0
      for (let t = 0; t < list.length; t += 3) { const [a, b, c] = [P[list[t]], P[list[t + 1]], P[list[t + 2]]], u = b.map((v, k) => v - a[k]), v = c.map((x, k) => x - a[k]); sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 } large = Math.max(large, sum); for (const i of list) far = Math.max(far, Math.hypot(...P[i].map((v, k) => v - at[1][k])))
    }
    assert.ok(far <= reach + 1e-3 && far > reach * 0.35, `${far} m, reckoned ${reach}`); assert.ok(large <= most * 1.001 && large > most * 0.1, `${large} m2, reckoned ${most}`)
  }
})

test('who would be everywhere after lifting an arm stays one piece, and keeps still', async () => {
  const good = await convert(figure({ plate: {} }), { simplifier }); assert.equal(good.kind, 'kit'); assert.ok(good.face && good.reach < 1.5); assert.deepEqual(good.facts.notes, [])
  // the shoulders are far away; or thousands of small triangles hang on both hands
  for (const how of [{ away: 1000 }, { away: 3 }, { tied: 3000 }, { tied: 3000, name: 'office kit' }, { away: 50, name: 'office human' }]) {
    const m = await convert(figure({ ...how, plate: {} }), { simplifier }), say = JSON.stringify(how); assert.equal(m.kind, 'toy', say); assert.ok(m.jnt.every((b, i) => !m.wgt[i] || b === 2), `${say}: on one bone`); assert.equal(m.face, null); assert.ok(m.tall <= 1.31 && m.wide <= 1.16 && m.reach < 1.6, say); assert.match(found({ ...m }), /One thing: its bones get too far from each other, so it stays one piece\./); const { lo, hi } = span(m); assert.ok(Math.abs(lo[0] + hi[0]) < 0.01 && Math.abs(lo[1]) < 0.01, `${say}: where it stands`)
  }
  await assert.rejects(convert(figure({ away: 1e30 })), Wrong)
  // a toy is one, also when the file hangs it on arms
  const toy = await convert(figure({ name: 'office toy' })); assert.equal(toy.kind, 'toy'); assert.ok(toy.jnt.every((b, i) => !toy.wgt[i] || b === 2)); for (const name of ['office', 'office ', 'office constructor']) assert.equal((await convert(figure({ name }))).kind, 'kit', name)
  // what a corner says of its bones is a share, however much it is
  const heavy = await convert(figure({ weight: 50 })); assert.equal(heavy.kind, 'kit'); for (let i = 0; i < heavy.count; i++) assert.equal(heavy.wgt.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b), 255)
})

test('panes behind each other are counted in square metres: a large box is no reason for more', async () => {
  const panes = (n, side, deep) => boxes(Array.from({ length: n }, (_, i) => ({ size: [side, side, 0], at: [0, side / 2, (i / (n - 1) - 0.5) * deep] })), m => { for (const p of m.doc.meshes[0].primitives) p.indices = m.list(Uint16Array.from([16, 17, 18, 16, 18, 19]), 'SCALAR') }), ours = m => packed({ ...m, kind: 'kit' }, null)
  // 59 of them, 2.4 m wide and high, as deep as the box is high: only 10 times the surface of their box, and 340 m2
  await assert.rejects(convert(panes(59, 2.4, 2.4), { simplifier }), e => e instanceof Wrong && /surfaces on top of each other/.test(e.message)); const few = await convert(panes(25, 2.4, 2.4), { simplifier }), k = 2.4 / few.tall; assert.ok(few.skin > 30 && few.skin <= MOST.skin, `${few.skin} m2`)
  // (also in a file that says it is one of ours, and stands 2.4 m high already)
  const pos = few.pos.map(v => v * k), wide = Array.from({ length: 3 }, (_, i) => pos.map((v, j) => j % 3 === 2 ? v + (i - 1) * 0.01 : v)), n = few.count, more = a => { const o = new a.constructor(a.length * 3); for (let i = 0; i < 3; i++) o.set(a, i * a.length); return o }, lie = { ...few, count: n * 3, pos: Float32Array.from(wide.flatMap(p => [...p])), order: Uint32Array.from([0, 1, 2].flatMap(i => [...few.order].map(v => v + i * n))), nrm: more(few.nrm), tint: more(few.tint), surf: more(few.surf), jnt: more(few.jnt), wgt: more(few.wgt), uv: more(few.uv) }; await assert.rejects(convert(ours(lie), { simplifier }), Wrong)
  // its owner cannot make it larger than that either
  for (const tall of [0.4, few.tall, 2.4]) assert.ok(few.skin * large(few, tall) ** 2 <= MOST.skin + 1e-6, `${tall} m`)
  // and honest ones stay what they were, as tall as one likes
  for (const [name, kind] of [['cast/bot-mint/bot-mint', 'kit'], ['cast/bot-gold/bot-gold', 'kit'], ['cast/corgi/corgi', 'toy'], ['items/rubber-duck', 'toy'], ['items/racing-chair', 'toy'], ['items/monstera', 'toy'], ['items/book-stack', 'toy']]) { const m = await convert(item(name), { simplifier }), books = name.endsWith('stack'); assert.equal(m.kind, kind, name); assert.ok(m.skin > 0.5 && m.skin < (books ? MOST.skin : 12), `${name}: ${m.skin} m2`); assert.equal(large(m, m.tall), 1, name); if (!books) assert.equal(large(m, 2.4), Math.min(2.4 / m.tall, 2.6 / m.wide), `${name}: as tall as one likes, as long as it is not too wide`) }
})

test('a face is a small plate in front of the body. What else calls itself a face is left out', async () => {
  for (const [plate, say] of [[{ n: 2100, side: 0.01 }, 'too many triangles'], [{ wide: 1000 }, 'a wall'], [{ z: 1.5 }, 'far from the body'], [{ n: 1500, side: 0.25 }, 'a stack'], [{ z: NaN }, 'nowhere']]) { const m = await convert(figure({ plate }), { simplifier }); assert.equal(m.face, null, say); assert.equal(m.kind, 'kit', `${say}: its body is all right`) }
  // (and it keeps its places, so its eyes, on the way to the office and back)
  const m = await convert(figure({ plate: { n: 400, side: 0.02 } })), { face } = await convert(packed(m, null)); for (const f of [m.face, face]) { assert.equal(f.idx.length, 1200); assert.ok(fine(f.pos) && Math.max(...f.uv) === 65535 && Math.min(...f.uv) === 0) } assert.ok(near([...face.pos], [...m.face.pos], 1e-3) && near([...face.uv], [...m.face.uv], 2))
})

test('confetti stays inside the limits too, and every corner looks somewhere', async () => {
  let seed = 5; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, k = new Maker(), pos = []; for (let t = 0; t < 40_000; t++) { const a = [dice(), dice() * 1.4, dice()], b = t % 2 ? [dice(), dice() * 1.4, dice()] : a.map(v => v + 0.004); pos.push(...a, ...b, a[0] + 5e-4, a[1] + 5e-4, a[2]) }
  k.doc.meshes = [{ primitives: [{ attributes: { POSITION: k.list(Float32Array.from(pos), 'VEC3') } }] }]; k.doc.nodes = [{ mesh: 0 }]; k.doc.scenes[0].nodes = [0]; const m = await convert(k.file(), { simplifier }); for (const [l, most] of [[m.order, MOST.near * 1.25], [m.close, MOST.close * 1.25], [m.middle, MOST.middle * 1.25], [m.far, MOST.far * 2]]) assert.ok(l.length > 3 && l.length / 3 <= most, `${l.length / 3} of ${most}`)
  for (const q of [m, await convert(figure({ bare: true, plate: {} }))]) for (let i = 0; i < q.count; i++) assert.ok(Math.hypot(q.nrm[i * 4], q.nrm[i * 4 + 1], q.nrm[i * 4 + 2]) > 100, 'a corner that looks nowhere')
})

test('how a model stands is held inside limits here too, whatever the feed says', () => {
  assert.deepEqual(stands({ tall: 99, turn: 3.4, lift: -8, face: [9, 0, 0, 7] }), { tall: 2.4, turn: 3, lift: -1, face: [3, 0, 0, 1] }); assert.deepEqual(stands({ tall: NaN, turn: 'x', lift: Infinity, face: [1, 2] }), { tall: undefined, turn: 0, lift: 0, face: null }); assert.equal(stands({ face: [0, 1, null, 0.3] }).face, null)
  for (const m of [null, undefined, {}, { file: 7 }, { file: {} }, 'x']) assert.equal(ownId(m), ''); assert.equal(ownId({ file: 'f_1', tall: 1.56, turn: 2, lift: 0.1 }), 'own f_1 1.56 2 0.1'); assert.equal(ownId({ file: 'f_1', tall: 'high' }), 'own f_1 0 0 0')
})

test('data in another file is never asked for', async () => {
  const out = boxes([{ size: [1, 1, 1] }], k => { k.doc.images = [{ uri: 'https://example.com/a.png' }]; k.doc.textures = [{ source: 0 }]; k.doc.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 } }), was = globalThis.fetch; let asked = 0; globalThis.fetch = async () => { asked++; throw Error('no') }
  try { await convert(out).catch(e => assert.ok(e instanceof Wrong)); await assert.rejects(convert(glb({ asset: { version: '2.0' }, buffers: [{ uri: 'https://example.com/a.bin', byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }] })), Wrong) } finally { globalThis.fetch = was } assert.equal(asked, 0)
})

test('how large a picture really is stands in the picture, not in what somebody says', () => {
  assert.deepEqual([...sized(png(300, 200, () => [0, 0, 0, 255]))].slice(0, 2), [300, 200])
  // a JPEG with two sizes: a small one in front, and the one that counts
  const seg = (mark, body) => Buffer.concat([Buffer.from([0xff, mark, (body.length + 2) >> 8, (body.length + 2) & 255]), body]), sof = (w, h) => seg(0xc0, Buffer.from([8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0])), jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.concat([Buffer.from('JFIF\0'), sof(16, 16)])), sof(9000, 8000)])
  assert.deepEqual([...sized(new Uint8Array(jpg))].slice(0, 2), [9000, 8000])
  // and one that has bytes in it that nobody knows: a browser reads on there, and finds another picture
  const odd = Buffer.concat([Buffer.from([0xff, 0xd8]), sof(64, 64), Buffer.from([0xff, 0x00, 0x00, 0x20]), Buffer.alloc(30), sof(5000, 5000)]); assert.equal(sized(new Uint8Array(odd)), null); assert.equal(sized(new Uint8Array(Buffer.from('GIF89a'.padEnd(40)))), null)
})

// ---- moves
const names = BONES.map(b => b[0]), frames = 60, still = () => Int16Array.from({ length: frames * 13 * 4 }, (_, i) => i % 4 === 3 ? 32767 : 0), ours = Object.fromEntries(Object.keys(MOVES).map(k => [k, { long: 1, frames, turn: still(), pelvis: Float32Array.from({ length: frames * 3 }, (_, i) => i % 3 === 1 ? (/^(sit|type)$/.test(k) ? 0.25 : 0.3432) : 0) }]))
test('a thing without legs has every move that we have, never sinks into the floor, and sits as high as our chairs are', () => {
  const { moves } = JSON.parse(readFileSync(new URL('../public/assets/robots/club.json', import.meta.url), 'utf8')), all = Object.keys(moves.office); assert.ok(all.length > 30); for (const c of all) assert.ok(MOVES[c], `no move for ${c}`)
  // where a point of its body is, turned by [x, y, z, w]
  const high = ([x, y, z, w], [a, b, c]) => { const p = 2 * (y * c - z * b), q = 2 * (z * a - x * c), r = 2 * (x * b - y * a); return b + w * q + z * p - x * r }
  const toys = toyMoves(ours, names), body = names.indexOf('body'); for (const [k, m] of Object.entries(toys)) { assert.equal(m.press.length, frames)
    // the bottom of a box, 0.4 m wide, that moves with its body
    let low = 9; for (let f = 0; f < frames; f++) { const q = [...m.turn.subarray((f * 13 + body) * 4, (f * 13 + body) * 4 + 4)].map(v => v / 32767); for (const a of [-0.2, 0.2]) for (const c of [-0.2, 0.2]) low = Math.min(low, m.pelvis[f * 3 + 1] + high(q, [a, -0.3432 * m.press[f], c])) }
    const seat = ['sit', 'type'].includes(k) ? 0.25 : 0; assert.ok(low > seat - 0.06, `${k}: ${low.toFixed(3)} under the floor`); assert.ok(low < seat + 0.12, `${k}: ${low.toFixed(3)} in the air`) }
  const w = toys.walk; let top = 0; for (let f = 0; f < frames; f++) top = Math.max(top, w.pelvis[f * 3 + 1] - 0.3432); assert.ok(top > 0.08 && top < 0.2, `it hops ${top} m`)
})
test('somebody with long legs stands on the floor and sits on the chair', () => {
  const at = { hipL: [-0.09, 0, 0], hipR: [0.09, 0, 0], thigh: 0.4, shin: 0.4 }, m = humanMoves(ours, names, at, 0.07); for (let f = 0; f < frames; f++) { assert.ok(Math.abs(m.idle.pelvis[f * 3 + 1] - 0.8) < 0.01, 'the hips are as high as the legs are long'); assert.ok(Math.abs(m.sit.pelvis[f * 3 + 1] - 0.32) < 1e-6, 'and on a chair as high as ours, and what is under them') }
})

test('one line says what was found, and what is wrong is said with what would help', () => {
  const facts = { bytes: 1_234_567, triangles: 14_000, high: 1.6, moves: [], notes: [] }; assert.equal(found({ facts, kind: 'toy', tall: 1.6 }), '1.2 MB, 14,000 triangles, 1.6 m high, no movements: we let it hop.')
  assert.equal(found({ facts: { ...facts, bytes: 123_140, triangles: 6072, high: 0.1726 }, kind: 'toy', tall: 1.02 }), '123 kB, 6,072 triangles, 17 cm high (here 1 m), no movements: we let it hop.'); assert.match(found({ facts, kind: 'human', tall: 1.6 }), /walks, sits and waves like all of us\.$/)
  const file = (name, type = '') => ({ name, type }); assert.ok(isModel(file('a.GLB')) && isModel(file('me.vrm')) && !isModel(file('a.gltf')) && isPicture(file('a.svg')) && isPicture(file('x', 'image/png')) && !isPicture(file('a.glb')))
  assert.match(refuse(file('car.fbx')), /\.fbx.*Blender.*\.glb/); assert.match(refuse(file('car.gltf')), /one file/); assert.match(refuse(file('notes.txt')), /picture.*3D model/); assert.match(refuse(file('car.glb'), { models: false }), /switched off/); assert.match(refuse(file('a.png'), { logos: false }), /logos are switched off.*3D model/); assert.match(refuse(file('car.glb'), { logos: false, models: false }), /switched off/)
})

test('an own body wears hats and nothing else, and leaves no empty place in the tables of the shop', () => {
  const was = Object.keys(BACK), id = ownId({ file: 'f_1', tall: 1.02, turn: 0, lift: 0, face: null }); assert.equal(id, 'own f_1 1.02 0 0'); shape(id, { body: [[1], [1], 2], hats: Object.fromEntries(Object.keys(HAT).map(h => [h, [1, 1, 0]])) })
  assert.ok(fits(id)); assert.deepEqual(Object.keys(BACK), was, 'whoever cuts straps for every body finds only bodies with a back'); unshape(id); assert.ok(!fits(id)); assert.equal(ownId(null), ''); assert.notEqual(ownId({ file: 'f_1', tall: 1 }), ownId({ file: 'f_1', tall: 1.1 }))
})
