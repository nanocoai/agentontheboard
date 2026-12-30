// SPDX-License-Identifier: Apache-2.0
// The pictures of the furniture for the shelf: all things on one sheet (public/assets/home/shelf.webp) and where each of them is on it (shelf.json). Photographed in the page itself.
//   PORT=4377 node web/tools/serve.mjs &   PW=<folder of playwright> node web/tools/home/shots.mjs [http://localhost:4377]
// VIA=<address of a browser that is open already and runs what it gets at /eval>: uses that one.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const HERE = new URL('../../public/assets/home/', import.meta.url), at = process.argv[2] ?? 'http://localhost:4377', { things } = JSON.parse(readFileSync(new URL('things.json', import.meta.url), 'utf8')), ids = things.map(t => t.id).filter(id => existsSync(new URL(`${id}.bin`, HERE)))
const js = `import('/home/shots-page.js').then(m => m.shelf(${JSON.stringify(ids)}))`, page = `${at}/house/?calm&hour=day`; let out
if (process.env.VIA) { const ask = (what, body) => fetch(`${process.env.VIA}/${what}`, { method: 'POST', body }).then(r => r.text()); await ask('open', JSON.stringify({ url: page, w: 900, h: 600, p: 's' })); out = JSON.parse(await ask('eval?p=s', js)); if (!out.map) console.log(out); await ask('drop', '{"p":"s"}') }
else { const pw = await import(`${process.env.PW}/index.mjs`), b = await (pw.chromium ?? pw.default.chromium).launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 900, height: 600 } }); await p.goto(page); await p.waitForFunction(() => /open|failed/.test(document.body.className), null, { timeout: 90000 }); out = await p.evaluate(js); await b.close() }
writeFileSync(new URL('shelf.webp', HERE), Buffer.from(out.sheet.split(',')[1], 'base64')); writeFileSync(new URL('shelf.json', HERE), JSON.stringify(out.map)); console.log(ids.length, 'pictures,', Math.round(out.sheet.length * 0.75 / 1024), 'kB')
