// SPDX-License-Identifier: Apache-2.0
// places: a postcard of each of the eight flights, the crew in front of what they came for. AT=[-0.5,0,0.5]: so many seconds before and
// after the chosen moment, as small pictures to choose from; ONLY=[3,5]: only these flights
try {
  rich(); both(); fuel(1); names.want = () => []; await dressed(); const J = s.journey, L = s.launch, crew = ['ben', 'ada', 'cleo', 'hugo', 'zoe', 'kai', 'nina', 'uma', 'ivy']; J.watch = () => {}; settled(); go(30); arrived(); go(10); clock(); hour('day'); names.labels.put = () => {}
  // where each of the crew floats is chance in the game. Of many chances this takes the one in which one sees every face
  const arrange = () => {
    const cam = s.camera, f = H / 2 / tan(cam.fov * PI / 360), all = L.crew, seen = (p, size) => { const v = p.applyMatrix4(cam.matrixWorldInverse), d = -v.z; return { x: W / 2 + v.x / d * f, y: H / 2 - v.y / d * f, r: size * f / d, d } }; let best = null
    for (let n = 0; n < 900; n++) {
      if (n) for (const c of all) c.own = Math.random() * 6.3; L.orbit(L.t, 0, false); let bad = 0; const q = all.map(c => seen(c.r.at.clone().add(V(0, 0.62, 0)), 0.64)), hull = [0.5, 1.6, 2.7, 3.8, 4.9, 5.8].map((h, i) => seen(V(0, h, 0).applyQuaternion(L.lean).add(L.at), [0.9, 1.05, 1.1, 1.05, 0.8, 0.45][i]))
      q.forEach((a, i) => { const e = a.r * 1.3 + H * 0.025; bad += 4 * (max(0, e - a.x) + max(0, a.x + e - W) + max(0, e * 1.2 - a.y) + max(0, a.y + e - H)); for (const b of q.slice(0, i)) bad += 2 * max(0, (a.r + b.r) * 1.05 - hypot(a.x - b.x, a.y - b.y)); for (const b of hull) bad += (a.d > b.d - 0.4 ? 3 : 0.8) * max(0, a.r + b.r - hypot(a.x - b.x, a.y - b.y)) })
      if (!best || bad < best.bad) best = { bad, own: all.map(c => c.own) }
    }
    all.forEach((c, i) => c.own = best.own[i]); return best.bad / H
  }
  const best = { orbit: 5.0, moon: 7.0, mars: 9.1, saturn: 6.6, comet: 7.4, nebula: 6.9, hole: 7.6, galaxy: 6.2 }, list = Object.keys(best), said = []; for (const id of crew) who(id).state = 'working'
  for (const n of globalThis.ONLY ?? [1, 2, 3, 4, 5, 6, 7, 8]) {
    const name = list[n - 1]; J.to(n); await J.prepare(n); L.begin(['climb', 'orbit'], crew); for (let i = 0; L.film && L.i < 1 && i < 900; i += 4) { go(4); if (i % 60 === 0) await sleep(2) }
    for (const t of (AT === null ? [0] : [AT].flat()).map(d => best[name] + d)) { while (L.film && L.i === 1 && L.t < t) go(1); const bad = arrange(); go(1); await sleep(120); go(1); look(); small(`${name} ${t.toFixed(1)}`, rc, 480, 300); said.push(`${name} ${bad.toFixed(2)}`); if (AT === null) await save(`rec/places/${name}.jpg`, 'image/jpeg', 0.97) }
    await Promise.all(jobs); L.end(); go(20)
  }
  out.push('what is still hidden or cut (0: nothing): ' + said.join(', '))
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-places')
