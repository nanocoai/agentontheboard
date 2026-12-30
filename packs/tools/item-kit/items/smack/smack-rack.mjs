// SPDX-License-Identifier: Apache-2.0
// Server rack: a small rack on a rubber grip: black frame, steel rails, eight machines with lamps, one of them half pulled out,
// and at the side the cables that everybody promised to tidy up.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up, the machines to +Z.
export default {
  id: 'smack-rack', name: 'Server rack', kind: 'wearable', slot: 'smack', rarity: 'epic', colour: '#46e08c', order: 12, stats: { weight: 5, length: 0.52 },
  hit: { word: 'DOWNTIME!', debris: 'sparks', stars: 7, sound: 'zap' },
  description: '900 days without a restart. Until now.',
  build(THREE, k) {
    const black = k.mat.satin('frame', 0x20242e, { roughness: 0.42, metalness: 0.3 }), steel = k.mat.metal('steel', 0xaab2bf, { roughness: 0.3 }), unit = k.mat.satin('unit', 0x3a4252, { roughness: 0.45, metalness: 0.3 }), green = k.mat.glow('led-green', 0x52ff9a, 3), amber = k.mat.glow('led-amber', 0xffa42e, 3), blue = k.mat.satin('cable-blue', 0x3f8cff, { roughness: 0.5 }), yellow = k.mat.satin('cable-yellow', 0xffcb3a, { roughness: 0.5 }), rubber = k.mat.rubber('grip-rubber', 0x2b2e35);
    const W = 0.205, H = 0.42, D = 0.19, Y = 0.115, F = D / 2; // Y: where the rack begins
    k.add(rubber, k.lathe(k.round([[0, -0.1], [0.024, -0.1, 0.008], [0.026, 0.065, 0.008], [0, 0.065]], 3), { seg: 18 }), { crease: 50 }); for (let i = 0; i < 5; i++) k.add(rubber, k.torus(0.0255, 0.003, { radial: 5, tubular: 18, at: [0, -0.07 + i * 0.028, 0] }), { crease: 70 });
    k.add(steel, k.cyl(0.017, 0.12, { seg: 16, at: [0, 0.1, 0] })); k.add(steel, k.cyl(0.04, 0.012, { seg: 20, at: [0, Y - 0.004, 0] }));
    // floor, roof, back, four posts
    for (const y of [Y + 0.008, Y + H - 0.008]) k.add(black, k.box([W, 0.016, D], { r: 0.004, seg: 1, at: [0, y, 0] })); k.add(black, k.box([W - 0.01, H - 0.02, 0.008], { at: [0, Y + H / 2, -F + 0.006] })); k.add(black, k.box([0.008, H - 0.02, D - 0.012], { at: [W / 2 - 0.005, Y + H / 2, 0] })); k.add(black, k.box([0.008, H - 0.02, D - 0.012], { at: [-W / 2 + 0.005, Y + H / 2, 0] }));
    for (const s of [-1, 1]) k.add(steel, k.box([0.013, H - 0.03, 0.01], { r: 0.002, seg: 1, at: [s * (W / 2 - 0.0085), Y + H / 2, F - 0.003] }));
    // the machines
    const n = 8, h = (H - 0.04) / n, rnd = k.rng(11); for (let i = 0; i < n; i++) {
      const y = Y + 0.02 + h * (i + 0.5), out = i === 5 ? 0.034 : 0; k.add(unit, k.box([W - 0.032, h - 0.006, D - 0.03], { r: 0.003, seg: 1, at: [0, y, 0.006 + out] }), { crease: 40 }); const z = F - 0.008 + out;
      for (let j = 0; j < 4; j++) k.add((i === 5 ? j > 0 : rnd() < 0.16) ? amber : green, k.box([0.009, 0.009, 0.004], { at: [-W / 2 + 0.032 + j * 0.0155, y + 0.004, z + 0.001] }));
      for (let j = 0; j < 5; j++) k.add(black, k.box([0.0045, h - 0.018, 0.003], { at: [0.018 + j * 0.0125, y, z + 0.0005] })); for (const s of [-1, 1]) k.add(steel, k.sphere(0.0032, { w: 5, h: 3, at: [s * (W / 2 - 0.0085), y, F + 0.002] }));
      if (out) k.add(steel, k.sweep([[-0.03, y - 0.011, z], [-0.028, y - 0.011, z + 0.014], [0.028, y - 0.011, z + 0.014], [0.03, y - 0.011, z]], 0.0028, { seg: 14, radial: 6 }), { crease: 70 });
    }
    // the cables: out of the front, round the side, into nothing
    const loop = (m, a, b, r, x = W / 2) => k.add(m, k.sweep([[x - 0.034, Y + a, F - 0.004], [x - 0.018, Y + a - 0.008, F + 0.03], [x + 0.022, Y + (a + b) / 2 - 0.03, F + 0.018 + r], [x + 0.018, Y + b - 0.02, F + 0.026], [x - 0.028, Y + b, F - 0.004]], 0.0046, { seg: 18, radial: 6 }), { crease: 70 });
    loop(blue, 0.33, 0.13, 0.012); loop(yellow, 0.28, 0.08, 0.02); loop(blue, 0.18, 0.04, 0.0); loop(yellow, 0.36, 0.22, 0.004);
    k.add(yellow, k.sweep([[W / 2 - 0.004, Y + 0.05, F - 0.02], [W / 2 + 0.03, Y + 0.02, F - 0.03], [W / 2 + 0.024, Y - 0.05, F - 0.04], [W / 2 + 0.036, Y - 0.085, F - 0.035]], 0.0046, { seg: 18, radial: 6 }), { crease: 70 }); k.add(steel, k.box([0.012, 0.018, 0.01], { at: [W / 2 + 0.037, Y - 0.095, F - 0.035] }));
  },
};
