// SPDX-License-Identifier: Apache-2.0
// Build time only. The small pictures of the things that have this page's own paints (ours.mjs) -> own/<id>.png. The pack's own kit draws
// them from the same models, with the same light and from the same side as all others of the shop.
//   MODULES=<packs/tools/character-kit after its pnpm install, here or in another copy> node web/tools/own_pictures.mjs [dragon guitar …]
// then: node web/tools/pack_items.mjs pictures
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { OURS, ours } from './ours.mjs'
const root = fileURLToPath(new URL('../..', import.meta.url)), kit = join(root, 'packs/tools'), shop = process.env.MODULES ?? join(kit, 'character-kit'), use = f => import(pathToFileURL(join(kit, f)).href), pack = JSON.parse(readFileSync(join(root, 'packs/default/pack.json')))
const { openChrome } = await use('character-kit/bake/chrome.mjs'), { decodePNG, encodeIndexedPNG } = await use('item-kit/lib/png.mjs')
// from where the kit looks at each kind (`view` in item-kit/bake.mjs)
const VIEW = { hat: { yaw: 28, pitch: 16 }, back: { yaw: 150, pitch: 14 }, pet: { yaw: 42, pitch: 14 } }, model = i => i.pet ? `cast/${i.pet}/${i.pet}.glb` : i.model
const names = process.argv.slice(2), list = pack.items.filter(i => names.length ? names.includes(i.id) : OURS[i.id] && model(i)), at = mkdtempSync(join(tmpdir(), 'own-pictures-')), three = 'three/examples/jsm'
await createRequire(join(shop, 'package.json'))('esbuild').build({ stdin: { contents: `import * as THREE from 'three'; import { GLTFLoader } from '${three}/loaders/GLTFLoader.js'; import { RoomEnvironment } from '${three}/environments/RoomEnvironment.js'; import { mountKit } from ${JSON.stringify(join(kit, 'item-kit/page/main.mjs'))}; mountKit(THREE, GLTFLoader, RoomEnvironment, {})`, resolveDir: at, loader: 'js' }, bundle: true, format: 'iife', target: 'es2022', outfile: join(at, 'kit.js'), nodePaths: [join(shop, 'node_modules')], logLevel: 'warning' })
writeFileSync(join(at, 'kit.html'), '<!doctype html><meta charset="utf-8"><script src="kit.js"></script>'); const chrome = await openChrome({ log: console.log })
try {
  await chrome.open(pathToFileURL(join(at, 'kit.html')).href)
  for (const i of list) {
    await chrome.putString(i.id, ours(i.id, readFileSync(join(root, 'packs/default', model(i)))).toString('base64')); await chrome.evaluate(`KIT.icon(${JSON.stringify({ glb: i.id, view: VIEW[i.slot], shadow: i.slot === 'pet', ...(i.pet && { clip: 'idle', t: 0.4 }) })})`)
    const p = decodePNG(Buffer.from((await chrome.getString('icon')).split(',')[1], 'base64'), { pixels: true }), b = encodeIndexedPNG(p.rgba, p.width, p.height); writeFileSync(join(root, 'web/tools/own', `${i.id}.png`), b); console.log(`own/${i.id}.png ${(b.length / 1e3).toFixed(1)} KB`)
  }
} finally { await chrome.close(); rmSync(at, { recursive: true, force: true }) }
