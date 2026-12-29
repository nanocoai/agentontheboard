// SPDX-License-Identifier: Apache-2.0
// Cup Night as the whole club sees it (the sixth one): the last three seconds of the count, the ring stops, a light leaves every seat, all of
// them become the cup, everybody floats round it, and falls into the grass again.
export const sport = 'soccer', secs = 31
export async function begin(k) { const { s } = k; k.step(30); s.cup.show(6, -3.2); k.step(2) }
export function each() {}
