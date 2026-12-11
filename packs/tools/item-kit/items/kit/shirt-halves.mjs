// SPDX-License-Identifier: Apache-2.0
// Halves shirt: half orange, half navy, with a white number 11 across the middle of the back.
// Shirt: the model is the shop's picture; the apps draw the worn shirt from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'halves', colours: ['#f08a2c', '#1d2433', '#ffffff'], number: 11 };
export default {
  id: 'shirt-halves', name: 'Halves shirt', kind: 'wearable', slot: 'shirt', rarity: 'epic', colour: '#f08a2c', order: 5, anchor: 'bottom', themes: ['soccer'], shirt,
  description: 'Half orange, half navy. Number 11, right down the middle.',
  build(THREE, k) { buildShirt(THREE, k, shirt); },
};
