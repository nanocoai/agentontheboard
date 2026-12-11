// SPDX-License-Identifier: Apache-2.0
// Classic boots: black football boots with white studs, white laces and a white stripe.
// Feet: the boot for the foot at +X, the origin on the floor under the ankle, the toes to +Z (the apps mirror it).
import { buildShoe } from '../_lib/shoe.mjs';
export default {
  id: 'boots-classic', name: 'Classic boots', kind: 'wearable', slot: 'feet', rarity: 'common', colour: '#1a1c22', order: 10, themes: ['soccer'],
  description: 'Black boots with white studs. They never go out of style.',
  build(THREE, k) { buildShoe(THREE, k, { upper: 0x1a1c22, accent: 0xf4f1ea, sole: 0xf4f1ea, laces: 0xf4f1ea, studs: true }); },
};
