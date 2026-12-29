// SPDX-License-Identifier: Apache-2.0
// The journey of the padel club in ten seconds: the whale comes out of the evening sea, rises over the clouds to the moon, and stands before
// the Rings. The world makes the film itself (public/padel/voyage.js, shots.js); here are only the cuts.
export const sport = 'padel', secs = 10
export async function begin(k) {
  // nothing is left out on the way from one cut to the next: the sea needs its drops, the clouds their wind
  const { s, hold } = k; hold.go = to => { for (let i = 0; i < 1200 && s.story.t < to; i++) k.step(1) }
  // [second of this film, second of the journey]
  hold.cuts = [[4, 9.95], [6.5, 14.9]]; s.story.go('home'); k.step(30); s.story.depart(3, 0); hold.go(3.55)
}
export function each(t, i, k) { for (const [at, to] of k.hold.cuts) if (i === at * 30) k.hold.go(to) }
