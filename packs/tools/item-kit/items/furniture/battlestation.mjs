// SPDX-License-Identifier: Apache-2.0
// Battlestation: a black desk on slanted legs with light under every edge, one wide bent screen and one on its side for the logs,
// keys and a mouse in all colours. The colours go round (motion).
// Desk set anchor: the origin is the middle of the desk's bottom at the floor; the front (+Z) faces the person.
import { keyboard, monitor } from '../_lib/desk-parts.mjs';
export default {
  id: 'battlestation', name: 'Battlestation', kind: 'other', slot: 'deskset', rarity: 'epic', colour: '#c04bff', order: 8, anchor: 'bottom', top: 0.78, hides: ['monitor', 'keyboard'], floor_x: 1.24,
  description: 'Same code, more lights.',
  motion: [{ material: 'light', prop: 'hue', wave: 'line', freq: 0.09 }, { material: 'light2', prop: 'hue', wave: 'line', freq: 0.09 }, { material: 'code', prop: 'glow', wave: 'sine', amp: 0.25, freq: 2.1 }],
  build(THREE, k) {
    const dark = k.mat.satin('dark', 0x1c1e27, { roughness: 0.4 }), black = k.mat.satin('black', 0x101118, { roughness: 0.55 }), light = k.mat.glow('light', 0xff3fc8, 2), light2 = k.mat.glow('light2', 0x3fd0ff, 1.9), face = k.mat.glow('screen', 0x141a36, 0.9), code = k.mat.glow('code', 0x74f7d0, 1.6), steel = k.mat.metal('steel', 0x7d8592);
    const TOP = 0.78; k.add(dark, k.box([2.04, 0.036, 0.98], { r: 0.016, seg: 2, at: [0, TOP - 0.018, 0] }), { crease: 40 }); k.add(black, k.box([1.94, 0.03, 0.88], { at: [0, TOP - 0.05, 0] })); for (const s of [-1, 1]) { k.add(light, k.box([1.96, 0.01, 0.01], { at: [0, TOP - 0.043, s * 0.462] })); k.add(light2, k.box([0.01, 0.01, 0.9], { at: [s * 0.985, TOP - 0.043, 0] })); }
    // the legs: two slanted plates with a line of light, on long feet
    for (const s of [-1, 1]) { const x = s * 0.82; k.add(dark, k.extrude(k.poly(k.round([[-0.44, 0.05], [-0.18, 0.05, 0.02], [0.32, 0.7, 0.02], [0.1, 0.7, 0.02], [-0.44, 0.05]], 3)), 0.07, { bevel: 0.006, bevelSeg: 1, rot: [0, -Math.PI / 2, 0], at: [x, 0, 0] }), { crease: 40 }); k.add(dark, k.box([0.09, 0.05, 0.96], { r: 0.014, seg: 1, at: [x, 0.025, 0] }), { crease: 40 }); k.add(light2, k.sweep([[x + s * 0.045, 0.1, -0.26], [x + s * 0.045, 0.66, 0.17]], 0.007, { seg: 2, radial: 6 }), { crease: 60 }); k.add(steel, k.box([0.05, 0.03, 0.8], { at: [x, 0.71, 0] })); }
    k.add(dark, k.box([1.6, 0.2, 0.02], { at: [0, 0.58, -0.36] })); k.add(light, k.box([1.5, 0.008, 0.006], { at: [0, 0.49, -0.348] }));
    // the wide screen, bent round the one who sits there: rows of code and one graph that goes up
    const R = 1.15, W = 0.98, H = 0.42, CY = TOP + 0.4, Z = -0.24, bend = (g) => { k.warp(g, (x, y, z) => { const a = x / R; return [Math.sin(a) * (R - z), y + CY, Z + R - Math.cos(a) * (R - z)]; }); g.translate(0.06, 0, 0); return g; }, wide = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w * 22)), 1, 1); g.translate(x, y, z); return bend(g); };
    k.add(black, wide(W, H, 0.03, 0, 0, 0), { crease: 40 }); k.add(face, wide(W - 0.03, H - 0.03, 0.002, 0, 0, 0.0165), { crease: 40 }); k.add(light, wide(W * 0.7, 0.012, 0.004, 0, -0.05, -0.0175), { crease: 40 });
    const rnd = k.rng(21); for (const [x0, n] of [[-0.45, 11], [-0.1, 11]]) for (let i = 0; i < n; i++) { const w = 0.05 + rnd() * 0.18, d = Math.floor(rnd() * 3) * 0.03; k.add(i % 4 === 1 ? light2 : code, wide(w, 0.0105, 0.002, x0 + d + w / 2, 0.16 - i * 0.03, 0.0185), { crease: 40 }); } for (let i = 0; i < 9; i++) { const h = 0.03 + (i * 0.26) / 9 * (0.75 + rnd() * 0.4); k.add(i === 8 ? light : light2, wide(0.017, h, 0.002, 0.24 + i * 0.026, -0.17 + h / 2, 0.0185), { crease: 40 }); }
    k.add(steel, k.cyl(0.02, 0.4, { seg: 14, at: [0.06, TOP + 0.2, Z - 0.09] })); k.add(steel, k.box([0.1, 0.05, 0.1], { r: 0.01, seg: 1, at: [0.06, CY, Z - 0.05] }), { crease: 40 }); k.add(dark, k.box([0.26, 0.014, 0.18], { r: 0.006, seg: 1, at: [0.06, TOP + 0.007, Z - 0.06] }), { crease: 40 });
    monitor(k, THREE, { body: black, face, code, stand: dark }, { top: TOP, at: [0.78, -0.12], yaw: -0.55, w: 0.33, h: 0.56, cy: 0.37, seed: 3 });
    // a mat with a rim of light, keys in one colour and the case in the other, a mouse
    k.add(light, k.box([0.93, 0.0035, 0.37], { at: [0.12, TOP + 0.0018, 0.255] })); k.add(black, k.box([0.918, 0.005, 0.358], { at: [0.12, TOP + 0.0025, 0.255] })); keyboard(k, THREE, { case: black, keys: light2 }, { top: TOP + 0.005, at: [0.0, 0.25] });
    k.add(dark, k.sphere(1, { w: 14, h: 8, theta: Math.PI / 2, scale: [0.032, 0.032, 0.052], at: [0.42, TOP + 0.005, 0.25] }), { crease: 80 }); k.add(light, k.box([0.006, 0.012, 0.03], { r: 0.002, seg: 1, at: [0.42, TOP + 0.033, 0.226] }), { crease: 50 });
  },
};
