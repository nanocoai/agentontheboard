// SPDX-License-Identifier: Apache-2.0
// Newton's cradle: five steel balls on threads in a chrome frame on a walnut foot. First the left one swings, then the right
// one (motion), and the three in the middle say nothing.
export default {
  id: 'newtons-cradle', name: "Newton's cradle", kind: 'desk', place: 'desk', rarity: 'rare', colour: '#c8ccd3', order: 16, anchor: 'bottom',
  description: 'How one message travels through a team.',
  motion: [{ node: 'left', prop: 'rotation.z', wave: 'half', amp: -0.62, freq: 5.2, power: 1 }, { node: 'right', prop: 'rotation.z', wave: 'half', amp: 0.62, freq: 5.2, phase: 3.14159, power: 1 }],
  build(THREE, k) {
    const chrome = k.mat.chrome('chrome', 0xdfe3e9), ball = k.mat.metal('ball-steel', 0xc3c9d2, { roughness: 0.1 }), wood = k.mat.wood('walnut', 0x6e4226, { roughness: 0.4 }), line = k.mat.satin('thread', 0xe9ecef, { roughness: 0.6 });
    const W = 0.2, D = 0.11, H = 0.2, r = 0.0165, y = 0.062, top = H;
    k.add(wood, k.box([W + 0.03, 0.024, D + 0.03], { r: 0.007, seg: 2, at: [0, 0.012, 0] }), { crease: 40 }); k.add(chrome, k.box([W + 0.012, 0.0024, D + 0.012], { at: [0, 0.025, 0] }));
    for (const z of [-1, 1]) k.add(chrome, k.sweep([[-W / 2, 0.02, z * D / 2], [-W / 2, H - 0.03, z * D / 2], [-W / 2 + 0.014, H - 0.004, z * D / 2], [-W / 2 + 0.034, H, z * D / 2], [W / 2 - 0.034, H, z * D / 2], [W / 2 - 0.014, H - 0.004, z * D / 2], [W / 2, H - 0.03, z * D / 2], [W / 2, 0.02, z * D / 2]], 0.0042, { seg: 40, radial: 8 }), { crease: 80 });
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * r * 2.01, part = i === 0 ? k.part('left', [x, top, 0]) : i === 4 ? k.part('right', [x, top, 0]) : undefined;
      k.add(ball, k.sphere(r, { w: 20, h: 14, at: [x, y, 0] }), { crease: 80, part }); for (const z of [-1, 1]) k.add(i === 0 || i === 4 ? ball : line, k.sweep([[x, y + r * 0.8, 0], [x, top, z * D / 2]], 0.0007, { seg: 1, radial: 4, caps: 'none' }), { crease: 80, part });
    }
  },
};
