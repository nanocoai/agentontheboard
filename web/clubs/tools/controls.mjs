// SPDX-License-Identifier: Apache-2.0
// Every control once, in the FIRST game after the page has opened, with real keys, a real mouse, real fingers or a made-up controller: does the
// player get the wish? (Once kick, fly, dash and power were dead on every phone until somebody had asked for a second person.)
//   tools/try.mjs runs; PW=<folder of playwright> node web/clubs/tools/controls.mjs http://localhost:4385 <padel | soccer> <keys | mouse | touch | pad>
// It says "ok" or "DEAD" for each, and ends with 1 when one is dead or the page had an error.
const pw = await import(process.env.PW + '/index.mjs'), [base, sport, by] = process.argv.slice(2), said = new Set(), touch = by === 'touch'; let dead = 0
const b = await pw.chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] })
const c = await b.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1000, height: 620 } }), p = await c.newPage()
p.on('pageerror', e => said.add('PAGE ERROR ' + String(e.stack ?? e).slice(0, 300))); p.on('console', m => { if (m.type() === 'error') said.add(m.text().slice(0, 200)) })
if (by === 'pad') await p.addInitScript(() => { const pad = globalThis.PAD = { connected: true, mapping: 'standard', index: 0, id: 'made up', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] }) })
await p.goto(`${base}/${sport}/?calm`, { waitUntil: 'commit' }); await p.waitForFunction(() => document.body.classList.contains('open'), null, { timeout: 90000, polling: 250 }); await p.waitForFunction(() => globalThis.game?.place?.mode === 'home', null, { timeout: 60000, polling: 250 }); await p.waitForTimeout(800)
console.log(sport, by, 'play:', await p.evaluate(() => Promise.race([globalThis.game.place.play({ room: 'alone' }).then(String), new Promise(r => setTimeout(() => r('no answer yet'), 8000))])).catch(e => 'ERR ' + e.message.slice(0, 200)))
await p.evaluate(() => { const g = globalThis.game; globalThis.SEEN = {}; const look = () => { const h = (g.live ?? g.game?.live)?.hands?.[0]; if (h) for (const [k, v] of Object.entries(h)) { if (typeof v === 'number') { if (Math.abs(v) > 0.2) SEEN[`${k}${v > 0 ? '+' : '-'}`] = 1 } else if (v) SEEN[k] = 1 } requestAnimationFrame(look) }; look() })
await p.waitForTimeout(sport === 'padel' ? 6500 : 4500)
const wish = async (name, want, down, up) => { await p.evaluate(() => { for (const k in SEEN) delete SEEN[k] }); await down(); await p.waitForTimeout(220); await up?.(); await p.waitForTimeout(120); const seen = await p.evaluate(() => Object.keys(SEEN)); const ok = want.some(w => seen.includes(w)); if (!ok) dead++; console.log(ok ? '  ok ' : '  DEAD', name.padEnd(16), 'wants', want.join(' or ').padEnd(12), 'got', seen.join(' ') || 'nothing'); await p.waitForTimeout(250) }
const key = (code, want) => wish(code, want, () => p.keyboard.down(code), () => p.keyboard.up(code))
const pad = (name, i, want) => wish(name, want, () => p.evaluate(i => { PAD.buttons[i] = { pressed: true, value: 1 } }, i), () => p.evaluate(i => { PAD.buttons[i] = { pressed: false, value: 0 } }, i))
const axis = (name, v, want) => wish(name, want, () => p.evaluate(v => { PAD.axes = [...v, 0, 0] }, v), () => p.evaluate(() => { PAD.axes = [0, 0, 0, 0] }))
const cdp = touch ? await c.newCDPSession(p) : null, W = 844, H = 390
const finger = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 1]) => ({ x, y, id })) })
const drag = (name, from, to, want) => wish(name, want, async () => { await finger('touchStart', [from]); for (let i = 1; i <= 5; i++) { await finger('touchMove', [[from[0] + (to[0] - from[0]) * i / 5, from[1] + (to[1] - from[1]) * i / 5]]); await p.waitForTimeout(16) } }, () => finger('touchEnd', []))
const flick = (name, from, to, want) => wish(name, want, async () => { await finger('touchStart', [from]); finger('touchMove', [[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]]); await finger('touchMove', [to]) }, () => finger('touchEnd', []))
const run = sport === 'padel' ? ['x+', 'x-', 'z+', 'z-'] : ['x+', 'x-', 'y+', 'y-']
if (by === 'keys') {
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) await key(k, run)
  if (sport === 'padel') { await key('Space', ['hit']); await key('Enter', ['hit']); await key('KeyE', ['lob']); await key('ShiftLeft', ['jump']); await key('KeyQ', ['power']); await key('KeyF', ['power']) }
  else { await key('Space', ['jump']); await key('KeyJ', ['kick']); await key('Enter', ['kick']); await key('ShiftLeft', ['dash']); await key('KeyK', ['dash']); await key('KeyE', ['power']); await key('KeyL', ['power']) }
} else if (by === 'mouse') {
  await p.mouse.move(500, 380); await wish('left button', [sport === 'padel' ? 'hit' : 'kick'], () => p.mouse.down(), () => p.mouse.up()); await wish('right button', [sport === 'padel' ? 'lob' : 'power'], () => p.mouse.down({ button: 'right' }), () => p.mouse.up({ button: 'right' }))
  if (sport === 'padel') await wish('pointer runs', run, async () => { for (let i = 0; i < 8; i++) { await p.mouse.move(300 + i * 40, 420); await p.waitForTimeout(20) } })
} else if (by === 'pad') {
  await axis('stick right', [1, 0], run); await axis('stick up', [0, -1], run); await axis('stick left', [-1, 0], run); await axis('stick down', [0, 1], run)
  if (sport === 'padel') { await pad('A', 0, ['hit']); await pad('right trigger', 7, ['hit']); await pad('X', 2, ['lob']); await pad('B', 1, ['jump']); await pad('LB', 4, ['power']); await pad('RB', 5, ['power']) }
  else { await pad('A', 0, ['jump']); await pad('X', 2, ['kick']); await pad('right trigger', 7, ['kick']); await pad('B', 1, ['dash']); await pad('RB', 5, ['dash']); await pad('Y', 3, ['power']); await pad('LB', 4, ['power']) }
} else {
  await drag('left thumb runs', [150, 270], [215, 270], run)
  if (sport === 'padel') { await wish('tap', ['hit'], () => finger('touchStart', [[600, 200]]), () => finger('touchEnd', [])); await drag('pull down', [600, 180], [600, 240], ['lob']); await flick('flick up', [600, 240], [600, 180], ['jump']) }
  else {
    await wish('tap', ['kick'], () => finger('touchStart', [[520, 190]]), () => finger('touchEnd', [])); await flick('flick up', [520, 240], [520, 180], ['jump'])
    const at = await p.evaluate(() => [...document.querySelectorAll('#pads button')].map(x => { const r = x.getBoundingClientRect(); return [x.dataset.k, x.textContent.trim(), r.x + r.width / 2, r.y + r.height / 2, r.width] })); console.log('  buttons', JSON.stringify(at.map(([k, t, x, y, w]) => [k, t, Math.round(x), Math.round(y), Math.round(w)])))
    for (const [k, t, x, y] of at) await wish(`button ${t || k}`, [k], () => finger('touchStart', [[x, y]]), () => finger('touchEnd', []))
  }
}
console.log(said.size ? [...said].join('\n') : '  no errors'); await b.close(); process.exit(dead || said.size ? 1 : 0)
