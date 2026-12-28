// SPDX-License-Identifier: Apache-2.0
// the red button, the dive, the fire, the way up, and the rings of Saturn: the launch as the game shows it
try { await ready(); const tall = Wd < Hd; tell({ fuel: 480, ready: true }); game.tank.set(1); game.journey.watch = () => {}; game.journey.to(4); await game.journey.prepare(); me.at(3, 0, 5.5); g.place(0, true); step(30); await sleep(300); step(10)
  game.launch.begin(['button', 'dive', 'fire', 'climb', 'orbit']); const marks = []; let was = -1, left = 0; const p0 = performance.now(); let i = 0; const name = 'launch' + (tall ? '-tall' : '')
  while (i < 900 && (game.launch.film || left++ < 30)) { if (game.launch.i !== was) { was = game.launch.i; marks.push((i / 30).toFixed(1) + ' ' + (game.launch.film?.[was] ?? 'end')) } step(1); await grab(name, i); if (i % 30 === 15) { const o = new OffscreenCanvas(480, 270); o.getContext('2d').drawImage(rc, 0, 0, 480, 270); keep.push([`${(i / 30).toFixed(1)} ${game.launch.film?.[was] ?? ''}`, o]) } i++ }
  out.push(i + ' pictures, ' + marks.join(', ')) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-launch')
