// SPDX-License-Identifier: Apache-2.0
// Espresso bar: a long coffee counter with an oak slatted front, a white stone top and a brass foot rail; a red twin
// group espresso machine with gauges and a steam wand, a grinder full of beans, a glass case of croissants, donuts and
// macarons, cups, and an oak frame with three brass pendant lamps and a glowing coffee sign. It covers the office's
// coffee counter: 2.74 m wide, 1.04 m deep, the top at 1.1 m (attach: its middle on the place, 0.52 m in front of its
// back); the machine stands where the old one stands. Office anchor: the middle of the bottom of its back face.
export default {
  id: 'upgrade-espresso-bar', name: 'Espresso bar', kind: 'office', rarity: 'rare', colour: '#b07a45', order: 2, anchor: 'back',
  fixture: 'espresso-bar', attach: { offset: [0, 0, -0.52] },
  description: 'A proper espresso bar: twin-group machine, fresh pastries and warm lamps. The kitchen, upgraded.',
  icon: { yaw: 22, pitch: 12 },
  build(THREE, k) {
    const oak = k.mat.wood('oak', 0xc08a55, { roughness: 0.5 }), body = k.mat.wood('body', 0x5a3524, { roughness: 0.5 }), stone = k.mat.gloss('stone', 0xf3f0ea, { roughness: 0.18 }),
      dark = k.mat.satin('dark', 0x22252c, { roughness: 0.45 }), chrome = k.mat.chrome('chrome'), red = k.mat.gloss('machine', 0xd8283a, { roughness: 0.18 }), brass = k.mat.gold('brass', 0xe2b65e, { roughness: 0.25 }),
      glass = k.mat.glass('glass', 0xeef8ff, 0.18), glow = k.mat.glow('warm', 0xffc97a, 2.6), bake = k.mat.satin('pastry', 0xd68a3c, { roughness: 0.5 }), icing = k.mat.satin('icing', 0xff8fb1, { roughness: 0.4 }),
      white = k.mat.ceramic('white', 0xfaf8f2), beans = k.mat.satin('beans', 0x4a2a1a, { roughness: 0.5 }), mint = k.mat.satin('macaron', 0x8fe3c4, { roughness: 0.5 });
    const W = 2.74, D = 1.04, TOP = 1.1;
    // the counter: body, kick, stone top, oak slats on the front, a brass foot rail
    k.add(body, k.box([W - 0.04, TOP - 0.08, D - 0.04], { at: [0, 0.03 + (TOP - 0.08) / 2, (D - 0.04) / 2] }));
    k.add(dark, k.box([W - 0.08, 0.06, D - 0.08], { at: [0, 0.03, (D - 0.04) / 2 - 0.02] }));
    k.add(stone, k.box([W, 0.05, D], { r: 0.012, seg: 2, at: [0, TOP - 0.025, D / 2] }), { crease: 40 });
    for (let i = 0; i < 26; i++) k.add(oak, k.box([0.075, TOP - 0.15, 0.022], { r: 0.008, seg: 1, at: [-W / 2 + 0.07 + i * ((W - 0.14) / 25), 0.07 + (TOP - 0.15) / 2, D - 0.03] }), { crease: 40 });
    k.add(brass, k.sweep([[-1.25, 0.2, D + 0.1], [1.25, 0.2, D + 0.1]], 0.018, { seg: 1, radial: 12, caps: 'round', capSteps: 3 }), { crease: 50 });
    for (const x of [-1.1, 0, 1.1]) k.add(brass, k.sweep([[x, 0.2, D + 0.1], [x, 0.2, D - 0.02]], 0.01, { seg: 1, radial: 8, caps: 'none' }));
    // the espresso machine (it stands over the place of the office's own machine)
    const MX = -0.6, MZ = 0.44, MY = TOP + 0.04;
    k.add(red, k.box([0.68, 0.62, 0.58], { r: 0.05, seg: 3, at: [MX, MY + 0.31, MZ] }), { crease: 40 });
    for (const sx of [-1, 1]) k.add(chrome, k.box([0.05, 0.04, 0.5], { r: 0.012, seg: 1, at: [MX + sx * 0.3, TOP + 0.02, MZ] }), { crease: 40 }); // feet rails
    k.add(chrome, k.box([0.6, 0.03, 0.5], { r: 0.008, seg: 1, at: [MX, MY + 0.635, MZ] }), { crease: 40 }); // the cup warmer
    k.add(chrome, k.box([0.6, 0.12, 0.012], { r: 0.006, seg: 1, at: [MX, MY + 0.5, MZ + 0.293] }), { crease: 40 }); // the front panel
    for (const sx of [-1, 1]) {
      const gx = MX + sx * 0.15;
      k.add(chrome, k.cyl(0.045, 0.06, { seg: 20, at: [gx, MY + 0.26, MZ + 0.32] }));
      k.add(dark, k.sweep([[gx, MY + 0.22, MZ + 0.34], [gx, MY + 0.21, MZ + 0.42], [gx, MY + 0.2, MZ + 0.5]], 0.014, { seg: 6, radial: 8 }), { crease: 60 }); // portafilter handle
      k.add(white, k.cyl(0.04, 0.012, { axis: 'z', seg: 20, at: [gx, MY + 0.5, MZ + 0.302] })); // a gauge
      k.add(dark, k.torus(0.04, 0.005, { axis: 'z', radial: 6, tubular: 20, at: [gx, MY + 0.5, MZ + 0.305] }));
      k.add(white, k.lathe(k.round([[0, 0], [0.025, 0, 0.004], [0.032, 0.05, 0.004], [0.028, 0.052], [0, 0.006]], 2), { seg: 16, at: [gx, MY + 0.06, MZ + 0.34] }), { crease: 50 }); // a cup under it
    }
    k.add(chrome, k.box([0.56, 0.03, 0.16], { r: 0.006, seg: 1, at: [MX, MY + 0.03, MZ + 0.36] }), { crease: 40 }); // the drip tray
    k.add(chrome, k.sweep([[MX + 0.3, MY + 0.42, MZ + 0.28], [MX + 0.38, MY + 0.36, MZ + 0.36], [MX + 0.37, MY + 0.12, MZ + 0.38]], 0.008, { seg: 12, radial: 6 }), { crease: 60 }); // the steam wand
    // the grinder full of beans
    k.add(dark, k.box([0.16, 0.24, 0.2], { r: 0.02, seg: 2, at: [-0.08, TOP + 0.12, 0.42] }), { crease: 40 });
    k.add(glass, k.lathe([[0.03, 0], [0.09, 0.16], [0.095, 0.17], [0, 0.17]], { seg: 20, at: [-0.08, TOP + 0.24, 0.42] }));
    k.add(beans, k.lathe([[0, 0], [0.03, 0], [0.075, 0.11], [0, 0.12]], { seg: 16, at: [-0.08, TOP + 0.245, 0.42] }));
    // the pastry case: glass on an oak base, two shelves
    const PX = 1.12, PZ = 0.6;
    k.add(oak, k.box([0.4, 0.04, 0.58], { r: 0.01, seg: 1, at: [PX, TOP + 0.02, PZ] }), { crease: 40 });
    k.add(glass, k.box([0.38, 0.3, 0.56], { r: 0.02, seg: 2, at: [PX, TOP + 0.04 + 0.15, PZ] }), { crease: 40 });
    k.add(glass, k.box([0.36, 0.008, 0.54], { at: [PX, TOP + 0.2, PZ] }));
    for (let i = 0; i < 3; i++) { const g = k.torus(0.03, 0.018, { radial: 8, tubular: 16, arc: Math.PI }); g.rotateZ(Math.PI); g.scale(1.2, 1, 1); g.translate(PX - 0.11 + i * 0.11, TOP + 0.07, PZ + 0.12); k.add(bake, g, { crease: 60 }); } // croissants
    for (let i = 0; i < 3; i++) { k.add(bake, k.torus(0.035, 0.016, { radial: 8, tubular: 20, at: [PX - 0.11 + i * 0.11, TOP + 0.06, PZ - 0.1] }), { crease: 60 }); k.add(icing, k.torus(0.035, 0.013, { radial: 8, tubular: 20, scale: [1, 0.6, 1], at: [PX - 0.11 + i * 0.11, TOP + 0.072, PZ - 0.1] }), { crease: 60 }); } // donuts
    for (let i = 0; i < 5; i++) { const m = [mint, icing, bake, mint, icing][i]; for (const dy of [0, 0.022]) k.add(m, k.cyl(0.022, 0.012, { seg: 14, bevel: 0.005, at: [PX - 0.13 + i * 0.065, TOP + 0.215 + dy, PZ + 0.05] }), { crease: 50 }); } // macarons
    // a few cups and saucers
    for (const [x, z] of [[0.28, 0.82], [0.42, 0.86], [0.62, 0.84]]) { k.add(white, k.cyl(0.05, 0.008, { seg: 18, at: [x, TOP + 0.004, z] })); k.add(white, k.lathe(k.round([[0, 0], [0.03, 0, 0.005], [0.04, 0.06, 0.004], [0.035, 0.062], [0, 0.008]], 2), { seg: 16, at: [x, TOP + 0.008, z] }), { crease: 50 }); k.add(beans, k.cyl(0.033, 0.004, { seg: 16, at: [x, TOP + 0.058, z] })); }
    // the oak frame with three pendant lamps and a coffee sign
    const FZ = D - 0.06, FY = 2.45;
    for (const sx of [-1, 1]) k.add(oak, k.box([0.06, FY - TOP, 0.06], { r: 0.01, seg: 1, at: [sx * (W / 2 - 0.05), TOP + (FY - TOP) / 2, FZ] }), { crease: 40 });
    k.add(oak, k.box([W - 0.04, 0.08, 0.08], { r: 0.012, seg: 1, at: [0, FY + 0.04, FZ] }), { crease: 40 });
    for (const x of [-0.85, 0.85, 0]) {
      const drop = x === 0 ? 0.08 : 0.42;
      k.add(dark, k.sweep([[x, FY, FZ], [x, FY - drop, FZ]], 0.004, { seg: 1, radial: 5, caps: 'none' }));
      if (x === 0) continue;
      k.add(brass, k.lathe([[0.012, 0], [0.02, 0.0], [0.13, -0.12], [0.135, -0.13], [0.125, -0.13], [0.0, -0.02]], { seg: 28, at: [x, FY - drop, FZ] }), { crease: 40 });
      k.add(glow, k.sphere(0.045, { w: 14, h: 10, at: [x, FY - drop - 0.11, FZ] }));
    }
    // the sign hangs in the middle: a dark board with a glowing cup and steam
    const SY = FY - 0.25;
    k.add(dark, k.box([0.46, 0.3, 0.03], { r: 0.02, seg: 2, at: [0, SY, FZ] }), { crease: 40 });
    const cup = [[-0.08, 0.05], [-0.07, -0.05, 0.03], [0.05, -0.05, 0.03], [0.06, 0.05], [-0.08, 0.05]];
    k.add(glow, k.sweep(k.round(cup, 3).map(([x, y]) => [x - 0.02, SY - 0.02 + y, FZ + 0.02]), 0.007, { seg: 40, radial: 6, curve: 'chordal' }), { crease: 70 });
    k.add(glow, k.sweep(k.arc(0.055, -0.02 + SY - 0.01, 0.03, 0.03, -80, 80, 10).map(([x, y]) => [x, y, FZ + 0.02]), 0.007, { seg: 14, radial: 6 }), { crease: 70 });
    for (const x of [-0.06, -0.02, 0.02]) k.add(glow, k.sweep([[x, SY + 0.05, FZ + 0.02], [x + 0.012, SY + 0.08, FZ + 0.02], [x - 0.008, SY + 0.11, FZ + 0.02]], 0.006, { seg: 10, radial: 6 }), { crease: 70 });
  },
};
