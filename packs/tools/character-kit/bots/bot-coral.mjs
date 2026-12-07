// SPDX-License-Identifier: Apache-2.0
// bot-coral: the music lover. A bell-shaped body in warm coral with a cream screen, big headphones with cyan light rings,
// and one eyebrow always a little raised.
import { FACE_INK, faceLayout, limbs, profile, rigFor } from './common.mjs';

const KX = 0.88;
const r = profile([[0, 0.19], [0.3, 0.2], [0.355, 0.24], [0.36, 0.3], [0.34, 0.45], [0.31, 0.6], [0.27, 0.74], [0.2, 0.86], [0.1, 0.92], [0, 0.935]]);

export default {
  id: 'bot-coral',
  colour: '#ff6a5c',
  rig: rigFor(0.32),
  face: { ...faceLayout(0.56, 0.13, { eyeY: 0.596, eyeW: 0.038, eyeH: 0.078 }), eyes: 'pill', cock: 0.012, ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0xff6a5c), screen = mat.satin('screen', 0xfff4ea), steel = mat.metal('steel'), cream = mat.plastic('cream', 0xfff1e2);
    const dark = mat.plastic('headset', 0x2b2f3a, { roughness: 0.42 }), rubber = mat.rubber('rubber', 0x2c3038), red = mat.plastic('boots', 0xc8443a), glow = mat.glow('glow', 0x4fe3ff, 2.6);
    const body = kit.lathe(THREE, r, 0.19, 0.935, { segY: 64, segA: 64, kx: KX });
    parts.push(kit.rigid(body.geometry, shell, 'body'));
    const fp = kit.facePlate(THREE, body.surf, { yc: 0.56, h: 0.3, w: 0.36, corner: 4, lift: 0.011, depth: 0.03, seg: 72, rings: 14 });
    parts.push(kit.rigid(fp.geometry, screen, 'body'));
    // headphones: a band over the top, a cup on each side with a cushion and a glowing ring
    const band = []; for (let i = 0; i <= 12; i++) { const a = (-90 + (180 * i) / 12) * (Math.PI / 180); band.push([-0.01, 0.66 + 0.335 * Math.cos(a), 0.322 * Math.sin(a)]); }
    parts.push(kit.rigid(kit.tube(THREE, band, 0.017, { segs: 56, radial: 12 }), dark, 'body'));
    for (const s of [-1, 1]) {
      parts.push(kit.rigid(kit.cylinder(THREE, [-0.01, 0.66, s * 0.322], 0.074, 0.074, 0.05, { radial: 40, axis: 'z' }), dark, 'body'));
      parts.push(kit.rigid(kit.torus(THREE, [-0.01, 0.66, s * 0.295], 0.062, 0.016, { radial: 12, tubular: 40 }), cream, 'body')); // cushion
      parts.push(kit.rigid(kit.torus(THREE, [-0.01, 0.66, s * 0.348], 0.048, 0.007, { radial: 8, tubular: 40 }), glow, 'body'));
      parts.push(kit.rigid(kit.uvScale(kit.cylinder(THREE, [-0.01, 0.66, s * 0.349], 0.03, 0.03, 0.006, { radial: 28, axis: 'z' }), 2, 1), steel, 'body'));
    }
    parts.push(...limbs(kit, { limb: rubber, joint: cream, hand: cream, cuff: cream, boot: red, sole: cream }));
    return { parts, faceSurface: fp.surf };
  },
};
