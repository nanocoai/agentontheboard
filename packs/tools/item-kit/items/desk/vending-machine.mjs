// SPDX-License-Identifier: Apache-2.0
// Vending machine: a small red one with a window full of snacks, one of which got stuck on its way down. It stands on the floor beside
// the desk, 1.18 m tall. The light in it flickers a little (motion).
export default {
  id: 'vending-machine', name: 'Vending machine', kind: 'desk', place: 'floor', rarity: 'epic', colour: '#e8413a', order: 31, anchor: 'bottom',
  description: 'Takes the coin. Keeps the snack.',
  icon: { yaw: 24, pitch: 12 },
  motion: [{ material: 'light', prop: 'glow', wave: 'square', amp: 0.18, freq: 1.3 }, { node: 'stuck', prop: 'rotation.z', wave: 'sine', amp: 0.09, freq: 1.9 }],
  build(THREE, k) {
    const red = k.mat.gloss('red', 0xe23a34, { roughness: 0.22 }), dark = k.mat.satin('dark', 0x23262f, { roughness: 0.45 }), light = k.mat.glow('light', 0xfff3d6, 1.5), steel = k.mat.metal('steel', 0xc3c9d1), yellow = k.mat.gloss('yellow', 0xffc62e), blue = k.mat.gloss('blue', 0x3d86f5), green = k.mat.gloss('green', 0x45b868);
    const W = 0.66, H = 1.13, D = 0.5, Y = 0.05, F = D / 2, box = (m, w, h, d, x, y, z, r = 0) => k.add(m, k.box([w, h, d], r ? { r, seg: 1, at: [x, y, z] } : { at: [x, y, z] }), { crease: 40 }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(dark, k.cyl(0.025, 0.05, { seg: 10, at: [x * 0.27, 0.025, z * 0.19] }));
    // the body is a frame round the window
    box(red, W - 0.01, H - 0.01, 0.03, 0, Y + H / 2, -F + 0.017); for (const x of [-1, 1]) box(red, 0.04, H, D, x * (W / 2 - 0.02), Y + H / 2, 0, 0.016); box(red, W, 0.17, D, 0, Y + H - 0.085, 0, 0.016); box(red, W, 0.3, D, 0, Y + 0.15, 0, 0.016); box(red, 0.17, H - 0.4, 0.06, W / 2 - 0.115, Y + 0.62, F - 0.03, 0.012);
    box(light, W - 0.09, H - 0.44, 0.004, 0, Y + 0.63, -F + 0.034); box(light, W - 0.12, 0.012, 0.03, -0.04, Y + H - 0.176, F - 0.05); // the light in it
    // the name above: a light with three snacks
    box(light, W - 0.12, 0.1, 0.012, 0, Y + H - 0.082, F + 0.002); for (const [x, m] of [[-0.18, blue], [0, yellow], [0.18, green]]) k.add(m, k.cyl(0.03, 0.012, { axis: 'z', seg: 14, at: [x, Y + H - 0.082, F + 0.01] }), { crease: 40 });
    // four shelves with things to eat: bags and cans, the spirals before them. One bag got stuck and hangs askew between a shelf and the window
    const M = [yellow, blue, green, red], pow = (v, e) => Math.sign(v) * Math.abs(v) ** e, bag = (m, o, to = {}, dot = true) => { k.add(m, k.place(k.warp(k.sphere(1, { w: 10, h: 6 }), (X, Q, Z) => [0.038 * pow(X, 0.5), 0.054 * pow(Q, 0.5), 0.02 * Z]), o), { crease: 80, ...to }); if (dot) k.add(M[(M.indexOf(m) + 1) % 4], k.cyl(0.017, 0.004, { axis: 'z', seg: 6, at: [o.at[0], o.at[1], o.at[2] + 0.019] }), { crease: 40 }); };
    for (let r = 0; r < 4; r++) { const y = Y + 0.335 + r * 0.155; box(steel, 0.47, 0.01, 0.34, -0.065, y - 0.006, 0.0); box(dark, 0.47, 0.02, 0.008, -0.065, y - 0.006, 0.172);
      for (let c = 0; c < 5; c++) { const x = -0.255 + c * 0.095, m = M[(c * 3 + r) % 4]; if (r === 2 && c === 3) continue; if (r === 1 || r === 3 && c > 2) { k.add(m, k.cyl(0.03, 0.095, { seg: 9, at: [x, y + 0.0475, 0.12] }), { crease: 40 }); k.add(steel, k.cyl(0.024, 0.006, { seg: 7, at: [x, y + 0.098, 0.12] }), { crease: 40 }); } else bag(m, { rot: [-0.08, 0, 0], at: [x, y + 0.056, 0.125] }); k.add(steel, k.torus(0.034, 0.0024, { radial: 3, tubular: 8, axis: 'z', at: [x, y + 0.036, 0.166] }), { crease: 80 }); } }
    const S = k.part('stuck', [0.03, Y + 0.66, 0.2]); bag(yellow, { rot: [0.35, 0, 0.85], at: [0.03, Y + 0.605, 0.198] }, { part: S }, false);
    // what one presses: a small screen, nine keys, the slot, the flap below
    box(light, 0.1, 0.045, 0.006, W / 2 - 0.115, Y + 0.89, F + 0.003); for (let i = 0; i < 9; i++) box(steel, 0.024, 0.024, 0.01, W / 2 - 0.148 + (i % 3) * 0.033, Y + 0.815 - Math.floor(i / 3) * 0.033, F + 0.004); box(dark, 0.07, 0.06, 0.01, W / 2 - 0.115, Y + 0.66, F + 0.003); box(yellow, 0.008, 0.034, 0.012, W / 2 - 0.115, Y + 0.66, F + 0.005); box(dark, 0.42, 0.12, 0.014, -0.06, Y + 0.16, F + 0.002, 0.008); box(steel, 0.38, 0.018, 0.014, -0.06, Y + 0.21, F + 0.008);
  },
};
