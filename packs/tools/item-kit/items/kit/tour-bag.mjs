// SPDX-License-Identifier: Apache-2.0
// Tour bag: a big black and volt racket backpack with three grips at the top, a reflective strip, a shoe pocket and
// padded straps.
// Back anchor: the origin is the middle of the back at the shoulders; the bag hangs below it, out to -Z.
export default {
  id: 'tour-bag', name: 'Tour bag', kind: 'wearable', slot: 'back', rarity: 'rare', colour: '#d7ff3a', order: 24, themes: ['padel'],
  description: 'Room for three rackets. You are on tour now.',
  build(THREE, k) {
    const body = k.mat.fabric('bag', 0x1c1f26, { roughness: 0.75 }), volt = k.mat.satin('volt', 0xd7ff3a, { roughness: 0.45 }), refl = k.mat.metal('reflect', 0xe6e9ee, { roughness: 0.18 }), strap = k.mat.rubber('strap', 0x2b2e35), grip = k.mat.rubber('grips', 0x101114);
    k.add(body, k.box([0.4, 0.56, 0.2], { r: 0.08, seg: 4, at: [0, -0.27, -0.12] }), { crease: 60 });
    k.add(volt, k.box([0.34, 0.3, 0.05], { r: 0.05, seg: 4, at: [0, -0.2, -0.215] }), { crease: 60 });
    k.add(body, k.box([0.3, 0.13, 0.05], { r: 0.035, seg: 3, at: [0, -0.46, -0.215] }), { crease: 60 }); // the shoe pocket
    k.add(refl, k.box([0.31, 0.016, 0.006], { r: 0.003, seg: 1, at: [0, -0.375, -0.241] }));
    for (const [x, a] of [[-0.09, 0.22], [0, 0], [0.09, -0.2]]) { k.add(grip, k.cyl(0.018, 0.13, { seg: 12, rot: [0, 0, a], at: [x - Math.sin(a) * 0.05, 0.03, -0.13] }), { crease: 40 }); k.add(volt, k.cyl(0.021, 0.012, { seg: 12, rot: [0, 0, a], at: [x - Math.sin(a) * 0.11, 0.09, -0.13] }), { crease: 40 }); }
    k.add(volt, k.box([0.412, 0.026, 0.212], { r: 0.012, seg: 2, at: [0, -0.02, -0.12] }), { crease: 50 });
    for (const s of [-1, 1]) {
      k.add(strap, k.sweep([[s * 0.12, -0.02, -0.03], [s * 0.125, 0.03, -0.005], [s * 0.13, 0.035, 0.015]], 0.014, { seg: 10, radial: 8, squash: 0.4, up: [1, 0, 0] }));
      k.add(strap, k.sweep([[s * 0.18, -0.46, -0.05], [s * 0.2, -0.44, -0.005], [s * 0.21, -0.43, 0.015]], 0.011, { seg: 8, radial: 8, squash: 0.4, up: [0, 1, 0] }));
    }
  },
};
