// SPDX-License-Identifier: Apache-2.0
// Bonsai: a little juniper in a shallow blue glazed pot on four feet, with a twisting trunk, moss and leaf pads.
export default {
  id: 'bonsai', name: 'Bonsai', kind: 'desk', place: 'desk', rarity: 'common', colour: '#3f9b5a', order: 4, anchor: 'bottom',
  description: 'A patient little tree. Prune it between builds.',
  build(THREE, k) {
    const pot = k.mat.ceramic('pot', 0x3d6a9e), soil = k.mat.matte('soil', 0x4a3426, { roughness: 0.95 }), moss = k.mat.fabric('moss', 0x5aa84a), bark = k.mat.matte('bark', 0x6b4a33, { roughness: 0.8 }),
      leaf = k.mat.satin('leaf', 0x3f9b5a, { roughness: 0.6 }), leaf2 = k.mat.satin('leaf2', 0x5cb86a, { roughness: 0.6 });
    // the pot: a tapered tray with a lip, on four feet
    k.add(pot, k.keycap(0.27, 0.18, 0.06, { taper: 1.1, at: [0, 0.012, 0] }), { crease: 40 });
    k.add(pot, k.box([0.31, 0.014, 0.21], { r: 0.006, at: [0, 0.068, 0] }), { crease: 40 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(pot, k.box([0.035, 0.014, 0.03], { r: 0.004, at: [sx * 0.1, 0.007, sz * 0.06] }), { crease: 40 });
    k.add(soil, k.box([0.28, 0.01, 0.18], { r: 0.004, at: [0, 0.073, 0] }));
    const n3 = k.noise3(9), lump = (r, at, sq) => k.warp(k.sphere(r, { w: 16, h: 10 }), (x, y, z) => { const f = 0.8 + 0.4 * n3(x * 30 + at[0] * 20, y * 30, z * 30 + at[2] * 20); return [at[0] + x * f, at[1] + y * f * sq, at[2] + z * f]; });
    for (const [x, z, r] of [[-0.08, 0.04, 0.035], [0.07, -0.05, 0.03], [0.09, 0.05, 0.022], [-0.05, -0.05, 0.026]]) k.add(moss, lump(r, [x, 0.078, z], 0.35));
    // the trunk and two branches, thick at the root
    k.add(bark, k.sweep([[0.03, 0.07, 0], [0.0, 0.12, 0.01], [0.045, 0.17, -0.005], [0.015, 0.23, 0.005], [-0.02, 0.27, 0]], (t) => 0.024 * (1 - 0.7 * t), { seg: 24, radial: 10, caps: 'flat' }), { crease: 70 });
    k.add(bark, k.sweep([[0.04, 0.165, -0.004], [0.08, 0.19, 0.0], [0.115, 0.2, 0.01]], (t) => 0.01 * (1 - 0.5 * t), { seg: 10, radial: 8 }), { crease: 70 });
    k.add(bark, k.sweep([[0.012, 0.215, 0.004], [-0.05, 0.225, 0.01], [-0.095, 0.24, 0.0]], (t) => 0.009 * (1 - 0.5 * t), { seg: 10, radial: 8 }), { crease: 70 });
    // leaf pads: soft, flat clouds
    for (const [x, y, z, r, m] of [[-0.02, 0.29, 0, 0.07, leaf], [0.12, 0.21, 0.01, 0.06, leaf2], [-0.1, 0.25, 0.0, 0.055, leaf], [0.05, 0.255, -0.02, 0.045, leaf2], [-0.04, 0.32, 0.01, 0.04, leaf2]])
      k.add(m, lump(r, [x, y, z], 0.5), { crease: 80 });
  },
};
