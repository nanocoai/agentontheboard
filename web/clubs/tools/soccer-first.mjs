// SPDX-License-Identifier: Apache-2.0
// What one sees while the ring loads: its first picture, wide and upright (assets/soccer-first.webp, soccer-first-tall.webp), and a tiny soft
// copy of both inside soccer.html. It is taken from the place where the way in begins (public/soccer/opening.js), so that the page only has
// to go on from it. It knows nobody: there is no name on the hull, nobody stands on the grass, and half of the seats are taken.
// Take it again when the ring looks different from outside, or when the way in begins somewhere else.
//   club.sh soccer and page.sh soccer run
//   PW=<folder of playwright> MODULES=<a node_modules with sharp> node web/clubs/tools/soccer-first.mjs [--url http://localhost:4381] [--to <folder>, to look at them first]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2), take = (k, or) => { const i = args.indexOf(k); return i < 0 ? or : args.splice(i, 2)[1] }, here = p => fileURLToPath(new URL(p, import.meta.url)), url = take('--url', 'http://localhost:4381'), to = take('--to', ''), page = here('../public/soccer.html')
const sharp = createRequire(process.env.MODULES + '/x.js')('sharp'), pw = await import(process.env.PW + '/index.mjs'), chrome = pw.chromium ?? pw.default.chromium, b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist'] })
const picture = async (width, height, dpr, phone) => {
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: phone, isMobile: phone }), p = await c.newPage(); p.on('pageerror', e => console.log('error', e.message))
  // the seats are the club's minutes: this club has moved half of what it needs
  await p.addInitScript(() => { const t = setInterval(() => { const { club } = globalThis; if (!club) return; clearInterval(t); const { by, goal, fuel } = club.tank, half = by.map(([id, n]) => [id, Math.round(n / fuel * goal / 2)]); Object.defineProperty(club, 'tank', { get: () => ({ on: true, fuel: goal / 2, goal, share: 0.5, ready: false, number: 1, mine: 0, by: half, next: null, flown: [], phase: 'filling' }) }) }, 1) })
  await p.goto(`${url}/world/?as=ada&still${phone ? '&tier=phone' : ''}`); await p.waitForFunction(() => /open|failed/.test(document.body?.className ?? ''), null, { timeout: 60000 })
  const png = await p.evaluate(async () => {
    const { game: s } = globalThis, hold = n => { for (let i = 0; i < n; i++) { s.opening.t = 0; s.frame(1 / 60) } }, next = () => new Promise(r => requestAnimationFrame(r)); s.place.enter(false); hold(2)
    { const c = s.station.name.image, x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); s.station.name.needsUpdate = true } s.side.tell(['FLY OVER THE SKY', 'RUN  JUMP  SHOOT']); s.home.group.visible = false
    for (let i = 0; i < 6; i++) { hold(20); await next(); await next() } hold(1); const { domElement: c } = s.picture.renderer, o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); const l = new Uint8Array(await (await o.convertToBlob({ type: 'image/png' })).arrayBuffer()); let t = ''; for (let i = 0; i < l.length; i += 32768) t += String.fromCharCode(...l.subarray(i, i + 32768)); return btoa(t)
  }); await c.close(); return Buffer.from(png, 'base64')
}
const soft = async (from, x, y) => { const s = await sharp(await sharp(from).resize(x * 8, y * 8, { fit: 'fill' }).blur(11).toBuffer()).resize(x, y, { fit: 'fill' }).webp({ quality: 70 }).toBuffer(); return `url(data:image/webp;base64,${s.toString('base64')})` }
try {
  const wide = await picture(1920, 1080, 1, false), tall = await picture(390, 844, 2, true), out = to || here('../public/assets'); mkdirSync(out, { recursive: true })
  for (const [name, l] of [['soccer-first.webp', await sharp(wide).resize(1600).webp({ quality: 82, effort: 6 }).toBuffer()], ['soccer-first-tall.webp', await sharp(tall).webp({ quality: 82, effort: 6 }).toBuffer()]]) { writeFileSync(join(out, name), l); console.log(name, `${(l.length / 1000).toFixed(0)} kB`) }
  const html = readFileSync(page, 'utf8'), style = /<style id="soft">[\s\S]*?<\/style>/; if (!style.test(html)) throw Error('soccer.html has no place for the soft picture'); const own = `<style id="soft">#first { background-image: ${await soft(wide, 48, 27)} } @media (max-aspect-ratio: 10/11) { #first { background-image: ${await soft(tall, 24, 52)} } }</style>`; writeFileSync(to ? join(to, 'soccer.html') : page, html.replace(style, () => own)); console.log('soccer.html', `${own.length} letters`)
} finally { await b.close() }
