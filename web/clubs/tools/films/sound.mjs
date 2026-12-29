// SPDX-License-Identifier: Apache-2.0
// What a world plays, for the film with sound (whole.sh): the page goes on in real time in a small window, begins the same show at the same
// moment as the shot of the same name, and its own sound is recorded.   PW=<folder of playwright> node sound.mjs <launch | journey | cup> <out.webm>
// launch: the Tower with a test office (web/tools/office.sh and serve.mjs, at TOWER), the others: web/clubs/tools/try.mjs (at TRY).
import { writeFileSync } from 'node:fs'
const TRY = process.env.TRY ?? 'http://localhost:4385', TOWER = process.env.TOWER ?? 'http://localhost:4320', SHOWS = {
  launch: { url: `${TOWER}/world/?as=ada&bare`, secs: 24, sound: 's.noise', go: `s.launch.begin(['button', 'dive', 'fire', 'climb', 'orbit'])`,
    before: `const g = s.game, L = s.link; g.greet = null; L.feed.flight = { number: 4, goal: 480, fuel: 480, ready: true, since: new Date().toISOString(), by: {}, next: null, flown: [] }; L.tell('feed', new Set(['flight']))
      await s.tower.all(); s.tank.set(1); s.journey.watch = () => {}; s.journey.to(4); await s.journey.prepare(); g.me.at(3, 0, 5.5); g.place(0, true)` },
  journey: { url: `${TRY}/padel/?look`, secs: 26, sound: 's.sound', before: `s.story.go('home')`, go: 's.story.depart(3, 0)' },
  cup: { url: `${TRY}/soccer/?look`, secs: 38, sound: 's.sound', before: '', go: 's.cup.show(6, -3.2)' } }
const [name, out] = process.argv.slice(2), show = SHOWS[name]; if (!show || !out) { console.error('sound.mjs <launch | journey | cup> <out.webm>'); process.exit(2) }
const pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium, b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const p = await b.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 }), wrong = new Set(); p.on('pageerror', e => wrong.add(String(e.stack ?? e).slice(0, 500))); p.on('console', m => { if (m.type() === 'error') wrong.add(m.text().slice(0, 300)) })
try {
  // the way in is a film of its own: it ends first
  await p.goto(show.url, { waitUntil: 'commit' }); await p.waitForFunction(() => /open|failed/.test(document.body.className), null, { timeout: 90000 }); await p.waitForTimeout(9000); await p.mouse.click(240, 60); await p.waitForTimeout(300)
  const { data, says } = await p.evaluate(`(async () => {
    const s = globalThis.game, a = ${show.sound}, wait = ms => new Promise(r => setTimeout(r, ms)); a.wake(); await wait(500); ${show.before}; await wait(900)
    const c = a.ctx, to = c.createMediaStreamDestination(); a.end.connect(to); const m = new MediaRecorder(to.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }), all = [], end = new Promise(r => { m.onstop = r }); m.ondataavailable = e => all.push(e.data)
    let n = 0, on = true, slow = 0, was = performance.now(); const beat = t => { slow = Math.max(slow, t - was); was = t; n++; if (on) requestAnimationFrame(beat) }; requestAnimationFrame(beat)
    m.start(); ${show.go}; await wait(${show.secs * 1000}); m.stop(); on = false; await end; const u = new Uint8Array(await new Blob(all).arrayBuffer()); let x = ''; for (let i = 0; i < u.length; i += 32768) x += String.fromCharCode(...u.subarray(i, i + 32768))
    return { data: btoa(x), says: Math.round(n / ${show.secs}) + ' pictures a second, the longest took ' + Math.round(slow) + ' ms' } })()`)
  writeFileSync(out, Buffer.from(data, 'base64')); console.log(`${name}: ${show.secs} s, ${says}`) // under 30 a second the sound may lag behind the film
} finally { console.log(wrong.size ? [...wrong].join('\n') : 'no errors'); await b.close() }
