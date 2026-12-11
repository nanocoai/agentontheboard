// SPDX-License-Identifier: Apache-2.0
// Match ball: a classic black and white football on a small black ring stand.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { ball } from '../_lib/ball.mjs';
export default {
  id: 'match-ball', name: 'Match ball', kind: 'desk', place: 'shelf', rarity: 'common', colour: '#f4f1ea', order: 1, anchor: 'bottom', themes: ['soccer'],
  description: 'The ball from your first match. Keep it close.',
  build(THREE, k) {
    const white = k.mat.gloss('leather', 0xf7f5f0, { roughness: 0.34 }), black = k.mat.gloss('patches', 0x1d2030, { roughness: 0.3 }), stand = k.mat.gloss('stand', 0x23262f, { roughness: 0.28 });
    k.add(stand, k.band(0.05, 0.068, 0.03, { seg: 40, bevel: 0.007, at: [0, 0.015, 0] }), { crease: 40 });
    ball(THREE, k, { r: 0.11, at: [0, 0.128, 0], skin: white, patches: black });
  },
};
