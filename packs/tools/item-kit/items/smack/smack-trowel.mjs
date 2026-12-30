// SPDX-License-Identifier: Apache-2.0
// Golden trowel: the tool of whoever lays the first brick of a new floor: a polished golden blade on a swan neck, a handle of
// dark wood, and a good spoon of cement that is still wet.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the tip of the blade up, the cement to +Z.
export default {
  id: 'smack-trowel', name: 'Golden trowel', kind: 'wearable', slot: 'smack', rarity: 'legendary', colour: '#f5c451', order: 14, stats: { weight: 2, length: 0.46 },
  hit: { word: 'SPLONK!', debris: 'crumbs', stars: 5, sound: 'clang' },
  description: 'It laid the first brick of this floor.',
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf7c64f, { roughness: 0.14 }), rose = k.mat.gold('gold-deep', 0xd99a34, { roughness: 0.26 }), wood = k.mat.wood('handle', 0x6a3b22, { roughness: 0.42 }), cement = k.mat.satin('cement', 0x83878b, { roughness: 0.5 }), red = k.mat.gloss('ribbon', 0xe5483f, { roughness: 0.35 });
    k.add(wood, k.lathe(k.spline([[0, -0.115], [0.02, -0.112], [0.0255, -0.09], [0.021, -0.045], [0.0245, 0], [0.024, 0.03], [0.0185, 0.058], [0.0175, 0.066], [0, 0.066]], 30), { seg: 22 }), { crease: 60 });
    k.add(gold, k.band(0.013, 0.0225, 0.022, { seg: 22, at: [0, 0.07, 0] })); k.add(gold, k.sphere(0.015, { w: 14, h: 8, scale: [1, 0.7, 1], at: [0, -0.117, 0] }), { crease: 70 });
    // the swan neck, and the blade with a rib down its back
    k.add(rose, k.sweep([[0, 0.075, 0], [0, 0.12, -0.002], [0, 0.155, -0.032], [0, 0.2, -0.04], [0, 0.235, -0.014], [0, 0.29, -0.008]], (t) => 0.0098 - 0.003 * t, { seg: 28, radial: 10 }), { crease: 70 });
    const blade = k.poly(k.round([[0, 0.265], [0.03, 0.212, 0.02], [0.092, 0.225, 0.035], [0.078, 0.3, 0.05], [0.007, 0.5, 0.012], [-0.007, 0.5, 0.012], [-0.078, 0.3, 0.05], [-0.092, 0.225, 0.035], [-0.03, 0.212, 0.02], [0, 0.265]], 6));
    k.add(gold, k.extrude(blade, 0.008, { bevel: 0.0032, bevelSeg: 2, at: [0, 0, 0] }), { crease: 35 }); k.add(rose, k.sweep([[0, 0.25, -0.006], [0, 0.34, -0.006], [0, 0.45, -0.004]], (t) => 0.0068 * (1 - 0.75 * t), { seg: 14, radial: 8 }), { crease: 70 });
    // wet cement: a heap that somebody dropped with a turn of the hand, its edge runs a little; two drops on their way
    k.add(cement, k.surface((u, v) => {
      const a = u * Math.PI * 2, r = 1 - v, edge = 0.056 * (1 + 0.15 * Math.sin(a * 3 + 0.7) + 0.08 * Math.sin(a * 5 + 2)), x = Math.cos(a) * edge * r, y = Math.sin(a) * edge * 1.16 * r, swirl = 0.0042 * Math.sin(r * 15 + a) * Math.min(1, r * 5) * Math.min(1, (1 - r) * 4);
      return [x + 0.004 * v, 0.305 + y + 0.007 * v, 0.003 + 0.036 * Math.pow(1 - r * r, 0.62) * (0.8 + 0.2 * v) + swirl];
    }, 34, 13), { crease: 80 });
    k.add(cement, k.sphere(1, { w: 12, h: 9, scale: [0.0105, 0.02, 0.0085], at: [0.046, 0.238, 0.008] }), { crease: 80 }); k.add(cement, k.sphere(0.0075, { w: 10, h: 8, scale: [1, 1, 0.7], at: [-0.026, 0.393, 0.006] }), { crease: 80 }); k.add(cement, k.sphere(0.005, { w: 8, h: 6, at: [0.013, 0.418, 0.005] }), { crease: 80 });
    // a ribbon from the opening
    k.add(red, k.torus(0.0165, 0.0058, { radial: 7, tubular: 20, at: [0, 0.092, 0] }), { crease: 70 }); for (const s of [-1, 1]) { k.add(red, k.sphere(1, { w: 12, h: 8, scale: [0.021, 0.0115, 0.0065], rot: [0, 0, s * 0.35], at: [s * 0.026, 0.098, 0.014] }), { crease: 70 }); k.add(red, k.sweep([[s * 0.004, 0.09, 0.018], [s * 0.016, 0.068, 0.027], [s * 0.022, 0.04, 0.03]], 0.0062, { seg: 8, radial: 6, squash: 0.35, caps: 'flat' }), { crease: 50 }); } k.add(red, k.sphere(0.0085, { w: 10, h: 8, at: [0, 0.096, 0.019] }), { crease: 70 });
  },
};
