// SPDX-License-Identifier: Apache-2.0
// Lightning: the client crackles small bolts around the wearer (fx "lightning"). No model; this builds the shop emblem
// only: a bold zigzag bolt with a white-hot core and two small sparks.
export default {
  id: 'lightning', name: 'Lightning', kind: 'wearable', slot: 'aura', fx: 'lightning', colour: '#7fb2ff', rarity: 'epic', order: 14,
  description: 'Crackling bolts. Shows you are fully charged.',
  icon: { yaw: 0, pitch: 0, fill: 0.82 },
  glowBlur: 12, glowStrength: 1.3,
  build(THREE, k) {
    const glow = k.mat.glow('bolt', 0xc9dcff, 2.8);
    const bolt = [[0.1, 0.5], [-0.2, 0.02], [0.0, 0.02], [-0.12, -0.5], [0.24, 0.1], [0.04, 0.1], [0.2, 0.5]];
    k.add(glow, k.extrude(k.poly(bolt), 0.07, { bevel: 0.022 }), { crease: 35 });
    const spark = (x, y, s, a) => k.extrude(k.poly([[0, 0.1], [-0.04, 0], [0, 0.005], [-0.02, -0.1], [0.05, 0.02], [0.01, 0.02]]), 0.03, { bevel: 0.008, scale: [s, s, 1], rot: [0, 0, a], at: [x, y, 0] });
    k.add(glow, spark(-0.33, 0.28, 1.1, 0.5), { crease: 35 });
    k.add(glow, spark(0.36, -0.24, 0.9, -0.4), { crease: 35 });
  },
};
