// SPDX-License-Identifier: Apache-2.0
// bot-blue: the tall one. A glossy capsule with a curved screen, a cyan light strip over it, glowing side slits, a chest
// light ring and brushed steel arms.
import { FACE_INK, faceLayout, limbs, rigFor } from './common.mjs';

const R = 0.24, Y0 = 0.19, Y1 = 0.95, C0 = Y0 + R, C1 = Y1 - R; // a capsule: round ends, straight between C0 and C1
const r = (y) => (y < C0 ? R * Math.sqrt(Math.max(0, 1 - ((C0 - y) / R) ** 2)) : y > C1 ? R * Math.sqrt(Math.max(0, 1 - ((y - C1) / R) ** 2)) : R);

export default {
  id: 'bot-blue',
  colour: '#3b7cf5',
  rig: rigFor(0.235),
  face: { ...faceLayout(0.63, 0.12, { eyeZ: 0.056, eyeW: 0.036, eyeH: 0.08, eyeY: 0.672 }), eyes: 'pill', brows: false, ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0x3b7cf5), screen = mat.satin('screen', 0xf2f6ff), steel = mat.metal('steel'), navy = mat.plastic('navy', 0x1d3b8f);
    const rubber = mat.rubber('rubber', 0x262a33), hands = mat.satin('hands', 0xf6f3ec), glow = mat.glow('glow', 0x5ee7ff, 2.4);
    const body = kit.lathe(THREE, r, Y0, Y1, { segY: 56, segA: 64 });
    parts.push(kit.rigid(body.geometry, shell, 'body'));
    const fp = kit.facePlate(THREE, body.surf, { yc: 0.63, h: 0.3, w: 0.31, corner: 4, lift: 0.01, depth: 0.03, seg: 72, rings: 14 });
    parts.push(kit.rigid(fp.geometry, screen, 'body'));
    // a light strip over the screen: an arc around the forehead, capped with small balls
    const ys = 0.82, rr = r(ys) + 0.002, arc = [];
    for (let i = 0; i <= 8; i++) { const a = (-50 + (100 * i) / 8) * (Math.PI / 180); arc.push([rr * Math.cos(a), ys, rr * Math.sin(a)]); }
    parts.push(kit.rigid(kit.tube(THREE, arc, 0.011, { segs: 40, radial: 10 }), glow, 'body'));
    for (const p of [arc[0], arc[arc.length - 1]]) parts.push(kit.rigid(kit.sphere(THREE, p, 0.011, { w: 12, h: 8 }), glow, 'body'));
    // a chest light: a glowing ring round a steel button
    const yc = 0.405, xc = r(yc);
    parts.push(kit.rigid(kit.torus(THREE, [xc - 0.001, yc, 0], 0.03, 0.008, { axis: 'x', radial: 10, tubular: 40 }), glow, 'body'));
    parts.push(kit.rigid(kit.sphere(THREE, [xc - 0.006, yc, 0], 0.021, { scale: [0.55, 1, 1], w: 20, h: 14 }), steel, 'body'));
    // glowing slits on both sides of the head, a steel cap and a small light on top, a steel ring at the waist
    for (const s of [-1, 1]) parts.push(kit.rigid(kit.capsule(THREE, [0, 0.62, s * 0.236], [0, 0.71, s * 0.236], 0.012, { radial: 10, rings: 4, cap: 4 }), glow, 'body'));
    parts.push(kit.rigid(kit.uvScale(kit.cylinder(THREE, [0, 0.952, 0], 0.05, 0.056, 0.018, { radial: 32 }), 2, 1), steel, 'body'));
    parts.push(kit.rigid(kit.sphere(THREE, [0, 0.962, 0], 0.018, { scale: [1, 0.7, 1], w: 16, h: 10 }), glow, 'body'));
    parts.push(kit.rigid(kit.uvScale(kit.torus(THREE, [0, 0.3, 0], r(0.3), 0.012, { radial: 10, tubular: 64 }), 6, 1), steel, 'body'));
    parts.push(...limbs(kit, { limb: steel, joint: navy, hand: hands, cuff: navy, boot: navy, sole: rubber }));
    return { parts, faceSurface: fp.surf };
  },
};
