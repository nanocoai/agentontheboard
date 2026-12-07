// SPDX-License-Identifier: Apache-2.0
// Big desk: a wide oak top on two forest-green drawer towers with brass pulls, a modesty panel at the back, a leather
// writing pad and a cable grommet. It brings its own monitor and keyboard (the standard desk goes away with it).
// 2.2 m wide, 1.1 m deep, the top at 0.78 m like the standard desk. floor_x: floor items beside it stand out at
// 1.42 m on each side (the standard spots, at 1.22 m, are a little inside its edge).
// Desk set anchor: the origin is the middle of the desk's bottom at the floor; the front (+Z) faces the person.
import { keyboard, monitor } from '../_lib/desk-parts.mjs';

export default {
  id: 'big-desk', name: 'Big desk', kind: 'other', slot: 'deskset', rarity: 'rare', colour: '#c8925a', order: 1, anchor: 'bottom',
  top: 0.78, hides: ['monitor', 'keyboard'], floor_x: 1.42,
  description: 'A wide oak top on two drawer towers, with a leather pad and brass pulls. Room for five desk items.',
  motion: [{ material: 'code', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.6 }],
  build(THREE, k) {
    const oak = k.mat.wood('oak', 0xb98b5c, { roughness: 0.46 }), paint = k.mat.satin('paint', 0x2f5e50, { roughness: 0.42 }),
      brass = k.mat.gold('brass', 0xe2b65e, { roughness: 0.26 }), dark = k.mat.satin('dark', 0x24272e, { roughness: 0.42 }),
      leather = k.mat.satin('leather', 0x6a4430, { roughness: 0.5 }), face = k.mat.glow('screen', 0x16203c, 0.9), code = k.mat.glow('code', 0x5cf2b0, 1.4),
      keys = k.mat.plastic('keys', 0xf3efe6, { roughness: 0.4 });
    const TOP = 0.78, T = 0.055, UNDER = TOP - T;
    k.add(oak, k.box([2.2, T, 1.1], { r: 0.02, seg: 2, at: [0, TOP - T / 2, 0] }), { crease: 40 });
    // two drawer towers on a dark plinth
    for (const s of [-1, 1]) {
      const x = s * 0.83;
      k.add(paint, k.box([0.46, UNDER - 0.04, 1.0], { r: 0.014, seg: 2, at: [x, 0.04 + (UNDER - 0.04) / 2, 0] }), { crease: 40 });
      k.add(dark, k.box([0.42, 0.04, 0.94], { at: [x, 0.02, 0] }));
    }
    // drawer fronts (and a door on the right) with brass pulls
    const fronts = [[-0.83, 0.63, 0.17], [-0.83, 0.448, 0.17], [-0.83, 0.211, 0.28], [0.83, 0.63, 0.17], [0.83, 0.302, 0.462]];
    for (const [x, y, h] of fronts) {
      k.add(paint, k.box([0.43, h, 0.022], { r: 0.008, seg: 1, at: [x, y, 0.511] }), { crease: 40 });
      const py = h > 0.3 ? y + h / 2 - 0.07 : y + 0.02;
      k.add(brass, k.sweep([[x - 0.075, py, 0.52], [x - 0.07, py, 0.545], [x + 0.07, py, 0.545], [x + 0.075, py, 0.52]], 0.0075, { seg: 14, radial: 6, caps: 'flat' }));
    }
    // a modesty panel between the towers at the back, a leather pad, a cable grommet
    k.add(paint, k.box([1.22, 0.4, 0.024], { r: 0.008, seg: 1, at: [0, UNDER - 0.2, -0.42] }), { crease: 40 });
    k.add(leather, k.box([0.64, 0.005, 0.36], { r: 0.0024, seg: 1, at: [0.04, TOP + 0.0025, 0.22] }), { crease: 40 });
    k.add(dark, k.band(0.022, 0.034, 0.006, { seg: 20, at: [-0.66, TOP + 0.001, -0.44] }));
    // its own monitor and keyboard where the standard ones stand
    monitor(k, THREE, { body: dark, face, code, stand: dark }, { top: TOP });
    keyboard(k, THREE, { case: dark, keys }, { top: TOP + 0.005 });
  },
};
