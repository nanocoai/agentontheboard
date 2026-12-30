// SPDX-License-Identifier: Apache-2.0
// Gaming PC: a black tower with a side of glass; one sees the board, the cooler, a card far too big, and pipes with something in them
// that glows. Three fans turn in front (motion). It stands on the floor beside the desk.
export default {
  id: 'gaming-pc', name: 'Gaming PC', kind: 'desk', place: 'floor', rarity: 'epic', colour: '#ff3fa8', order: 30, anchor: 'bottom',
  description: 'The tests fail twice as fast.',
  icon: { yaw: 34, pitch: 14 },
  motion: [{ node: 'fan0', prop: 'rotation.z', wave: 'line', freq: 9 }, { node: 'fan1', prop: 'rotation.z', wave: 'line', freq: 8 }, { node: 'fan2', prop: 'rotation.z', wave: 'line', freq: 10 }, { material: 'pink', prop: 'hue', wave: 'line', freq: 0.08 }, { material: 'blue', prop: 'hue', wave: 'line', freq: 0.08 }],
  build(THREE, k) {
    const body = k.mat.satin('case', 0x1b1d26, { roughness: 0.38 }), dark = k.mat.satin('dark', 0x0d0e14, { roughness: 0.6 }), pink = k.mat.glow('pink', 0xff3fa8, 2), blue = k.mat.glow('blue', 0x39c8ff, 2), steel = k.mat.metal('steel', 0xaeb6c2), glass = k.mat.glass('glass', 0x9fd4ff, 0.16);
    const W = 0.36, H = 0.8, D = 0.62, Y = 0.05, side = W / 2; // the side of glass is at +X
    k.add(body, k.box([W, 0.03, D], { r: 0.012, seg: 1, at: [0, Y + 0.015, 0] }), { crease: 40 }); k.add(body, k.box([W, 0.03, D], { r: 0.012, seg: 1, at: [0, Y + H - 0.015, 0] }), { crease: 40 }); k.add(body, k.box([0.02, H - 0.03, D], { r: 0.008, seg: 1, at: [-side + 0.01, Y + H / 2, 0] }), { crease: 40 }); k.add(body, k.box([W, H - 0.03, 0.02], { at: [0, Y + H / 2, -D / 2 + 0.012] })); for (const x of [-1, 1]) k.add(body, k.box([0.03, H - 0.04, 0.03], { r: 0.008, seg: 1, at: [x * (side - 0.016), Y + H / 2, D / 2 - 0.016] }), { crease: 40 });
    k.add(glass, k.box([0.006, H - 0.06, D - 0.03], { at: [side - 0.004, Y + H / 2, 0] })); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(dark, k.cyl(0.03, 0.05, { rTop: 0.022, seg: 12, at: [x * 0.13, 0.025, z * 0.24] }), { crease: 40 });
    // the front: a frame and three fans one over the other
    k.add(dark, k.box([W - 0.05, H - 0.06, 0.012], { at: [0, Y + H / 2, D / 2 - 0.05] }));
    for (let i = 0; i < 3; i++) { const y = Y + 0.155 + i * 0.245, z = D / 2 - 0.014, P = k.part('fan' + i, [0, y, z]); k.add(i % 2 ? blue : pink, k.torus(0.108, 0.0085, { radial: 6, tubular: 34, axis: 'z', at: [0, y, z + 0.004] }), { crease: 80 }); k.add(steel, k.cyl(0.026, 0.022, { axis: 'z', seg: 16, at: [0, y, z] }), { crease: 40, part: P }); for (let b = 0; b < 7; b++) { const a = (b / 7) * Math.PI * 2, s = k.slab((u, v) => { const r = 0.022 + u * 0.08, w = (v - 0.5) * (0.5 + u * 0.35), q = a + w; return [Math.cos(q) * r, y + Math.sin(q) * r, z + w * 0.03]; }, 3, 2, 0.003); for (const g of [s.front, s.back]) k.add(steel, g, { crease: 60, part: P }); } }
    // inside, seen through the glass: the board with its small parts, the cooler, memory, the card, the pipes
    k.add(dark, k.box([0.008, 0.5, 0.42], { at: [-side + 0.03, Y + 0.5, -0.06] })); k.add(body, k.cyl(0.052, 0.05, { axis: 'x', seg: 24, at: [-side + 0.06, Y + 0.58, -0.08] }), { crease: 40 }); k.add(blue, k.torus(0.043, 0.006, { radial: 6, tubular: 28, axis: 'x', at: [-side + 0.087, Y + 0.58, -0.08] }), { crease: 80 });
    for (let i = 0; i < 4; i++) { k.add(dark, k.box([0.05, 0.17, 0.012], { at: [-side + 0.06, Y + 0.6, 0.035 + i * 0.026] })); k.add(i % 2 ? pink : blue, k.box([0.052, 0.012, 0.013], { at: [-side + 0.061, Y + 0.69, 0.035 + i * 0.026] })); }
    k.add(body, k.box([0.16, 0.055, 0.44], { r: 0.012, seg: 1, at: [-0.05, Y + 0.37, -0.03] }), { crease: 40 }); k.add(pink, k.box([0.004, 0.012, 0.36], { at: [0.031, Y + 0.375, -0.03] })); for (const z of [-0.15, 0.0, 0.13]) k.add(blue, k.cyl(0.045, 0.006, { seg: 18, at: [-0.05, Y + 0.341, z] }), { crease: 40 });
    k.add(body, k.box([W - 0.05, 0.16, D - 0.1], { r: 0.006, seg: 1, at: [-0.008, Y + 0.115, -0.03] }), { crease: 40 }); k.add(blue, k.box([0.003, 0.07, 0.07], { rot: [0.785, 0, 0], at: [side - 0.03, Y + 0.115, 0.05] }));
    for (const [z, m, h] of [[-0.12, pink, 0.71], [-0.045, blue, 0.69]]) k.add(m, k.sweep([[-side + 0.085, Y + 0.6, z + 0.01], [-0.02, Y + 0.62, z], [0.02, Y + h, z - 0.01], [0.02, Y + h + 0.02, z + 0.12], [0.02, Y + h, 0.22]], 0.0085, { seg: 26, radial: 7 }), { crease: 80 }); k.add(dark, k.box([0.12, 0.42, 0.03], { r: 0.006, seg: 1, at: [0.02, Y + 0.56, 0.235] }), { crease: 40 });
  },
};
