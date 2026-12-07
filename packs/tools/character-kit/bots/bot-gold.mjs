// SPDX-License-Identifier: Apache-2.0
// bot-gold: the stout one. A wide barrel of brushed gold with a steel hoop, a cream lid with a knob, a rubber bumper,
// orange status lights and round eyes with cream lids. The shell is metal, so its material is "gold", not "body" (a client
// may treat "body" as painted plastic).
import { FACE_INK, dots, faceLayout, limbs, rigFor } from './common.mjs';

const KX = 0.82, RW = 0.34, YC = 0.475, HH = 0.285, N = 4.5; // a rounded barrel: superellipse profile, a little bulge, squashed front to back
const r = (y) => { const t = Math.min(1, Math.abs(y - YC) / HH); return RW * (1 + 0.035 * Math.cos((t * Math.PI) / 2)) * Math.max(0, 1 - t ** N) ** (1 / N); };
const lidR = (y) => 0.235 * Math.sqrt(Math.max(0, 1 - ((y - 0.735) / 0.085) ** 2)); // the lid: half an ellipsoid from y 0.735 up

export default {
  id: 'bot-gold',
  colour: '#e7b13d',
  rig: rigFor(0.345),
  face: { ...faceLayout(0.5, 0.125, { eyeZ: 0.07, eyeW: 0.05, eyeH: 0.062 }), eyes: 'round', lid: '#fbf3dc', ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const gold = mat.metal('gold', 0xf0c25a, { roughness: 0.32 }), steel = mat.metal('steel'), cream = mat.plastic('cream', 0xfbf3dc), panel = mat.satin('faceplate', 0xfbf3dc);
    const rubber = mat.rubber('rubber', 0x2c2a2a), brown = mat.plastic('brown', 0x6b4426), hands = mat.satin('hands', 0xfbf3dc), glow = mat.glow('glow', 0xff9a3c, 2.6);
    const body = kit.lathe(THREE, r, YC - HH, YC + HH, { segY: 60, segA: 72, kx: KX });
    parts.push(kit.rigid(kit.uvScale(body.geometry, 6, 2), gold, 'body'));
    const fp = kit.facePlate(THREE, body.surf, { yc: 0.5, h: 0.29, w: 0.35, corner: 4.5, lift: 0.011, depth: 0.03, seg: 72, rings: 14 });
    parts.push(kit.rigid(fp.geometry, panel, 'body'));
    // a steel hoop and a rubber bumper (rings squashed like the barrel)
    const ring = (y, rt, m, u) => { const g = kit.torus(THREE, [0, 0, 0], r(y) + 0.002, rt, { radial: 10, tubular: 72 }); g.scale(KX, 1, 1); g.translate(0, y, 0); return kit.rigid(kit.uvScale(g, u, 1), m, 'body'); };
    parts.push(ring(0.675, 0.011, steel, 8), ring(0.235, 0.018, rubber, 1));
    // the lid: a cream dome with a steel rim, a dark knob on a stem and a glowing ring round its foot
    const lid = kit.lathe(THREE, lidR, 0.735, 0.82, { segY: 20, segA: 64, kx: KX });
    parts.push(kit.rigid(lid.geometry, cream, 'body'));
    const rim = kit.torus(THREE, [0, 0, 0], 0.235, 0.012, { radial: 10, tubular: 64 }); rim.scale(KX, 1, 1); rim.translate(0, 0.738, 0);
    parts.push(kit.rigid(kit.uvScale(rim, 8, 1), steel, 'body'));
    parts.push(kit.rigid(kit.uvScale(kit.cylinder(THREE, [0, 0.83, 0], 0.016, 0.02, 0.03, { radial: 20 }), 2, 1), steel, 'body'));
    parts.push(kit.rigid(kit.sphere(THREE, [0, 0.862, 0], 0.034, { scale: [1, 0.85, 1], w: 24, h: 16 }), brown, 'body'));
    parts.push(kit.rigid(kit.torus(THREE, [0, 0.82, 0], 0.028, 0.006, { radial: 8, tubular: 32 }), glow, 'body'));
    parts.push(...dots(kit, body.surf, glow, { y: 0.302, z0: -0.07, z1: 0.07, n: 3, r: 0.013 }));
    parts.push(...limbs(kit, { limb: rubber, joint: steel, hand: hands, cuff: gold, boot: brown, sole: rubber }));
    return { parts, faceSurface: fp.surf };
  },
};
