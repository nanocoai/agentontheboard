// SPDX-License-Identifier: Apache-2.0
// Keeper shirt: a bright yellow long-sleeved keeper's shirt with a navy number 1.
// Shirt: the model is the shop's picture; the apps draw the worn shirt from `shirt` (spec/docs/packs.md "Sport gear").
import { buildShirt } from '../_lib/shirt.mjs';
const shirt = { pattern: 'plain', colours: ['#e8e337', '#1d2433', '#1d2433'], number: 1 };
export default {
  id: 'shirt-keeper', name: 'Keeper shirt', kind: 'wearable', slot: 'shirt', rarity: 'rare', colour: '#e8e337', order: 6, anchor: 'bottom', themes: ['soccer'], shirt,
  description: 'Bright yellow, long sleeves, number 1. Nobody gets past.',
  build(THREE, k) { buildShirt(THREE, k, { ...shirt, long: true }); },
};
