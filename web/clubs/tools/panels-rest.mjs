// SPDX-License-Identifier: Apache-2.0
// The panels rest: at home and with each panel open, while nobody touches anything, the page draws nothing by itself for two
// seconds and keeps its pictures a second. (A panel that draws without end cannot be seen in a picture, but the world behind it
// stands still.) And while a panel opens and goes, what stands beside it keeps its shape: that is too quick for a picture as well.
// Also says what the page complained of.
//   PW=<folder of playwright-core> node web/clubs/tools/panels-rest.mjs [http://localhost:4420] [panel,panel…]
const [base = 'http://localhost:4420', only] = process.argv.slice(2), pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium
const browser = await chrome.launch({ headless: true, args: ['--mute-audio'] }); let bad = 0
try {
  for (const sport of ['padel', 'soccer']) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); await page.goto(`${base}/panels.html?fake=waits&seen&sport=${sport}`, { waitUntil: 'commit' }); await page.waitForFunction(() => globalThis.panels?.rooms, null, { timeout: 45_000 }); await page.waitForTimeout(1500)
    const names = only ? only.split(',') : ['home', ...await page.evaluate(() => Object.keys(panels.rooms))]
    for (const name of names) {
      // some panels are about somebody or something
      await page.evaluate(name => { if (name === 'home') return panels.shut(); panels.show(name, { person: { id: 'ben' }, match: { id: club.played[0]?.id }, result: { room: 'open', result: { won: true, score: [6, 4], coins: 0, best: 'ada' }, seats: [{ id: 'ada', me: true }, { robot: true }] } }[name] ?? {}, { root: true }) }, name); await page.waitForTimeout(1800)
      const { draws, fps } = await page.evaluate(() => new Promise(ok => { let draws = 0, n = 0; const own = panels.draw, t0 = performance.now(); panels.draw = function () { draws++; return own.apply(this) }; requestAnimationFrame(function f(t) { n++; if (t - t0 < 2000) return requestAnimationFrame(f); delete panels.draw; ok({ draws, fps: Math.round(n / (t - t0) * 1000) }) }) })), fine = draws <= 1 && fps > 30
      if (!fine) bad++; console.log(`${fine ? 'rests ' : 'BUSY  '} ${sport.padEnd(7)} ${name.padEnd(9)} ${draws} drawings, ${fps} pictures a second`)
    }
    if (!only) for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [390, 844]]) {
      await page.setViewportSize({ width, height }); await page.evaluate(() => panels.shut()); await page.waitForTimeout(1500)
      const bent = await page.evaluate(async () => {
        const shapes = new Map(), look = () => { for (const e of document.querySelectorAll('.club :is(.offer, .toast, .me, .tank, .dock)')) { const s = getComputedStyle(e), k = e.classList[0], l = shapes.get(k) ?? [], now = `${e.offsetWidth}x${e.offsetHeight}`; if (s.visibility === 'hidden' || +s.opacity < 0.02) continue; if (l.at(-1) !== now) l.push(now); shapes.set(k, l) } }
        for (const go of [() => {}, () => panels.show('shop', {}, { root: true }), () => panels.shut()]) { go(); for (const t = performance.now(); performance.now() - t < 900;) { look(); await new Promise(requestAnimationFrame) } } return [...shapes].filter(([, l]) => l.length > 1).map(([k, l]) => `${k} ${l.join(' then ')}`)
      }); if (bent.length) bad++; console.log(`${bent.length ? 'BENT  ' : 'keeps '} ${sport.padEnd(7)} ${width}x${height} ${bent.join(', ')}`)
    }
    const wrong = await page.evaluate(() => globalThis.wrong ?? []); if (wrong.length) { bad++; console.log(`WRONG  ${sport}: ${wrong.join('\n       ')}`) } await page.close()
  }
} finally { await browser.close() }
process.exitCode = bad ? 1 : 0
