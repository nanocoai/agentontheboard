// SPDX-License-Identifier: Apache-2.0
// launch: the red button on the roof, everybody hops aboard, the fire, the way up, and the rings of Saturn: the flight as the game
// shows it, whole. The page lays its own button over the red one in the first picture: its place there is in the words of this shot
try {
  rich(); both(); fuel(1); names.want = () => []; names.wait = 0; await dressed(); await fine(top); const J = s.journey, L = s.launch, crew = ['ben', 'ada', 'cleo', 'hugo', 'zoe', 'kai', 'nina', 'uma', 'ivy']; J.watch = () => {}; J.to(4); await J.prepare(4)
  for (const id of crew) who(id).state = 'working'; me.at(top, BUTTON.stand.x, BUTTON.stand.z, BUTTON.stand.turn); eye.go('floor', { floor: top, now: true }); G.mode = 'me'; settled(); go(60); arrived(); go(20); clock(); hour('evening')
  const aboard = [], marks = [], say = $w => marks.push(`${now.toFixed(1)} ${$w}`); let was = -1, words = ''; L.begin(['button', 'dive', 'fire', 'climb', 'orbit'], crew)
  await rec('house-launch', globalThis.LONG ?? 26.7, (t, i) => {
    if (i === 1) { const p = V(BUTTON.x, top * RISE + BUTTON.y + BUTTON.cap + 0.05, BUTTON.z), a = at_(p), b = at_(V(BUTTON.x + 0.155, p.y, BUTTON.z)); out.push(`the red button in the first picture: ${where(p)}, ${(abs(b[0] - a[0]) * 200).toFixed(1)} % of the width wide`) }
    if (L.i !== was) { was = L.i; aboard.push(L.crew.map(c => c.name).join(' ')); say(L.film?.[was] ?? 'the end') } const w = document.getElementById('count')?.textContent ?? ''; if (w !== words) { words = w; if (w) say(`"${w}"`) } if (L.H > 0.02 && !marks.off) { marks.off = true; say('off the pad') }
  })
  out.push(marks.join(', ')); out.push('on board, from shot to shot: ' + [...new Set(aboard)].join(' | '))
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-launch')
