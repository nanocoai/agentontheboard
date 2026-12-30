// SPDX-License-Identifier: Apache-2.0
// Old monitor: a deep beige box of glass and dust on a wooden pole. Its screen still shows a sad face, a yellow note says that
// nobody may switch it off, and its plug hangs down behind.
// Smack anchor: the origin is the grip of the hand; the pole along +Y, the striking end up, the screen to +Z.
export default {
  id: 'smack-monitor', name: 'Old monitor', kind: 'wearable', slot: 'smack', rarity: 'epic', colour: '#d8cba8', order: 11, stats: { weight: 4, length: 0.42 },
  hit: { word: 'KRRRZT!', debris: 'glass', stars: 6, sound: 'zap' },
  description: 'Eleven kilos. Nobody knows what still runs on it.',
  build(THREE, k) {
    const beige = k.mat.satin('box', 0xd9cba6, { roughness: 0.55 }), dark = k.mat.satin('dark', 0x4b4738, { roughness: 0.6 }), glass = k.mat.gloss('screen', 0x0d2b26, { roughness: 0.08 }), text = k.mat.glow('text', 0x5dffa0, 2.6), note = k.mat.matte('note', 0xffe14d), oak = k.mat.wood('handle', 0xb07a45, { roughness: 0.55 }), ink = k.mat.satin('ink', 0x2b3350, { roughness: 0.6 }), led = k.mat.glow('led', 0xffa530, 2.2);
    const Y = 0.345, W = 0.27, H = 0.235;
    k.add(oak, k.lathe(k.round([[0, -0.11], [0.019, -0.11, 0.008], [0.0215, 0.02, 0.05], [0.018, 0.24], [0, 0.24]], 3), { seg: 18 }), { crease: 50 }); k.add(dark, k.cyl(0.034, 0.028, { seg: 20, at: [0, Y - H / 2 - 0.006, -0.01] }));
    // the box: a thick frame in front, behind it the hump
    k.add(beige, k.box([W, H, 0.07], { r: 0.016, seg: 2, at: [0, Y, 0.05] }), { crease: 40 }); k.add(beige, k.box([W - 0.03, H - 0.026, 0.07], { r: 0.014, seg: 1, at: [0, Y, -0.006] }), { crease: 40 });
    { const g = k.frustum(0.158, 0.105, 0.09, { sides: 4 }); g.rotateX(-Math.PI / 2); g.scale(1, 0.86, 1); g.translate(0, Y + 0.004, -0.036); k.add(beige, g, { crease: 30 }); } for (let i = 0; i < 5; i++) k.add(dark, k.box([0.12 - i * 0.008, 0.005, 0.006], { rot: [0.4, 0, 0], at: [0, Y + 0.096 - i * 0.005, -0.028 - i * 0.017] }));
    // the glass bulges out of a dark frame, and on it: a face, the last words, a cursor
    k.add(dark, k.box([W - 0.042, H - 0.062, 0.006], { r: 0.0028, seg: 1, at: [0, Y + 0.012, 0.0845] }), { crease: 40 }); const sx = W / 2 - 0.029, sy = H / 2 - 0.039, bulge = (x, y) => 0.0875 + 0.013 * (1 - (x / sx) ** 2) * (1 - (y / sy) ** 2);
    k.add(glass, k.surface((u, v) => { const x = (u * 2 - 1) * sx, y = (v * 2 - 1) * sy; return [x, Y + 0.012 + y, bulge(x, y)]; }, 14, 12), { crease: 70 });
    const on = (x, y, w, h, m = text) => k.add(m, k.box([w, h, 0.003], { at: [x, Y + 0.012 + y, bulge(x, y) + 0.0012] }));
    on(-0.056, 0.036, 0.011, 0.011); on(-0.056, 0.008, 0.011, 0.011); for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 2.1; on(-0.012 - Math.cos(a) * 0.024, 0.022 + Math.sin(a) * 0.034, 0.0085, 0.0095); }
    for (const [i, w] of [0.09, 0.062].entries()) on(-0.098 + 0.034 + w / 2, -0.028 - i * 0.013, w, 0.0052); on(0.012, -0.041, 0.008, 0.008);
    // knobs, a lamp, and the note
    for (const x of [0.066, 0.09]) k.add(dark, k.cyl(0.0075, 0.008, { seg: 14, axis: 'z', at: [x, Y - H / 2 + 0.018, 0.088] })); k.add(led, k.sphere(0.0045, { w: 8, h: 6, at: [0.112, Y - H / 2 + 0.018, 0.086] })); k.add(ink, k.box([0.034, 0.008, 0.003], { at: [-0.095, Y - H / 2 + 0.018, 0.086] }));
    { const g = k.box([0.066, 0.06, 0.002], { rot: [-0.12, 0, -0.16], at: [0.094, Y + H / 2 - 0.018, 0.0925] }); k.add(note, g); for (let i = 0; i < 3; i++) k.add(ink, k.box([0.044 - i * 0.009, 0.0042, 0.002], { rot: [-0.12, 0, -0.16], at: [0.093 - i * 0.004, Y + H / 2 - 0.004 - i * 0.0135, 0.0948 - i * 0.0012] })); }
    // the cable that was once in a wall
    k.add(dark, k.sweep([[0.05, Y - 0.06, -0.1], [0.07, Y - 0.09, -0.135], [0.075, Y - 0.17, -0.13], [0.055, Y - 0.24, -0.12], [0.07, Y - 0.29, -0.125]], 0.0055, { seg: 26, radial: 7 }), { crease: 70 }); k.add(dark, k.box([0.022, 0.03, 0.02], { r: 0.005, seg: 1, at: [0.0705, Y - 0.302, -0.125] })); for (const x of [-0.005, 0.005]) k.add(led, k.box([0.0025, 0.014, 0.005], { at: [0.0705 + x, Y - 0.323, -0.125] }));
  },
};
