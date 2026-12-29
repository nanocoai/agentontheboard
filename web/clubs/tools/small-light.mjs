// SPDX-License-Identifier: Apache-2.0
// node web/clubs/tools/small-light.mjs <folder with what the bake made> <folder for the page> <name> … : the light of
// the room as small as it gets, in the way of the Tower (web/public/office/light-pack.js): what no eye sees is left out, and the rest is
// told as differences. The page reads it in engine/built.js. No byte of it is a letter, so nothing in it can look like somebody's name.
// It is told in three pieces: a browser's private window keeps no file of more than about six megabytes for the next visit.
import { brotliCompressSync, constants } from 'node:zlib'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { packAir, packCorners, readAir, readCorners } from '../../public/office/light-pack.js'
const PIECES = 3 // engine/built.js asks for so many
const [from, to, ...names] = process.argv.slice(2); if (!to) { console.error('small-light.mjs <from> <to> <name> …'); process.exit(2) }
const br = b => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 22 } }).length, MB = n => `${(n / 1e6).toFixed(2)} MB`; mkdirSync(to, { recursive: true })
for (const name of names) {
  const info = JSON.parse(readFileSync(join(from, `${name}.json`), 'utf8')), raw = readFileSync(join(from, `${name}.bin`)); if (info.packed) throw Error(`${name} is packed already`)
  const K = info.parts.length, weights = info.parts.map(p => [p.top, p.top, p.top]), { n } = info.grid, W = n[0], H = n[1] * 6, D = n[2], sets = [], told = []; let at = 0, worst = 0, sum = 0, many = 0
  const keep = b => { const was = at; told.push(b); at += b.length; return was }
  for (const s of info.sets) {
    if (s.name === 'air') {
      // the page wants it as a picture: x, then height within a direction, then z
      const l = Array.from({ length: K }, (_, k) => { const out = new Uint8Array(W * H * D * 4); for (let y = 0; y < n[1]; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) for (let d = 0; d < 6; d++) { const a = s.from + ((((y * D + z) * W + x) * 6 + d) * K + k) * 4, b = ((z * H + y + d * n[1]) * W + x) * 4; for (let c = 0; c < 4; c++) out[b + c] = raw[a + c] } return out }), out = packAir(l, W, H, D, W, n[1], { weights })
      sets.push({ ...s, from: keep(out[0]) }); out.slice(1).forEach(keep); for (const [k, b] of out.entries()) { const [back] = readAir(b, 0, W, H, D, W, n[1], {}); for (let i = 0; i < back.length; i++) if (i % 4 !== 3) { const e = Math.abs(back[i] - l[k][i]); worst = Math.max(worst, e); sum += e; many++ } }
    } else {
      const J = s.sides * K * 4, l = raw.subarray(s.from, s.from + s.count * J), out = packCorners(l, s.count, s.sides, K, { weights }), back = new Uint8Array(l.length); readCorners(out, 0, s.count, s.sides, K, {}, back)
      let e = 0, m = 0, all = 0; for (let i = 0; i < l.length; i++) if (i % 4 !== 3) { const d = Math.abs(back[i] - l[i]); e = Math.max(e, d); all += d; m++ } worst = Math.max(worst, e); sum += all; many += m; console.log(`  ${s.name.padEnd(8)} ${MB(l.length)} -> ${MB(out.length)}, with brotli ${MB(br(out))}   wrong by ${(all / m).toFixed(2)} of 255, at most ${e}`); sets.push({ ...s, from: keep(out) })
    }
  }
  const all = Buffer.concat(told), long = Math.ceil(all.length / PIECES); for (let i = 0; i < PIECES; i++) writeFileSync(join(to, `${name}-${i + 1}.bin`), all.subarray(i * long, (i + 1) * long)); writeFileSync(join(to, `${name}.json`), JSON.stringify({ ...info, sets, packed: PIECES })); console.log(`${name}: ${MB(raw.length)} (with brotli ${MB(br(raw))}) -> ${MB(all.length)} (with brotli ${MB(br(all))}), wrong by ${(sum / many).toFixed(2)} of 255 on average, at most ${worst}`)
}
