// SPDX-License-Identifier: Apache-2.0
// The numbers by which everything in the house is measured, and three small helpers to write down where things are (plan.js, styles.js, halls.js).
//   x: from the window wall to the open right side, z: from the back wall to the open front, one unit is one metre
export const X0 = -10, X1 = 15, Z0 = -7, Z1 = 10, H = 5.2, ROOF = 5.72, T = 0.4 // the room, its height, the roof, a wall
export const RISE = 6.5 // from floor to floor
export const EDGE = 9.6 // what stands right of this is another thing on every kind of floor
export const SUN = [-0.8, 0.5, 0.2]
export const LIFT = { x: X0 - T - 1.12, z: 7.55, w: 2.0, d: 2.1, out: [X0 + 0.95, 7.55] } // the shaft of glass beside the left wall; out: where one stands when one comes out
export const SIT = 0.25 // robots have short legs: the height at which they sit without lifting their feet from the ground
/** A place where one can do something. sit: how high the seat is. what: the word others ask for. turn 0: one looks to the front. */
export const at = (what, x, z, turn, o = {}) => ({ what, x, z, turn, clip: 'idle', ...o }), rows = (xs, make) => xs.map(make)
/** What one cannot walk through, by its middle and its size: [x0, z0, x1, z1]. */
/** What one cannot walk through: [x0, z0, x1, z1]. tall: so high is its top, when one can jump on it; and 1 after that: it is soft, one bounces on it (me.js). */
export const box = (x, z, w, d, ...tall) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2, ...tall]
