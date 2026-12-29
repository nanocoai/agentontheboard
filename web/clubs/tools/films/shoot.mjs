// SPDX-License-Identifier: Apache-2.0
// Films of the clubs' worlds for the web page (site/), picture by picture in hand-made time: as smooth on a busy computer as on a fast one.
//   web/clubs/tools/try.mjs runs; PW=<folder of playwright> node web/clubs/tools/films/shoot.mjs <whale | court | ring> <w> <h> [first last] [step]
//   → web/work/rec/<shot>[-tall]/0000.jpg …, 30 to a second, and <shot>[-tall].jpg: every 15th of them side by side.   Then: all.sh encode
//   first last: only these pictures are kept (the film still runs from its beginning); step: only every so many'th, to look quickly
// A shot is a file here: sport, secs, begin(k) once, each(t, i, k) before every picture (both may wait). They run in the page and see nothing of their
// own file, only k: s the stage, T three.js, tall, V, mix, smooth, step(n, input), eye(t => ({ at, to, fov, roll })), hold {} for whatever stays.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const [name, w = '1600', h = '900', first = '0', last = '99999', every = '1'] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), shot = await import(`./${name}.js`), tall = +h > +w, id = name + (tall ? '-tall' : ''), rec = join(here, '../../../work/rec'), to = join(rec, id); mkdirSync(to, { recursive: true })
const pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium, b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.SCALE ?? 1.5) }), wrong = new Set(); p.on('pageerror', e => wrong.add(String(e.stack ?? e).slice(0, 500))); p.on('console', m => { if (m.type() === 'error') wrong.add(m.text().slice(0, 300)) })
try {
  await p.goto(`${process.env.TRY ?? 'http://localhost:4385'}/${shot.sport}/?still&look${shot.ask ?? ''}`); await p.waitForFunction(() => /open|failed/.test(document.body.className), null, { timeout: 90000 })
  await p.evaluate(`(async () => {
    const T = await import('three/webgpu'), s = globalThis.game, W = innerWidth, H = innerHeight, c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'
    const k = globalThis.film = { s, T, W, H, tall: H > W, hold: {}, i: 0, V: (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), mix: (a, b, u) => a + (b - a) * u, smooth: (a, b, u) => { u = Math.min(1, Math.max(0, (u - a) / (b - a))); return u * u * (3 - 2 * u) }, sleep: ms => new Promise(r => setTimeout(r, ms)),
      // three.js moves bones and draws a pass once per beat of the screen: here every step is a beat
      step(n = 1, input) { for (let i = 0; i < n; i++) { s.picture.renderer._nodes?.nodeFrame?.update(); s.frame(1 / 60, typeof input === 'function' ? input(i) : input) } },
      eye(fn) { s.view.own = c => { const { at, to, fov = 40, roll = 0 } = fn(k.i / 30); c.position.set(...at); c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(...to); if (Math.abs(c.fov - fov) > 0.001) { c.fov = fov; c.updateProjectionMatrix() } } } }
    // the canvas as it is, without the names and buttons that lie over it: read in the same breath in which it was drawn
    k.each = ${shot.each ?? '() => {}'}; k.take = async (n, last, every, keep) => { const out = []; for (let j = 0; j < n && k.i <= last; j++) { await k.each(k.i / 30, k.i, k); k.step(2, k.input); const good = k.i >= keep && k.i % every === 0; if (good) { g.drawImage(s.picture.renderer.domElement, 0, 0, W, H); const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.95 }), u = new Uint8Array(await b.arrayBuffer()); let t = ''; for (let a = 0; a < u.length; a += 32768) t += String.fromCharCode(...u.subarray(a, a + 32768)); out.push([k.i, btoa(t)]) } k.i++; if (!good && j % 8 === 7) await k.sleep(0) } return out }
    await (${shot.begin})(k)
  })()`)
  const count = Math.round(shot.secs * 30), end = Math.min(+last, count - 1), t0 = Date.now(); let kept = 0
  for (let i = 0; i <= end; i += 12) { for (const [n, data] of await p.evaluate(([n, last, every, keep]) => globalThis.film.take(n, last, every, keep), [12, end, +every, +first])) { writeFileSync(join(to, `${String(n).padStart(4, '0')}.jpg`), Buffer.from(data, 'base64')); kept++ } if (wrong.size) break }
  console.log(`${id}: ${kept} pictures in ${Math.round((Date.now() - t0) / 1000)} s`, await p.evaluate(() => JSON.stringify(globalThis.film.hold.notes ?? '')))
  const skip = Math.max(1, Math.round(15 / +every)), n = Math.ceil(kept / skip), cols = tall ? 8 : 5; if (kept) execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-pattern_type', 'glob', '-i', join(to, '*.jpg'), '-vf', `select=not(mod(n\\,${skip})),scale=${tall ? 200 : 400}:-2,tile=${cols}x${Math.max(1, Math.ceil(n / cols))}`, '-frames:v', '1', '-update', '1', join(rec, `${id}.jpg`)])
} finally { console.log(wrong.size ? [...wrong].join('\n') : 'no errors'); await b.close() }
