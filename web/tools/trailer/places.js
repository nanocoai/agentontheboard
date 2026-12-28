// SPDX-License-Identifier: Apache-2.0
// one postcard of every place, in full size
try { await ready(); const LA = game.launch, J = game.journey, tall = Wd < Hd; J.watch = () => {}; tell({ fuel: 480, ready: true }); game.tank.set(1); me.at(2, 0, 5.5); g.place(0, true)
  const at = { 1: 6.6, 2: 9.4, 3: 9.8, 4: 9.2, 5: 9.8, 6: 9.4, 7: 8.4, 8: 8.4 }; for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) { J.to(n); await J.prepare(n); LA.begin(['climb', 'orbit']); let i = 0; while (LA.film && LA.i < 1 && i < 900) { step(4); i += 4 } while (LA.film && LA.t < at[n]) step(2); await sleep(150); step(2); await grab('places', n); while (LA.film) step(3); step(20) } } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; keep.push(['x', rc]); await done('trailer-places')
