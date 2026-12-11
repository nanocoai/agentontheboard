// SPDX-License-Identifier: Apache-2.0
// Padel trophy: a gold padel racket and ball on a slim gold column, on a black base with a gold plate.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
import { outline } from '../_lib/racket.mjs';
export default {
  id: 'padel-trophy', name: 'Padel trophy', kind: 'desk', place: 'shelf', rarity: 'epic', colour: '#f5c451', order: 5, anchor: 'bottom', themes: ['padel'],
  description: 'Champions of the club. Golden racket, golden ball.',
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.16 }), deep = k.mat.gold('deep', 0xc8902c, { roughness: 0.3 }), base = k.mat.gloss('plinth', 0x1d2030, { roughness: 0.25 }), ballM = k.mat.satin('ball', 0xd7ff3a, { roughness: 0.6 });
    k.add(base, k.box([0.17, 0.05, 0.12], { r: 0.01, seg: 3, at: [0, 0.025, 0] }), { crease: 40 });
    k.add(base, k.box([0.13, 0.04, 0.09], { r: 0.008, seg: 3, at: [0, 0.07, 0] }), { crease: 40 });
    k.add(gold, k.box([0.1, 0.026, 0.004], { r: 0.002, at: [0, 0.025, 0.061] }), { crease: 30 });
    // the column
    k.add(gold, k.lathe(k.round([[0, 0.09], [0.035, 0.09, 0.005], [0.03, 0.1, 0.004], [0.012, 0.115, 0.01], [0.01, 0.2], [0.022, 0.215, 0.006], [0, 0.222]], 3), { seg: 32 }), { crease: 45 });
    // the racket, upright, a little smaller than a real one; the ball rests on the base
    const s = 0.62, pts = outline('teardrop', 56).map(([x, y]) => [x * s, y * s]), Y = 0.222 + 0.11 + 0.14 * s;
    k.add(gold, k.extrude(k.poly(pts), 0.024, { bevel: 0.003, curveSeg: 6, at: [0, Y, 0] }), { crease: 50 });
    k.add(deep, k.sweep(pts.map(([x, y]) => [x * 1.02, Y + y * 1.02, 0]), 0.016, { closed: true, seg: 80, radial: 8, squash: 0.5 }), { crease: 60 });
    for (let y = -0.06; y <= 0.065; y += 0.024) for (let x = -0.054; x <= 0.055; x += 0.027) { if ((x / 0.068) ** 2 + (y / 0.075) ** 2 > 1) continue; k.add(deep, k.cyl(0.0045, 0.026, { axis: 'z', seg: 7, bevel: 0, at: [x, Y + y, 0] })); }
    for (const sd of [-1, 1]) k.add(gold, k.sweep([[sd * 0.045, Y - 0.07, 0], [sd * 0.02, Y - 0.1, 0], [sd * 0.011, 0.24, 0]], 0.009, { seg: 14, radial: 8, squash: 0.6 }), { crease: 60 });
    k.add(gold, k.cyl(0.012, 0.03, { seg: 12, at: [0, 0.235, 0] }), { crease: 40 });
    k.add(ballM, k.sphere(0.034, { w: 22, h: 16, at: [0.042, 0.124, 0.02] }));
    k.add(gold, k.torus(0.034, 0.0022, { axis: 'z', radial: 6, tubular: 36, rot: [0.5, 0.6, 0], at: [0.042, 0.124, 0.02] }));
  },
};
