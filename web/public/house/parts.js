// SPDX-License-Identifier: Apache-2.0
// What runs in every picture, one part after the other: first everything moves, then everything is drawn (main.js). A part that breaks must not stop the rest: it rests for
// half a second, and as long as it breaks again each time twice as long. One good picture, and all of that is forgotten. The console says what was wrong, but not for ever.
export const REST = 30 // pictures
export const parts = list => Object.entries(list).map(([name, f]) => ({ name, f, rest: 0, n: 0, said: 0 }))
export const each = (list, s, dt, input) => { for (const p of list) { if (p.rest > 0) { p.rest--; continue } try { p.f(s, dt, input); p.n = 0 } catch (e) { p.rest = REST << Math.min(p.n++, 7); if (p.said++ < 6) console.error(`${p.name}:`, e) } } }
