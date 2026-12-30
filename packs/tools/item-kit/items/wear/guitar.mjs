// SPDX-License-Identifier: Apache-2.0
// Guitar: an electric guitar in red and cream, worn on the back with its neck up to the left. Six strings, one of them new.
// Back anchor: the origin is the middle of the back at the shoulders; the guitar hangs below it, out to -Z.
export default {
  id: 'guitar', name: 'Guitar', kind: 'wearable', slot: 'back', rarity: 'rare', colour: '#d8362f', order: 27,
  description: 'Three chords and a stack trace.',
  build(THREE, k) {
    const red = k.mat.gloss('body', 0xd8332c), cream = k.mat.satin('guard', 0xfbf3e0, { roughness: 0.35 }), wood = k.mat.wood('neck', 0xc99257), dark = k.mat.wood('board', 0x4a2a1c, { roughness: 0.4 }), steel = k.mat.chrome('steel', 0xdfe4ea), black = k.mat.gloss('black', 0x1c1d22), inlay = k.mat.gloss('inlay', 0xf4efe2);
    const T = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.PI, 0.56)).setPosition(-0.09, -0.32, -0.024), add = (m, g, o) => k.add(m, g.applyMatrix4(T), o); // made upright and looking to +Z, then laid on the back
    // the body: two horns above, a waist, a round end
    const line = k.spline([[0, -0.2], [0.115, -0.185], [0.168, -0.1], [0.14, -0.005], [0.128, 0.06], [0.165, 0.125], [0.13, 0.185], [0.085, 0.158], [0.055, 0.105], [0, 0.092], [-0.055, 0.105], [-0.085, 0.176], [-0.14, 0.222], [-0.172, 0.15], [-0.132, 0.055], [-0.148, -0.02], [-0.17, -0.105], [-0.115, -0.186], [0, -0.2]], 64);
    add(red, k.extrude(k.poly(line), 0.046, { bevel: 0.013, bevelSeg: 3 }), { crease: 60 });
    add(cream, k.extrude(k.poly(k.spline([[0.03, 0.082], [0.09, 0.115], [0.115, 0.05], [0.092, -0.02], [0.108, -0.1], [0.055, -0.135], [0.02, -0.07], [-0.045, -0.045], [-0.05, 0.05], [-0.04, 0.085], [0.03, 0.082]], 44)), 0.005, { bevel: 0.0015, at: [0, 0, 0.0245] }), { crease: 50 });
    for (const y of [0.05, 0.0, -0.05]) { add(black, k.box([0.084, 0.022, 0.012], { r: 0.006, seg: 1, at: [0, y, 0.031] }), { crease: 50 }); for (let i = 0; i < 6; i++) add(steel, k.cyl(0.0032, 0.003, { axis: 'z', seg: 5, at: [-0.028 + i * 0.0112, y, 0.038] })); }
    add(steel, k.box([0.086, 0.03, 0.014], { r: 0.004, seg: 2, at: [0, -0.108, 0.032] }), { crease: 50 }); for (const [x, y] of [[0.088, -0.055], [0.088, -0.088], [0.072, -0.117]]) add(cream, k.cyl(0.0115, 0.013, { rTop: 0.0095, axis: 'z', seg: 14, at: [x, y, 0.036] }), { crease: 40 });
    // neck, frets, dots, head with its pegs
    add(wood, k.box([0.052, 0.47, 0.024], { r: 0.009, seg: 2, at: [0, 0.29, 0.02] }), { crease: 50 }); add(dark, k.box([0.053, 0.455, 0.008], { r: 0.003, seg: 1, at: [0, 0.28, 0.034] }), { crease: 50 }); for (let i = 0; i < 13; i++) { const y = 0.505 - 0.45 * (1 - Math.pow(2, -i / 9)) * 1.35; if (y > 0.07) add(steel, k.box([0.052, 0.0022, 0.0022], { at: [0, y, 0.0385] })); if ([3, 5, 7, 9].includes(i)) add(inlay, k.cyl(0.0048, 0.001, { axis: 'z', seg: 10, at: [0, y + 0.013, 0.0383] })); }
    add(wood, k.extrude(k.poly(k.round([[-0.03, 0.51], [0.03, 0.51], [0.036, 0.55, 0.01], [0.052, 0.62, 0.016], [0.02, 0.655, 0.02], [-0.036, 0.64, 0.016], [-0.034, 0.57, 0.01], [-0.03, 0.51]], 4)), 0.016, { bevel: 0.003, at: [0, 0, 0.018] }), { crease: 50 });
    for (let i = 0; i < 6; i++) { const y = 0.543 + i * 0.0165; add(steel, k.cyl(0.004, 0.012, { axis: 'z', seg: 8, at: [-0.02 + i * 0.007, y, 0.031] })); add(cream, k.box([0.017, 0.0085, 0.008], { at: [-0.05 - i * 0.0006, y, 0.018] }), { crease: 50 }); }
    for (let i = 0; i < 6; i++) { const x = -0.02 + i * 0.008; add(steel, k.sweep([[x * 1.25, -0.105, 0.0405], [x, 0.505, 0.0405], [-0.02 + i * 0.007, 0.543 + i * 0.0165, 0.035]], 0.0008 + (5 - i) * 0.00014, { seg: 4, radial: 4 }), { crease: 80 }); }
  },
};
