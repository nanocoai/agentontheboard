// SPDX-License-Identifier: Apache-2.0
// Soft Touch: a round padel racket in soft teal with a deep green frame and a white wave across the face.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-soft', name: 'Soft Touch', kind: 'other', slot: 'racket', rarity: 'common', colour: '#9fd3c7', order: 2, themes: ['office', 'padel'],
  description: 'Soft core, easy on the arm. Good touch at the net.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'round', face: 0x9fd3c7, rim: 0x2d6e63, art: 0xf7f5f0, art2: 0x2d6e63, design: (k, THREE, c) => {
      const s = new THREE.Shape(), n = 24, wv = (x) => 0.022 * Math.sin(x * 34);
      for (let i = 0; i <= n; i++) { const x = -0.1 + (0.2 * i) / n; i ? s.lineTo(x, wv(x) + 0.014) : s.moveTo(x, wv(x) + 0.014); }
      for (let i = n; i >= 0; i--) { const x = -0.1 + (0.2 * i) / n; s.lineTo(x, wv(x) - 0.014); }
      art(k, s, [0, c.Y - 0.01], c, c.art);
      art(k, k.circle(0.014), [0.06, c.Y + 0.075], c, c.art2);
    } });
  },
};
