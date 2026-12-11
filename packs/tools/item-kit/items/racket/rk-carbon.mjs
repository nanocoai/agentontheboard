// SPDX-License-Identifier: Apache-2.0
// Carbon Bolt: a diamond padel racket in black carbon with a gold frame and a gold bolt down the face.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-carbon', name: 'Carbon Bolt', kind: 'other', slot: 'racket', rarity: 'rare', colour: '#f2c14e', order: 4, themes: ['office', 'padel'],
  description: 'A diamond head for power. Smash and watch it fly.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'diamond', face: 0x25282e, rim: 0xf2c14e, art: 0xf2c14e, art2: 0x4a4f5a, carbon: true, wrap: 0xf2c14e, design: (k, THREE, c) => {
      art(k, k.poly([[0.02, 0.12], [-0.045, 0.005], [-0.005, 0.005], [-0.03, -0.11], [0.05, 0.02], [0.008, 0.02], [0.04, 0.12]]), [0, c.Y], c, c.art);
      for (const x of [-0.085, 0.085]) art(k, k.poly([[x - 0.004, -0.08], [x + 0.004, -0.08], [x + 0.004, 0.08], [x - 0.004, 0.08]]), [0, c.Y], c, c.art2);
    } });
  },
};
