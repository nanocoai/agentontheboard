// SPDX-License-Identifier: Apache-2.0
// Court shoes: white padel shoes with a mint stripe, a thick sole and a grippy mint outsole.
// Feet: the shoe for the foot at +X, the origin on the floor under the ankle, the toes to +Z (the apps mirror it).
import { buildShoe } from '../_lib/shoe.mjs';
export default {
  id: 'court-shoes', name: 'Court shoes', kind: 'wearable', slot: 'feet', rarity: 'common', colour: '#3fcf9f', order: 20, themes: ['padel'],
  description: 'Light court shoes with a grippy sole for quick turns.',
  build(THREE, k) { buildShoe(THREE, k, { upper: 0xf4f6f8, accent: 0x3fcf9f, sole: 0xe6e9ee, laces: 0xf4f6f8, outsole: true, toecap: true }); },
};
