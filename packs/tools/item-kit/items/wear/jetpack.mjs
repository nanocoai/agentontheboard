// SPDX-License-Identifier: Apache-2.0
// Jetpack: two white rocket tanks with orange nose cones and fins, metal nozzles with a warm glow inside, on a dark
// back plate with a little control box and two status lights.
// Back anchor: the origin is the middle of the back at the shoulders; the pack hangs below it, out to -Z.
export default {
  id: 'jetpack', name: 'Jetpack', kind: 'wearable', slot: 'back', rarity: 'epic', colour: '#ff8a3d', order: 10,
  description: 'Twin-tank jetpack. Flights to the coffee machine only.',
  build(THREE, k) {
    const white = k.mat.gloss('tank', 0xf3f1ec, { roughness: 0.22 }), orange = k.mat.gloss('orange', k.P.orange, { roughness: 0.25 }), steel = k.mat.metal('nozzle', 0xb9bec7, { roughness: 0.28 }),
      plate = k.mat.satin('plate', 0x2b2f3a, { roughness: 0.5 }), flame = k.mat.glow('glow', 0xff9a3c, 3), light = k.mat.glow('light', k.P.mint, 2.5);
    k.add(plate, k.box([0.3, 0.42, 0.05], { r: 0.03, seg: 3, at: [0, -0.2, -0.03] }), { crease: 50 });
    const TZ = -0.13, TX = 0.098;
    for (const s of [-1, 1]) {
      const x = s * TX;
      // the tank: a long rounded body; a nose cone; an orange band; fins at the bottom
      k.add(white, k.lathe(k.round([[0, -0.4], [0.072, -0.4, 0.02], [0.074, -0.05], [0.07, 0.0], [0, 0.0]], 4), { seg: 32, at: [x, 0, TZ] }), { crease: 45 });
      k.add(orange, k.lathe(k.round([[0, -0.002], [0.071, -0.002], [0.05, 0.06, 0.02], [0.012, 0.1, 0.012], [0, 0.104]], 4), { seg: 32, at: [x, 0, TZ] }), { crease: 45 });
      k.add(orange, k.band(0.071, 0.079, 0.035, { bevel: 0.004, seg: 36, at: [x, -0.2, TZ] }));
      const fin = k.extrude(k.poly(k.round([[0, 0], [0.075, -0.05, 0.012], [0.075, -0.13, 0.012], [0, -0.09]], 3)), 0.012, { bevel: 0.004 });
      fin.rotateY(s > 0 ? 0 : Math.PI); fin.translate(x + s * 0.06, -0.28, TZ);
      k.add(orange, fin, { crease: 40 });
      // the nozzle: a metal bell, glowing inside
      k.add(steel, k.lathe([[0.026, -0.43], [0.034, -0.43], [0.05, -0.471], [0.058, -0.47], [0.042, -0.42], [0.034, -0.4]], { seg: 32, at: [x, 0, TZ] }), { crease: 50 });
      k.add(flame, k.cyl(0.04, 0.008, { seg: 24, at: [x, -0.445, TZ] }));
      // a strap stub over the shoulder
      k.add(plate, k.sweep([[s * 0.1, -0.005, -0.03], [s * 0.11, 0.03, -0.005], [s * 0.115, 0.035, 0.015]], 0.011, { seg: 8, radial: 8, squash: 0.4, up: [1, 0, 0] }));
    }
    // the control box between the tanks, with two status lights
    k.add(plate, k.box([0.08, 0.11, 0.05], { r: 0.012, at: [0, -0.15, -0.075] }), { crease: 50 });
    for (const x of [-0.02, 0.02]) k.add(light, k.sphere(0.009, { w: 12, h: 8, scale: [1, 1, 0.5], at: [x, -0.122, -0.1] }));
    k.add(steel, k.cyl(0.013, 0.02, { axis: 'z', seg: 16, at: [0, -0.168, -0.103] }));
  },
};
