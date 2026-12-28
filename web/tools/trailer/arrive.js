// SPDX-License-Identifier: Apache-2.0
// the way in: over the roof garden, down through the floors, to the robot that is you
try { const hello = g.greet; await ready(); tell(); const tall = Wd < Hd; me.at(2, S.desk('ada').place.A + 0.2, 6.3); g.yaw = me.turn + Math.PI; g.greet = hello ?? { t: 0 }; g.greet.t = 0; g.place(0, true); g.comes(); out.push('arrive ' + !!g.arrive + ' long ' + g.arrive?.long); step(1); await sleep(300)
  await rec('arrive' + (tall ? '-tall' : ''), 9.5, t => { if (g.arrive) g.arrive.pace = t < 0.8 ? 0.2 : t < 1.6 ? mix(0.2, 0.44, (t - 0.8) / 0.8) : 0.44 }); out.push('greet ' + !!g.greet + ' arrive ' + !!g.arrive) } catch (e) { out.push('ERR ' + e.stack) }
globalThis.notes = out; await done('trailer-arrive')
