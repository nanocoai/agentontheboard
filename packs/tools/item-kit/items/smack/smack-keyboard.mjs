// SPDX-License-Identifier: Apache-2.0
// Keyboard smacker: a slim white keyboard held by one end, keys to the front, with a mint Enter and a coral Escape and
// its curly cable swinging from the top. Free for everyone.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-keyboard', name: 'Keyboard', kind: 'wearable', slot: 'smack', rarity: 'common', colour: '#f3efe6', order: 1, stats: { weight: 1, length: 0.41 },
  hit: { word: 'CLACK!', debris: 'keys', stars: 3, sound: 'clack', grabs: 'keyboard' },
  description: 'The classic. Light, loud and always at hand.',
  build(THREE, k) {
    const white = k.mat.satin('case', 0xf1eee8, { roughness: 0.4 }), keys = k.mat.plastic('keys', 0xd9dde4, { roughness: 0.42 }), accent = k.mat.plastic('accent', k.P.mint, { roughness: 0.4 }),
      coral = k.mat.plastic('escape', k.P.coral, { roughness: 0.4 }), cable = k.mat.rubber('cable', 0x3a3f4a);
    const L = 0.44, W = 0.15, T = 0.024, Y0 = -0.05; // it runs from y = Y0 up, keys facing +Z
    k.add(white, k.box([W, L, T], { r: 0.008, seg: 2, at: [0, Y0 + L / 2, 0] }), { crease: 40 });
    const P = 0.0262, cols = 5, rows = 15;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const m = r === rows - 1 && c === 0 ? coral : r === 2 && c === cols - 1 ? accent : keys;
      k.add(m, k.keycap(P - 0.005, P - 0.005, 0.008, { taper: 0.8, rot: [Math.PI / 2, 0, 0], at: [(c - (cols - 1) / 2) * P, Y0 + 0.04 + r * P, T / 2 - 0.001] }), { crease: 35 });
    }
    k.add(keys, k.box([P - 0.005, 0.1, 0.008], { r: 0.003, at: [0, Y0 + 0.04 + 0.5 * P - 0.004 + 0.05 - P / 2, T / 2 + 0.003] }), { crease: 40 }); // the space bar along the bottom
    // the curly cable from the top end, hanging down the back
    const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 14; pts.push([Math.cos(a) * 0.012 + 0.04 * Math.sin(t * 2.2), Y0 + L + 0.01 + 0.05 * Math.sin(t * Math.PI) - t * 0.2, -0.03 - t * 0.05 + Math.sin(a) * 0.012]); }
    k.add(cable, k.sweep(pts, 0.0035, { seg: 160, radial: 5 }), { crease: 70 });
    k.add(cable, k.box([0.022, 0.02, 0.012], { r: 0.004, at: [0, Y0 + L + 0.008, -0.012] }), { crease: 40 });
  },
};
