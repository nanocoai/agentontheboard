// SPDX-License-Identifier: Apache-2.0
// Headband: a white terry sweatband with a red stripe and a small star at the front.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below it). `band: true`:
// the apps fit it round the wearer's head at its height (on the default cast, round the body above the face).
export default {
  id: 'headband', name: 'Headband', kind: 'wearable', slot: 'hat', rarity: 'common', colour: '#e5483f', order: 15, themes: ['soccer', 'padel'], band: true,
  description: 'A terry headband. Looks fast, even standing still.',
  icon: { yaw: 18, pitch: 20 },
  build(THREE, k) {
    const C = -0.25, R = 0.25, terry = k.mat.fabric('terry', 0xf7f5f0, { roughness: 0.97 }), red = k.mat.satin('stripe', 0xe5483f), logo = k.mat.plastic('logo', 0x1d2433);
    const at = (y, out) => Math.sqrt(R * R - (y - C) ** 2) + out, y0 = -0.165, y1 = -0.095, ym = (y0 + y1) / 2;
    k.add(terry, k.lathe(k.round([[at(y0, 0.002), y0], [at(y0, 0.016), y0, 0.006], [at(y1, 0.016), y1, 0.006], [at(y1, 0.002), y1, 0.004], [at(y0, 0.002), y0 + 0.001]], 3), { seg: 72 }), { crease: 70 });
    k.add(red, k.lathe([[at(ym - 0.008, 0.015), ym - 0.008], [at(ym - 0.008, 0.0175), ym - 0.007], [at(ym + 0.008, 0.0175), ym + 0.007], [at(ym + 0.008, 0.015), ym + 0.008]], { seg: 72 }), { crease: 70 });
    const zf = at(ym, 0.019), tilt = Math.atan2(ym - C, Math.sqrt(R * R - (ym - C) ** 2));
    k.add(logo, k.extrude(k.star(5, 0.018, 0.008), 0.004, { bevel: 0.001, rot: [-tilt, 0, 0], at: [0, ym, zf] }), { crease: 30 });
  },
};
