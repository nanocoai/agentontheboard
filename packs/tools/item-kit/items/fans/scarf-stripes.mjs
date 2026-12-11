// SPDX-License-Identifier: Apache-2.0
// Club scarf: a knitted bar scarf in red and white stripes, knotted at the front, with fringes.
// Neck anchor: the origin is the middle of the body at the scarf's height; made round a body 0.66 m across.
import { buildScarf } from '../_lib/scarf.mjs';
export default {
  id: 'scarf-stripes', name: 'Club scarf', kind: 'wearable', slot: 'neck', rarity: 'common', colour: '#d64541', order: 1, themes: ['soccer'],
  description: 'Red and white bars. Wave it when we score.',
  icon: { yaw: 24, pitch: 14 },
  build(THREE, k) { buildScarf(THREE, k, { colours: [0xd64541, 0xf4f1ea], blocks: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], ends: [0, 1, 0, 1, 0], fringe: 0xf4f1ea }); },
};
