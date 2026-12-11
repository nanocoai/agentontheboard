// SPDX-License-Identifier: Apache-2.0
// Golden Ace: a diamond padel racket in black with a red frame, gold flames up the face and a gold grip wrap.
// Racket: the end of the grip at the origin, the head up (+Y), the face to +Z (client/app/padel/padel_racket.gd).
import { buildRacket, art } from '../_lib/racket.mjs';
export default {
  id: 'rk-golden', name: 'Golden Ace', kind: 'other', slot: 'racket', rarity: 'legendary', colour: '#ff3b30', order: 6, themes: ['office', 'padel'],
  description: 'The best racket in the club. Gold flames, all power.',
  icon: { yaw: 18, pitch: 8, tilt: -28 },
  build(THREE, k) {
    buildRacket(THREE, k, { shape: 'diamond', face: 0x101114, rim: 0xff3b30, art: 0xf5c451, art2: 0xff3b30, carbon: true, wrap: 0xf5c451, design: (k, THREE, c) => {
      const flame = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.quadraticCurveTo(-w * 1.1, h * 0.5, -w * 0.2, h * 0.7); s.quadraticCurveTo(-w * 0.5, h * 0.9, 0, h); s.quadraticCurveTo(w * 0.35, h * 0.75, w * 0.2, h * 0.55); s.quadraticCurveTo(w * 1.1, h * 0.45, w, 0); s.lineTo(-w, 0); return s; };
      art(k, flame(0.05, 0.16), [0, c.Y - 0.1], c, c.art);
      art(k, flame(0.03, 0.11), [-0.06, c.Y - 0.09], c, c.art2);
      art(k, flame(0.03, 0.12), [0.062, c.Y - 0.09], c, c.art2);
    } });
  },
};
