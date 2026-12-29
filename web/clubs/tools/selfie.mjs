// SPDX-License-Identifier: Apache-2.0
// The photos of "Try it" (demo/<sport>-selfie.webp): what the friend shows who asks "do you believe me?". Taken in the club's own world, by
// one of its robots with a long arm. Run it again when the world or the robots have changed.
//   tools/try.mjs runs; PW=<folder of playwright> node web/clubs/tools/selfie.mjs padel | soccer [out.png]      then: cwebp -q 82 out.png -o demo/padel-selfie.webp
import { writeFileSync } from 'node:fs'
const [sport = 'padel', out = `/tmp/${sport}-selfie.png`] = process.argv.slice(2), pw = await import(`${process.env.PW}/index.mjs`), chrome = pw.chromium ?? pw.default.chromium
const b = await chrome.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--mute-audio', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 600, height: 800 }, deviceScaleFactor: 2 }); p.on('pageerror', e => console.log('error', e.message))
await p.goto(`${process.env.TRY ?? 'http://localhost:4385'}/${sport}/?still&calm&look${process.env.ASK ?? ''}`); await p.waitForFunction(() => /open|failed/.test(document.body.className), null, { timeout: 60000 })
const said = await p.evaluate(async ({ sport }) => {
  const { Group, Vector3 } = await import('three'), s = globalThis.game, { kit } = s, soccer = sport === 'soccer', all = []
  // the way in is over, everybody stands where they stand in the evening
  if (!soccer) { s.outside(false); s.story.go('match') } else if (s.opening) s.opening.on = false
  for (let i = 0; i < 40; i++) s.frame(1 / 30)
  // where: beside the net at the glass, the lamps behind them | on the grass, the ring behind them. who, where, how they feel
  // (soccer: the ground bends round the axis, so they all stand in a frame of their own that is turned to its place on the ring)
  const spot = soccer ? { at: [0, -17, 0.6], turn: Math.PI / 2 + 0.2, round: 0.35 } : { at: [2.6, 0, 5.4], turn: 0.25, round: 0 }, frame = new Group(); frame.rotation.z = spot.round; s.scene.add(frame); frame.updateMatrixWorld(true)
  const up = new Vector3(0, 1, 0), base = new Vector3(...spot.at), put = (x, y, z) => new Vector3(x, y, z).applyAxisAngle(up, spot.turn).add(base), tall = kit.models['bot-coral'].tall, eye = put(0.52, tall * 1.06, 2.35), to = put(-0.12, tall * 0.66, 0)
  for (const [id, x, z, turn, feel, move, lean] of [['bot-coral', 0.3, 0.42, 0.16, 'joy', 'cheer', -0.12], ['bot-gold', -0.94, -0.5, 0.42, 'proud', 'wave', 0.14], ['bot-sky', 1.32, -1.15, -0.2, 'love', 'cheer', 0.08]]) { const r = kit.make(id), at = put(x, 0, z); r.place(at.x, at.z, turn + spot.turn, at.y); r.feel(feel); r.lookAt(eye); r.tiltTo = lean; try { r.play(move, { from: 0.4 }) } catch { r.play('idle') } frame.add(r.group); all.push(r) }
  s.view.own = c => { c.fov = 50; c.updateProjectionMatrix(); c.position.copy(eye).applyMatrix4(frame.matrixWorld); c.up.set(soccer ? 0 : 0.09, 1, soccer ? -0.09 : 0).applyAxisAngle(new Vector3(0, 0, 1), spot.round); c.lookAt(to.clone().applyMatrix4(frame.matrixWorld)) }
  if (s.picture.focus) s.picture.focus.value = 2.1; for (const e of document.querySelectorAll('body > :not(#view)')) e.style.visibility = 'hidden'
  for (let i = 0; i < 24; i++) { for (const r of all) r.update(1 / 30); s.frame(1 / 60) } return { moves: Object.keys(all[0].moves), tall, eye: s.view.camera.position.toArray().map(x => +x.toFixed(2)), looks: all.map(r => r.now + ' ' + r.doing) }
}, { sport }); console.log(JSON.stringify(said).slice(0, 1200)); await p.waitForTimeout(1500); await p.evaluate(() => globalThis.game.frame(0)); writeFileSync(out, await p.screenshot({ type: 'png' })); console.log(out); await b.close()
