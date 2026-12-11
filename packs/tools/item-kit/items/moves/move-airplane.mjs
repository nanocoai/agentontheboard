// SPDX-License-Identifier: Apache-2.0
// Airplane: the client's built-in celebration `airplane` (a run in a wide curve with the arms out, banking like a
// plane). No model; this builds the shop emblem only: a little plane banking on a curved trail.
export default {
  id: 'move-airplane', name: 'Airplane', kind: 'emote', slot: 'celebration', act: 'airplane', colour: '#4cc3f7', rarity: 'rare', order: 2, themes: ['soccer', 'padel'],
  description: 'Arms out, fly round the pitch. Everyone sees you.',
  icon: { yaw: 0, pitch: 0, fill: 0.8 },
  glowBlur: 12,
  build(THREE, k) {
    const glow = k.mat.glow('trail', 0x4cc3f7, 1.2), plane = k.mat.gloss('plane', 0xf7f5f0, { roughness: 0.25 }), accent = k.mat.gloss('accent', 0x2e6fd8, { roughness: 0.25 }), white = k.mat.glow('white', 0xe8f8ff, 1.4);
    // the trail: a curve sweeping up from the lower left
    const trail = []; for (let i = 0; i <= 24; i++) { const t = i / 24; trail.push([-0.52 + 0.78 * t, -0.34 + 0.42 * Math.sin(t * Math.PI * 0.62), -0.02]); }
    k.add(glow, k.sweep(trail, (t) => 0.012 + 0.03 * t, { seg: 40, radial: 10, squash: 0.5 }), { crease: 60 });
    // the plane: a body, swept wings and a tail, banking
    const parts = [
      [plane, k.capsule([-0.2, 0, 0], [0.2, 0, 0], 0.055, { cap: 8, radial: 16 })],
      [plane, k.extrude(k.poly([[-0.05, 0], [0.09, 0], [-0.08, 0.3], [-0.14, 0.3]]), 0.024, { bevel: 0.008, rot: [Math.PI / 2, 0, 0], at: [0, 0, 0] })],
      [plane, k.extrude(k.poly([[-0.05, 0], [0.09, 0], [-0.08, -0.3], [-0.14, -0.3]]), 0.024, { bevel: 0.008, rot: [Math.PI / 2, 0, 0], at: [0, 0, 0] })],
      [accent, k.extrude(k.poly([[-0.2, 0], [-0.13, 0], [-0.19, 0.14], [-0.23, 0.14]]), 0.018, { bevel: 0.006, at: [0, 0.03, 0] })],
      [accent, k.sphere(0.042, { w: 16, h: 10, scale: [1.3, 0.8, 0.9], at: [0.1, 0.035, 0] })],
    ];
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.55, 0.15, 0.42)).setPosition(0.3, 0.12, 0.05);
    for (const [m, geo] of parts) { geo.applyMatrix4(M); k.add(m, geo, { crease: 40 }); }
    for (const [x, y, r] of [[-0.36, 0.3, 0.05], [0.5, -0.22, 0.045], [-0.1, -0.36, 0.035]]) k.add(white, k.extrude(k.star(4, r, r * 0.35), r * 0.3, { bevel: r * 0.05, at: [x, y, 0.03] }), { crease: 30 });
  },
};
