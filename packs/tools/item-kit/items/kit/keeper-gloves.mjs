// SPDX-License-Identifier: Apache-2.0
// Keeper gloves: big padded keeper's gloves, lime green with four fat fingers, a thumb, a black latex palm, a navy
// cuff and a white strap with a lime star.
// Hands: the glove for the hand at +X, the origin at the middle of the hand, the forearm to -X, the palm down (-Y)
// (the apps mirror it for the other hand). Made round the default cast's ball hand (about 0.16 m across). In a match
// only the player in goal wears them.
export default {
  id: 'keeper-gloves', name: 'Keeper gloves', kind: 'wearable', slot: 'hands', rarity: 'rare', colour: '#7ddc1f', order: 13, themes: ['soccer'], keeper: true,
  description: 'Big padded gloves. Every save feels like a win.',
  icon: { yaw: 14, pitch: 58, fill: 0.82 },
  build(THREE, k) {
    const main = k.mat.satin('glove', 0x7ddc1f, { roughness: 0.55 }), latex = k.mat.rubber('latex', 0x23262d, { roughness: 0.75 }), cuff = k.mat.fabric('cuff', 0x1d2433), strap = k.mat.plastic('strap', 0xf7f5f0);
    // the back of the hand: a padded mitt round the ball hand (0.157 x 0.168 x 0.165 m on the default cast), the latex
    // palm under it
    k.add(main, k.sphere(0.094, { w: 30, h: 18, scale: [1.0, 0.98, 1.04], at: [0.002, 0.002, 0] }));
    k.add(latex, k.sphere(0.096, { w: 30, h: 8, theta0: Math.PI * 0.62, theta: Math.PI * 0.38, scale: [1.02, 0.98, 1.06], at: [0.002, 0.0, 0] }));
    // four fat fingers out of the far side, spread a little and curled down at the tips; the thumb out of the front
    for (let i = 0; i < 4; i++) {
      const z = -0.054 + i * 0.036, a = [0.054, 0.012, z * 0.96], b = [0.126 - Math.abs(i - 1.5) * 0.008, -0.012, z * 1.2];
      k.add(main, k.capsule(a, b, 0.021, { cap: 6, radial: 12 }));
      k.add(latex, k.capsule([a[0] + 0.004, a[1] - 0.009, a[2]], [b[0] + 0.002, b[1] - 0.009, b[2]], 0.017, { cap: 5, radial: 10 }));
    }
    k.add(main, k.capsule([0.01, -0.008, 0.08], [0.064, -0.022, 0.122], 0.023, { cap: 6, radial: 12 }));
    // a white swoosh on the back of the hand
    k.add(strap, k.sweep([[-0.048, 0.08, -0.054], [-0.006, 0.093, -0.01], [0.048, 0.084, 0.048]], (t) => 0.004 + 0.006 * Math.sin(t * Math.PI), { seg: 18, radial: 8, squash: 0.45, up: [0, 1, 0] }), { crease: 60 });
    // the cuff round the wrist, its strap and the star on it
    k.add(cuff, k.cyl(0.06, 0.07, { axis: 'x', rTop: 0.052, seg: 26, bevel: 0.01, at: [-0.112, 0, 0] }), { crease: 50 });
    k.add(strap, k.box([0.03, 0.128, 0.132], { r: 0.013, seg: 3, at: [-0.1, 0.002, 0] }), { crease: 50 });
    k.add(main, k.extrude(k.star(5, 0.017, 0.0075), 0.004, { bevel: 0.001, rot: [-Math.PI / 2, 0, 0], at: [-0.1, 0.068, 0] }), { crease: 30 });
  },
};
