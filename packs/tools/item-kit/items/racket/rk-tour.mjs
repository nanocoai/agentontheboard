// SPDX-License-Identifier: Apache-2.0
// Tour Pro: a teardrop padel racket in white with an orange frame, a navy and orange sweep across the face.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-tour', name: 'Tour Pro', kind: 'other', slot: 'racket', rarity: 'epic', colour: '#c9643a', order: 5, themes: ['office', 'padel'],
  description: 'A teardrop head: power and control. What the pros pick.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'teardrop', face: 0xe8eef5, rim: 0xc9643a, art: 0x24304f, art2: 0xc9643a, wrap: 0xc9643a, design: (k, THREE, c) => {
      const sweep = (r0, r1, a0, a1) => { const s = new THREE.Shape(), n = 20; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; i ? s.lineTo(Math.cos(a) * r1, Math.sin(a) * r1) : s.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); } for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); } return s; };
      art(k, sweep(0.16, 0.19, 1.95, 2.75), [0.12, c.Y - 0.12], c, c.art);
      art(k, sweep(0.205, 0.222, 1.98, 2.66), [0.12, c.Y - 0.12], c, c.art2);
      art(k, k.star(5, 0.02, 0.009), [0.05, c.Y + 0.08], c, c.art2);
    } });
  },
};
