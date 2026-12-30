// SPDX-License-Identifier: Apache-2.0
// Neon sign: SHIP IT in bent glass tubes on a dark board (so one can read it by day too), a line under it, and a button that somebody has pressed a lot. It
// hums and flickers a little (motion).
export default {
  id: 'neon-sign', name: 'Neon sign', kind: 'desk', place: 'desk', rarity: 'rare', colour: '#ff5fa8', order: 15, anchor: 'bottom',
  description: 'Not a plan. A mood.',
  icon: { yaw: 14, pitch: 8 },
  motion: [{ material: 'pink', prop: 'glow', wave: 'square', amp: -0.55, freq: 5.3, threshold: 0.965 }, { material: 'aqua', prop: 'glow', wave: 'sine', amp: 0.18, freq: 3.4 }],
  build(THREE, k) {
    const pink = k.mat.glow('pink', 0xff2f8c, 2.4), aqua = k.mat.glow('aqua', 0x22d3f5, 2.2), plate = k.mat.satin('board-dark', 0x171a26, { roughness: 0.32 }), dark = k.mat.satin('base-dark', 0x24272f, { roughness: 0.4 }), steel = k.mat.metal('steel', 0xc8ccd3), red = k.mat.gloss('button-red', 0xe8402f, { roughness: 0.2 });
    const W = 0.4, H = 0.2, Y = 0.032; k.add(dark, k.box([W + 0.02, 0.03, 0.09], { r: 0.008, seg: 2, at: [0, 0.015, 0] }), { crease: 40 }); k.add(plate, k.box([W, H, 0.006], { r: 0.002, seg: 1, at: [0, Y + H / 2 - 0.004, 0] }));
    k.add(red, k.cyl(0.0115, 0.01, { seg: 20, at: [0.17, 0.034, 0.024] })); k.add(steel, k.band(0.0118, 0.0155, 0.006, { seg: 20, at: [0.17, 0.032, 0.024] }));
    // letters as lines: x to the right, y up, each in a box 1 wide and 1.5 high
    const L = { S: [[[0.92, 1.25], [0.72, 1.46], [0.4, 1.48], [0.12, 1.32], [0.12, 1.02], [0.36, 0.82], [0.66, 0.7], [0.9, 0.5], [0.88, 0.18], [0.6, 0.02], [0.28, 0.03], [0.06, 0.24]]], H: [[[0.08, 0], [0.08, 1.5]], [[0.92, 0], [0.92, 1.5]], [[0.08, 0.78], [0.92, 0.78]]], I: [[[0.2, 0], [0.2, 1.5]]], P: [[[0.1, 0], [0.1, 1.44], [0.16, 1.49], [0.58, 1.48], [0.9, 1.28], [0.9, 0.94], [0.6, 0.72], [0.12, 0.7]]], T: [[[0, 1.47], [1, 1.47]], [[0.5, 1.45], [0.5, 0]]] }, wide = { S: 1, H: 1, I: 0.4, P: 0.98, T: 1 };
    const s = 0.05, gap = 0.36, word = (t, x0, y0, m) => { let x = x0; for (const c of t) { if (c === ' ') { x += 0.55 * s; continue; } for (const l of L[c]) { const pts = l.map(([a, b]) => [x + a * s, y0 + b * s, 0.016]); k.add(m, k.sweep(pts, 0.0042, { seg: l.length > 2 ? 34 : 3, radial: 7, curve: 'centripetal' }), { crease: 80 }); for (const e of [pts[0], pts.at(-1)]) k.add(steel, k.cyl(0.0038, 0.012, { seg: 6, bevel: 0, axis: 'z', at: [e[0], e[1], 0.008] })); } x += (wide[c] + gap) * s; } return x - gap * s - x0; };
    word('SHIP', -0.172, Y + 0.082, pink); word('IT', 0.092, Y + 0.082, pink);
    k.add(aqua, k.sweep([[-0.17, Y + 0.056, 0.016], [-0.06, Y + 0.047, 0.016], [0.06, Y + 0.05, 0.016], [0.165, Y + 0.058, 0.016]], 0.0036, { seg: 22, radial: 7 }), { crease: 80 }); k.add(aqua, k.sweep([[-0.1, Y + 0.034, 0.016], [0.02, Y + 0.028, 0.016], [0.1, Y + 0.032, 0.016]], 0.003, { seg: 16, radial: 7 }), { crease: 80 });
    k.add(dark, k.sweep([[-0.19, 0.02, -0.04], [-0.2, 0.012, -0.07], [-0.17, 0.004, -0.085], [-0.12, 0.004, -0.08]], 0.0035, { seg: 14, radial: 6 }), { crease: 80 });
  },
};
