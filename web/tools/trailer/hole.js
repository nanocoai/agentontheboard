// SPDX-License-Identifier: Apache-2.0
// the last place: the tower before the black hole, the eye drifts round it
try { await ready(); const tall = Wd < Hd, name = 'hole' + (tall ? '-tall' : ''), LA = game.launch, J = game.journey; J.watch = () => {}; tell({ fuel: 480, ready: true }); game.tank.set(1); me.at(2, 0, 5.5); g.place(0, true); J.to(7); await J.prepare(7); LA.begin(['climb', 'orbit']); let i = 0; while (LA.film && LA.i < 1 && i < 900) { step(4); i += 4 } while (LA.t < 3.2) step(2); await sleep(200)
  const orbit = LA.orbit.bind(LA); let slow = 3.2; LA.orbit = (t, dt, first) => { orbit(slow, dt, first); return 99 }; const long = 11; await rec(name, long, x => { slow = 3.2 + 7.0 * (x / long) }) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-hole')
