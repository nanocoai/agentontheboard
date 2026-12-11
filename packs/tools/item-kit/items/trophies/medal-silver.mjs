// SPDX-License-Identifier: Apache-2.0
// Silver medal: a silver medal with the number 2, on a blue and white ribbon, hung on a little stand.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { buildMedal } from '../_lib/medal.mjs';
export default {
  id: 'medal-silver', name: 'Silver medal', kind: 'desk', place: 'shelf', rarity: 'rare', colour: '#d7dce3', order: 3, anchor: 'bottom', themes: ['soccer', 'padel'],
  description: 'Second place, and hungry for more.',
  build(THREE, k) { buildMedal(THREE, k, { metal: 0xd7dce3, ribbon: 0x2e6fd8, stripe: 0xf4f1ea, place: 2 }); },
};
