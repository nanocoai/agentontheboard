// SPDX-License-Identifier: Apache-2.0
// Golden ball: a polished gold football on a black plinth with a gold plate.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { ball } from '../_lib/ball.mjs';
export default {
  id: 'golden-ball', name: 'Golden ball', kind: 'desk', place: 'shelf', rarity: 'epic', colour: '#f5c451', order: 6, anchor: 'bottom', themes: ['soccer'],
  description: 'For the best player of the season.',
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.14 }), deep = k.mat.gold('deep', 0xc8902c, { roughness: 0.3 }), base = k.mat.gloss('plinth', 0x23262f, { roughness: 0.22 });
    k.add(base, k.box([0.18, 0.06, 0.18], { r: 0.01, seg: 3, at: [0, 0.03, 0] }), { crease: 40 });
    k.add(base, k.box([0.14, 0.03, 0.14], { r: 0.008, seg: 3, at: [0, 0.075, 0] }), { crease: 40 });
    k.add(gold, k.box([0.1, 0.028, 0.004], { r: 0.002, at: [0, 0.03, 0.091] }), { crease: 30 });
    k.add(gold, k.band(0.035, 0.05, 0.016, { seg: 32, bevel: 0.004, at: [0, 0.098, 0] }), { crease: 40 });
    ball(THREE, k, { r: 0.1, at: [0, 0.198, 0], skin: gold, patches: deep });
  },
};
