// SPDX-License-Identifier: Apache-2.0
// hero: the whole house on the plain colour of the web page, and the eye stands still. Day and evening are the same seconds, point
// for point: one film can lie over the other. After LOOP seconds everything is as it was at the beginning, so nothing jumps: robots
// that look alike change places (one goes to the coffee bar, the other comes from there), the lift goes up and comes down again,
// somebody wakes up, works, and nods off.
const LOOP = 8, FADE = 0.8
try {
  quiet(); rich(); if (!tall) mow(); flat.on = true; both(); near(30); fuel(0.86); await dressed(); seated(); G.whole(true); go(2)
  for (const [id, ...where] of [['hugo', 0, 'coffee', 0], ['finn', 1, 'play', 0], ['lou', 1, 'play', 1], ['gia', 2, 'sofa', 1], ['milo', 4, 'watch', 0], ['nina', top, 'table', 1], ['ivy', top, 'chair', 0], ['ben', top, 'table', 4]]) goes(id, ...where, { at: true })
  // two pairs that look alike: [who goes, who comes, their floor, where they change places, when, what they look like]
  const pairs = [['zoe', 'rio', 3, ['coffee', 1], 1.5, 4], ['mila', 'cleo', top, ['rail', 1], 0.85, 5]]; for (const [a, b, f, [what, k], , cast] of pairs) { for (const id of [a, b]) Object.assign(who(id), { cast, worn: {}, pet_: null }); goes(b, f, what, k, { at: true }) } goes('mila', top, 'table', 0, { at: true })
  who('theo').state = 'offline'; S.aim(who('theo'), true); S.visit(who('dora'), 'ada', { long: 90 }); arrived()
  // nobody has a break where two of them change places
  for (const p of S.by.values()) { const g = p.goal; if (!plan.has(p.soul.id) && g?.place?.floor === 3 && S.spots(g.place)[g.i]?.what === 'coffee') { desk(p.soul.id); S.aim(p, true) } }
  // up to the fifth floor and down again, as fast as the lift is
  const long = 1.15 + 0.42 * 4, ease = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10) }; rider('gizmo', t => 4 * (ease((t % LOOP - 0.3) / long) - ease((t % LOOP - 4.5) / long)), t => smooth(t % LOOP, 3.3, 3.65) - smooth(t % LOOP, 3.95, 4.3)); even(LOOP)
  await fit(tall ? { from: globalThis.TIP ?? 0.37, to: 0.97 } : { from: 0.12, to: 0.93, right: 0.955 }); for (let i = 0; i < 20; i++) { go(30); await sleep(4) } arrived(); settled(); still('theo', 'dora', 'zoe', 'rio'); go(60); clock()
  const at = once(), swap = ([a, b, f, [what, k]]) => () => { const l = plan_.seats, A = l.get(a), B = l.get(b); if (f < top) { l.set(a, B); l.set(b, A); plan_.floors[A.f].seats[A.i] = b; plan_.floors[B.f].seats[B.i] = a; desk(b) } else goes(b, f, 'table', 0, { hurry: 1.35 }); goes(a, f, what, k, { hurry: 1.35 }) }, plan_ = S.plan
  await rec('house-hero', LOOP + FADE, t => { for (const p of pairs) at(t, p[4], swap(p)); at(t, 2.0, () => desk('theo')); at(t, 7.0, () => { who('theo').state = 'offline'; S.aim(who('theo'), true) }) }, { hours: ['day', 'evening'] })
  out.push([...S.by.values()].filter(p => p.trip && p.soul.id !== 'gizmo').map(p => p.soul.id).join() + ' on the way at the end')
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-hero')
