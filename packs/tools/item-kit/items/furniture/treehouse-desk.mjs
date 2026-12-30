// SPDX-License-Identifier: Apache-2.0
// Treehouse desk: the top is a slice of a big tree and stands on its stump, with roots over the floor and a ladder as the other leg.
// One branch goes through the top and carries leaves, and in them a very small house with light in its window.
// Desk set anchor: the origin is the middle of the desk's bottom at the floor; the front (+Z) faces the person.
import { keyboard, monitor } from '../_lib/desk-parts.mjs';
export default {
  id: 'treehouse-desk', name: 'Treehouse desk', kind: 'other', slot: 'deskset', rarity: 'legendary', colour: '#6fae4d', order: 7, anchor: 'bottom', top: 0.78, hides: ['monitor', 'keyboard'], floor_x: 1.34,
  description: 'Comes with root access.',
  motion: [{ material: 'window', prop: 'glow', wave: 'sine', amp: 0.18, freq: 2.2 }, { material: 'code', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.6 }],
  build(THREE, k) {
    const bark = k.mat.wood('bark', 0x74502f, { roughness: 0.9 }), cut = k.mat.wood('cut', 0xe2b67a, { roughness: 0.5 }), leaf = k.mat.fabric('leaf', 0x5fa548), light = k.mat.fabric('leaf2', 0x9ccb57), window = k.mat.glow('window', 0xffd27a, 2), roof = k.mat.satin('roof', 0xd9503f, { roughness: 0.5 }), face = k.mat.glow('screen', 0x16203c, 0.9), code = k.mat.glow('code', 0x9df27a, 1.4);
    const TOP = 0.78, n3 = k.noise3(5), rim = (a, s = 1) => { const n = 4.2, c = Math.cos(a), d = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c) / 1.04, n) + Math.pow(Math.abs(d) / 0.5, n), -1 / n), w = 1 - 0.05 * n3(c * 2.6 + 5, d * 2.6 + 5, 1); return [c * r * w * s, d * r * w * s]; }, ring = (s, n = 44) => Array.from({ length: n }, (_, i) => rim((i / n) * Math.PI * 2, s));
    k.add(cut, k.extrude(k.poly(ring(0.985)), 0.05, { bevel: 0.008, bevelSeg: 1, rot: [-Math.PI / 2, 0, 0], at: [0, TOP - 0.025, 0] }), { crease: 40 }); k.add(bark, k.extrude(k.poly(ring(1.0, 44)), 0.062, { bevel: 0.012, bevelSeg: 1, rot: [-Math.PI / 2, 0, 0], at: [0, TOP - 0.052, 0] }), { crease: 50 });
    for (const s of [0.64]) { const l = ring(s, 40).map(([x, z]) => [x, TOP + 0.0004, -z]); k.add(bark, k.sweep([...l, l[0]], 0.0032, { seg: 44, radial: 4, squash: 0.35, caps: 'flat' }), { crease: 80 }); }
    // the stump, with ridges in its bark, and the roots
    const stump = k.lathe(k.spline([[0.33, 0], [0.25, 0.07], [0.205, 0.2], [0.195, 0.42], [0.23, 0.6], [0.31, 0.72]], 10), { seg: 36 }); k.warp(stump, (x, y, z) => { const a = Math.atan2(z, x), f = 1 + 0.07 * Math.sin(a * 6 + y * 3) + 0.035 * Math.sin(a * 17 + y * 7); return [x * f, y, z * f * 0.85 - 0.1]; }); k.add(bark, stump, { crease: 60 });
    for (const [a, l] of [[0.35, 0.62], [1.05, 0.42], [2.0, 0.42], [2.75, 0.66], [3.6, 0.6], [5.7, 0.58]]) { const c = Math.cos(a), s = Math.sin(a), q = (d, y, w = 0) => [c * d - s * w, y, s * d * 0.62 - 0.1 + c * w]; k.add(bark, k.sweep([q(0.16, 0.2), q(0.28, 0.075), q(l * 0.75, 0.034, 0.04), q(l, 0.012, -0.02)], (t) => 0.062 * (1 - t) + 0.011, { seg: 7, radial: 5 }), { crease: 70 }); }
    // the ladder
    for (const z of [-0.17, 0.17]) k.add(cut, k.sweep([[0.93, 0.018, z], [0.83, TOP - 0.06, z]], 0.018, { seg: 2, radial: 8 }), { crease: 50 }); for (let i = 0; i < 4; i++) { const y = 0.13 + i * 0.165, x = 0.93 - (0.1 * y) / 0.72; k.add(bark, k.cyl(0.013, 0.39, { axis: 'z', seg: 8, at: [x, y, 0] }), { crease: 50 }); }
    // the branch, its twigs and the leaves, low and near the corner: so they do not hide who sits there
    const real = k.add; k.add = (m, g, o) => real(m, k.warp(g, (x, y, z) => { const f = Math.min(1, Math.max(0, (y - 0.45) / 0.3)), q = Math.min(1, Math.max(0, (y - 0.8) / 0.36)); return [x - 0.1 * f, y - 0.24 * q, z + 0.03 * f]; }), o);
    k.add(bark, k.sweep([[-0.24, 0.42, -0.16], [-0.62, 0.66, -0.3], [-0.72, 0.95, -0.36], [-0.66, 1.2, -0.35], [-0.72, 1.45, -0.34]], (t) => 0.062 - 0.036 * t, { seg: 16, radial: 8 }), { crease: 70 }); k.add(bark, k.sweep([[-0.67, 1.16, -0.35], [-0.5, 1.33, -0.32], [-0.36, 1.42, -0.32]], (t) => 0.026 - 0.014 * t, { seg: 6, radial: 6 }), { crease: 70 });
    for (const [x, y, z, r, m] of [[-0.72, 1.6, -0.33, 0.215, 0], [-0.36, 1.5, -0.31, 0.165, 1], [-0.84, 1.46, -0.31, 0.12, 1], [-0.58, 1.76, -0.34, 0.15, 1], [-0.52, 1.6, -0.2, 0.12, 0]]) { const g = k.sphere(1, { w: 12, h: 8 }); k.warp(g, (X, Y, Z) => { const f = 0.78 + 0.42 * n3(X * 3.1 + 7 + x * 9, Y * 3.1 + 7, Z * 3.1 + 7); return [x + X * r * f, y + Y * r * f * 0.82, z + Z * r * f * 0.72]; }); k.add(m ? light : leaf, g, { crease: 24 }); }
    // the small house: one room, one window, one door
    const H = (g) => { g.rotateY(0.2); g.translate(-0.665, 1.2, -0.29); return g; }; k.add(cut, H(k.box([0.15, 0.13, 0.12], { r: 0.004, seg: 1, at: [0, 0.075, 0] })), { crease: 30 }); k.add(bark, H(k.box([0.19, 0.012, 0.17], { at: [0, 0.006, 0.012] })), { crease: 30 }); for (const s of [-1, 1]) k.add(roof, H(k.box([0.115, 0.012, 0.16], { rot: [0, 0, -s * 0.72], at: [s * 0.041, 0.17, 0] })), { crease: 30 }); k.add(cut, H(k.extrude(k.poly([[-0.075, 0], [0.075, 0], [0, 0.064]]), 0.112, { bevel: 0, at: [0, 0.138, 0] })), { crease: 30 });
    k.add(window, H(k.cyl(0.021, 0.004, { axis: 'z', seg: 16, at: [0.036, 0.09, 0.061] }))); k.add(roof, H(k.box([0.038, 0.07, 0.006], { r: 0.002, seg: 1, at: [-0.032, 0.047, 0.061] })), { crease: 30 }); for (const s of [-1, 1]) k.add(cut, k.sweep([[-0.64 + s * 0.022, TOP, -0.17], [-0.65 + s * 0.022, 1.2, -0.2]], 0.0045, { seg: 2, radial: 5 }), { crease: 60 }); for (let i = 0; i < 9; i++) k.add(cut, k.box([0.05, 0.006, 0.008], { at: [-0.641 - i * 0.0011, 0.82 + i * 0.043, -0.173 - i * 0.003] }));
    k.add = real;
    monitor(k, THREE, { body: bark, face, code, stand: bark }, { top: TOP }); keyboard(k, THREE, { case: bark, keys: cut }, { top: TOP });
  },
};
