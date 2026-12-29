// SPDX-License-Identifier: Apache-2.0
// The padel club for phones, with as few triangles as nobody misses. It runs after the light of a phone is traced (padel-bake.mjs calls it):
//   node web/clubs/tools/padel-thin.mjs                    MODULES=<folder with node_modules: meshoptimizer> (else the demos' workshop)
//   PW=<folder of playwright> node web/clubs/tools/padel-thin.mjs --eyes "http://localhost:4400/world/?as=…"      looks anew where the eye goes
// How far may a corner be from its place? As far as makes less than a point on the screen of the nearest eye that sees it: padel-eyes.json
// has the places of the eye on a phone, upright and on its side, at home and wherever it goes from there, in all journeys and in a game
// (padel-eyes.mjs walks through all that).
// So the deck under one's feet keeps what the far wall can do without.
//   assets/padel-few.json, .bin    lists of triangles. Two for each set of the club: for the eye, and coarser for the glass floor (engine/few.js);
//                                  four for each robot, the farther the fewer, and two for its face; which of them each guest has (padel/few.js)
//   assets/light/padel-small*      the light of build/light/padel-small*, of the corners that are left (small-light.mjs)
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { named } from '../public/engine/few.js'
import { POINT, fewer, packed, pieces, told } from './padel-few.mjs'
process.env.TIER = 'phone'; const { page } = await import('../test/things-room.mjs')
const here = path => fileURLToPath(new URL(path, import.meta.url)), OUT = here('../public/assets'), RAW = here('../build/light'), EYES = here('./padel-eyes.json'), { values: v } = parseArgs({ options: { eyes: { type: 'string' } } })
const { atan, cos, floor, hypot, max, min, sqrt, tan, PI } = Math

// ---- the eyes: [what, x, y, z, where it looks x, y, z, angle] for an upright phone and one on its side
const PHONES = { tall: [390, 844], flat: [844, 390] }; if (v.eyes) writeFileSync(EYES, await (await import('./padel-eyes.mjs')).walk(v.eyes, PHONES))
const KINDS = [[/home|heart|person|stands|shop/, 0], [/play|rise|dive/, 0.01], [/journey/, 0.01]] // where one stands every picture counts; where the eye flies, those of a hundredth of the time do not
const eyes = KINDS.map(() => []); for (const [phone, list] of Object.entries(JSON.parse(readFileSync(EYES)))) for (const [what, x, y, z, a, b, c, angle] of list) { const [wide, high] = PHONES[phone], t = tan(angle * PI / 360); eyes[KINDS.findIndex(([k]) => k.test(what))].push([x, y, z, a, b, c, high / 2 / t, cos(atan(hypot(high, wide) / high * t) + 0.03)]) }
/** So many points a metre at this place makes on the screen, for the nearest eye that sees it (never less than 8: far away, too, a thing has a form). */
const CELL = 0.4, seen = new Map(), points = (x, y, z) => {
  const at = [x, y, z].map(q => floor(q / CELL)), key = at.join(); let most = seen.get(key); if (most) return most; const p = at.map(q => (q + 0.5) * CELL); most = 8
  eyes.forEach((all, k) => { const l = []; for (const e of all) { const a = p[0] - e[0], b = p[1] - e[1], c = p[2] - e[2], far = hypot(a, b, c); if (far < 0.6 || a * e[3] + b * e[4] + c * e[5] > e[7] * far) l.push(e[6] / max(0.4, far)) } const skip = floor(all.length * KINDS[k][1]); if (l.length > skip) most = max(most, l.sort((a, b) => b - a)[skip]) }); seen.set(key, most); return most
}
// ---- one file of lists
const chunks = [Buffer.alloc(4)], few = { sets: {}, far: [0.003, 0.005, 0.009, 0.016], robots: {} }; let end = 4 // (four zeros first, so that git does not take it for a text)
const tell = list => { const b = packed(list), at = end; chunks.push(b); end += b.length; return [at, b.length, list.length] }

// ---- the club, and its light
{
  const { build } = await page('padel/build.js'), made = build({ fine: 0.5 }), info = JSON.parse(readFileSync(join(RAW, 'padel-small.json'))), raw = readFileSync(join(RAW, 'padel-small.bin')), K = info.parts.length, sets = [], lights = []; let at = 0
  const STRONG = { sky: 0.5, lamps: 1, flood: 1.05, court: 1 } // as bright as the parts of the light are in the evening (padel/stand.js)
  const put = (s, l) => { sets.push({ ...s, from: at }); lights.push(l); at += l.length }
  for (const s of info.sets) {
    const J = s.sides * K * 4; if (s.name === 'air') { put(s, raw.subarray(s.from)); continue } const S = made.sets[s.name], n = S.pos.length / 3; if (n !== s.count) throw Error(`the light of "${s.name}" is older than the club: run padel-bake.mjs small`)
    const own = pieces(S.pos, S.idx), light = i => { const l = []; for (let q = 0; q < s.sides; q++) info.parts.forEach((p, k) => { const b = s.from + ((i * s.sides + q) * K + k) * 4; l.push(sqrt((raw[b] ** 2 * 0.25 + raw[b + 1] ** 2 * 0.6 + raw[b + 2] ** 2 * 0.15) / 65025 * p.top * (STRONG[p.name] ?? 1))) }); return l }
    const show = i => [[...S.nrm.slice(i * 3, i * 3 + 3)], [...S.col.slice(i * 4, i * 4 + 3)].map(c => sqrt(max(0, c))).concat(S.col[i * 4 + 3], light(i)), [...S.uv.slice(i * 2, i * 2 + 2)]], far = times => i => times * POINT / points(own.pos[i * 3], own.pos[i * 3 + 1], own.pos[i * 3 + 2])
    const eye = fewer(Uint32Array.from(S.idx), own, far(1), show), soft = fewer(eye, own, far(4), show, 2), left = named(n, [eye, soft]), l = Buffer.alloc(left.length * J); left.forEach((q, i) => raw.copy(l, i * J, s.from + q * J, s.from + (q + 1) * J))
    few.sets[s.name] = [eye, soft].map(tell); put({ ...s, of: n, count: left.length }, l); told(s.name, S.idx, eye, soft)
  }
  mkdirSync(join(RAW, 'few'), { recursive: true }); writeFileSync(join(RAW, 'few/padel-small.json'), JSON.stringify({ ...info, sets })); writeFileSync(join(RAW, 'few/padel-small.bin'), Buffer.concat(lights))
}

// ---- the robots. few.far: how many metres a corner may be from its place, for each list; the page takes the last one that is good enough
{
  const { json, pack } = await page('engine/load.js'), [book, file] = await Promise.all([json('robots/club.json'), pack('robots/club.bin')])
  for (const [id, e] of Object.entries(book.robots)) if (/^(bot-|player-)/.test(id)) {
    const pos = file.places(e, e.pos), nrm = file.corners(e.nrm, Int8Array), hue = file.corners(e.paint, Uint8Array), surf = file.corners(e.surf, Uint8Array), jnt = file.corners(e.jnt, Uint8Array), wgt = file.corners(e.wgt, Uint8Array), B = e.bones.length + 1, idx = Uint32Array.from(file.order(e.few)), own = pieces(pos, idx)
    // what hangs on another bone moves another way
    const hold = i => { const l = new Array(B).fill(0); for (let k = 0; k < 4; k++) l[i >= e.feeler ? B - 1 : jnt[i * 4 + k]] += wgt[i * 4 + k] / 255 * 0.12; return l }, show = i => [[0, 1, 2].map(k => nrm[i * 4 + k] / 127), [...[0, 1, 2, 3].map(k => hue[i * 4 + k] / 255), ...[0, 1, 2].map(k => surf[i * 4 + k] / 255 * 0.4), surf[i * 4 + 3] / 255 * 0.7, ...hold(i)], []]
    // where the face lies on it, it keeps its form
    const up = e.bones.findIndex(b => b.name === 'body'), rest = []; e.bones.forEach((b, i) => { rest[i] = b.up < 0 ? b.at.slice() : b.at.map((q, k) => q + rest[b.up][k]) }); const F = file.places(e.face, e.face.pos), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < F.length; i++) { const q = F[i] + rest[up][i % 3]; lo[i % 3] = min(lo[i % 3], q); hi[i % 3] = max(hi[i % 3], q) }
    const under = i => [0, 1].every(k => pos[i * 3 + k] > lo[k] - 0.01 && pos[i * 3 + k] < hi[k] + 0.01) && pos[i * 3 + 2] > lo[2] - 0.03
    let list = idx; const lists = few.far.map((m, k) => list = fewer(list, own, i => under(i) ? min(m, 0.002) : m, show, 1 + k * 0.4)), face = Uint32Array.from(file.order(e.face.idx)), plate = pieces(F, face), plain = i => [[], [], []], faces = [0.0004, 0.0012].map(m => fewer(face, plate, () => m, () => [[], [], [0]]))
    few.robots[id] = { body: lists.map(tell), face: faces.map(tell) }; told(id, idx, ...lists, face, ...faces)
  }
  // a guest keeps its place, so it has the list that is good enough for the nearest eye
  const { guests } = await page('padel/cast.js'); few.guests = guests().map(g => { const m = POINT / points(g.x, g.y + 0.8, g.z); return max(0, few.far.findLastIndex(f => f <= m * 1.25)) }); console.log('guests', few.guests.join(' '))
}
writeFileSync(join(OUT, 'padel-few.json'), JSON.stringify(few)); writeFileSync(join(OUT, 'padel-few.bin'), Buffer.concat(chunks)); console.log(`padel-few.bin ${(end / 1e3).toFixed(0)} kB`)
process.exit(spawnSync(process.execPath, [here('small-light.mjs'), join(RAW, 'few'), join(OUT, 'light'), 'padel-small'], { stdio: 'inherit' }).status ?? 1)
