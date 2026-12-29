// SPDX-License-Identifier: Apache-2.0
// Where the eye goes on a phone: padel-thin.mjs asks how near one ever comes to a corner of the club.
//   PW=<folder of playwright> node web/clubs/tools/padel-thin.mjs --eyes "http://localhost:4400/world/?as=…"
// It opens the page upright and on its side, and goes everywhere without drawing it: home, the heart, everybody, the stands, the shop, the
// journeys, and some minutes of a game in which one runs about and strikes at everything.
//   await walk(url, { tall: [390, 844], flat: … }) → the text of padel-eyes.json: for each phone [[what, x, y, z, where it looks x, y, z, angle], …]
export async function walk(url, phones) {
  const pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium, browser = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist'] }), at = new URL(url), out = []; at.searchParams.set('tier', 'phone'); at.searchParams.set('still', '')
  try {
    for (const [name, [width, height]] of Object.entries(phones)) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await page.goto(at.href); await page.waitForFunction(() => globalThis.game?.place && document.documentElement.classList.contains('open'), null, { timeout: 120000 })
      const all = await page.evaluate(look); console.log(`${name}: the eye at ${all.length} places`); out.push(`"${name}": [\n${all.map(l => JSON.stringify(l)).join(',\n')}\n]`); await page.close()
    }
  } finally { await browser.close() } return `{${out.join(',\n')}}\n`
}
// in the page
async function look() {
  const s = game, v = s.view, out = [], D = v.seenAt.constructor, rest = (ms = 0) => new Promise(r => setTimeout(r, ms)), none = { move: [0, 0], look: [0, 0], act: false, calm: false, press: false, pause: false, next: false, up: 0, run: false, codes: new Set(), hits: new Set(), pointers: [], wheel: 0, by: 'touch', pad: null }
  const note = what => { const c = v.camera, d = new D(0, 0, -1).applyQuaternion(c.quaternion), l = [what, ...[c.position.x, c.position.y, c.position.z, d.x, d.y, d.z].map(x => +x.toFixed(2)), +c.fov.toFixed(1)]; if (String(l) !== String(out.at(-1))) out.push(l) }
  const go = (what, seconds, every, hands) => { for (let i = 0; i < seconds * 30; i++) { s.turn(1 / 30, { ...none, ...hands?.(i) }); v.put(); if (i % every === 0) note(what) } }, home = () => { s.place.go('home'); go('home', 2, 20) }
  for (let i = 0; i < 400 && s.place.mode !== 'home'; i++) s.turn(1 / 30, none); s.story.go('home'); go('home', 4, 20)
  for (const there of ['heart', 'stands', 'shop', ...s.home.list.slice(0, 12).map(m => ({ person: m.id }))]) if (s.place.go(there)) { go(there.person ? 'person' : there, 3, 8); home() } await rest()
  for (const n of [1, 2, 3, 4, 5]) { s.story.go('home'); go('home', 0.2, 99); s.story.depart(n, 0); go('journey', s.story.lasts + 3, 6); await rest() }
  s.story.go('home'); home(); s.place.play({ room: 'alone' }); for (let i = 0; i < 200 && !s.live?.game; i++) { await rest(30); go('play', 0.1, 99) }
  let way = [0, 0]; for (let k = 0; k < 10; k++) { go(s.story.phase === 'match' ? 'play' : s.story.phase, 20, 12, i => { if (i % 25 === 0) { const a = Math.random() * 6.28; way = [Math.cos(a), Math.sin(a)] } return { move: way, act: i % 20 === 0, hits: new Set(i % 20 ? [] : ['Space']) } }); await rest() }
  return out
}
