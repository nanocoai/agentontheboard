// SPDX-License-Identifier: Apache-2.0
// Gold cup: a polished gold trophy cup with two handles and a star, on a dark two-step plinth with a gold plate.
export default {
  id: 'trophy', name: 'Gold cup', kind: 'desk', place: 'desk', rarity: 'epic', colour: '#f5c451', order: 6, anchor: 'bottom',
  description: 'For the sprint that actually shipped on time.',
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.16 }), base = k.mat.gloss('plinth', 0x23262f, { roughness: 0.25 }), pale = k.mat.gold('star', 0xfff1c2, { roughness: 0.22 });
    k.add(base, k.box([0.17, 0.05, 0.17], { r: 0.01, seg: 3, at: [0, 0.025, 0] }), { crease: 40 });
    k.add(base, k.box([0.13, 0.035, 0.13], { r: 0.008, seg: 3, at: [0, 0.0675, 0] }), { crease: 40 });
    k.add(gold, k.box([0.09, 0.026, 0.004], { r: 0.002, at: [0, 0.026, 0.086] }), { crease: 30 });
    // stem and cup: one turned profile, hollow inside
    k.add(gold, k.lathe(k.round([[0, 0.085], [0.045, 0.085, 0.006], [0.042, 0.095, 0.004], [0.016, 0.11, 0.01], [0.012, 0.15], [0.03, 0.165, 0.01], [0.014, 0.18, 0.01],
      [0.035, 0.2, 0.03], [0.1, 0.27, 0.05], [0.112, 0.335, 0.004], [0.104, 0.336, 0.003], [0.094, 0.28, 0.04], [0.03, 0.21, 0.02], [0, 0.205]], 4), { seg: 40 }), { crease: 45 });
    // two handles
    for (const s of [-1, 1]) k.add(gold, k.sweep([[s * 0.098, 0.31, 0], [s * 0.15, 0.315, 0], [s * 0.16, 0.265, 0], [s * 0.115, 0.23, 0], [s * 0.075, 0.215, 0]], 0.008, { seg: 24, radial: 10, squash: 0.6, up: [0, 0, 1] }), { crease: 60 });
    // a star on the front of the cup, on its upper wall (which flares out a little)
    k.add(pale, k.extrude(k.star(5, 0.03, 0.013), 0.008, { bevel: 0.002, rot: [0.18, 0, 0], at: [0, 0.302, 0.108] }), { crease: 30 });
  },
};
