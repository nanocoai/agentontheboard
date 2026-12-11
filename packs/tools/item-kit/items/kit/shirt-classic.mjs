// SPDX-License-Identifier: Apache-2.0
// Classic shirt: a plain red football shirt with a white collar and cuffs, a gold crest and a white number 9.
// Shirt: the model is the shop's picture (the origin the middle of the hem); the apps draw the worn shirt on the
// wearer's body from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'plain', colours: ['#d64541', '#ffffff', '#ffffff'], number: 9 };
export default {
  id: 'shirt-classic', name: 'Classic shirt', kind: 'wearable', slot: 'shirt', rarity: 'common', colour: '#d64541', order: 1, anchor: 'bottom', themes: ['soccer'], shirt,
  description: 'A plain red shirt with a white number 9. Simple works.',
  build(THREE, k) { buildShirt(THREE, k, shirt); },
};
