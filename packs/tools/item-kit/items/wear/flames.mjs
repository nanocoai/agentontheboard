// SPDX-License-Identifier: Apache-2.0
// Flames: a ring of small flames around the wearer (fx "flames"). No model; this builds the shop emblem only: one flame of three colours,
// one in front of the other.
export default {
  id: 'flames', name: 'Flames', kind: 'wearable', slot: 'aura', fx: 'flames', colour: '#ff7a1f', rarity: 'epic', order: 30,
  description: 'The build is on fire. You look great.',
  icon: { yaw: 0, pitch: 0, fill: 0.84 },
  glowBlur: 11, glowStrength: 1.1,
  build(THREE, k) {
    const line = [[0, -0.5], [0.2, -0.46], [0.33, -0.32], [0.36, -0.13], [0.3, 0.05], [0.22, 0.17], [0.21, 0.05], [0.13, -0.02], [0.13, 0.16], [0.06, 0.34], [-0.07, 0.5], [-0.07, 0.33], [-0.15, 0.19], [-0.27, 0.06], [-0.35, -0.12], [-0.33, -0.32], [-0.2, -0.46]];
    const flame = (name, colour, power, s, y, z) => k.add(k.mat.glow(name, colour, power), k.extrude(k.poly(line), 0.05, { bevel: 0.02, scale: [s, s, 1], at: [0, y, z] }), { crease: 50 });
    flame('red', 0xff4a1c, 2, 1, 0, 0);
    flame('orange', 0xff9a24, 2.1, 0.68, -0.13, 0.06);
    flame('yellow', 0xffe27a, 2.2, 0.38, -0.27, 0.12);
    for (const [x, y, r] of [[0.33, 0.3, 0.026], [-0.3, 0.33, 0.02], [0.17, 0.48, 0.016]]) k.add(k.mat.glow('spark', 0xffc04a, 2.4), k.sphere(r, { w: 12, h: 8, at: [x, y, 0] }));
  },
};
