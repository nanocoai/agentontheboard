// SPDX-License-Identifier: Apache-2.0
// The ring. First it is Cup Night: a light has left every seat, all of them become the cup, and everybody floats round it (the sixth night,
// with everything that the five before it left in the stadium). Then the game, from behind one of the robots: it runs, and scores out of
// the air. The film goes round, and on the page it begins in the middle of the flight (all.sh).
export const sport = 'soccer', secs = 9.6
export async function begin(k) { const { s } = k; k.hold.cut = 144; k.step(30); s.cup.show(6, 8.9); k.step(6) }
export async function each(t, i, k) {
  const { s, hold } = k; if (i !== hold.cut) return; s.cup.end(); s.camera.up.set(0, 1, 0); k.step(4); await s.place.play({ room: 'alone', level: 'normal' })
  // a game of robots only is the same each time that it begins with the same number. In this one the first of them scores at step 554
  const { live } = s.game, { rules } = live, none = Array(8).fill(null), game = rules.fresh(201, { able: none, level: 'normal' }); for (let n = 0; n < 250; n++) { rules.step(game, none); game.events.length = 0 }
  live.wish = () => []; live.game = game; k.step(88); hold.notes = { tick: game.tick, phase: game.phase, score: [...game.score] }
}
