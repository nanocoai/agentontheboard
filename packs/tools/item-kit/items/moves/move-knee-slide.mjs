// SPDX-License-Identifier: Apache-2.0
// Knee slide: the client's built-in celebration `knee-slide` (a run, then a long slide on the knees, arms wide). No
// model; this builds the shop emblem only: a ball streaking along with speed lines and a burst of stars.
import { ball } from '../_lib/ball.mjs';
export default {
  id: 'move-knee-slide', name: 'Knee slide', kind: 'emote', slot: 'celebration', act: 'knee-slide', colour: '#ff8a3d', rarity: 'rare', order: 1, themes: ['soccer'],
  description: 'Score, run to the corner, slide on your knees.',
  icon: { yaw: 0, pitch: 0, fill: 0.8 },
  glowBlur: 12,
  build(THREE, k) {
    const glow = k.mat.glow('streak', 0xff8a3d, 1.25), white = k.mat.glow('white', 0xfff3d6, 1.45), white0 = k.mat.gloss('ball', 0xf7f5f0, { roughness: 0.3 }), dark = k.mat.gloss('patches', 0x1d2030);
    // speed lines: long tapered streaks
    for (const [y, len, w] of [[0.16, 0.62, 0.05], [0.0, 0.78, 0.065], [-0.16, 0.58, 0.045]]) {
      const s = new THREE.Shape(); s.moveTo(0.12, y - w / 2); s.lineTo(0.12 - len, y - w * 0.15); s.quadraticCurveTo(0.12 - len - 0.03, y, 0.12 - len, y + w * 0.15); s.lineTo(0.12, y + w / 2); s.quadraticCurveTo(0.15, y, 0.12, y - w / 2);
      k.add(glow, k.extrude(s, 0.04, { bevel: 0.01, curveSeg: 6, at: [-0.08, 0, 0] }), { crease: 30 });
    }
    // the ball at the front of the streaks
    ball(THREE, k, { r: 0.17, at: [0.24, 0.0, 0.02], skin: white0, patches: dark, seg: 30 });
    // a burst of stars
    for (const [x, y, r] of [[0.46, 0.27, 0.07], [0.5, -0.2, 0.05], [0.12, 0.33, 0.045]]) k.add(white, k.extrude(k.star(5, r, r * 0.45), r * 0.3, { bevel: r * 0.05, at: [x, y, 0.04] }), { crease: 30 });
  },
};
