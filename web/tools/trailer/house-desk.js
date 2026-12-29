// SPDX-License-Identifier: Apache-2.0
// desk: a colleague in a top hat has come to your desk with a question (the hourglass says since when), gets a yes, and both are happy.
// It is the made-up office of "Walk in": nothing is asked of a server, and the words are the ones of its first question
try {
  rich(); both(); fuel(0.86); await dressed(); await fine(0)
  const d = S.desk('you'), ben = who('ben'), B = [-0.6, 1.78], M = [0.7, 2.06], to = (a, b, k = 0) => atan2(b[0] - a[0], b[1] - a[1] + k), stand = () => { me.at(0, ...M, to(M, B, 1.7)) }, want = names.want.bind(names); names.want = () => want().filter(p => p.you || p === ben)
  goes('dora', 0, 'coffee', 1, { at: true }); goes('noor', top, 'chair', 0, { at: true }) /* (whose head would be in the corner of the picture) */; S.beside('you'); S.sides.set('you', [[B[0], B[1] + MID]]); stand(); O.asks({ from: 'ben', minutes: 3, title: 'Shall we ship the new checkout today?', text: 'It is tested and ready. I only need your yes.' }); O.tell(['waits']); await sleep(50); go(2); if (ben.visit) ben.visit.turn = to(B, M)
  for (let i = 0; i < 400 && !(ben.queue && !ben.trip); i++) { go(6); if (i % 20 === 0) await sleep(4) } if (!ben.queue) out.push('ben has not come')
  eye.go('floor', { floor: 0, now: true }); G.mode = 'me'; eye.in = eye.inTo = 1; stand(); settled(); go(20); arrived(); go(60); const face = () => { ben.turn = ben.face = to(B, M, 1.6); ben.robot?.group.rotation.set(0, ben.turn, 0) }; face(); clock(); hour('day'); let t = 0; const at = once(), said = 3.2
  view(() => ({ to: V(0.1, 0.9, 1.9), a: 0.07 - 0.05 * smooth(t, 0, 8.4), b: 0.2, r: 9 - 0.3 * smooth(t, 0, 4), lens: tall ? 24 : 18 })); me.feel('wonder', said)
  await rec('house-desk', 8.4 + 0.5, k => { t = k; if (t < said + 0.1) { stand(); me.feel('wonder', 0.4) } at(t, said, () => { me.feel('joy', 5); s.office.answer(ben.queue.waits[0].id, 'yes', ''); stands('ben', 0, ...B, [B[0] + 1, B[1] + 1.5], { mood: 'joy' }); face() }); at(t, said + 0.5, () => { me.robot.hop?.(0.7); ben.robot?.hop?.(0.8) }); if (t > said && t < 8 && round(t * 30) % 30 === 0) { me.feel('joy', 2); ben.robot?.feel('joy', 2) } })
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-desk')
