// SPDX-License-Identifier: Apache-2.0
// Padel bag: a navy racket backpack with a padded racket pocket (two grips stick out at the top), a silver thermal
// panel, mint zips and shoulder straps.
// Back anchor: the origin is the middle of the back at the shoulders; the bag hangs below it, out to -Z.
export default {
  id: 'padel-bag', name: 'Padel bag', kind: 'wearable', slot: 'back', rarity: 'common', colour: '#3fcf9f', order: 23, themes: ['padel'],
  description: 'A racket backpack: two rackets, shoes and a towel.',
  build(THREE, k) {
    const body = k.mat.fabric('bag', 0x24304f, { roughness: 0.78 }), panel = k.mat.metal('thermal', 0xc8ccd3, { roughness: 0.38 }), mint = k.mat.satin('zip', 0x3fcf9f), strap = k.mat.rubber('strap', 0x1b2033), grip = k.mat.rubber('grips', 0x16181d);
    k.add(body, k.box([0.36, 0.5, 0.17], { r: 0.07, seg: 4, at: [0, -0.24, -0.105] }), { crease: 60 });
    // the racket pocket: a padded shell on the outside, two grips coming out of its top
    k.add(panel, k.box([0.3, 0.36, 0.05], { r: 0.045, seg: 4, at: [0, -0.2, -0.19] }), { crease: 60 });
    k.add(mint, k.sweep([[-0.13, -0.03, -0.213], [0, -0.02, -0.217], [0.13, -0.03, -0.213]], 0.005, { seg: 14, radial: 6 }));
    for (const [x, a] of [[-0.05, 0.18], [0.04, -0.12]]) { k.add(grip, k.cyl(0.018, 0.13, { seg: 12, rot: [0, 0, a], at: [x - Math.sin(a) * 0.05, 0.03, -0.12] }), { crease: 40 }); k.add(mint, k.cyl(0.021, 0.012, { seg: 12, rot: [0, 0, a], at: [x - Math.sin(a) * 0.11, 0.09, -0.12] }), { crease: 40 }); }
    // a mint stripe round the side, the carry loop and the straps over the shoulders
    k.add(mint, k.box([0.372, 0.024, 0.182], { r: 0.01, seg: 2, at: [0, -0.43, -0.105] }), { crease: 50 });
    k.add(strap, k.sweep([[-0.05, 0.0, -0.105], [-0.035, 0.05, -0.105], [0.035, 0.05, -0.105], [0.05, 0.0, -0.105]], 0.008, { seg: 14, radial: 8, squash: 0.5, up: [0, 0, 1] }));
    for (const s of [-1, 1]) {
      k.add(strap, k.sweep([[s * 0.11, -0.02, -0.03], [s * 0.115, 0.03, -0.005], [s * 0.12, 0.035, 0.015]], 0.012, { seg: 10, radial: 8, squash: 0.4, up: [1, 0, 0] }));
      k.add(strap, k.sweep([[s * 0.16, -0.42, -0.04], [s * 0.18, -0.4, -0.005], [s * 0.19, -0.39, 0.015]], 0.01, { seg: 8, radial: 8, squash: 0.4, up: [0, 1, 0] }));
    }
  },
};
