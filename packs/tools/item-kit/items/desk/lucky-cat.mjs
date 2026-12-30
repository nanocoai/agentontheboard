// SPDX-License-Identifier: Apache-2.0
// Lucky cat: a round white cat of porcelain with a red collar and a golden bell. It holds a coin with a tick on it, and waves (motion).
export default {
  id: 'lucky-cat', name: 'Lucky cat', kind: 'desk', place: 'desk', rarity: 'rare', colour: '#ffd23f', order: 17, anchor: 'bottom',
  description: 'Waves at every green build. And at all others.',
  motion: [{ node: 'arm', prop: 'rotation.x', wave: 'sine', base: -0.12, amp: 0.42, freq: 3.1 }],
  build(THREE, k) {
    const white = k.mat.ceramic('white', 0xfbf7ef, { roughness: 0.16 }), red = k.mat.gloss('red', 0xd8332c, { roughness: 0.2 }), gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.2 }), ink = k.mat.gloss('ink', 0x2a2028, { roughness: 0.25 }), pink = k.mat.gloss('pink', 0xff9aa8, { roughness: 0.3 }), green = k.mat.satin('leaf', 0x2f9a56, { roughness: 0.4 });
    // body and head
    k.add(red, k.lathe(k.round([[0, 0], [0.062, 0, 0.005], [0.064, 0.012, 0.005], [0, 0.014]], 3), { seg: 32 }), { crease: 50 });
    k.add(white, k.lathe(k.spline([[0, 0.012], [0.048, 0.013], [0.063, 0.04], [0.058, 0.08], [0.043, 0.112], [0, 0.125]], 18), { seg: 26, scale: [1, 1, 0.92] }), { crease: 80 }); k.add(white, k.sphere(0.057, { w: 26, h: 16, scale: [1.1, 0.88, 0.95], at: [0, 0.153, 0.002] }), { crease: 80 });
    for (const s of [-1, 1]) {
      const ear = (m, q, z) => k.add(m, k.cyl(0.021 * q, 0.036 * q, { rTop: 0.003 * q, seg: 14, scale: [1, 1, 0.55], rot: [0.06, 0, -s * 0.36], at: [s * 0.036, 0.201, z] }), { crease: 60 }); ear(white, 1, 0); ear(pink, 0.62, 0.0075);
      // shut eyes that smile, cheeks, whiskers, feet
      k.add(ink, k.sweep([[s * 0.034, 0.154, 0.047], [s * 0.029, 0.163, 0.0505], [s * 0.021, 0.1645, 0.053], [s * 0.014, 0.156, 0.0555]], 0.0021, { seg: 10, radial: 5 }), { crease: 80 }); k.add(pink, k.sphere(1, { w: 12, h: 8, scale: [0.0082, 0.0055, 0.003], at: [s * 0.037, 0.142, 0.0445] }), { crease: 80 });
      for (const d of [-1, 0, 1]) k.add(ink, k.sweep([[s * 0.043, 0.1405 + d * 0.004, 0.036], [s * 0.066, 0.1425 + d * 0.009, 0.034]], 0.0007, { seg: 2, radial: 4 }), { crease: 80 }); k.add(white, k.sphere(1, { w: 16, h: 10, scale: [0.021, 0.014, 0.026], at: [s * 0.032, 0.026, 0.047] }), { crease: 80 }); for (const d of [-1, 0, 1]) k.add(pink, k.sphere(0.0034, { w: 6, h: 5, at: [s * 0.032 + d * 0.0078, 0.027, 0.0715 - Math.abs(d) * 0.0025] }));
    }
    k.add(pink, k.sphere(1, { w: 10, h: 6, scale: [0.0046, 0.0032, 0.003], at: [0, 0.1475, 0.0575] }), { crease: 80 }); for (const s of [-1, 1]) k.add(ink, k.sweep([[0, 0.144, 0.057], [s * 0.005, 0.1385, 0.0565], [s * 0.0105, 0.1405, 0.0545]], 0.0013, { seg: 6, radial: 4 }), { crease: 80 });
    // collar, bell, the coin with a tick, a patch of green cloth
    k.add(red, k.torus(0.0465, 0.0062, { radial: 8, tubular: 32, scale: [1, 1, 0.94], at: [0, 0.11, 0] }), { crease: 80 }); k.add(gold, k.sphere(0.0115, { w: 14, h: 10, at: [0, 0.0985, 0.0475] }), { crease: 80 }); k.add(green, k.extrude(k.poly(k.round([[-0.026, 0], [0.026, 0], [0.018, -0.032, 0.012], [0, -0.04, 0.01], [-0.018, -0.032, 0.012], [-0.026, 0]], 4)), 0.004, { bevel: 0.0014, rot: [-0.18, 0, 0], at: [0, 0.1, 0.0485] }), { crease: 50 });
    k.add(gold, k.cyl(0.031, 0.007, { seg: 30, axis: 'z', scale: [0.8, 1, 1], rot: [-0.08, 0.1, 0.12], at: [0.012, 0.055, 0.067] }), { crease: 40 }); k.add(red, k.sweep([[-0.001, 0.055, 0.0725], [0.008, 0.045, 0.0725], [0.027, 0.069, 0.0705]], 0.0025, { seg: 8, radial: 5, curve: 'catmullrom' }), { crease: 80 }); k.add(white, k.capsule([-0.047, 0.088, 0.02], [-0.018, 0.06, 0.064], 0.0125, { cap: 4, radial: 12 }), { crease: 80 });
    // the arm that waves
    const A = k.part('arm', [0.05, 0.1, 0.012]); k.add(white, k.capsule([0.05, 0.1, 0.012], [0.071, 0.178, 0.026], 0.0135, { cap: 5, radial: 14 }), { crease: 80, part: A }); k.add(white, k.sphere(1, { w: 16, h: 10, scale: [0.0165, 0.0185, 0.0155], at: [0.0725, 0.187, 0.029] }), { crease: 80, part: A });
  },
};
