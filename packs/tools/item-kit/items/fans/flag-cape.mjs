// SPDX-License-Identifier: Apache-2.0
// Flag cape: a club flag worn as a cape, blue and white halves split from corner to corner with a gold star, knotted
// at the shoulders.
// Back anchor: the origin is the middle of the back at the shoulders; the flag hangs below it, out to -Z.
export default {
  id: 'flag-cape', name: 'Flag cape', kind: 'wearable', slot: 'back', rarity: 'common', colour: '#2e6fd8', order: 3, themes: ['soccer'],
  description: 'The club flag over your shoulders. Wear the colours.',
  build(THREE, k) {
    const blue = k.mat.fabric('flag', 0x2e6fd8, { roughness: 0.72 }), white = k.mat.fabric('white', 0xf4f1ea, { roughness: 0.72 }), gold = k.mat.gold('star', 0xf0c14b, { roughness: 0.3 });
    // the flag: wider below, wrapping the shoulders at the top, soft folds (as the cape is made)
    const flag = (u, v) => {
      const w = 0.44 + 0.36 * v, x = (u - 0.5) * w, side = (x / 0.21) ** 2, fold = 0.03 * Math.sin((u - 0.5) * Math.PI * 6) * (0.25 + v), hem = 0.02 * Math.sin(u * Math.PI * 4 + 0.7) * v ** 4;
      return [x, 0.015 - 0.8 * v + hem, -0.03 + Math.min(0.04, 0.04 * side) * (1 - v) ** 2 - 0.17 * v ** 1.6 + fold];
    };
    // in two pieces split from corner to corner (u + 0.9 v = 1): blue above and left, white below and right
    const cut = (v) => 1 - 0.9 * v;
    for (const [fn, m] of [[(p, q) => flag(cut(q) * p, q), blue], [(p, q) => flag(cut(q) + (1 - cut(q)) * p, q), white]]) {
      const c = k.slab(fn, 22, 24, 0.01);
      for (const g of [c.front, c.back, c.edge]) k.add(m, g, { crease: 70 });
    }
    // the star in the middle, on the outside
    const sv = 0.55, su = 0.5, e = 1e-3, p = flag(su, sv), pu = flag(su + e, sv), pv = flag(su, sv + e);
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...pu).sub(new THREE.Vector3(...p)), new THREE.Vector3(...pv).sub(new THREE.Vector3(...p))).normalize();
    const g = k.extrude(k.star(5, 0.085, 0.036), 0.008, { bevel: 0.002 }); g.lookAt(n); g.translate(p[0] + n.x * 0.008, p[1] + n.y * 0.008, p[2] + n.z * 0.008); k.add(gold, g, { crease: 30 });
    // knots at the shoulders
    for (const s of [-1, 1]) k.add(blue, k.sphere(0.034, { w: 16, h: 12, scale: [1, 0.85, 0.8], at: [s * 0.2, 0.0, -0.004] }));
  },
};
