// SPDX-License-Identifier: Apache-2.0
// Pro court shoes: black padel shoes with volt yellow stripes, toe cap and outsole.
// Feet: the shoe for the foot at +X, the origin on the floor under the ankle, the toes to +Z (the apps mirror it).
import { buildShoe } from '../_lib/shoe.mjs';
export default {
  id: 'court-shoes-pro', name: 'Pro court shoes', kind: 'wearable', slot: 'feet', rarity: 'epic', colour: '#d7ff3a', order: 21, themes: ['padel'],
  description: 'What the pros wear. Fast feet, faster smashes.',
  build(THREE, k) { buildShoe(THREE, k, { upper: 0x22252c, accent: 0xd7ff3a, sole: 0x2f333b, laces: 0xd7ff3a, outsole: true, toecap: true }); },
};
