// SPDX-License-Identifier: Apache-2.0
// Bronze medal: a bronze medal with the number 3, on a green and white ribbon, hung on a little stand.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { buildMedal } from '../_lib/medal.mjs';
export default {
  id: 'medal-bronze', name: 'Bronze medal', kind: 'desk', place: 'shelf', rarity: 'common', colour: '#c47a43', order: 2, anchor: 'bottom', themes: ['soccer', 'padel'],
  description: 'On the podium. That counts.',
  build(THREE, k) { buildMedal(THREE, k, { metal: 0xc47a43, ribbon: 0x1f9d55, stripe: 0xf4f1ea, place: 3 }); },
};
