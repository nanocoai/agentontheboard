// SPDX-License-Identifier: Apache-2.0
// bot-mint: the classic. A rounded box with a big face panel, ear bolts with green lights and a glowing antenna ball.
import { FACE_INK, dots, faceLayout, limbs, rigFor } from './common.mjs';

export default {
  id: 'bot-mint',
  colour: '#3fcf9f',
  rig: rigFor(0.31),
  face: { ...faceLayout(0.585, 0.135), eyes: 'oval', ...FACE_INK },
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0x3fcf9f), plate = mat.satin('faceplate', 0xeefaf4), steel = mat.metal('steel'), rubber = mat.rubber('rubber', 0x2c3038);
    const hands = mat.satin('hands', 0xf6f3ec), bulb = mat.glow('bulb', 0xffd45e, 3), lights = mat.glow('lights', 0x7dffc9, 2.2), soles = mat.plastic('soles', 0x2a9e7c);
    parts.push(kit.rigid(kit.roundedBox(THREE, [0.44, 0.70, 0.62], 0.11, [0, 0.55, 0], 8), shell, 'body'));
    // the screen bulges a little, like an old monitor (a flat one would mirror the whole sky at once)
    const flat = () => 0.22, bulge = (y, z) => 0.04 * Math.max(0, 1 - (z / 0.24) ** 2) * Math.max(0, 1 - ((y - 0.585) / 0.22) ** 2);
    const fp = kit.facePlate(THREE, (y, z) => flat() + bulge(y, z), { yc: 0.585, h: 0.34, w: 0.40, corner: 5, lift: 0.012, depth: 0.042, seg: 80, rings: 16 });
    parts.push(kit.rigid(fp.geometry, plate, 'body'));
    parts.push(kit.rigid(kit.cylinder(THREE, [-0.02, 0.945, 0], 0.008, 0.012, 0.09), steel, 'body')); // antenna
    parts.push(kit.rigid(kit.sphere(THREE, [-0.02, 1.0, 0], 0.03), bulb, 'body'));
    for (const s of [-1, 1]) { // ear bolts with a light
      parts.push(kit.rigid(kit.uvScale(kit.cylinder(THREE, [0, 0.66, s * 0.325], 0.05, 0.05, 0.04, { axis: 'z' }), 2, 1), steel, 'body'));
      parts.push(kit.rigid(kit.cylinder(THREE, [0, 0.66, s * 0.347], 0.026, 0.026, 0.008, { axis: 'z' }), lights, 'body'));
    }
    parts.push(...dots(kit, flat, lights, { y: 0.33, z0: -0.06, z1: 0.06, n: 3 }));
    parts.push(...limbs(kit, { limb: rubber, joint: steel, hands, hand: hands, boot: rubber, sole: soles, cuff: shell }));
    return { parts, faceSurface: fp.surf };
  },
};
