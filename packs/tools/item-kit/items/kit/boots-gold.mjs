// SPDX-License-Identifier: Apache-2.0
// Golden boots: polished gold football boots with gold studs, a black sole and black stripes.
// Feet: the boot for the foot at +X, the origin on the floor under the ankle, the toes to +Z (the apps mirror it).
import { buildShoe } from '../_lib/shoe.mjs';
export default {
  id: 'boots-gold', name: 'Golden boots', kind: 'wearable', slot: 'feet', rarity: 'legendary', colour: '#f5c451', order: 12, themes: ['soccer'],
  description: 'For the top scorer. Everyone will look at your feet.',
  build(THREE, k) { buildShoe(THREE, k, { upper: 0xf5c451, accent: 0x1a1c22, sole: 0x1a1c22, laces: 0x1a1c22, studs: true, metal: true }); },
};
