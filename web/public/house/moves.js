// SPDX-License-Identifier: Apache-2.0
// Where the things stand that move by themselves: the rocket on its pad, the red button that sends it off, the cabin in the shaft of
// the lift. Only numbers: the shapes (tools/house/moving.js) and the page read the same ones. Heights are over the floor they stand on.
import { DESKS, LIFT, PAD } from './plan.js'
const { PI } = Math
// the numbers that tools/house/build.js gave to corners (MARKS there): five for each desk (the chair, the picture on the screen, the small things, keyboard and mouse, the body of the screen), and one for each of the others
export const MARK = { chair: 1, screen: 17, panel: 33, rugA: 34, rugB: 35, sign: 36, band: 37, week: 38, hour: 39, minute: 40, mirror: 41, fire: 42, score: 43, fuel: 44, small: 45, keys: 61, body: 77, gate: 93, table: 109 /* (127 is the last one there can be) */, cap: 94 /* (not from the build: ship.js gives it to the cap of the red button) */ }
export const MOVING = ['cabin', 'ship', 'cap']
// the rocket stands on a plate that is so high; the middle of its glass with the fuel, and how far the fuel goes up and down from there
export const SHIP = { x: PAD.x, y: 0.16, z: PAD.z, glass: 2.0, half: 0.52, tall: 6.8 }
// the button left in front of the pad. cap: where its red cap rests; way: so far it goes down; stand: where one stands who presses it, and where one looks
export const BUTTON = { x: 6.3, y: 0, z: 4.35, cap: 0.97, way: 0.045, stand: { x: 5.55, z: 4.45, turn: PI / 2 } }
// the cabin: its middle; inside it so much room (from the middle to the left and right, to the back and front); its gate towards the house folds to z = -gate
export const POTS = [1, 4, 7, 10, 13].map(i => ({ i, x: DESKS[i].x + (i % 2 ? -0.86 : 0.86), y: 0.778, z: DESKS[i].z + 0.33 })) // the plants on the desks: they belong to the small things on them
export const CABIN = { x: LIFT.x, z: LIFT.z, w: 0.8, d: 0.85, tall: 2.3, gate: 0.82, most: 4 }
