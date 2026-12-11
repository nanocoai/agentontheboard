// SPDX-License-Identifier: Apache-2.0
// Blaze boots: bright orange football boots with pink stripes, a dark sole and white studs.
// Feet: the boot for the foot at +X, the origin on the floor under the ankle, the toes to +Z (the apps mirror it).
import { buildShoe } from '../_lib/shoe.mjs';
export default {
  id: 'boots-blaze', name: 'Blaze boots', kind: 'wearable', slot: 'feet', rarity: 'rare', colour: '#ff5a1f', order: 11, themes: ['soccer'],
  description: 'Loud orange boots for loud goals.',
  build(THREE, k) { buildShoe(THREE, k, { upper: 0xff5a1f, accent: 0xff2d87, sole: 0x22252c, laces: 0xff2d87, studs: true }); },
};
