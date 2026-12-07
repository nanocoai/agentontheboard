// SPDX-License-Identifier: Apache-2.0
// Sparkles: the client sends sparkles up around the wearer (fx "sparkles"). No model; this builds the shop emblem only:
// a cluster of four-point sparkles of different sizes.
export default {
  id: 'sparkles', name: 'Sparkles', kind: 'wearable', slot: 'aura', fx: 'sparkles', colour: '#ffc94d', rarity: 'rare', order: 13,
  description: 'Little stars that drift up around you.',
  icon: { yaw: 0, pitch: 0, fill: 0.8 },
  glowBlur: 12,
  build(THREE, k) {
    const glow = k.mat.glow('sparkle', 0xffae00, 1.3), white = k.mat.glow('white', 0xfff3d6, 1.5);
    // a four-point sparkle with concave sides (a plump astroid)
    const sparkle = (r) => { const pts = [], p = 4; for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t); pts.push([r * Math.sign(c) * Math.abs(c) ** p, r * Math.sign(sn) * Math.abs(sn) ** p]); }
      return k.extrude(k.poly(pts), r * 0.24, { bevel: r * 0.05 }); };
    for (const [x, y, r, m] of [[0, 0.02, 0.36, glow], [0.33, 0.3, 0.17, white], [-0.33, 0.24, 0.13, glow], [0.3, -0.3, 0.11, glow], [-0.26, -0.28, 0.08, white], [0.04, 0.42, 0.06, white]])
      k.add(m, k.place(sparkle(r), { at: [x, y, 0] }), { crease: 30 });
    for (const [x, y] of [[-0.42, 0.02], [0.45, 0.05], [-0.08, -0.42], [0.18, -0.18]]) k.add(glow, k.sphere(0.03, { w: 12, h: 8, at: [x, y, 0] }));
  },
};
