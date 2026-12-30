// SPDX-License-Identifier: Apache-2.0
// Code rain: signs of code fall around the wearer (fx "code"). No model; this builds the shop emblem only: five lines of signs, each
// brightest at its lower end.
const SIGNS = ['111101101101111', '010110010010111', '111001010010010', '111001111100111', '011010110010011', '110010011010110', '001010100010001', '100010001010100', '010000010010100', '000010111010000', '000111000111000', '000101010101000'];
export default {
  id: 'code-rain', name: 'Code rain', kind: 'wearable', slot: 'aura', fx: 'code', colour: '#4dff9a', rarity: 'epic', order: 29,
  description: 'Nobody reads it. Like the logs.',
  icon: { yaw: 0, pitch: 0, fill: 0.86 },
  glowBlur: 6, glowStrength: 0.8,
  build(THREE, k) {
    const tone = [k.mat.glow('first', 0xe6fff0, 2.6), k.mat.glow('near', 0x4dff9a, 2.1), k.mat.glow('far', 0x23b86a, 1.4), k.mat.glow('last', 0x14693f, 0.9)], rnd = k.rng(29);
    [[2, 5], [0, 6], [1, 6], [3, 4], [0, 5]].forEach(([from, to], x) => {
      for (let y = from; y < to; y++) {
        const sign = SIGNS[rnd() * SIGNS.length | 0], age = to - 1 - y, m = tone[Math.min(3, age ? 1 + (age >> 1) : 0)];
        for (let i = 0; i < 15; i++) if (sign[i] === '1') k.add(m, k.box([0.034, 0.03, 0.03], { at: [(x - 2) * 0.19 + (i % 3 - 1) * 0.044, 0.46 - y * 0.185 - (i / 3 | 0) * 0.032, 0] }));
      }
    });
  },
};
