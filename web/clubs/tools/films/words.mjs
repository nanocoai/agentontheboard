// SPDX-License-Identifier: Apache-2.0
// The words of the film with sound, and its last picture, each as a PNG with a clear ground.   PW=<folder of playwright> node words.mjs <out folder> <w> <h>
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const SITE = join(fileURLToPath(new URL('.', import.meta.url)), '../../../../site/src'), [out, w, h] = process.argv.slice(2), W = +w, H = +h, tall = H > W, u = tall ? W / 1080 : H / 1080, px = n => `${(n * u).toFixed(1)}px`
const WORDS = [['a1', 'THE OFFICE', '#ff8265', 'Work is the fuel.'], ['a2', '', '', 'Your office can fly.'], ['a3', '', '', 'Every flight goes further.'],
  ['b1', 'THE PADEL CLUB', '#63e0ae', 'It lives on a whale.'], ['b2', '', '', 'Your active minutes are its light.'], ['b3', '', '', 'The whole club flies together.'],
  ['c1', 'THE SOCCER CLUB', '#ffd24a', 'Every seat is taken.'], ['c2', '', '', 'So nothing weighs anything.'], ['c3', '', '', 'Welcome to Cup Night.']]
const css = `@font-face { font-family: N; src: url(data:font/woff2;base64,${readFileSync(join(SITE, 'media/nunito.woff2')).toString('base64')}) format("woff2"); font-weight: 200 1000 }
  * { margin: 0; box-sizing: border-box } body { width: ${W}px; height: ${H}px; background: none; font-family: N; color: #fff3e1; overflow: hidden }
  .low { position: absolute; inset: auto 0 0; padding: ${px(tall ? 260 : 190)} ${px(tall ? 72 : 104)} ${px(tall ? 330 : 92)}; background: linear-gradient(0deg, rgba(12, 6, 26, .62) 0, rgba(12, 6, 26, .34) 55%, rgba(12, 6, 26, 0) 100%) }
  .low i { display: inline-block; margin-bottom: ${px(18)}; padding: ${px(9)} ${px(20)}; border-radius: ${px(40)}; font: 900 ${px(26)} N; letter-spacing: .14em; color: #1b0f31 }
  .low b { display: block; font: 900 ${px(tall ? 96 : 88)}/1.04 N; letter-spacing: -.02em; text-wrap: balance; text-shadow: 0 ${px(3)} ${px(10)} rgba(10, 4, 24, .5) }
  .end { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: radial-gradient(80% 90% at 50% 46%, rgba(12, 7, 24, .62), rgba(12, 7, 24, .86)) }
  .end svg { width: ${px(170)}; height: ${px(170)}; margin-bottom: ${px(34)} } .end h1 { font: 900 ${px(132)}/1 N; letter-spacing: -.03em } .end p { margin-top: ${px(26)}; font: 900 ${px(58)} N; color: #ffd24a } .end small { margin-top: ${px(20)}; padding: 0 ${px(60)}; font: 700 ${px(34)} N; color: #d9cbe6 }`
const pw = await import(`${process.env.PW}/index.mjs`), b = await (pw.chromium ?? pw.default.chromium).launch({ headless: true }), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
const shot = async (name, html) => { await p.setContent(`<style>${css}</style>${html}`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: join(out, `${name}.png`), omitBackground: true }) }
for (const [name, tag, colour, words] of WORDS) await shot(name, `<div class="low">${tag && `<i style="background: ${colour}">${tag}</i>`}<b>${words}</b></div>`)
await shot('end', `<div class="end">${readFileSync(join(SITE, 'icon.svg'), 'utf8')}<h1>Agent Office</h1><p>agentontheboard.dev</p><small>Open source. In your browser. Nothing to install.</small></div>`); await b.close()
