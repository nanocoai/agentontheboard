// SPDX-License-Identifier: Apache-2.0
// Frying pan: a black non-stick pan with a steel rim, a flecked stone coating inside, held by its long oak handle
// with a steel collar, rivets and a hanging ring. The flat bottom faces +Z (it does the smacking).
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-pan', name: 'Frying pan', kind: 'wearable', slot: 'smack', rarity: 'rare', colour: '#2b2f3a', order: 3, stats: { weight: 3, length: 0.43 },
  hit: { word: 'BONNNG!', debris: 'sparks', stars: 5, sound: 'clang' },
  description: 'Cast-iron confidence. Makes a satisfying bong.',
  icon: { yaw: 158, pitch: 18, tilt: 24 }, // the inside shows best
  build(THREE, k) {
    const pan = k.mat.satin('pan', 0x26292f, { roughness: 0.42, metalness: 0.3 }), inner = k.mat.matte('stone', 0x3a3d44, { roughness: 0.7 }), steel = k.mat.metal('steel', 0xc5cad2, { roughness: 0.25 }),
      oak = k.mat.wood('handle', 0xb07a45, { roughness: 0.5 }), fleck = k.mat.matte('fleck', 0x6e727b, { roughness: 0.75 });
    const R = 0.14, C = [0, 0.37, 0]; // the pan's middle; its axis along Z, the bottom at +Z
    // the pan: a shallow lathe turned so its bottom faces +Z
    const body = k.lathe(k.round([[0, -0.004], [R - 0.03, -0.004, 0.02], [R, 0.046, 0.006], [R - 0.008, 0.048], [R - 0.036, 0.003, 0.02], [0, 0.003]], 4), { seg: 48 });
    body.rotateX(-Math.PI / 2); body.translate(C[0], C[1], C[2] + 0.022); k.add(pan, body, { crease: 50 }); // the open side faces -Z
    k.add(inner, k.cyl(R - 0.04, 0.002, { seg: 40, axis: 'z', at: [C[0], C[1], C[2] + 0.0245 - 0.004] }));
    k.add(steel, k.torus(R - 0.004, 0.0045, { axis: 'z', radial: 8, tubular: 64, at: [C[0], C[1], C[2] - 0.026] }));
    for (let i = 0; i < 40; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 40) * (R - 0.05); k.add(fleck, k.sphere(0.0016, { w: 6, h: 4, scale: [1, 1, 0.3], at: [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, C[2] + 0.0187] })); } // stone flecks
    // the handle: a steel collar and rivets at the pan, an oak grip, a ring at the end
    k.add(steel, k.sweep([[0, C[1] - R + 0.015, 0.0], [0, C[1] - R - 0.04, -0.004], [0, 0.17, -0.006]], 0.012, { seg: 8, radial: 10, squash: 0.6, caps: 'flat' }), { crease: 50 });
    for (const y of [C[1] - R + 0.005, C[1] - R - 0.022]) k.add(steel, k.sphere(0.007, { w: 10, h: 6, scale: [1, 1, 0.6], at: [0, y, 0.004] }));
    k.add(oak, k.lathe(k.round([[0, 0], [0.017, 0, 0.006], [0.02, 0.1, 0.03], [0.016, 0.26, 0.01], [0, 0.262]], 3), { seg: 20, scale: [1, 1, 0.75], at: [0, -0.09, -0.006] }), { crease: 50 });
    k.add(steel, k.torus(0.018, 0.0035, { axis: 'z', radial: 6, tubular: 20, at: [0, -0.098, -0.006] }));
  },
};
