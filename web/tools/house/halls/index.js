// SPDX-License-Identifier: Apache-2.0
// The floors that a team builds together: what stands in each of them. The house gives every floor its slab, the wall with the window, the lift and the edge
// (build.js); a maker makes all the rest: the floor, the back wall, lamps, things. It gets empty benches (kit.js): f the floor (it is varnished), k large solid
// things, t small ones, q what is printed or woven, g leaves, cloth and lampshades; the paints p, and the list of the lamps ({ at, colour, power, size }).
//   PORT=4327 tools/house/bake.sh hall-arcade 400      follows the light through it
//   node tools/house/pack.mjs --room hall-arcade       makes assets/house/hall-arcade-few.bin and -near.bin
// Its name, what is hard in it and what one can do there: public/house/halls.js.
import { backwall, planks } from '../shell.js'
import { pendant } from '../things.js'
import { arcade } from './arcade.js'
import { canteen } from './canteen.js'
import { cinema } from './cinema.js'
import { pool } from './pool.js'
/** An empty floor: whatever the page does not know yet looks like this. */
function plain({ f, k, t, p, lamps }) {
  planks(f, '#c4a47c'); backwall(k, p.wall); for (let i = 0; i < 5; i++) k.at({ p: [-7.5 + i * 5, 0.07, -6.984] }, () => k.board(5, 0.14, 0.032, p.oak, { soft: 0.007, hide: '-z' }))
  for (const x of [-6, -1, 4, 9]) for (const z of [-3, 3.5]) pendant(t, p, x, 2.6, z, 5.2, '#d1a04c', lamps, 1.5, 0.34)
}
export const HALLS = { plain, arcade, canteen, cinema, pool }
