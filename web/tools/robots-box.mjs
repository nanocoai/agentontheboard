// SPDX-License-Identifier: Apache-2.0
// node web/tools/robots-box.mjs [folder, else web/public/assets/robots] : takes out of club.bin the things that no page asks for.
// The robots' file was made with 24 things from the first shop beside the robots. A page now gets its things from items.bin or
// things.bin, so nearly all of them only made every first visit longer. What stays is in KEEP, with the script that asks for it
// (web/test/light-start.test.mjs reads the scripts and compares). The pieces that stay are copied byte by byte.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
export const KEEP = {
  jetpack: 'office/me.js and the soccer club\'s soccer/body.js', 'rubber-duck': 'office/back.js', 'padel-trophy': 'the padel club\'s padel/cup.js',
  'smack-anvil': 'office/smacks.js', 'smack-chicken': 'office/smacks.js', 'smack-hammer': 'office/smacks.js', 'smack-keyboard': 'office/smacks.js', 'smack-pan': 'office/smacks.js',
}
const PIECES = new Set(['pos', 'nrm', 'jnt', 'wgt', 'paint', 'surf', 'uv', 'idx', 'few', 'turn', 'pelvis'])
/** All pieces that a part of the book names: [its list, how many bytes]. Each list begins with the place in the file. A piece is as
 *  long as its second number says; only of `pelvis` it is the number of floats. */
export const pieces = o => Object.entries(o).flatMap(([k, v]) => Array.isArray(v) ? PIECES.has(k) && typeof v[0] === 'number' ? [[v, k === 'pelvis' ? v[1] * 4 : v[1]]] : [] : v && typeof v === 'object' ? pieces(v) : [])
/** { book, bin } with only the things that `keep` names. */
export function less({ book, bin }, keep = Object.keys(KEEP)) {
  book = structuredClone(book); const gone = keep.filter(k => !book.items[k]); if (gone.length) throw Error(`the file has no ${gone.join(', ')}`)
  for (const k of Object.keys(book.items)) if (!keep.includes(k)) delete book.items[k]
  const chunks = [], moved = new Map(); let at = 0
  for (const [list, long] of pieces(book).sort(([a], [b]) => a[0] - b[0])) {
    const from = list[0], old = moved.get(from); if (old !== undefined) { list[0] = old; continue }
    const free = (4 - at % 4) % 4; if (free) { chunks.push(Buffer.alloc(free)); at += free }
    chunks.push(bin.subarray(from, from + long)); moved.set(from, at); list[0] = at; at += long
  }
  return { book, bin: Buffer.concat(chunks) }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? fileURLToPath(new URL('../public/assets/robots', import.meta.url))), was = { book: JSON.parse(readFileSync(join(dir, 'club.json'))), bin: readFileSync(join(dir, 'club.bin')) }, now = less(was)
  writeFileSync(join(dir, 'club.bin'), now.bin); writeFileSync(join(dir, 'club.json'), JSON.stringify(now.book))
  console.log(`club.bin: ${(was.bin.length / 1e6).toFixed(2)} MB, now ${(now.bin.length / 1e6).toFixed(2)} MB with ${Object.keys(now.book.items).length} of ${Object.keys(was.book.items).length} things`)
}
