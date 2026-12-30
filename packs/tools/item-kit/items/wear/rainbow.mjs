// SPDX-License-Identifier: Apache-2.0
// Rainbow: a rainbow stands behind the wearer (fx "rainbow"). No model; this builds the shop emblem only: six bows and a cloud at each end.
export default {
  id: 'rainbow', name: 'Rainbow', kind: 'wearable', slot: 'aura', fx: 'rainbow', colour: '#ffd9a0', rarity: 'legendary', order: 31,
  description: 'A green build, and all the other colours.',
  icon: { yaw: 0, pitch: 0, fill: 0.9 },
  glowBlur: 7, glowStrength: 0.7,
  build(THREE, k) {
    [0xff4d4d, 0xff9a33, 0xffe04d, 0x4fd66b, 0x45a6ff, 0x9a6bff].forEach((c, i) => { const g = new THREE.TorusGeometry(0.47 - i * 0.05, 0.026, 10, 60, Math.PI); g.translate(0, -0.2, 0); k.add(k.mat.glow('bow' + i, c, 1.5), g); });
    const cloud = k.mat.glow('cloud', 0xf6f9ff, 0.7);
    for (const s of [-1, 1]) for (const [x, y, r] of [[0, 0, 0.1], [0.1, -0.02, 0.075], [-0.1, -0.02, 0.08], [0.03, 0.07, 0.07]]) k.add(cloud, k.sphere(r, { w: 18, h: 12, at: [s * 0.345 + x, -0.22 + y, 0.06] }));
  },
};
