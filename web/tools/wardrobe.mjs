// SPDX-License-Identifier: Apache-2.0
// Pictures of the outfits, from the page wardrobe.html (the workbench runs: serve.mjs).
//   PW=<playwright> MODULES=<a node_modules with sharp> node web/tools/wardrobe.mjs shop [ids]        the small pictures of the shop: assets/items/pics/<id>.webp
//   PW=… node web/tools/wardrobe.mjs look <out.png> '<what, as json>' [width height] [gl]             anything else, to look at (wardrobe.js says what one can ask for)
// A small picture is taken twice, on black and on white: what differs is what one can see through. Then it is made four times smaller.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { WARDROBE } from '../public/office/wardrobe.js'
const PAGE = process.env.PAGE ?? 'http://localhost:4320', SIZE = 256, MORE = 4, OUT = fileURLToPath(new URL('../public/assets/items/pics/', import.meta.url)), [job, ...args] = process.argv.slice(2)
// who shows it best, and how: [robot, what it does, from which side]
const MODEL = { firefighter: ['bot-mint'], dino: ['bot-sky'], bathrobe: ['bot-violet'], cardboard: ['bot-blue'], hoodie: ['bot-violet'], astronaut: ['bot-sky'], burger: ['bot-coral'], wizard: ['bot-blue'], ghost: ['bot-mint'], king: ['bot-gold'], ladybird: ['bot-coral'], referee: ['bot-mint'], banana: ['bot-blue'], 'container-suit': ['bot-mint'], 'sleeping-bag': ['bot-gold'], mummy: ['bot-violet'], 'duck-suit': ['bot-sky'], snowman: ['bot-violet'], 'cactus-suit': ['bot-blue'], detective: ['bot-coral'], builder: ['bot-mint'], hazmat: ['bot-coral'], shark: ['bot-sky'], conflict: ['bot-blue'], diver: ['bot-sky'], knight: ['bot-mint'] }
const pw = await import(process.env.PW + '/index.mjs'), chrome = pw.chromium ?? pw.default.chromium, open = async (width, height, gl) => {
  const b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb', '--use-mock-keychain', '--password-store=basic'] }), p = await b.newPage({ viewport: { width, height } }), bad = new Set(); p.on('pageerror', e => bad.add(e.message.slice(0, 500))); p.on('console', m => { if (/error|warn/.test(m.type())) bad.add(m.text().slice(0, 500)) })
  await p.goto(`${PAGE}/wardrobe.html?x${gl ? '&gl' : ''}`, { waitUntil: 'commit' }); await p.waitForFunction(() => globalThis.look, null, { timeout: 90000 }); return { b, p, bad }
}
if (job === 'look') {
  const [out, what, w = 1500, h = 1000, gl] = args, { b, p, bad } = await open(+w, +h, gl); try { console.log((await p.evaluate(o => globalThis.look(o), JSON.parse(what))).join(' | ')); await p.waitForTimeout(900); await p.screenshot({ path: out }) } finally { console.log(bad.size ? [...bad].slice(0, 6).join('\n') : 'no errors'); await b.close() }
} else if (job === 'shop') {
  const sharp = createRequire(process.env.MODULES + '/x.js')('sharp'), { b, p, bad } = await open(SIZE * MORE, SIZE * MORE), lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), n = SIZE * MORE, sizes = []; mkdirSync(OUT, { recursive: true }); await p.addStyleTag({ content: '#curtain, #words, #hint { display: none !important }' })
  try {
    for (const id of args.length ? args[0].split(',') : Object.keys(WARDROBE)) {
      const [from, pose = 'idle:0.4', view = 0.42] = MODEL[id] ?? ['bot-mint'], shot = async ground => { await p.evaluate(c => globalThis.ground(c), ground); await p.waitForTimeout(200); return (await sharp(await p.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data }
      await p.evaluate(o => globalThis.look(o), { pic: id, from, pose, view }); await p.waitForTimeout(400)
      const B = await shot('#000'), W = await shot('#fff'), sum = new Float32Array(SIZE * SIZE * 4), px = Buffer.alloc(SIZE * SIZE * 4)
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 3, o = ((y / MORE | 0) * SIZE + (x / MORE | 0)) * 4, through = Math.min(1, Math.max(0, (W[i] - B[i] + W[i + 1] - B[i + 1] + W[i + 2] - B[i + 2]) / 765)), a = through < 0.012 ? 1 : 1 - through; if (a < 0.008) continue; for (let c = 0; c < 3; c++) sum[o + c] += lin[Math.min(255, Math.round(B[i + c] / a))] * a; sum[o + 3] += a }
      for (let o = 0; o < sum.length; o += 4) { const a = sum[o + 3]; if (!a) continue; for (let c = 0; c < 3; c++) px[o + c] = Math.round(Math.min(1, sum[o + c] / a) ** (1 / 2.2) * 255); px[o + 3] = Math.round(a / MORE / MORE * 255) }
      const file = await sharp(px, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: 80, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer(); writeFileSync(`${OUT}${id}.webp`, file); sizes.push(`${id} ${(file.length / 1000).toFixed(1)}`)
    }
  } finally { console.log(`${sizes.length} pictures (KB): ${sizes.join(', ')}`); console.log(bad.size ? [...bad].slice(0, 6).join('\n') : 'no errors'); await b.close() }
} else console.log('wardrobe.mjs shop [ids] | look <out.png> <json> [width height] [gl]')
