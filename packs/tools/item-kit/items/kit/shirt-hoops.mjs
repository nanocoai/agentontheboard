// SPDX-License-Identifier: Apache-2.0
// Hooped shirt: green and white hoops, a white number 7 on a green panel on the back.
// Shirt: the model is the shop's picture; the apps draw the worn shirt from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'hoops', colours: ['#1f9d55', '#ffffff', '#ffffff'], number: 7 };
export default {
  id: 'shirt-hoops', name: 'Hooped shirt', kind: 'wearable', slot: 'shirt', rarity: 'rare', colour: '#1f9d55', order: 3, anchor: 'bottom', themes: ['soccer'], shirt,
  description: 'Green and white hoops all the way round. Number 7.',
  build(THREE, k) { buildShirt(THREE, k, shirt); },
};
