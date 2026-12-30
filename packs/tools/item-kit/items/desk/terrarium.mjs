// SPDX-License-Identifier: Apache-2.0
// Terrarium: a round glass with hills of moss, stones, three small trees and a house with a light in its window. A few
// fireflies go up and down (motion).
export default {
  id: 'terrarium', name: 'Terrarium', kind: 'desk', place: 'desk', rarity: 'rare', colour: '#6fbf5a', order: 14, anchor: 'bottom',
  description: 'A small world. It builds without errors.',
  motion: [{ node: 'flies', prop: 'position.y', wave: 'sine', amp: 0.012, freq: 0.9 }, { material: 'fly', prop: 'glow', wave: 'sine', amp: 0.5, freq: 2.1 }],
  build(THREE, k) {
    const glass = k.mat.glass('glass', 0xe4f6f0, 0.16), moss = k.mat.matte('moss', 0x5f9c3f), soil = k.mat.matte('soil', 0x5a3d28), rock = k.mat.matte('rock', 0xb9b3a6), leaf = k.mat.satin('fern', 0x3f8a48, { roughness: 0.6 }), wall = k.mat.satin('bark', 0x9a6238, { roughness: 0.6 }), fly = k.mat.glow('fly', 0xffd66a, 3);
    const n = k.noise3(6), R = 0.12;
    // the glass: a wide bowl with a mouth, in two thin skins
    k.add(glass, k.lathe(k.spline([[0.05, 0.004], [0.1, 0.028], [R, 0.092], [0.108, 0.158], [0.07, 0.2], [0.058, 0.215], [0.066, 0.23]], 22), { seg: 30 }), { crease: 80 }); k.add(glass, k.torus(0.0655, 0.0034, { radial: 5, tubular: 28, at: [0, 0.23, 0] }), { crease: 80 });
    // stones, soil, moss
    k.add(rock, k.lathe(k.spline([[0, 0.006], [0.05, 0.0062], [0.098, 0.03], [0.1055, 0.042], [0, 0.043]], 10), { seg: 24 }), { crease: 60 }); k.add(soil, k.lathe(k.spline([[0.0, 0.041], [0.1045, 0.041], [0.1125, 0.062], [0, 0.064]], 7), { seg: 24 }), { crease: 60 });
    const hill = (x, z) => 0.062 + 0.034 * Math.exp(-((x + 0.03) ** 2 + (z + 0.02) ** 2) / 0.0016) + 0.02 * Math.exp(-((x - 0.045) ** 2 + (z - 0.01) ** 2) / 0.0012) + 0.006 * n(x * 60, 1, z * 60);
    k.add(moss, k.surface((u, v) => { const a = u * Math.PI * 2, r = v * 0.1115; const x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, hill(x, z) - (v > 0.93 ? 0.008 : 0), z]; }, 36, 11), { crease: 80 });
    for (const [x, z, r] of [[0.075, 0.045, 0.012], [0.062, 0.062, 0.008], [-0.078, 0.036, 0.014], [0.012, 0.078, 0.009]]) k.add(rock, k.warp(k.sphere(1, { w: 10, h: 7 }), (a, b, c) => { const q = 0.8 + 0.4 * n(a * 2 + x * 90, b * 2, c * 2); return [x + a * r * q, hill(x, z) + b * r * 0.75 * q, z + c * r * q]; }), { crease: 45 });
    // trees, a house
    for (const [x, z, h] of [[-0.052, -0.045, 0.062], [0.06, -0.03, 0.05], [0.034, -0.062, 0.07]]) { const y = hill(x, z) - 0.004; k.add(wall, k.cyl(0.0032, h * 0.5, { rTop: 0.002, seg: 7, at: [x, y + h * 0.25, z] })); for (let i = 0; i < 3; i++) k.add(leaf, k.cyl(0.0215 - i * 0.005, h * 0.42, { rTop: 0.0008, seg: 10, bevel: 0.0006, steps: 1, at: [x, y + h * (0.48 + i * 0.24), z] }), { crease: 40 }); }
    { const x = -0.022, z = 0.0, y = hill(x, z) - 0.006, put = (g) => { g.rotateY(0.35); g.translate(x, y, z); return g; }; k.add(wall, put(k.box([0.034, 0.024, 0.026], { at: [0, 0.012, 0] }))); k.add(rock, put(k.extrude(k.poly([[-0.023, 0.022], [0.023, 0.022], [0, 0.044]]), 0.034, { rot: [0, 0, 0] })), { crease: 20 }); for (const s of [-1, 1]) k.add(fly, put(k.box([0.007, 0.008, 0.002], { at: [s * 0.0085, 0.013, 0.0135] }))); k.add(rock, put(k.box([0.005, 0.014, 0.005], { at: [0.011, 0.041, -0.004] }))); }
    for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + 0.045 * ((i * 0.37) % 1), x = Math.cos(a) * r, z = Math.sin(a) * r, y = hill(x, z); for (let j = 0; j < 4; j++) { const b = j * 1.6 + i; k.add(leaf, k.sweep([[x, y - 0.002, z], [x + Math.cos(b) * 0.006, y + 0.011, z + Math.sin(b) * 0.006], [x + Math.cos(b) * 0.014, y + 0.012, z + Math.sin(b) * 0.014]], (t) => 0.0018 * (1 - t) + 0.0003, { seg: 4, radial: 3, caps: 'none' }), { crease: 80 }); } }
    const F = k.part('flies', [0, 0.14, 0]); for (const [x, y, z] of [[0.03, 0.142, 0.03], [-0.045, 0.13, 0.035], [0.055, 0.12, -0.012], [-0.012, 0.156, -0.02], [0.005, 0.128, 0.058]]) k.add(fly, k.sphere(0.0024, { w: 7, h: 5, at: [x, y, z] }), { part: F });
  },
};
