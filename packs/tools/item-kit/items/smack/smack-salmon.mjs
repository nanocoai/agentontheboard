// SPDX-License-Identifier: Apache-2.0
// Salmon: a whole fish, held by its tail: a dark back with spots, a pink flank, a white belly, fins, a very surprised eye
// on each side and an open mouth.
// Smack anchor: the origin is the grip of the hand (just before the tail fin); the nose up along +Y, a flank to +Z.
export default {
  id: 'smack-salmon', name: 'Salmon', kind: 'wearable', slot: 'smack', rarity: 'rare', colour: '#ff8a72', order: 8, stats: { weight: 2, length: 0.5 },
  hit: { word: 'SPLAT!', debris: 'water', stars: 4, sound: 'splat' },
  description: 'Fresh catch, no try.',
  icon: { yaw: 180, pitch: 6, tilt: 30 },
  build(THREE, k) {
    const back = k.mat.gloss('back', 0x35607e, { roughness: 0.2 }), flank = k.mat.gloss('pink', 0xf5806a, { roughness: 0.2 }), belly = k.mat.gloss('whites', 0xf6f1ea, { roughness: 0.2 }), fin = k.mat.gloss('trim', 0xd9573f, { roughness: 0.3 }),
      ink = k.mat.gloss('ink', 0x16202c, { roughness: 0.15 }), mouth = k.mat.matte('mouth', 0x8e2f35);
    // how tall (x) and how thick (z) it is, from the tail (0) to the nose (1)
    const mix = (l, t) => { let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++; const [a, b] = [l[i], l[i + 1]], q = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), s = q * q * (3 - 2 * q); return a[1] + (b[1] - a[1]) * s; };
    const Y0 = -0.045, L = 0.6, H = (t) => mix([[0, 0.019], [0.12, 0.021], [0.45, 0.073], [0.66, 0.079], [0.86, 0.056], [0.97, 0.031], [1, 0.018]], t), W = (t) => mix([[0, 0.011], [0.12, 0.014], [0.5, 0.042], [0.72, 0.047], [0.9, 0.034], [1, 0.013]], t), bend = (t) => 0.02 * Math.sin(t * Math.PI);
    const skin = (a0, a1, nu, r = 0) => k.surface((u, v) => { const a = a0 + (a1 - a0) * u, t = v; return [bend(t) + Math.cos(a) * (H(t) + r), Y0 + L * t, Math.sin(a) * (W(t) + r)]; }, nu, 34, { flip: true });
    const D = Math.PI / 180; k.add(back, skin(-62 * D, 62 * D, 12), { crease: 80 }); k.add(belly, skin(128 * D, 232 * D, 10), { crease: 80 }); k.add(flank, skin(62 * D, 128 * D, 7), { crease: 80 }); k.add(flank, skin(232 * D, 298 * D, 7), { crease: 80 });
    // the open mouth: lips round a dark hole
    k.add(mouth, k.sphere(1, { w: 16, h: 10, scale: [0.02, 0.01, 0.012], at: [0, Y0 + L + 0.001, 0] }), { crease: 80 }); k.add(flank, k.torus(1, 0.32, { radial: 8, tubular: 24, scale: [0.02, 0.018, 0.0135], at: [0, Y0 + L, 0] }), { crease: 80 });
    // fins: one on the back, a small one behind it, two below, one on each flank, the tail
    const flat = (pts, at, rot = 0, d = 0.007) => k.add(fin, k.extrude(k.poly(k.round(pts, 4)), d, { bevel: 0.0026, rot: [0, 0, rot], at }), { crease: 45 });
    flat([[0, -0.05], [0.055, -0.035, 0.02], [0.03, 0.055, 0.02], [0, 0.07]], [0.082, 0.27, 0]); flat([[0, -0.012], [0.026, -0.018, 0.008], [0.012, 0.02, 0.006], [0, 0.024]], [0.05, 0.13, 0]);
    flat([[0, -0.03], [-0.045, -0.04, 0.015], [-0.02, 0.03, 0.01], [0, 0.035]], [-0.052, 0.21, 0]); flat([[0, -0.02], [-0.035, -0.03, 0.012], [-0.015, 0.022, 0.01], [0, 0.026]], [-0.034, 0.1, 0]);
    k.add(fin, k.extrude(k.poly(k.round([[-0.015, 0.03], [-0.075, -0.085, 0.02], [-0.045, -0.09, 0.012], [0, -0.05, 0.02], [0.045, -0.09, 0.012], [0.075, -0.085, 0.02], [0.015, 0.03]], 4)), 0.011, { bevel: 0.004, at: [0, Y0 - 0.02, 0] }), { crease: 45 });
    for (const s of [-1, 1]) {
      k.add(fin, k.sphere(1, { w: 14, h: 8, scale: [0.016, 0.04, 0.005], rot: [s * -0.5, 0, 0.7], at: [-0.012, 0.37, s * 0.052] }), { crease: 70 });
      // the gill, the eye: it has seen things
      k.add(fin, k.torus(0.034, 0.0032, { axis: 'z', radial: 6, tubular: 20, arc: Math.PI, rot: [0, 0, 0], scale: [1, 1, 1], at: [0.004, 0.42, s * 0.0405] }), { crease: 70 });
      k.add(belly, k.sphere(0.021, { w: 18, h: 12, scale: [1, 1, 0.7], at: [0.016, 0.488, s * 0.027] }), { crease: 70 }); k.add(ink, k.sphere(0.0105, { w: 14, h: 10, scale: [1, 1, 0.7], at: [0.017, 0.49, s * 0.038] }), { crease: 70 });
    }
    const rnd = k.rng(5); for (let i = 0; i < 26; i++) { const t = 0.2 + 0.62 * ((i + rnd() * 0.7) / 26), a = (rnd() * 2 - 1) * 74 * D, r = 0.0028 + rnd() * 0.0035; k.add(ink, k.sphere(1, { w: 6, h: 4, scale: [r, r * 1.15, r], at: [bend(t) + Math.cos(a) * (H(t) - r * 0.45), Y0 + L * t, Math.sin(a) * (W(t) - r * 0.45)] }), { crease: 70 }); }
  },
};
