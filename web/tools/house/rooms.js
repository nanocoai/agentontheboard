// SPDX-License-Identifier: Apache-2.0
// The styles of the teams' floors: what stands in each of them instead of the walls, the boards and the things of the first four rooms (build.js: `calm`).
// A maker gets empty benches: f the floor, w walls, k large solid things, t small ones, q what is printed or woven, g leaves, cloth and lampshades; the paints p, and
// the list of the lamps. Where something hard may stand is said by plan.js (HARD), and everybody can reach what SPOTS says.
import { atelier } from './rooms/atelier.js'
import { garage } from './rooms/garage.js'
import { greenhouse } from './rooms/greenhouse.js'
import { harbour } from './rooms/harbour.js'
import { lab } from './rooms/lab.js'
import { machines } from './rooms/machines.js'
import { tea } from './rooms/tea.js'
export const ROOMS = { atelier, garage, greenhouse, harbour, lab, machines, tea }
