// SPDX-License-Identifier: Apache-2.0
// Control Nine: a round padel racket in white with a blue frame and three blue chevrons up the face.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-control', name: 'Control Nine', kind: 'other', slot: 'racket', rarity: 'rare', colour: '#2f5fa7', order: 3, themes: ['office', 'padel'],
  description: 'Every ball where you want it. A control racket.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'round', face: 0xf4f1ea, rim: 0x2f5fa7, art: 0x2f5fa7, art2: 0xe5483f, design: (k, THREE, c) => {
      for (const [y, w] of [[-0.07, 0.07], [-0.02, 0.085], [0.03, 0.095]]) art(k, k.poly([[-w, y], [0, y + 0.045], [w, y], [w, y + 0.018], [0, y + 0.063], [-w, y + 0.018]]), [0, c.Y], c, c.art);
      art(k, k.star(5, 0.016, 0.007), [0, c.Y + 0.11], c, c.art2);
    } });
  },
};
