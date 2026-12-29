// SPDX-License-Identifier: Apache-2.0
// walk: from the whole house down into one of its floors. The floors above it rise like a lid, the names come up, the eye goes down to
// the green robot, and it walks over to a colleague and waves. Everything as when one opens the page and clicks on somebody.
// Whoever would stand at the counter, cut in half at the edge of the picture, has the break on the roof. STILL=0.86: for one picture of the two
// (AT=8): so near, their eyes open, and one more is on the roof
try {
  const A = [8.85, 1.5], B = [10.25, 1.75], card = globalThis.STILL
  rich(); both(); fuel(0.86); await dressed(); goes('tess', top, 'chair', 1, { at: true }); if (card) goes('dora', top, 'chair', 0, { at: true }); stands('hugo', 0, ...A, [A[0] + 1, A[1] + 1.1], { mood: 'happy' }); await fine(0); me.at(0, 10.1, -4.0, 0.2); G.whole(true); settled(); still(); for (let i = 0; i < 10; i++) { go(30); await sleep(4) } arrived(); go(20); clock(); hour('day')
  const at = once(), start = eye.start; let there = null
  await rec('house-walk', 12.6, t => {
    at(t, 0, () => { G.opens = { t: 0.4 } }); at(t, 4.4, () => G.travel({ floor: 0, x: B[0], z: B[1], turn: -0.35 })); if (t > 3.2) eye.inTo = mix(start, card ?? (tall ? 0.8 : 0.76), smooth(t, 3.2, 6.8))
    if (there === null && t > 5 && hypot(B[0] - me.pos.x, B[1] - me.pos.z) < 0.1) { there = t; out.push('there at ' + t.toFixed(1)) }
    if (there !== null) { at(t, there + 0.3, () => s.office.wave('hugo')); at(t, there + 2.2, () => { me.feel('joy', 4); who('hugo').robot?.feel('joy', 4) }); if (card) { me.feel('happy', 4); who('hugo').robot?.feel('happy', 4) } }
  })
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-walk')
