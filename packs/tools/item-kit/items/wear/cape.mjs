// SPDX-License-Identifier: Apache-2.0
// Cape: a red hero's cape with a gold lining, a standing collar and gold clasps at the shoulders, flowing out behind.
// Back anchor: the origin is the middle of the back at the shoulders; the cape hangs below it, out to -Z.
export default {
  id: 'cape', name: 'Cape', kind: 'wearable', slot: 'back', rarity: 'rare', colour: '#e5483f', order: 9,
  description: 'A flowing red cape with a gold lining. Every hero needs one.',
  build(THREE, k) {
    const red = k.mat.fabric('cape', 0xd8283a, { roughness: 0.7 }), lining = k.mat.satin('lining', 0xf0b73c, { roughness: 0.42 }), gold = k.mat.gold('clasp'), gem = k.mat.gloss('gem', 0x2c6cf0, { roughness: 0.05, metalness: 0.2 });
    // the cape: wider below, wrapping the shoulders at the top, folds that grow towards the hem, the hem waving
    const cape = (u, v) => {
      const w = 0.42 + 0.42 * v, x = (u - 0.5) * w, side = (x / 0.21) ** 2;
      const fold = 0.035 * Math.sin((u - 0.5) * Math.PI * 7) * (0.25 + v), hem = 0.025 * Math.sin(u * Math.PI * 5 + 0.7) * v ** 4;
      return [x, 0.015 - 0.86 * v + hem, -0.03 + Math.min(0.04, 0.04 * side) * (1 - v) ** 2 - 0.2 * v ** 1.6 + fold];
    };
    const c = k.slab(cape, 40, 26, 0.012);
    k.add(red, c.front, { crease: 70 }); k.add(lining, c.back, { crease: 70 }); k.add(lining, c.edge, { crease: 70 });
    // a standing collar behind the neck
    const collar = k.slab((u, v) => { const a = (u - 0.5) * 2.2, R = 0.19 + 0.05 * v; return [Math.sin(a) * R, 0.0 + 0.13 * v, -0.04 - Math.cos(a) * R * 0.28 - 0.04 * v]; }, 24, 4, 0.01);
    k.add(lining, collar.front, { crease: 70 }); k.add(red, collar.back, { crease: 70 }); k.add(lining, collar.edge, { crease: 70 }); // its front faces the neck
    // clasps at the shoulders
    for (const s of [-1, 1]) {
      k.add(gold, k.cyl(0.03, 0.012, { axis: 'z', bevel: 0.005, seg: 24, at: [s * 0.2, 0.0, -0.002] }), { crease: 40 });
      k.add(gem, k.sphere(0.013, { w: 14, h: 10, scale: [1, 1, 0.6], at: [s * 0.2, 0.0, -0.012] }));
    }
  },
};
