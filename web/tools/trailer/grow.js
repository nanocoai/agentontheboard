// SPDX-License-Identifier: Apache-2.0
// an office of 1,500: from the garden on the roof out and away, until all 100 floors stand there
try { await ready(); const tall = Wd < Hd, name = 'grow' + (tall ? '-tall' : ''), long = 9; g.evening(0.5); let t = 0
  camera(() => { const k = smooth(t, 0.3, long - 0.6), q = k * k * (3 - 2 * k), a = 0.62 - 0.26 * k, r = mix(46, tall ? 520 : 350, q ** 1.5), y = mix(H + 15, H * 0.5, k ** 1.4), look = mix(H - 4, H * 0.5, k ** 1.2), s = tall ? 0 : mix(0, -0.17, k), d = Math.atan2(-N(a), -C(a)) + s; return [[C(a) * r, y, N(a) * r], [C(a) * r + C(d) * r, look, N(a) * r + N(d) * r], mix(48, tall ? 50 : 44, k)] })
  step(20); await sleep(400); step(20); await rec(name, long, x => { t = x }) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-grow')
