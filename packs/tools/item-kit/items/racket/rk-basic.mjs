// SPDX-License-Identifier: Apache-2.0
// Basic One: a round padel racket in sand with a brown frame and two brown stripes across the face.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-basic', name: 'Basic One', kind: 'other', slot: 'racket', rarity: 'common', colour: '#c9b28a', order: 1, themes: ['office', 'padel'],
  description: 'A round racket that forgives. Good for a first match.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'round', face: 0xc9b28a, rim: 0x6b4f35, art: 0x6b4f35, design: (k, THREE, c) => {
      for (const y of [0.02, -0.035]) art(k, k.poly([[-0.1, y - 0.03], [0.1, y + 0.03], [0.1, y + 0.045], [-0.1, y - 0.015]]), [0, c.Y], c, c.art);
    } });
  },
};
