// SPDX-License-Identifier: Apache-2.0
// bot-violet: the egg. A smooth glossy egg with a soft lavender screen, two springy antennae with pink lights, and a
// steel belt with a glowing buckle.
import { FACE_INK, faceLayout, limbs, rigFor } from './common.mjs';

const KX = 0.86, RE = 0.315, Y0 = 0.17, Y1 = 0.97; // an egg: round ends, wide low, narrow high, a little flat front to back
const r = (y) => { const t = Math.min(1, Math.max(-1, (2 * (y - Y0)) / (Y1 - Y0) - 1)); return RE * Math.sqrt(1 - t * t) * (1 - 0.24 * t); };

export default {
  id: 'bot-violet',
  colour: '#8d5cf6',
  rig: rigFor(0.315),
  face: { ...faceLayout(0.6, 0.128, { eyeW: 0.044, eyeH: 0.08 }), eyes: 'oval', ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0x8d5cf6), screen = mat.satin('screen', 0xf1ebff), steel = mat.metal('steel'), plum = mat.plastic('plum', 0x4b2f86);
    const rubber = mat.rubber('rubber', 0x2e2838), hands = mat.satin('hands', 0xf8f5ff), pink = mat.glow('glow', 0xff74d4, 2.6), soles = mat.plastic('soles', 0xff8fd8);
    const body = kit.lathe(THREE, r, Y0, Y1, { segY: 64, segA: 64, kx: KX });
    parts.push(kit.rigid(body.geometry, shell, 'body'));
    const fp = kit.facePlate(THREE, body.surf, { yc: 0.6, h: 0.31, w: 0.33, corner: 3.2, lift: 0.011, depth: 0.03, seg: 72, rings: 14 });
    parts.push(kit.rigid(fp.geometry, screen, 'body'));
    // two antennae: springy steel wires leaning out, each with a pink light
    for (const s of [-1, 1]) {
      const pts = [[0, 0.9, s * 0.05], [0, 0.98, s * 0.075], [-0.005, 1.04, s * 0.11], [-0.01, 1.075, s * 0.15]];
      parts.push(kit.rigid(kit.uvScale(kit.tube(THREE, pts, 0.008, { segs: 24, radial: 8 }), 6, 1), steel, 'body'));
      parts.push(kit.rigid(kit.sphere(THREE, [-0.012, 1.09, s * 0.163], 0.027, { w: 20, h: 14 }), pink, 'body'));
    }
    // a steel belt with a glowing buckle
    const yb = 0.34, belt = kit.torus(THREE, [0, 0, 0], r(yb) + 0.002, 0.013, { radial: 10, tubular: 72 }); belt.scale(KX, 1, 1); belt.translate(0, yb, 0);
    parts.push(kit.rigid(kit.uvScale(belt, 8, 1), steel, 'body'));
    parts.push(kit.rigid(kit.roundedBox(THREE, [0.022, 0.042, 0.07], 0.01, [body.surf(yb, 0) + 0.008, yb, 0], 3), pink, 'body'));
    parts.push(...limbs(kit, { limb: rubber, joint: plum, hand: hands, cuff: plum, boot: plum, sole: soles }));
    return { parts, faceSurface: fp.surf };
  },
};
