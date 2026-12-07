// SPDX-License-Identifier: Apache-2.0
// bot-sky: the round one. A ball in sky blue with a white screen and big round eyes, a steel belt, and a tall antenna
// that bends to one side with a glowing tip.
import { FACE_INK, faceLayout, limbs, rigFor } from './common.mjs';

const KX = 0.9, RS = 0.36, YS = 0.56; // a ball, a little flat front to back
const r = (y) => Math.sqrt(Math.max(0, RS * RS - (y - YS) ** 2));

export default {
  id: 'bot-sky',
  colour: '#4cc3f7',
  rig: rigFor(0.345),
  face: { ...faceLayout(0.6, 0.13, { eyeZ: 0.066, eyeW: 0.058, eyeH: 0.074, eyeY: 0.64 }), eyes: 'round', lid: '#f4f8fb', pupil: 0.3, brows: false, ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0x4cc3f7), screen = mat.satin('screen', 0xf4f8fb), steel = mat.metal('steel'), deep = mat.plastic('deep', 0x1f6fa8);
    const rubber = mat.rubber('rubber', 0x283039), hands = mat.satin('hands', 0xf6f8fa), glow = mat.glow('glow', 0x9ff3ff, 2.6), white = mat.plastic('white', 0xf4f8fb);
    const body = kit.lathe(THREE, r, YS - RS, YS + RS, { segY: 64, segA: 64, kx: KX });
    parts.push(kit.rigid(body.geometry, shell, 'body'));
    const fp = kit.facePlate(THREE, body.surf, { yc: 0.6, h: 0.3, w: 0.37, corner: 3.4, lift: 0.011, depth: 0.03, seg: 72, rings: 14 });
    parts.push(kit.rigid(fp.geometry, screen, 'body'));
    // a steel belt below the middle
    const yb = 0.38, belt = kit.torus(THREE, [0, 0, 0], r(yb) + 0.002, 0.015, { radial: 10, tubular: 72 }); belt.scale(KX, 1, 1); belt.translate(0, yb, 0);
    parts.push(kit.rigid(kit.uvScale(belt, 8, 1), steel, 'body'));
    // the antenna: a collar on top, a wire bending to the viewer's left, a glowing ball on the tip
    parts.push(kit.rigid(kit.uvScale(kit.cylinder(THREE, [0, YS + RS - 0.004, 0], 0.03, 0.04, 0.026, { radial: 28 }), 2, 1), deep, 'body'));
    const wire = [[0, 0.91, 0], [0, 0.99, 0.004], [0, 1.06, 0.03], [0, 1.1, 0.075], [0, 1.115, 0.12]];
    parts.push(kit.rigid(kit.uvScale(kit.tube(THREE, wire, 0.008, { segs: 32, radial: 8 }), 6, 1), steel, 'body'));
    parts.push(kit.rigid(kit.sphere(THREE, [0, 1.118, 0.136], 0.032, { w: 20, h: 14 }), glow, 'body'));
    // small round vents on each side above the shoulders
    for (const s of [-1, 1]) {
      const yv = 0.64, zv = s * (r(yv) - 0.006);
      parts.push(kit.rigid(kit.cylinder(THREE, [0, yv, zv], 0.045, 0.045, 0.018, { radial: 32, axis: 'z' }), white, 'body'));
      parts.push(kit.rigid(kit.torus(THREE, [0, yv, zv + s * 0.009], 0.03, 0.006, { radial: 8, tubular: 32 }), glow, 'body'));
    }
    parts.push(...limbs(kit, { limb: rubber, joint: steel, hand: hands, cuff: deep, boot: deep, sole: white }));
    return { parts, faceSurface: fp.surf };
  },
};
