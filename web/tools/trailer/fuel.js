// SPDX-License-Identifier: Apache-2.0
// the glass spiral fills, and the eye rises with the level through the floors
try { await ready(); const tall = Wd < Hd, name = 'fuel' + (tall ? '-tall' : ''), long = 12, LV = t => mix(0.06, 1, smooth(t, 0.4, long - 1.6) * 0.75 + 0.25 * t / long); me.at(0, 0, 9); g.place(0, true); const { tank } = game; game.director.fuel = () => {}; tank.shown = true; step(10); let t = 0
  camera(() => { const v = LV(t), y = v * H, a = 6.9 + 6.0 * v, r = tall ? 5.4 : 4.4; return [[C(a) * r, y + 1.25, N(a) * r], [0, y - 0.15, 0], tall ? 64 : 58] })
  tank.set(LV(0), { now: true }); step(30); await sleep(500); step(20); await rec(name, long, x => { t = x; const v = LV(x); tank.set(v, { now: true }); tank.litres = [Math.round(v * 480), 480] }) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-fuel')
