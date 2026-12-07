// SPDX-License-Identifier: Apache-2.0
// Mini fridge: a retro pastel mini fridge with a rounded body, a chrome handle and badge, a door seal line, short feet,
// and two magnets on the door. It stands on the floor beside the desk.
export default {
  id: 'mini-fridge', name: 'Mini fridge', kind: 'desk', place: 'floor', rarity: 'rare', colour: '#86c5e8', order: 8, anchor: 'bottom',
  description: 'Cold drinks within arm’s reach. Retro, quiet, always on.',
  build(THREE, k) {
    const body = k.mat.gloss('body', 0x8ccbe9, { roughness: 0.2 }), chrome = k.mat.chrome('chrome'), seal = k.mat.rubber('seal', 0x2a2f3a), heart = k.mat.gloss('magnet', k.P.coral),
      note = k.mat.matte('note', 0xffe37a, { roughness: 0.7 }), ink = k.mat.matte('ink', 0x3b7cf5);
    const W = 0.48, H = 0.78, D = 0.46, Y = 0.045; // body size, raised on feet
    k.add(body, k.box([W, H, D], { r: 0.07, seg: 4, at: [0, Y + H / 2, -0.02] }), { crease: 50 });
    k.add(seal, k.box([W - 0.006, H - 0.006, 0.012], { r: 0.066, seg: 4, at: [0, Y + H / 2, D / 2 - 0.016] }), { crease: 50 });
    k.add(body, k.box([W, H, 0.05], { r: 0.024, seg: 3, scale: [1, 1, 1], at: [0, Y + H / 2, D / 2 + 0.012] }), { crease: 50 }); // the door
    // the handle on the right side of the door, the badge near the top
    k.add(chrome, k.sweep([[0.19, Y + H * 0.82, 0.25], [0.205, Y + H * 0.8, 0.29], [0.205, Y + H * 0.52, 0.29], [0.19, Y + H * 0.5, 0.25]], 0.011, { seg: 24, radial: 10 }));
    k.add(chrome, k.box([0.14, 0.04, 0.008], { r: 0.012, at: [-0.07, Y + H - 0.08, D / 2 + 0.04] }), { crease: 40 });
    k.add(ink, k.box([0.1, 0.008, 0.004], { r: 0.002, at: [-0.07, Y + H - 0.08, D / 2 + 0.045] }));
    // the feet and a vent at the bottom
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(chrome, k.lathe(k.round([[0, 0], [0.028, 0, 0.005], [0.018, Y + 0.002], [0, Y + 0.002]], 2), { seg: 16, at: [sx * 0.17, 0, sz * 0.15] }), { crease: 50 });
    for (let i = 0; i < 4; i++) k.add(seal, k.box([0.26, 0.007, 0.006], { r: 0.003, at: [0, Y + 0.05 + i * 0.016, D / 2 + 0.038] }));
    // magnets: a heart and a sticky note
    k.add(heart, k.extrude(k.heart(0.07), 0.012, { bevel: 0.004, rot: [0, 0, 0.2], at: [-0.12, Y + H * 0.55, D / 2 + 0.042] }), { crease: 35 });
    k.add(note, k.box([0.09, 0.09, 0.004], { r: 0.003, rot: [0, 0, -0.12], at: [-0.02, Y + H * 0.7, D / 2 + 0.039] }));
  },
};
