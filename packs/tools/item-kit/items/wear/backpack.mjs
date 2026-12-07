// SPDX-License-Identifier: Apache-2.0
// Backpack: a rounded day pack with a lid, a front pocket with a zip and a patch, a carry loop and shoulder straps.
// Back anchor: the origin is the middle of the back at the shoulders; the pack hangs below it, out to -Z.
export default {
  id: 'backpack', name: 'Backpack', kind: 'wearable', slot: 'back', rarity: 'common', colour: '#3fcf9f', order: 8,
  description: 'A roomy day pack for a laptop, a charger and snacks.',
  build(THREE, k) {
    const body = k.mat.fabric('pack', 0x3fcf9f, { roughness: 0.8 }), dark = k.mat.fabric('pocket', 0x24a07c, { roughness: 0.82 }), strap = k.mat.rubber('strap', 0x262b38),
      zip = k.mat.metal('zip', 0xd9dde4, { roughness: 0.3 }), patch = k.mat.plastic('patch', k.P.coral);
    k.add(body, k.box([0.36, 0.44, 0.16], { r: 0.06, seg: 4, at: [0, -0.215, -0.1] }), { crease: 60 });
    k.add(dark, k.box([0.372, 0.085, 0.172], { r: 0.035, seg: 3, at: [0, -0.02, -0.1] }), { crease: 60 }); // the lid
    k.add(dark, k.box([0.27, 0.19, 0.07], { r: 0.032, seg: 3, at: [0, -0.31, -0.185] }), { crease: 60 }); // the front pocket
    k.add(zip, k.sweep([[-0.115, -0.233, -0.218], [0, -0.229, -0.221], [0.115, -0.233, -0.218]], 0.0035, { seg: 12, radial: 6 }));
    k.add(zip, k.box([0.012, 0.028, 0.004], { r: 0.0018, rot: [0.25, 0, 0], at: [0.07, -0.252, -0.224] }));
    k.add(patch, k.extrude(k.star(5, 0.032, 0.015), 0.006, { bevel: 0.002, rot: [0, Math.PI, 0], at: [0, -0.32, -0.221] }), { crease: 30 });
    // the carry loop on top and the shoulder straps, which go over the shoulders into the body
    k.add(strap, k.sweep([[-0.045, 0.018, -0.1], [-0.03, 0.06, -0.1], [0.03, 0.06, -0.1], [0.045, 0.018, -0.1]], 0.008, { seg: 14, radial: 8, squash: 0.5, up: [0, 0, 1] }));
    for (const s of [-1, 1]) {
      k.add(strap, k.sweep([[s * 0.11, -0.01, -0.03], [s * 0.115, 0.035, -0.005], [s * 0.12, 0.04, 0.015]], 0.012, { seg: 10, radial: 8, squash: 0.4, up: [1, 0, 0] }));
      k.add(strap, k.sweep([[s * 0.16, -0.4, -0.04], [s * 0.18, -0.38, -0.005], [s * 0.19, -0.37, 0.015]], 0.01, { seg: 8, radial: 8, squash: 0.4, up: [0, 1, 0] }));
    }
  },
};
