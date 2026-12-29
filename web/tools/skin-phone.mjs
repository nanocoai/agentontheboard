// SPDX-License-Identifier: Apache-2.0
// node web/tools/skin-phone.mjs [the folder with the surfaces, else web/public/assets/skin]
// A phone paints the surfaces (wood, plaster, cloth, grass) half as large as a computer, 512 steps wide. So it need not load the large
// pictures only to make them small: this makes phone/<name>.webp from each picture that is larger. Needs libwebp's dwebp and cwebp.
// Each new point is the mean of what lies under it. Colours are averaged as light, the way the graphics chip does it with an sRGB
// picture; the reliefs (slope across, slope along, how rough) are numbers and are averaged as they are.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
export const WIDE = 512
const light = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }), back = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
/** The surfaces in a folder: a relief (<name>-bump.webp) and mostly the colours that belong to it (<name>.webp). What has no relief is another kind of
 *  picture, frost on a pane for example, and stays as it is. */
export const surfaces = all => all.filter(f => f.endsWith('-bump.webp') || (f.endsWith('.webp') && all.includes(f.replace('.webp', '-bump.webp')))).sort()
/** The means of `size` points that share `from` old ones: for each new point [old point, how much of it], together 1. */
export const shares = (from, size) => Array.from({ length: size }, (_, i) => { const a = i * from / size, b = (i + 1) * from / size, all = []; for (let k = Math.floor(a); k < b - 1e-9; k++) all.push([k, (Math.min(b, k + 1) - Math.max(a, k)) / (b - a)]); return all })
/** A picture { w, h, at: three bytes for each point } as `size` x `size` points. `lit`: its bytes are colours (sRGB). */
export function half({ w, h, at }, size = WIDE, lit = false) {
  const X = shares(w, size), Y = shares(h, size), row = new Float64Array(size * h * 3), out = new Uint8Array(size * size * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < size; x++) for (const [k, s] of X[x]) for (let c = 0; c < 3; c++) { const v = at[(y * w + k) * 3 + c]; row[(y * size + x) * 3 + c] += (lit ? light[v] : v) * s }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) { let v = 0; for (const [k, s] of Y[y]) v += row[(k * size + x) * 3 + c] * s; out[(y * size + x) * 3 + c] = Math.round(lit ? back(v) : v) }
  return { w: size, h: size, at: out }
}
/** A PPM file (P6) as { w, h, at }. */
export const ppm = raw => { const [head, w, h] = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(raw.toString('latin1', 0, 64)); return { w: +w, h: +h, at: raw.subarray(head.length) } }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const from = resolve(process.argv[2] ?? fileURLToPath(new URL('../public/assets/skin', import.meta.url))), to = join(from, 'phone'), tmp = mkdtempSync(join(tmpdir(), 'skin-')); mkdirSync(to, { recursive: true })
  const run = (tool, ...a) => execFileSync(tool, a, { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); let was = 0, now = 0
  for (const f of surfaces(readdirSync(from))) {
    const big = ppm(run('dwebp', join(from, f), '-ppm', '-o', '-')); if (big.w <= WIDE && big.h <= WIDE) { console.log(`${f}: ${big.w} x ${big.h} is right for a phone`); continue }
    const lit = !f.endsWith('-bump.webp'), small = half(big, WIDE, lit), file = join(tmp, `${f}.ppm`), out = join(to, f)
    writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${WIDE} ${WIDE}\n255\n`), small.at])); run('cwebp', '-quiet', '-q', lit ? '86' : '90', '-sharp_yuv', file, '-o', out)
    const a = statSync(join(from, f)).size, b = statSync(out).size; was += a; now += b; console.log(`${f}: ${big.w} x ${big.h}, ${Math.round(a / 1e3)} kB, for a phone ${Math.round(b / 1e3)} kB`)
  }
  rmSync(tmp, { recursive: true }); console.log(`all: ${(was / 1e6).toFixed(2)} MB, for a phone ${(now / 1e6).toFixed(2)} MB`)
}
