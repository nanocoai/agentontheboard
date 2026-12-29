// SPDX-License-Identifier: Apache-2.0
// The court in the evening: four robots in a rally, and the sea sends a jellyfish as big as a car over the net. The film goes round, so it
// begins and ends with the same slow glide.
export const sport = 'padel', secs = 9, ask = '&seed=7'
export async function begin(k) {
  const { s } = k, { place } = s; s.story.go('home'); k.step(20); await place.play({ room: 'alone', level: 'hard' })
  // it begins only when somebody is there; from then on there are robots in all four places
  const game = () => s.live.game; for (let i = 0; i < 600 && game().state === 'wait'; i++) s.pass(1 / 60, {}); s.live.seats = []; s.live.people = []; s.live.onpeople?.()
  for (let i = 0; i < 60 * 40 && !(game().state === 'play' && game().rally >= 2); i++) s.pass(1 / 60, {}); k.hold.notes = { rally: game().rally, state: game().state, phase: game().phase }
}
export function each(t, i, k) {
  const { s, mix, tall } = k, g = s.live.game; if (i === 24 && !g.wild) { g.bag = ['jelly']; g.call() }
  // inside the glass, beside the net, low; it looks where the ball is, calmly
  const b = s.orbs?.[0]?.mesh.position, h = k.hold; h.look ??= [0, 1.6, -1]; if (b) for (const [n, v] of [[0, b.x * 0.3], [1, 1.2 + b.y * 0.2], [2, b.z * 0.2 - 1]]) h.look[n] += (v - h.look[n]) * 0.05
  k.eye(() => { const u = 0.5 - 0.5 * Math.cos(t / 9 * 2 * Math.PI); return { at: tall ? [mix(-3.8, -2.6, u), mix(3.6, 2.6, u), mix(15.4, 13.6, u)] : [mix(-4.6, -3.2, u), mix(2.9, 1.7, u), mix(12.6, 10.6, u)], to: h.look, fov: tall ? 52 : 46 } }); s.lens?.(9)
  if (i % 45 === 0) (h.notes.seen ??= []).push([g.rally, g.state, g.wild, +(b?.y ?? 0).toFixed(1)].join(' '))
}
