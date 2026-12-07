// SPDX-License-Identifier: Apache-2.0
// Lava lamp: a violet metal cone base and cap around a glass of purple liquid with glowing orange wax blobs. The
// blobs rise and fall slowly and the wax glows a little brighter and softer (motion).
export default {
  id: 'lava-lamp', name: 'Lava lamp', kind: 'desk', place: 'desk', rarity: 'common', colour: '#ff7a3d', order: 2, anchor: 'bottom',
  description: 'Slow blobs of warm light for slow afternoons.',
  motion: [
    { node: 'pool', prop: 'scale', wave: 'sine', amp: 0.08, freq: 0.8 },
    { node: 'blob_big', prop: 'position.y', wave: 'sine', amp: 0.035, freq: 0.55 },
    { node: 'blob_mid', prop: 'position.y', wave: 'sine', amp: 0.03, freq: 0.42, phase: 2 },
    { node: 'blob_top', prop: 'position.y', wave: 'sine', amp: 0.012, freq: 0.7, phase: 4 },
    { material: 'wax', prop: 'glow', wave: 'sine', amp: 0.15, freq: 1.1 },
  ],
  build(THREE, k) {
    const metal = k.mat.metal('base', 0x7b5ce0, { roughness: 0.3 }), chrome = k.mat.chrome('trim'), liquid = k.mat.glass('liquid', 0xa77bff, 0.5, { emissive: 0x6a2fd0, emissiveIntensity: 0.55 }),
      wax = k.mat.glow('wax', 0xff7a3d, 1.6);
    k.add(metal, k.lathe(k.round([[0, 0], [0.078, 0, 0.006], [0.074, 0.012, 0.004], [0.046, 0.125, 0.004], [0, 0.125]], 3), { seg: 40 }), { crease: 40 });
    k.add(chrome, k.band(0.044, 0.052, 0.012, { bevel: 0.004, seg: 40, at: [0, 0.128, 0] }));
    k.add(liquid, k.lathe(k.spline([[0, 0.13], [0.045, 0.132], [0.06, 0.2], [0.05, 0.28], [0.035, 0.33], [0, 0.332]], 20), { seg: 40 }), { crease: 80 });
    const n3 = k.noise3(5), blob = (r, at, sq = 1) => k.warp(k.sphere(r, { w: 20, h: 14 }), (x, y, z) => { const f = 0.85 + 0.3 * n3(x * 50 + at[1] * 9, y * 50, z * 50); return [at[0] + x * f, at[1] + y * f * sq, at[2] + z * f]; });
    // each blob is a part of its own (it moves about its middle)
    for (const [name, r, at, sq] of [['pool', 0.04, [0, 0.148, 0], 0.5], ['blob_big', 0.024, [0.012, 0.205, 0.006], 1.25], ['blob_mid', 0.017, [-0.014, 0.255, -0.004], 1],
      ['blob_top', 0.013, [0.006, 0.305, 0.004], 0.8]]) k.add(wax, blob(r, at, sq), { part: k.part(name, at) });
    k.add(metal, k.lathe(k.round([[0, 0.33], [0.037, 0.33], [0.024, 0.37, 0.008], [0, 0.372]], 3), { seg: 40 }), { crease: 40 });
  },
};
