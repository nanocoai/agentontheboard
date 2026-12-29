// SPDX-License-Identifier: Apache-2.0
// The whole journey of the padel club, as everybody sees it who has the club open: from the court under the sea to the coins before the Rings.
export const sport = 'padel', secs = 26
export async function begin(k) { const { s } = k; s.story.go('home'); k.step(30); s.story.depart(3, 0); k.step(2) }
export function each() {}
