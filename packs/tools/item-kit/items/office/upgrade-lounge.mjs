// SPDX-License-Identifier: Apache-2.0
// Beanbag lounge: a round layered rug, three squashy beanbags (teal, coral, violet), a low oak table with popcorn, mugs
// and a game controller, a paper lantern floor lamp, and string lights on two poles. 2.4 m wide and 1.95 m deep, its
// back to the stairs (attach: 0.35 m behind the place).
// Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-lounge', name: 'Beanbag lounge', kind: 'office', rarity: 'rare', colour: '#8d5cf6', order: 4, anchor: 'back',
  fixture: 'lounge', attach: { offset: [0, 0, -0.35] },
  description: 'Three squashy beanbags, a rug, snacks and string lights. Retros were never this comfy.',
  // the string lights chase: each colour is on a third of the time, one after the other
  motion: [
    { material: 'bulb-warm', prop: 'glow', wave: 'square', base: 0.35, amp: 0.65, freq: 3, threshold: 0.5 },
    { material: 'bulb-pink', prop: 'glow', wave: 'square', base: 0.35, amp: 0.65, freq: 3, threshold: 0.5, phase: 2.0944 },
    { material: 'bulb-mint', prop: 'glow', wave: 'square', base: 0.35, amp: 0.65, freq: 3, threshold: 0.5, phase: 4.1888 },
  ],
  icon: { yaw: 28, pitch: 26 },
  build(THREE, k) {
    const cream = k.mat.fabric('rug', 0xf1e7d4, { roughness: 0.95 }), mintRug = k.mat.fabric('rug-mint', 0x8fdcc0, { roughness: 0.95 }), coralRug = k.mat.fabric('rug-coral', 0xff9a8a, { roughness: 0.95 }),
      teal = k.mat.fabric('bag-teal', 0x2bb8a8, { roughness: 0.8 }), coral = k.mat.fabric('bag-coral', 0xff6a5c, { roughness: 0.8 }), violet = k.mat.fabric('bag-violet', 0x8d5cf6, { roughness: 0.8 }),
      oak = k.mat.wood('oak', 0xc08a55, { roughness: 0.5 }), dark = k.mat.satin('dark', 0x23262d, { roughness: 0.45 }), paper = k.mat.glow('lantern', 0xffe2b0, 1.6), white = k.mat.ceramic('white', 0xfaf8f2),
      pop = k.mat.satin('popcorn', 0xfff1c2, { roughness: 0.7 }), bulbA = k.mat.glow('bulb-warm', 0xffc97a, 3), bulbB = k.mat.glow('bulb-pink', 0xff8fd8, 3), bulbC = k.mat.glow('bulb-mint', 0x7cf2c4, 3);
    const CZ = 1.0; // the rug's middle
    // the rug: three layers
    k.add(cream, k.cyl(1.0, 0.012, { seg: 64, bevel: 0.004, scale: [1.1, 1, 0.9], at: [0, 0.006, CZ] }), { crease: 60 });
    k.add(mintRug, k.cyl(0.78, 0.004, { seg: 64, scale: [1.1, 1, 0.9], at: [0, 0.014, CZ] }));
    k.add(coralRug, k.cyl(0.52, 0.004, { seg: 64, scale: [1.1, 1, 0.9], at: [0, 0.017, CZ] }));
    // beanbags: a squashed ball with a seat pressed in and a raised back, turned towards the table
    const bag = (m, x, z, turn, s) => {
      const g = k.sphere(0.4, { w: 28, h: 18 });
      k.warp(g, (px, py, pz) => { const seat = Math.exp(-(px * px + (pz - 0.08) * (pz - 0.08)) / 0.045), y = py * 0.62 - (py > 0 ? 0.13 * seat * (py / 0.4) : 0) + (pz < 0 && py > 0 ? 0.08 * (-pz / 0.4) * (py / 0.4) : 0);
        return [px * (1 + 0.08 * (py < 0 ? 1 : 0)), Math.max(y, -0.22), pz]; });
      g.scale(s, s, s); g.rotateY(turn); g.translate(x, 0.22 * s, z); k.add(m, g, { crease: 80 });
    };
    bag(teal, -0.72, 0.62, 0.75, 1.0); bag(coral, 0.7, 0.6, -0.7, 0.95); bag(violet, -0.62, 1.48, 2.2, 0.9);
    // the low table with popcorn, mugs and a controller
    const TX = 0.1, TZ = 1.08, TY = 0.36;
    k.add(oak, k.cyl(0.32, 0.04, { seg: 40, bevel: 0.012, at: [TX, TY - 0.02, TZ] }), { crease: 50 });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; k.add(oak, k.sweep([[TX + Math.cos(a) * 0.2, TY - 0.04, TZ + Math.sin(a) * 0.2], [TX + Math.cos(a) * 0.26, 0.0, TZ + Math.sin(a) * 0.26]], (t) => 0.022 - 0.008 * t, { seg: 1, radial: 10, caps: 'flat' }), { crease: 50 }); }
    k.add(white, k.lathe([[0, 0], [0.06, 0], [0.11, 0.07], [0.105, 0.072], [0.055, 0.008], [0, 0.008]], { seg: 24, at: [TX - 0.08, TY, TZ - 0.06] }), { crease: 40 });
    const rnd = k.rng(9);
    for (let i = 0; i < 22; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 0.075; k.add(pop, k.sphere(0.018, { w: 7, h: 5, at: [TX - 0.08 + Math.cos(a) * r, TY + 0.06 + rnd() * 0.03, TZ - 0.06 + Math.sin(a) * r] }), { crease: 20 }); }
    for (const [x, z] of [[0.12, 0.12], [0.2, -0.1]]) { k.add(white, k.lathe(k.round([[0, 0], [0.035, 0, 0.005], [0.04, 0.09, 0.004], [0.034, 0.092], [0, 0.01]], 2), { seg: 16, at: [TX + x, TY, TZ + z] }), { crease: 50 }); k.add(white, k.torus(0.022, 0.006, { axis: 'z', radial: 6, tubular: 12, arc: Math.PI, rot: [0, 0, -Math.PI / 2], at: [TX + x + 0.04, TY + 0.05, TZ + z] })); }
    k.add(dark, k.box([0.12, 0.025, 0.07], { r: 0.012, seg: 2, rot: [0, 0.4, 0], at: [TX - 0.02, TY + 0.0125, TZ + 0.17] }), { crease: 40 });
    for (const s of [-1, 1]) k.add(dark, k.capsule([TX - 0.02 + s * 0.05, TY + 0.012, TZ + 0.17], [TX - 0.02 + s * 0.065, TY + 0.012, TZ + 0.22], 0.02, { cap: 3, radial: 10 }), { crease: 60 });
    // the paper lantern floor lamp
    const LX = 1.0, LZ = 1.45;
    k.add(dark, k.cyl(0.14, 0.02, { seg: 28, bevel: 0.006, at: [LX, 0.01, LZ] }));
    k.add(dark, k.cyl(0.012, 1.42, { seg: 10, at: [LX, 0.72, LZ] }));
    k.add(paper, k.sphere(0.2, { w: 24, h: 16, scale: [1, 1.15, 1], at: [LX, 1.58, LZ] }), { crease: 80 });
    for (let i = -3; i <= 3; i++) { const y = i * 0.06, r = 0.2 * Math.sqrt(Math.max(0, 1 - (y / 0.23) ** 2)) + 0.003; k.add(dark, k.torus(r, 0.003, { radial: 4, tubular: 32, at: [LX, 1.58 + y, LZ] })); }
    // string lights on two poles at the back
    const P = [[-1.12, 0.1], [1.12, 0.1]], PH = 1.75;
    for (const [x, z] of P) { k.add(dark, k.cyl(0.018, PH, { seg: 10, at: [x, PH / 2, z] })); k.add(dark, k.cyl(0.08, 0.02, { seg: 20, at: [x, 0.01, z] })); }
    const wire = []; for (let i = 0; i <= 24; i++) { const t = i / 24; wire.push([-1.12 + 2.24 * t, PH - 0.02 - 0.3 * Math.sin(Math.PI * t), 0.1]); }
    k.add(dark, k.sweep(wire, 0.004, { seg: 48, radial: 4 }), { crease: 70 });
    for (let i = 1; i < 16; i++) { const t = i / 16, x = -1.12 + 2.24 * t, y = PH - 0.02 - 0.3 * Math.sin(Math.PI * t); k.add([bulbA, bulbB, bulbC][i % 3], k.sphere(0.028, { w: 10, h: 8, scale: [1, 1.25, 1], at: [x, y - 0.045, 0.1] })); k.add(dark, k.cyl(0.01, 0.025, { seg: 8, at: [x, y - 0.012, 0.1] })); }
  },
};
