// SPDX-License-Identifier: Apache-2.0
// Gold medal: a gold medal with the number 1, on a red and white ribbon, hung on a little stand.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { buildMedal } from '../_lib/medal.mjs';
export default {
  id: 'medal-gold', name: 'Gold medal', kind: 'desk', place: 'shelf', rarity: 'epic', colour: '#f5c451', order: 4, anchor: 'bottom', themes: ['soccer', 'padel'],
  description: 'First place. Say no more.',
  build(THREE, k) { buildMedal(THREE, k, { metal: 0xf5c451, ribbon: 0xd64541, stripe: 0xf4f1ea, place: 1 }); },
};
