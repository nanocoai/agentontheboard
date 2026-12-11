// SPDX-License-Identifier: Apache-2.0
// Big flag: a red and white club flag on a pole, carried in a holster on the back. The flag waves.
// Back anchor: the origin is the middle of the back at the shoulders; the holster and pole are behind, out to -Z.
export default {
  id: 'flag-pole', name: 'Big flag', kind: 'wearable', slot: 'back', rarity: 'rare', colour: '#d64541', order: 4, themes: ['soccer'],
  description: 'A big flag that waves over your head. Hard to miss.',
  icon: { yaw: 120, pitch: 12, fill: 0.86 },
  motion: [{ node: 'flag', prop: 'rotation.y', wave: 'sine', amp: 0.32, freq: 3.1 }, { node: 'flag', prop: 'rotation.z', wave: 'sine', amp: 0.05, freq: 6.2, phase: 1 }],
  build(THREE, k) {
    const pole = k.mat.metal('pole', 0xd9dde4, { roughness: 0.25 }), red = k.mat.fabric('flag', 0xd64541, { roughness: 0.72 }), white = k.mat.fabric('white', 0xf4f1ea, { roughness: 0.72 }),
      strap = k.mat.rubber('strap', 0x262b38), gold = k.mat.gold('tip', 0xf0c14b, { roughness: 0.25 });
    // the holster on the back, a strap round the body and the two straps over the shoulders
    k.add(strap, k.box([0.1, 0.3, 0.05], { r: 0.02, seg: 2, at: [0, -0.32, -0.05] }), { crease: 50 });
    k.add(strap, k.cyl(0.03, 0.14, { seg: 16, bevel: 0.006, rot: [-0.08, 0, 0], at: [0, -0.28, -0.1] }), { crease: 40 });
    for (const s of [-1, 1]) k.add(strap, k.sweep([[s * 0.11, -0.02, -0.03], [s * 0.115, 0.03, -0.005], [s * 0.12, 0.035, 0.015]], 0.011, { seg: 10, radial: 8, squash: 0.4, up: [1, 0, 0] }));
    // the pole up from the holster behind the head, leaning back a little; a gold tip
    const A = [0, -0.36, -0.1], B = [0, 1.02, -0.24];
    k.add(pole, k.capsule(A, B, 0.013, { cap: 3, radial: 12 }));
    k.add(gold, k.sphere(0.024, { w: 14, h: 10, at: [B[0], B[1] + 0.02, B[2]] }));
    // the flag: two bands (red over white), flying back from the pole; it swings round the pole (motion)
    const top = [B[0] - 0.005, B[1] - 0.04, B[2]], dir = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize();
    k.part('flag', top);
    const cloth = (v0, v1) => (u, v) => { const t = v0 + (v1 - v0) * v, w = 0.62 * u, along = top[1] - 0.4 * t; return [top[0] + dir.x * (along - top[1]) / dir.y + 0.035 * Math.sin(u * Math.PI * 2.2) * u, along - 0.03 * u * u, top[2] - w]; };
    for (const [v0, v1, m] of [[0, 0.5, red], [0.5, 1, white]]) { const s = k.slab(cloth(v0, v1), 18, 6, 0.008); for (const g of [s.front, s.back, s.edge]) k.add(m, g, { part: 'flag', crease: 70 }); }
  },
};
