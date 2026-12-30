// SPDX-License-Identifier: Apache-2.0
// Chef's hat: a stiff white band and a high, pleated top. Somebody left dinner on it: noodles, a meatball, a leaf of basil.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'chef-hat', name: 'Chef hat', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#f7f3ea', order: 20,
  description: 'Copy and pasta.',
  build(THREE, k) {
    const cloth = k.mat.fabric('cloth', 0xfbf8f1, { roughness: 0.92 }), band = k.mat.fabric('band', 0xefe8da, { roughness: 0.9 }), pasta = k.mat.satin('pasta', 0xf3c95c, { roughness: 0.42 }), meat = k.mat.satin('meatball', 0x84482a, { roughness: 0.6 }), sauce = k.mat.gloss('sauce', 0xd63a26), leaf = k.mat.satin('basil', 0x3f9a45);
    const Y0 = -0.0875, R0 = 0.192, TOP = Y0 + 0.36;
    k.add(band, k.lathe(k.round([[R0, Y0], [R0 + 0.013, Y0, 0.005], [R0 + 0.016, Y0 + 0.13, 0.006], [R0 - 0.004, Y0 + 0.133]], 3), { seg: 56 }), { crease: 50 });
    k.add(band, k.lathe([[R0, Y0], [R0 - 0.002, Y0 + 0.13]].reverse(), { seg: 32 }), { crease: 50 });
    // the top: narrow folds that begin at the band and get lost on the way up
    const top = k.lathe(k.spline([[R0 + 0.006, Y0 + 0.12], [0.232, Y0 + 0.16], [0.272, Y0 + 0.225], [0.262, Y0 + 0.3], [0.17, TOP - 0.004], [0, TOP]], 18), { seg: 72 });
    k.warp(top, (x, y, z) => { const a = Math.atan2(z, x), h = Math.min(1, Math.max(0, (y - Y0 - 0.12) / 0.24)), w = Math.sin(Math.min(1, h * 1.15) * Math.PI), q = 1 + 0.05 * w * Math.cos(a * 17) + 0.03 * w * Math.sin(a * 5 + 1); return [x * q, y + 0.012 * h * Math.sin(a * 3 + 0.6) * Math.hypot(x, z) / 0.25, z * q]; });
    k.add(cloth, top, { crease: 80 });
    // dinner: it hangs down on one side
    const rnd = k.rng(5); for (let i = 0; i < 8; i++) { const a = 0.75 + (i / 7) * 0.95 + rnd() * 0.08, c = Math.cos(a), s = Math.sin(a), low = Y0 + 0.02 + rnd() * 0.11, b = a + 1.6 + rnd(); k.add(pasta, k.sweep([[Math.cos(b) * 0.07, TOP + 0.002, Math.sin(b) * 0.07], [c * 0.1, TOP + 0.012, s * 0.1], [c * 0.21, TOP - 0.018, s * 0.21], [c * 0.287, Y0 + 0.27, s * 0.287], [c * 0.29, Y0 + 0.19, s * 0.29], [c * (0.262 + rnd() * 0.02), low, s * (0.262 + rnd() * 0.02)]], 0.0066, { seg: 22, radial: 6 }), { crease: 80 }); }
    for (const [r, y, t] of [[0.062, 0.012, 0.15], [0.05, 0.02, -0.2]]) k.add(pasta, k.torus(r, 0.0068, { radial: 6, tubular: 22, rot: [t, 0, t], at: [0.02, TOP + y, 0.06] }), { crease: 80 });
    const ball = k.sphere(0.047, { w: 14, h: 10 }), n3 = k.noise3(2); k.warp(ball, (x, y, z) => { const f = 0.88 + 0.22 * n3(x * 60 + 5, y * 60 + 5, z * 60 + 5); return [x * f, y * f, z * f]; }); k.add(meat, k.place(ball, { at: [0.02, TOP + 0.046, 0.06] }), { crease: 80 });
    const drip = k.sphere(0.051, { w: 20, h: 6, theta: 1.25 }); k.warp(drip, (x, y, z) => { const a = Math.atan2(z, x), low = y < 0.03 ? 0.012 * Math.sin(a * 4) + 0.006 * Math.sin(a * 7 + 1) : 0; return [x, y + low, z]; }); k.add(sauce, k.place(drip, { at: [0.02, TOP + 0.045, 0.06] }), { crease: 80 });
    k.add(leaf, k.extrude(k.poly(k.round([[0, 0], [0.016, 0.02, 0.012], [0, 0.052], [-0.016, 0.02, 0.012], [0, 0]], 4)), 0.003, { bevel: 0.001, scale: 1.15, rot: [-1.25, 0.2, 0.5], at: [0.03, TOP + 0.093, 0.075] }), { crease: 50 });
  },
};
