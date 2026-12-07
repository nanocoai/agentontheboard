// SPDX-License-Identifier: Apache-2.0
// Ring aura: the client draws a glowing ring around the wearer (fx "ring"). No model; this builds the shop emblem only:
// a tilted ring of light with a fainter inner ring and small orbs riding on it.
export default {
  id: 'ring-aura', name: 'Ring aura', kind: 'wearable', slot: 'aura', fx: 'ring', colour: '#4cc3f7', rarity: 'common', order: 12,
  description: 'A calm ring of light at your feet.',
  icon: { yaw: 0, pitch: 32, fill: 0.78 },
  build(THREE, k) {
    const glow = k.mat.glow('ring', 0x4cc3f7, 2.4), core = k.mat.glow('core', 0xd8f4ff, 1.6), faint = k.mat.glow('faint', 0x2f8fd0, 1.2);
    k.add(glow, k.torus(0.42, 0.034, { radial: 14, tubular: 96 }));
    k.add(core, k.torus(0.42, 0.016, { radial: 10, tubular: 96, at: [0, 0.012, 0] }));
    k.add(faint, k.torus(0.3, 0.012, { radial: 8, tubular: 72, at: [0, -0.03, 0] }));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; k.add(core, k.sphere(0.03 - (i % 2) * 0.01, { w: 16, h: 10, at: [Math.cos(a) * 0.42, 0.02 + (i % 2) * 0.01, Math.sin(a) * 0.42] })); }
  },
};
