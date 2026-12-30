// SPDX-License-Identifier: Apache-2.0
// Baguette: a long golden loaf with five scores across its crust, held by the paper it was sold in.
// Smack anchor: the origin is the grip of the hand; the loaf along +Y, the striking end up, its scores to +Z.
export default {
  id: 'smack-baguette', name: 'Baguette', kind: 'wearable', slot: 'smack', rarity: 'common', colour: '#d9963f', order: 6, stats: { weight: 2, length: 0.58 },
  hit: { word: 'CRUNCH!', debris: 'crumbs', stars: 3, sound: 'crunch' },
  description: 'Fresh on Monday. It is Friday.',
  build(THREE, k) {
    const crust = k.mat.satin('crust', 0xb9702a, { roughness: 0.52 }), ear = k.mat.satin('ear', 0x8a4a18, { roughness: 0.6 }), crumb = k.mat.matte('crumb', 0xf2d9a4, { roughness: 0.85 }), paper = k.mat.matte('bag-paper', 0xf5f0e4),
      stripe = k.mat.satin('stripe', 0x2f62b8, { roughness: 0.6 });
    const A = -0.1, B = 0.62, at = (t) => [0.012 * Math.sin(t * 3.1), A + (B - A) * t, 0.014 * Math.sin(t * 2.6 + 0.4)], R = (t) => 0.048 * Math.pow(1 - Math.pow(Math.abs(2 * t - 1), 5), 0.5) * (1 + 0.035 * Math.sin(t * 34)) + 0.002;
    k.add(crust, k.sweep(Array.from({ length: 13 }, (_, i) => at(i / 12)), R, { seg: 46, radial: 18, up: [0, 0, 1] }), { crease: 70 });
    // the scores: pale crumb that burst open, on one side of each a dark lip of crust
    for (let i = 0; i < 5; i++) {
      const t = 0.3 + i * 0.145, [x, y, z] = at(t), r = R(t);
      k.add(crumb, k.sphere(1, { w: 16, h: 8, scale: [0.0135, 0.058, 0.012], rot: [0, 0, 0.62], at: [x, y, z + r - 0.005] }), { crease: 70 });
      k.add(ear, k.sweep([[-0.03, 0.036], [-0.004, 0.012], [0.026, -0.034]].map(([u, v], j) => [x + u + 0.012, y + v + 0.014, z + Math.sqrt(Math.max(0, r * r - (u + 0.012) ** 2)) + (j === 1 ? 0.007 : 0.001)]), (s) => 0.0018 + 0.0065 * Math.sin(Math.PI * s), { seg: 10, radial: 7, squash: 0.6 }), { crease: 70 });
    }
    // the paper round the end one holds: open at the top with a torn edge, twisted shut below
    const bag = k.lathe(k.round([[0, -0.165], [0.014, -0.16], [0.02, -0.135, 0.01], [0.05, -0.105, 0.02], [0.054, 0.06], [0.051, 0.06], [0.046, -0.095]], 3), { seg: 30 });
    k.add(paper, k.warp(bag, (x, y, z) => { const a = Math.atan2(z, x); return y > 0.05 ? [x * 1.06, y + 0.012 * Math.sin(a * 5) + 0.008 * Math.sin(a * 11 + 1), z * 1.06] : [x * (1 + 0.05 * Math.sin(a * 7)), y, z * (1 + 0.05 * Math.sin(a * 7))]; }), { crease: 40 });
    for (const y of [-0.07, -0.05, 0.02]) k.add(stripe, k.warp(k.band(0.052, 0.0555, y > 0 ? 0.012 : 0.007, { seg: 30, at: [0, y, 0] }), (x, h, z) => { const a = Math.atan2(z, x), q = 1 + 0.05 * Math.sin(a * 7); return [x * q, h, z * q]; }), { crease: 50 });
  },
};
