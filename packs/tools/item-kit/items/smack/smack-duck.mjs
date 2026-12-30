// SPDX-License-Identifier: Apache-2.0
// Duck mace: a knight's mace whose spikes are rubber ducks, all looking outwards and all very calm about it.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-duck', name: 'Duck mace', kind: 'wearable', slot: 'smack', rarity: 'epic', colour: '#ffd23f', order: 10, stats: { weight: 3, length: 0.46 },
  hit: { word: 'QUACK!', debris: 'feathers', stars: 6, sound: 'squeak' },
  description: 'For when explaining it to one duck did not help.',
  build(THREE, k) {
    const duck = k.mat.satin('duck', 0xffcf33, { roughness: 0.3 }), beak = k.mat.satin('beak', 0xff8326, { roughness: 0.35 }), eye = k.mat.gloss('ink', 0x1d2433), steel = k.mat.metal('steel', 0x8f98a6, { roughness: 0.26 }), wrap = k.mat.satin('grip-leather', 0x7a3f2a, { roughness: 0.7 }), gold = k.mat.gold('gold', 0xf0bb45, { roughness: 0.24 });
    // the shaft: leather where the hand is, steel above, a gold pommel
    k.add(steel, k.cyl(0.0165, 0.36, { seg: 18, at: [0, 0.16, 0] })); k.add(wrap, k.lathe(k.round([[0, -0.085], [0.023, -0.085, 0.006], [0.0245, 0.06, 0.006], [0, 0.06]], 3), { seg: 18 }), { crease: 50 });
    for (let i = 0; i < 6; i++) k.add(wrap, k.torus(0.0225, 0.0035, { radial: 5, tubular: 18, rot: [0.22, 0, 0], at: [0, -0.066 + i * 0.022, 0] }), { crease: 70 });
    k.add(gold, k.sphere(0.029, { w: 16, h: 10, scale: [1, 0.85, 1], at: [0, -0.1, 0] }), { crease: 70 }); for (const y of [0.068, 0.3]) k.add(gold, k.band(0.014, 0.028, 0.018, { seg: 20, at: [0, y, 0] }));
    // the ball, and ducks where a mace has spikes: one on top, four round the middle, three above and below between them
    const Y = 0.405, R = 0.074; k.add(steel, k.sphere(R, { w: 22, h: 14, at: [0, Y, 0] }), { crease: 70 });
    const U = new THREE.Vector3(0, 1, 0), dirs = [[0, 1, 0]]; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 2; dirs.push([Math.cos(a), 0.06, Math.sin(a)]); } for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.35; dirs.push([Math.cos(a) * 0.62, 0.72, Math.sin(a) * 0.62]); }
    dirs.forEach((d, i) => {
      const n = new THREE.Vector3(...d).normalize(), q = new THREE.Quaternion().setFromUnitVectors(U, n), turn = new THREE.Quaternion().setFromAxisAngle(n, i * 1.9), m = new THREE.Matrix4().compose(n.clone().multiplyScalar(R - 0.006).add(new THREE.Vector3(0, Y, 0)), turn.multiply(q), new THREE.Vector3(1, 1, 1)), s = i ? 1 : 1.28, on = (mat, g) => { g.scale(s, s, s); g.applyMatrix4(m); k.add(mat, g, { crease: 70 }); };
      on(duck, k.sphere(1, { w: 12, h: 7, scale: [0.026, 0.021, 0.034], at: [0, 0.018, 0] })); on(duck, k.sphere(1, { w: 6, h: 4, scale: [0.011, 0.013, 0.014], rot: [-0.7, 0, 0], at: [0, 0.03, -0.031] }));
      on(duck, k.sphere(0.0205, { w: 12, h: 7, at: [0, 0.048, 0.014] })); on(beak, k.sphere(1, { w: 8, h: 4, scale: [0.0105, 0.005, 0.0125], at: [0, 0.045, 0.036] })); for (const e of [-1, 1]) on(eye, k.sphere(0.0036, { w: 5, h: 4, at: [e * 0.0115, 0.054, 0.0295] }));
    });
  },
};
