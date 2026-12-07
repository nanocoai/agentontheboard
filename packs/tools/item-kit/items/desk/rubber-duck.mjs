// SPDX-License-Identifier: Apache-2.0
// Rubber duck: the classic yellow bath duck, for talking a bug through. About 13 cm tall, it faces +Z.
export default {
  id: 'rubber-duck', name: 'Rubber duck', kind: 'desk', place: 'desk', rarity: 'common', colour: '#ffd23f', order: 1, anchor: 'bottom',
  description: 'Explain the bug to the duck. The duck understands.',
  build(THREE, k) {
    const yellow = k.mat.gloss('duck', 0xffd23f, { roughness: 0.28 }), beak = k.mat.gloss('beak', k.P.orange), eye = k.mat.gloss('eye', 0x141821, { roughness: 0.12 }), shine = k.mat.plastic('shine', 0xffffff);
    // body: a soft egg, flat below, with the tail swept up at the back (-Z)
    const body = k.sphere(1, { w: 40, h: 24 });
    k.warp(body, (x, y, z) => {
      let X = x * 0.068, Y = y * 0.05, Z = z * 0.088;
      if (Y < -0.03) Y = -0.03 - (Y + 0.03) * 0.15; // a flat bottom
      const back = Math.max(0, -Z - 0.02); Y += back * (0.55 + 0.5 * y); Z -= back * 0.2 * Math.max(0, y); // the tail, swept up
      return [X, Y + 0.032, Z];
    });
    k.add(yellow, body, { crease: 70 });
    // head and cheeks
    k.add(yellow, k.sphere(0.047, { w: 32, h: 20, at: [0, 0.112, 0.03] }));
    // wings: flattened ovals on the sides
    for (const s of [-1, 1]) k.add(yellow, k.sphere(1, { w: 20, h: 12, scale: [0.011, 0.022, 0.04], rot: [0.45, s * 0.1, 0], at: [s * 0.058, 0.05, -0.012] }), { crease: 80 });
    // the little curl on top of the head
    k.add(yellow, k.sweep([[0, 0.152, 0.03], [0, 0.166, 0.026], [0, 0.17, 0.012], [0, 0.163, 0.005]], (t) => 0.0075 * (1 - 0.6 * t), { seg: 12, radial: 8 }));
    // beak: two flattened lobes, the top one longer
    k.add(beak, k.sphere(1, { w: 24, h: 12, scale: [0.03, 0.011, 0.034], at: [0, 0.103, 0.071] }));
    k.add(beak, k.sphere(1, { w: 24, h: 12, scale: [0.025, 0.008, 0.026], at: [0, 0.093, 0.066] }));
    // eyes with a catch light
    for (const s of [-1, 1]) {
      k.add(eye, k.sphere(0.0085, { w: 16, h: 10, at: [s * 0.024, 0.125, 0.068] }));
      k.add(shine, k.sphere(0.0028, { w: 10, h: 6, at: [s * 0.024 + 0.003, 0.1285, 0.0755] }));
    }
  },
};
