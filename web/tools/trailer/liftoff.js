// SPDX-License-Identifier: Apache-2.0
// the whole tower at dusk: its engines light up, and it is gone
try { await ready(); const tall = Wd < Hd, name = 'liftoff' + (tall ? '-tall' : ''), LA = game.launch, V0 = game.view; tell({ fuel: 480, ready: true }); game.tank.set(1); game.journey.watch = () => {}; game.journey.to(1); await game.journey.prepare(); me.at(3, 0, 5.5); g.place(0, true); step(20)
  let t = 0; const up = () => LA.H ?? 0
  // the eye stands still beside the tower, low over the clouds, and looks after it when it goes
  const eye = () => { const k = Math.min(1, t / 14), a = 0.12 + 0.05 * k, r = tall ? 86 : 70, h = Math.min(up(), 90), y = -12 + 1.5 * k, side = tall ? 0 : -0.24, d = a + Math.PI + side, tilt = (tall ? 0.16 : 0.11) + 0.0042 * h, q = LA.shake ?? 0, w = (p, s) => (N(t * p + s) + 0.7 * N(t * p * 1.61 + s * 2.3)) * q * 0.5; const p = [C(a) * r + w(37, 0), H + y - up() + w(43, 2), N(a) * r + w(31, 4)]; return [p, [p[0] + C(d) * C(tilt) * r, p[1] + N(tilt) * r, p[2] + N(d) * C(tilt) * r], tall ? 52 : 42] }
  LA.eye = () => {}; const put = V0.put.bind(V0); V0.put = () => { const [at, to, fov] = eye(); V0.seenAt.set(...at); V0.seenTo.set(...to); V0.seenFov = fov; V0.roll = 0; put() }
  // the hour: dusk, and the darker blue of the start
  const ease = (a, b) => smooth(t, a, b), mood = LA.mood.bind(LA); LA.mood = () => { LA.eve = 0.42 + 0.4 * ease(2.2, 4.4); mood() }
  step(30); await sleep(500); step(20); await sleep(200); let i = 0; const one = async () => { step(1); await grab(name, i); if (i % 30 === 15) { const o = new OffscreenCanvas(480, 270); o.getContext('2d').drawImage(rc, 0, 0, 480, 270); keep.push([`${(i / 30).toFixed(1)} H ${up().toFixed(0)}`, o]) } i++; t = i / 30 }
  while (i < 95) await one(); LA.begin(['fire']); const long = LA.fire.bind(LA); LA.fire = (...a) => { long(...a); return 9 }; while (i < 340 && LA.film) await one(); out.push(i + ' pictures, H ' + up()) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-liftoff')
