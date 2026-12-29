// SPDX-License-Identifier: Apache-2.0
// The small pictures of the shop: every thing on nothing, all in the same light, as WebP.
//   PW=… MODULES=<a node_modules with sharp> node web/clubs/tools/things-pics.mjs [ids …]      (the page server runs: see page.sh)
// Each is taken twice, on black and on white: what differs is what one can see through. Light (an aura) is taken a third time by itself on
// black, for it has no edge: as bright as it is, so much of it there is. Then it is made four times smaller.
import { mkdirSync, readFileSync, statSync, writeFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
const SIZE = 256, MORE = 4, here = new URL('..', import.meta.url).pathname, out = join(here, 'public/assets/things/pics'), sharp = createRequire(process.env.MODULES + '/x.js')('sharp'), pw = await import(process.env.PW + '/index.mjs'), chrome = pw.chromium ?? pw.default.chromium, args = process.argv.slice(2), take = (k, or) => { const i = args.indexOf(k); return i < 0 ? or : args.splice(i, 2)[1] }, url = take('--url', 'http://localhost:4430/world/things.html'), Q = +take('--quality', 78)
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: SIZE * MORE, height: SIZE * MORE } }), log = new Set(); p.on('pageerror', e => log.add(String(e.stack ?? e).slice(0, 500)))
mkdirSync(out, { recursive: true }); try {
  await p.goto(url + '?worn=&from=player-bot&views=0', { waitUntil: 'commit' }); await p.waitForFunction(() => /open|failed/.test(document.body?.className ?? ''), null, { timeout: 60000 }); await p.addStyleTag({ content: '#curtain, #words, #hint { display: none !important }' }); await p.waitForTimeout(2500); const ids = args.length ? args : await p.evaluate(() => globalThis.look.pictures())
  for (const id of ids) {
    const light = await p.evaluate(id => globalThis.look.light(id), id), shot = async (ground, more = {}) => { await p.evaluate(o => globalThis.look(o), { pic: id, ground, ...more }); await p.waitForTimeout(ground === 'black' ? 260 : 120); const { data } = await sharp(await p.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return data }
    const off = light ? { light: '0' } : {}, B0 = await shot('black', off), W = await shot('white', off), B = light ? await shot('black') : B0, n = SIZE * MORE, sum = new Float32Array(SIZE * SIZE * 4), px = Buffer.alloc(SIZE * SIZE * 4)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 3, o = ((y / MORE | 0) * SIZE + (x / MORE | 0)) * 4, through = Math.min(1, Math.max(0, ((W[i] - B0[i]) + (W[i + 1] - B0[i + 1]) + (W[i + 2] - B0[i + 2])) / 765)), a = through < 0.012 ? 1 : light ? Math.max(1 - through, Math.max(B[i], B[i + 1], B[i + 2]) / 255) : 1 - through; if (a < 0.008) continue; for (let c = 0; c < 3; c++) sum[o + c] += lin[Math.min(255, Math.round(B[i + c] / a))] * a; sum[o + 3] += a }
    for (let o = 0; o < sum.length; o += 4) { const a = sum[o + 3]; if (!a) continue; for (let c = 0; c < 3; c++) px[o + c] = Math.round(Math.min(1, sum[o + c] / a) ** (1 / 2.2) * 255); px[o + 3] = Math.round(a / MORE / MORE * 255) }
    writeFileSync(join(out, id + '.webp'), await sharp(px, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: Q, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer())
  }
  const all = readdirSync(out).filter(f => f.endsWith('.webp')).map(f => [f, statSync(join(out, f)).size]).sort((a, b) => b[1] - a[1]); console.log(`${all.length} pictures, ${(all.reduce((s, [, k]) => s + k, 0) / 1000).toFixed(0)} KB; the heaviest: ${all.slice(0, 5).map(([f, k]) => `${f} ${(k / 1000).toFixed(1)}`).join(', ')}`)
} finally { console.log(log.size ? [...log].join('\n') : 'no errors'); await b.close() }
void readFileSync
