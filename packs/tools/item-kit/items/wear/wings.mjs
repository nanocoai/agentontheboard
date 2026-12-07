// SPDX-License-Identifier: Apache-2.0
// Wings: a pair of big white feathered wings, the long flight feathers tipped with gold, joined at a gold clasp
// on the back. About 1.7 m from tip to tip.
// Back anchor: the origin is the middle of the back at the shoulders; the wings spread out behind, to -Z.
export default {
  id: 'wings', name: 'Wings', kind: 'wearable', slot: 'back', rarity: 'legendary', colour: '#f5c451', order: 11,
  description: 'White feathered wings with gold tips. Legendary.',
  icon: { yaw: 162, pitch: 12, fill: 0.9 },
  build(THREE, k) {
    const white = k.mat.satin('feather', 0xfbf8f1, { roughness: 0.55 }), gold = k.mat.satin('gold', 0xf3cf6a, { roughness: 0.35, metalness: 0.35 }), clasp = k.mat.gold('clasp', 0xf3c451, { roughness: 0.22 });
    // one feather: a leaf shape from its base (origin) along +Y, thin in Z, curving a little back
    const feather = (L, W) => { // narrow at the base, widest past the middle, a round tip; one vane a little narrower
      const side = [];
      for (let i = 1; i <= 4; i++) { const t = i / 5, w = W * (0.35 + 0.65 * Math.sin((Math.PI / 2) * Math.min(1, t / 0.6))); side.push([w / 2, t * L * 0.86]); }
      const tip = []; for (let i = 1; i < 4; i++) { const a = (i / 4) * Math.PI; tip.push([Math.cos(a) * W * 0.5, L * 0.86 + Math.sin(a) * L * 0.14]); }
      const pts = [[W * 0.15, 0], ...side, ...tip, ...side.slice().reverse().map(([x, y]) => [-x * 0.85, y]), [-W * 0.13, 0]];
      const g = k.extrude(k.poly(pts), 0.011, { bevel: 0.0035, bevelSeg: 1, curveSeg: 2 });
      return k.warp(g, (x, y, z) => [x, y, z + 0.06 * (y / L) ** 2 * L]);
    };
    // the wing's arm: root, elbow, wrist, tip (for the right wing, +X; the left is its mirror). A feather turned by
    // PI + a points down and a radians out to +X
    const arm = new THREE.CatmullRomCurve3([[0.07, -0.05, -0.07], [0.24, 0.22, -0.15], [0.42, 0.4, -0.22], [0.6, 0.47, -0.26]].map((p) => new THREE.Vector3(...p)));
    const put = (g, at, angle, back) => { g.rotateZ(angle); g.translate(at.x, at.y, at.z + back); return g; };
    const parts = [];
    // primaries from the outer half, fanning from down to out; secondaries from the inner half
    for (let i = 0; i < 8; i++) { // gold-tipped: a white feather over a longer gold one
      const t = 0.46 + (i / 7) * 0.52, p = arm.getPointAt(t), L = 0.5 - i * 0.016, a = Math.PI + 0.1 + i * 0.1;
      parts.push([gold, put(feather(L, 0.13), p, a, 0.014 + i * 0.004)], [white, put(feather(L * 0.8, 0.13), p, a, 0.006 + i * 0.004)]);
    }
    for (let i = 0; i < 6; i++) { const t = 0.05 + (i / 5) * 0.45, p = arm.getPointAt(t); parts.push([white, put(feather(0.3 + i * 0.03, 0.12), p, Math.PI + 0.02 + i * 0.02, 0.006 + i * 0.002)]); }
    // coverts: a row of small feathers over the bases
    for (let i = 0; i < 7; i++) { const t = 0.03 + (i / 6) * 0.9, p = arm.getPointAt(t); parts.push([white, put(feather(0.2 - i * 0.006, 0.1), p, Math.PI + 0.05 + t * 0.5, -0.012)]); }
    // the arm itself, a soft rounded ridge
    const ridge = k.sweep(arm.getPoints(16).map((v) => v.toArray()), (t) => 0.026 * (1 - 0.6 * t), { seg: 16, radial: 8 });
    for (const [m, g] of [...parts, [white, ridge]]) { k.add(m, g, { crease: 60 }); k.add(m, k.mirrorX(g), { crease: 60 }); }
    // the clasp on the back that joins them
    k.add(clasp, k.sphere(1, { w: 16, h: 10, scale: [0.11, 0.07, 0.03], at: [0, -0.06, -0.035] }));
    k.add(clasp, k.extrude(k.heart(0.07), 0.016, { bevel: 0.005, rot: [0, Math.PI, 0], at: [0, -0.055, -0.062] }), { crease: 35 });
  },
};
