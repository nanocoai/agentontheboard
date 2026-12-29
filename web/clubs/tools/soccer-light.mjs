// SPDX-License-Identifier: Apache-2.0
// The light of the ring, traced through what public/soccer/build.js builds (tools/soccer-rays.js), made small (tools/small-light.mjs) and put
// where the page looks for it: assets/light/soccer* and soccer-small* (phones). Run it again when walls, steps, lamps or their colours
// have changed: the page has one light for every corner, and tools/gather.mjs says when the two do not fit any more.
//   web/clubs/tools/page.sh soccer                                         the page server; no club is needed
//   PW=<folder of playwright> node web/clubs/tools/soccer-light.mjs [rays: 128] [--only big|small] [--to <folder>] [--url http://localhost:4381]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2), take = (k, or) => { const i = args.indexOf(k); return i < 0 ? or : args.splice(i, 2)[1] }, here = p => fileURLToPath(new URL(p, import.meta.url)), url = take('--url', 'http://localhost:4381'), only = take('--only', ''), to = take('--to', here('../public/assets/light')), rays = +(args[0] ?? 128)
const pw = await import(process.env.PW + '/index.mjs'), chrome = pw.chromium ?? pw.default.chromium, b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] }), done = []
try {
  for (const kind of ['big', 'small']) {
    if (only && only !== kind) continue; const p = await b.newPage(), t0 = Date.now(); let told = 0; p.on('pageerror', e => console.log('error', e.message))
    await p.goto(`${url}/empty.html?rays=${rays}${kind === 'small' ? '&small' : ''}`); await p.addScriptTag({ type: 'module', url: '/soccer-rays.js' })
    for (;;) { const s = await p.evaluate(() => ({ said: globalThis.said ?? [], done: !!globalThis.done, failed: !!globalThis.failed })); for (; told < s.said.length; told++) console.log(' ', s.said[told]); if (s.failed) throw Error('the light was not traced'); if (s.done) break; if (Date.now() - t0 > 900000) throw Error('this takes too long'); await p.waitForTimeout(500) }
    done.push(kind === 'small' ? 'soccer-small' : 'soccer'); await p.close()
  }
} finally { await b.close() }
// the page server has put what was traced into work/
mkdirSync(to, { recursive: true }); execFileSync(process.execPath, [here('small-light.mjs'), here('../work'), to, ...done], { stdio: 'inherit' })
