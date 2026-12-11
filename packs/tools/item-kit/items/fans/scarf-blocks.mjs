// SPDX-License-Identifier: Apache-2.0
// Block scarf: a knitted scarf in navy, sky blue and white blocks, knotted at the front, with white fringes.
// Neck anchor: the origin is the middle of the body at the scarf's height; made round a body 0.66 m across.
import { buildScarf } from '../_lib/scarf.mjs';
export default {
  id: 'scarf-blocks', name: 'Block scarf', kind: 'wearable', slot: 'neck', rarity: 'rare', colour: '#4cc3f7', order: 2, themes: ['soccer'],
  description: 'Navy, sky and white blocks. Warm on a cold match day.',
  icon: { yaw: 24, pitch: 14 },
  build(THREE, k) { buildScarf(THREE, k, { colours: [0x24304f, 0x4cc3f7, 0xf4f1ea], blocks: [0, 1, 2, 1, 0, 0, 1, 2, 1, 0, 0, 1, 2, 1], ends: [0, 1, 2, 1, 0], fringe: 0xf4f1ea }); },
};
