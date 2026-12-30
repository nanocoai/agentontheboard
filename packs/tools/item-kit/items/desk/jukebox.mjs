// SPDX-License-Identifier: Apache-2.0
// Jukebox: a round-topped jukebox with tubes of coloured light, a window on a record that turns, and a list of songs that nobody can
// change. It stands on the floor beside the desk, 1.19 m tall (motion: the colours go round, the record turns).
export default {
  id: 'jukebox', name: 'Jukebox', kind: 'desk', place: 'floor', rarity: 'legendary', colour: '#ff9a3d', order: 33, anchor: 'bottom',
  description: 'Knows one song. It is the build.',
  icon: { yaw: 20, pitch: 10 },
  motion: [{ node: 'record', prop: 'rotation.y', wave: 'line', freq: 2.6 }, { material: 'tube', prop: 'hue', wave: 'line', freq: 0.05 }, { material: 'tube2', prop: 'hue', wave: 'line', freq: 0.05 }, { material: 'warm', prop: 'glow', wave: 'sine', amp: 0.2, freq: 2.4 }],
  build(THREE, k) {
    const wood = k.mat.gloss('wood', 0x7a3b1e, { roughness: 0.25 }), chrome = k.mat.chrome('chrome'), tube = k.mat.glow('tube', 0xff5a3d, 1.9), tube2 = k.mat.glow('tube2', 0xffd23f, 1.8), warm = k.mat.glow('warm', 0xffe2a8, 1.4), black = k.mat.gloss('record', 0x17181e, { roughness: 0.2 }), red = k.mat.gloss('red', 0xd8302c), dark = k.mat.satin('grille', 0x3a2418);
    const arch = (w, h, n = 22) => { const r = w / 2, p = [[-r, 0], [-r, h - r]]; for (let i = 1; i < n; i++) { const a = Math.PI - (i / n) * Math.PI; p.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); } p.push([r, h - r], [r, 0]); return p; }, path = (w, h, y, z) => arch(w, h).map(([x, q]) => [x, y + q, z]);
    k.add(wood, k.extrude(k.poly([...arch(0.72, 1.14), [-0.36, 0]]), 0.4, { bevel: 0.02, bevelSeg: 2, at: [0, 0.05, -0.02] }), { crease: 50 }); k.add(dark, k.box([0.68, 0.06, 0.4], { r: 0.012, seg: 1, at: [0, 0.03, -0.02] }), { crease: 40 });
    // tubes of light along the edge, held by rings of chrome
    for (const [w, h, m, z, r] of [[0.62, 1.075, tube, 0.2, 0.026], [0.51, 1.02, tube2, 0.205, 0.02]]) k.add(m, k.sweep(path(w, h - 0.06, 0.1, z), r, { seg: 36, radial: 7 }), { crease: 80 }); k.add(chrome, k.sweep(path(0.565, 0.99, 0.1, 0.206), 0.008, { seg: 34, radial: 5 }), { crease: 80 }); k.add(chrome, k.sweep(path(0.69, 1.05, 0.1, 0.196), 0.009, { seg: 34, radial: 5 }), { crease: 80 });
    for (const x of [-1, 1]) for (const y of [0.13, 0.42, 0.72]) k.add(chrome, k.box([0.15, 0.03, 0.05], { r: 0.01, seg: 1, at: [x * 0.285, y, 0.205] }), { crease: 40 });
    // the window: light behind, the record on its plate, the arm
    k.add(warm, k.extrude(k.poly([...arch(0.44, 0.39), [-0.22, 0]]), 0.012, { bevel: 0, at: [0, 0.67, 0.182] }), { crease: 40 }); const R = k.part('record', [0, 0.74, 0.27]); k.add(chrome, k.cyl(0.165, 0.014, { seg: 40, at: [0, 0.72, 0.27] }), { crease: 40 }); k.add(black, k.cyl(0.155, 0.009, { seg: 44, at: [0, 0.74, 0.27] }), { crease: 40, part: R }); k.add(red, k.cyl(0.05, 0.011, { seg: 24, at: [0, 0.74, 0.27] }), { crease: 40, part: R }); k.add(black, k.box([0.04, 0.0125, 0.014], { at: [0.024, 0.74, 0.27] }), { part: R }); for (const r of [0.085, 0.125]) k.add(chrome, k.torus(r, 0.0011, { radial: 3, tubular: 26, at: [0, 0.7452, 0.27] }), { crease: 80 });
    k.add(chrome, k.sweep([[0.18, 0.72, 0.21], [0.18, 0.79, 0.21], [0.13, 0.785, 0.25], [0.075, 0.757, 0.3]], 0.0065, { seg: 18, radial: 7 }), { crease: 80 });
    k.add(chrome, k.box([0.47, 0.03, 0.2], { r: 0.012, seg: 1, at: [0, 0.69, 0.27] }), { crease: 40 });
    // the songs: ten lines that all say the same, and as many keys
    const board = 0.42, tilt = (y, z) => [0, 0.6 + y, 0.262 - y * 0.75 + z]; k.add(warm, k.box([0.44, 0.13, 0.012], { rot: [-0.65, 0, 0], at: tilt(0, 0) }), { crease: 40 }); for (let i = 0; i < 10; i++) { const [, y, z] = tilt(0.034 - Math.floor(i / 2) * 0.0185, 0.009); k.add(i % 4 === 1 ? tube : dark, k.box([0.17, 0.006, 0.003], { rot: [-0.65, 0, 0], at: [(i % 2 ? 1 : -1) * 0.105, y, z] })); } for (let i = 0; i < 10; i++) k.add(i % 3 ? chrome : tube, k.box([0.03, 0.016, 0.022], { at: [-board / 2 + 0.012 + i * 0.044, 0.52, 0.31] }), { crease: 40 }); k.add(wood, k.box([0.48, 0.05, 0.13], { r: 0.014, seg: 1, at: [0, 0.495, 0.25] }), { crease: 40 });
    // the grille with a sun of chrome, and bubbles in the pillars
    k.add(dark, k.box([0.44, 0.36, 0.02], { r: 0.008, seg: 1, at: [0, 0.27, 0.19] }), { crease: 40 }); for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + (i / 8) * 0.8); k.add(chrome, k.sweep([[Math.cos(a) * 0.05, 0.12 + Math.sin(a) * 0.05, 0.205], [Math.cos(a) * 0.2, 0.12 + Math.sin(a) * 0.3, 0.205]], 0.006, { seg: 2, radial: 6 }), { crease: 60 }); } k.add(tube, k.sphere(1, { w: 18, h: 8, scale: [0.045, 0.045, 0.016], at: [0, 0.12, 0.205] }), { crease: 80 });
    const rnd = k.rng(4); for (const x of [-1, 1]) for (let i = 0; i < 8; i++) k.add(warm, k.sphere(0.006 + rnd() * 0.004, { w: 6, h: 4, at: [x * 0.31 + (rnd() - 0.5) * 0.02, 0.16 + i * 0.07, 0.226] }), { crease: 80 });
  },
};
