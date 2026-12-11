// SPDX-License-Identifier: Apache-2.0
// Striped shirt: blue and white stripes, a navy number 10 on a white panel on the back.
// Shirt: the model is the shop's picture; the apps draw the worn shirt from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'stripes', colours: ['#2e6fd8', '#ffffff', '#1d2433'], number: 10 };
export default {
  id: 'shirt-stripes', name: 'Striped shirt', kind: 'wearable', slot: 'shirt', rarity: 'rare', colour: '#2e6fd8', order: 2, anchor: 'bottom', themes: ['soccer'], shirt,
  description: 'Blue and white stripes, and the number 10 on the back.',
  build(THREE, k) { buildShirt(THREE, k, shirt); },
};
