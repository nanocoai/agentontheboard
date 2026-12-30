// SPDX-License-Identifier: Apache-2.0
// The pictures of the floors one can build, for their cards: public/assets/house/hall-<id>.webp, 640 x 400, by day, like the model of the house seen from outside.
// Photographed in the page itself (cards-page.js), as tools/home/cards.mjs does it for the rooms. After a change in a hall take its picture again. Needs cwebp.
//   VIA=<address of a browser that is open already and runs what it gets at /eval> node web/tools/house/cards.mjs http://localhost:4377 [pool cinema arcade]
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { HALLS } from '../../public/house/halls.js'
const HERE = new URL('../../public/assets/house/', import.meta.url), [at = 'http://localhost:4377', ...which] = process.argv.slice(2), SIZE = 38_500, dir = mkdtempSync(tmpdir() + '/cards-')
const ask = (what, body, again = 2) => fetch(`${process.env.VIA}/${what}`, { method: 'POST', body }).then(r => r.text(), e => { if (again) return ask(what, body, again - 1); throw e }) // (a line that was open for long may be shut)
for (const id of which.length ? which : Object.keys(HALLS).filter(id => HALLS[id].pic)) {
  await ask('open', JSON.stringify({ url: `${at}/house/?bare&calm&peek&hour=day`, w: 1280, h: 800, p: 's' })); const ok = await ask('eval?p=s', `import('/house/cards-page.js').then(async m => { globalThis.cards = m; return m.show('${id}') }).catch(e => String(e.stack))`); if (!/^"?ready"?\s*$/.test(ok)) throw new Error(`${id}: ${ok}`)
  const png = `${dir}/${id}.png`, to = fileURLToPath(new URL(`hall-${id}.webp`, HERE)); writeFileSync(png, Buffer.from(JSON.parse(await ask('eval?p=s', 'cards.take()')).split(',')[1], 'base64')); execFileSync('cwebp', ['-quiet', '-m', '6', '-pass', '8', '-size', String(SIZE), png, '-o', to]); console.log(id, (statSync(to).size / 1000).toFixed(1), 'kB'); await ask('drop', '{"p":"s"}')
}
rmSync(dir, { recursive: true })
