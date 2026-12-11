// SPDX-License-Identifier: Apache-2.0
// Sash shirt: a white shirt with a red sash from the left shoulder to the right hip, and a red number 5.
// Shirt: the model is the shop's picture; the apps draw the worn shirt from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'sash', colours: ['#f4f1ea', '#d64541', '#d64541'], number: 5 };
export default {
  id: 'shirt-sash', name: 'Sash shirt', kind: 'wearable', slot: 'shirt', rarity: 'rare', colour: '#d64541', order: 4, anchor: 'bottom', themes: ['soccer'], shirt,
  icon: { yaw: 22, pitch: 8 }, // the front: the sash
  description: 'White with a bold red sash. A classic number 5.',
  build(THREE, k) { buildShirt(THREE, k, shirt); },
};
