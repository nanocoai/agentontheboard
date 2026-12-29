// SPDX-License-Identifier: Apache-2.0
// Listens to every sound of the panels without a loudspeaker: how loud it comes out at the very end (as the standard for broadcasts
// hears it, ITU BS.1770, in windows of 0.4 seconds), its highest point, and how long one hears it. A sound that is too quiet for
// anybody, or one whose tops are cut off, shows in no picture and fails no other test.
//   PW=<folder of playwright-core> node web/clubs/tools/panels-ears.mjs [http://localhost:4420]
const [base = 'http://localhost:4420'] = process.argv.slice(2), pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium
const QUIET = -55, HIGH = 0.8, browser = await chrome.launch({ headless: true, args: ['--mute-audio'] }); let bad = 0
try {
  const page = await browser.newPage(); await page.goto(`${base}/panels.html?fake=fresh`, { waitUntil: 'commit' }); await page.waitForFunction(() => globalThis.panels?.rooms, null, { timeout: 45_000 })
  const rows = await page.evaluate(async () => {
    const { Sound } = await import('./engine/sound.js'), { SOUNDS, chime } = await import('./panels/sounds.js'), RATE = 48_000, LONG = 8, N = RATE * 0.4, W = RATE / 50, out = []
    const pass = (x, [b0, b1, b2, a1, a2]) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x.map(v => { const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y }) }
    // what an ear makes of it: the head lifts the high tones, and very low ones hardly count
    const ear = x => pass(pass(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621])
    const sums = x => { const s = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i++) s[i + 1] = s[i] + x[i] ** 2; return s }
    for (const name of SOUNDS) {
      let off; const real = window.AudioContext, s = new Sound(); window.AudioContext = function () { return off = new OfflineAudioContext(2, RATE * LONG, RATE) }; try { s.prepare() } finally { window.AudioContext = real } s.on = true; chime(s, name)
      const buf = await off.startRendering(), sides = [0, 1].map(k => Float32Array.from(buf.getChannelData(k))), heard = sides.map(x => sums(ear(x))), plain = sides.map(sums), mean = (l, i, n) => l.reduce((a, s) => a + s[i + n] - s[i], 0) / n
      let loud = -99, top = 0, last = 0; for (let i = 0; i + N <= buf.length; i += RATE / 100) loud = Math.max(loud, 10 * Math.log10(mean(heard, i, N) + 1e-12) - 0.691)
      const env = Array.from({ length: Math.floor(buf.length / W) }, (_, i) => Math.sqrt(mean(plain, i * W, W) / 2)); top = Math.max(...env); last = env.findLastIndex(v => v > Math.max(top / 100, 0.0005)) + 1
      out.push({ name, loud, peak: sides.reduce((m, x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0), long: last / 50 })
    }
    return out
  })
  for (const r of rows.sort((a, b) => b.loud - a.loud)) {
    const why = r.loud < QUIET ? 'too quiet' : r.peak > HIGH ? 'too loud' : ''; if (why) bad++
    console.log(`${(why || 'fine').padEnd(10)} ${r.name.padEnd(8)} ${r.loud.toFixed(1).padStart(6)} LUFS, highest ${r.peak.toFixed(3)}, ${r.long.toFixed(2)} s`)
  }
} finally { await browser.close() }
process.exitCode = bad ? 1 : 0
