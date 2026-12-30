// SPDX-License-Identifier: Apache-2.0
// Mechanical keyboard: a thick block of dark aluminium, tall keys in cream, mint, violet and coral, light that leaks out all
// round, a golden volume knob and a coiled cable that swings from the top. Heavier and much louder than the other keyboard.
// Smack anchor: the origin is the grip of the hand; the board along +Y, the striking end up, its keys to +Z.
export default {
  id: 'smack-mech', name: 'Loud keyboard', kind: 'wearable', slot: 'smack', rarity: 'rare', colour: '#8d5cf6', order: 9, stats: { weight: 3, length: 0.46 },
  hit: { word: 'CLICKETY-CLACK!', debris: 'keys', stars: 4, sound: 'clack', grabs: 'keyboard' },
  description: 'The whole floor knows when you type.',
  build(THREE, k) {
    const body = k.mat.metal('case', 0x3a3f4d, { roughness: 0.36 }), light = k.mat.glow('light', 0x46f0c8, 2.4), cream = k.mat.plastic('cream', 0xf3ead8, { roughness: 0.42 }), mint = k.mat.plastic('keys-mint', 0x4fd3a8, { roughness: 0.42 }),
      violet = k.mat.plastic('keys-violet', 0x8d6bf2, { roughness: 0.42 }), coral = k.mat.plastic('keys-coral', 0xff6d5c, { roughness: 0.42 }), gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.2 }), cable = k.mat.rubber('cable', 0xff8f6b, { roughness: 0.5 });
    const L = 0.5, W = 0.185, T = 0.042, Y0 = -0.06, P = 0.0305, cols = 5, rows = 14;
    k.add(body, k.box([W, L, T], { r: 0.01, seg: 2, at: [0, Y0 + L / 2, -0.006] }), { crease: 40 }); k.add(light, k.box([W + 0.004, L + 0.004, 0.007], { r: 0.003, at: [0, Y0 + L / 2, T / 2 - 0.012] }), { crease: 40 });
    k.add(body, k.box([W - 0.004, L - 0.004, 0.008], { r: 0.003, at: [0, Y0 + L / 2, T / 2 - 0.004] }), { crease: 40 });
    const pick = (r, c) => (r === rows - 1 ? coral : r < 2 ? violet : c === 0 || c === cols - 1 && r % 5 === 2 ? mint : (r * 7 + c * 3) % 11 === 0 ? violet : cream);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (r === rows - 1 && c === cols - 1) continue; if (c === 0 && r > 3 && r < 9) continue;
      k.add(pick(r, c), k.keycap(P - 0.0035, P - 0.0035, 0.019, { taper: 0.74, dish: 0.002, rot: [Math.PI / 2, 0, 0], at: [(c - 2) * P, Y0 + 0.052 + r * P, T / 2 - 0.001] }), { crease: 35 });
    }
    k.add(mint, k.box([P - 0.006, P * 5 - 0.004, 0.017], { r: 0.005, at: [-2 * P, Y0 + 0.052 + 6 * P, T / 2 + 0.007] }), { crease: 40 }); // the space bar
    k.add(gold, k.cyl(0.0145, 0.026, { seg: 24, bevel: 0.003, axis: 'z', at: [2 * P, Y0 + 0.052 + (rows - 1) * P, T / 2 + 0.012] }), { crease: 40 });
    // the coiled cable from the top, with the golden plug that nobody can plug in at the first try
    const top = Y0 + L, pts = []; for (let i = 0; i <= 96; i++) { const t = i / 96, a = t * Math.PI * 26, r = 0.014 * Math.min(1, t * 9, (1 - t) * 9); pts.push([0.05 - 0.05 * t + Math.cos(a) * r, top + 0.03 + 0.045 * Math.sin(t * Math.PI) - t * 0.24, -0.045 - t * 0.03 + Math.sin(a) * r]); }
    k.add(cable, k.sweep([[0.05, top - 0.01, -0.012], [0.05, top + 0.016, -0.026], ...pts], 0.0042, { seg: 230, radial: 5 }), { crease: 70 }); const end = pts.at(-1); k.add(gold, k.box([0.016, 0.034, 0.009], { r: 0.003, at: [end[0], end[1] - 0.016, end[2]] }), { crease: 40 });
  },
};
