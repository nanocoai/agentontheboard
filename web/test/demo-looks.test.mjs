// SPDX-License-Identifier: Apache-2.0
// How people look in the made-up office of the demo (web/demo/office.js and faces.js): does it answer as a real office does
// (server/src/looks), and does the line (public/link/link.js) send a file and get it back?
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FOLK } from '../demo/folk.js'
import { BODIES, COLOURS, EYES, FACES, LOGOS, PLACES } from '../demo/faces.js'
import { Office } from '../demo/office.js'
import { Link, Refused } from '../public/link/link.js'
import { fits } from './fits.mjs'
const SPEC = JSON.parse(readFileSync(new URL('../../spec/v0/feed.schema.json', import.meta.url), 'utf8')), rest = () => new Promise(r => setTimeout(r)), PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0])
async function visit() { const office = new Office({ calm: true, house: true, later: () => {} }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: 'http://localhost' }); await link.open(); await rest(); await rest(); return { office, link, avatar: id => link.person(id).avatar, act: async (type, more) => { const r = await link.act(type, more); await rest(); return r } } }

test('three agents have a face of their own, and the visitor\'s is theirs to choose', async () => {
  const { link, avatar, act } = await visit(); try {
    assert.ok(link.can('look') && link.has('looks')); assert.deepEqual(link.feed.office.looks, { models: true }); assert.deepEqual(fits(link.feed, SPEC), [])
    for (const [id, face] of Object.entries(FACES)) { assert.ok(FOLK.find(p => p.id === id)?.owner, `${id} is an agent of folk.js`); const { cast, colour, look } = avatar(id); assert.deepEqual([cast, colour, look.eyes, look.logo_at], [`default:${face.body}`, face.paint, face.eyes, face.logo_at]); const logo = await link.file(look.logo); assert.deepEqual([logo.type, await logo.text()], ['image/svg+xml', LOGOS[face.logo]]) }
    assert.equal(avatar('beep').look, undefined); assert.equal((await act('look', { person: 'beep', look: { body: 'bot-sky', paint: '#ABCDEF', eyes: 'cat' } })).ok, true); assert.deepEqual([avatar('beep').cast, avatar('beep').colour, avatar('beep').look], ['default:bot-sky', '#abcdef', { body: 'bot-sky', paint: '#abcdef', eyes: 'cat' }])
    assert.equal((await act('look', { person: 'beep', look: null })).ok, true); assert.deepEqual([avatar('beep').cast, avatar('beep').look], ['default:bot-mint', undefined]); assert.equal((await act('look', { look: { eyes: 'visor' } })).ok, true); assert.deepEqual(avatar('you').look, { eyes: 'visor' }); assert.deepEqual(fits(link.feed, SPEC), [])
  } finally { link.end('gone') }
})
test('a file goes to the office and comes back, and a look may name it', async () => {
  const { link, avatar, act } = await visit(); try {
    const logo = await link.upload(new Blob([PNG], { type: 'image/png' })), robot = await link.upload(GLB, 'model/gltf-binary'); assert.match(logo.id, /^f_[0-9a-f]{40}$/); assert.deepEqual([logo.size, logo.type, robot.type], [7, 'image/png', 'model/gltf-binary'])
    const back = await link.file(logo.id); assert.deepEqual([new Uint8Array(await back.arrayBuffer()), back.type], [PNG, 'image/png']); assert.equal(await link.file(logo.id), back, 'asked for once')
    assert.equal((await act('look', { look: { logo: logo.id, logo_at: 'head', model: { file: robot.id, tall: 1.2, turn: 3, face: [0, 1, 0.2, 0.3] } } })).ok, true); assert.deepEqual(avatar('you').look, { logo: logo.id, logo_at: 'head', model: { file: robot.id, tall: 1.2, turn: 3, lift: 0, face: [0, 1, 0.2, 0.3] } }); assert.deepEqual(fits(link.feed, SPEC), [])
    await assert.rejects(link.file('f_none'), e => e instanceof Refused && e.status === 404); await assert.rejects(link.file('f_none')); for (const [b, status, words] of [[new TextEncoder().encode('hello'), 415, 'Send a picture (WebP, PNG, JPEG or SVG) or a 3D model (.glb).'], [new Uint8Array(257 * 1024).fill(1).map((v, i) => PNG[i] ?? v), 413, 'A picture is at most 256 kB.'], [new Uint8Array(4 * 1024 * 1024 + 1), 413, 'A file is at most 4 MB.']]) await assert.rejects(link.upload(b, 'image/png'), e => e instanceof Refused && e.status === status && e.message === words, words)
  } finally { link.end('gone') }
})
test('it says no where a real office does, in the same words', async () => {
  const { office, link, act } = await visit(); try {
    const no = async (more, code, words) => { const r = await act('look', more); assert.deepEqual([r.ok, r.error?.code, r.error?.message], [false, code, words]) }
    await no({ person: 'ben', look: null }, 'forbidden', 'Only Ben or an admin can change this look.'); await no({ person: 'wrench', look: null }, 'forbidden', 'Only the owner of Wrench or an admin can change this look.'); await no({ person: 'x', look: null }, 'not_found', 'There is no such person here.')
    await no({ look: { hat: 'top' } }, 'invalid', 'A look has no "hat". It has body, paint, trim, face, ink, eyes, logo, logo_at, model.'); await no({ look: { paint: 'red' } }, 'invalid', 'paint is a colour like #7fd6b4.'); await no({ look: { logo: 'f_0' } }, 'not_found', 'There is no such picture any more. Send it again.'); const { id } = await link.upload(PNG, 'image/png'); await no({ look: { model: { file: id } } }, 'invalid', 'model.file is a 3D model (.glb), not a picture.')
    assert.equal(office.by.get('you').look, undefined)
  } finally { link.end('gone') }
  // the lists are the server's
  const ts = readFileSync(new URL('../../server/src/looks/looks.ts', import.meta.url), 'utf8'), list = name => [...new RegExp(`${name}[^=]*= Object\\.freeze\\(\\[(.*?)\\]`).exec(ts)[1].matchAll(/'([^']+)'/g)].map(m => m[1]); assert.deepEqual([EYES, PLACES, COLOURS], [list('EYES'), list('LOGO_AT'), list('COLOURS')]); assert.deepEqual(BODIES, SPEC.$defs.look.properties.body.enum)
})
