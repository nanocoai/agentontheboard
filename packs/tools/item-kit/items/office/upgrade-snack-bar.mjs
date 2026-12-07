// SPDX-License-Identifier: Apache-2.0
// Snack bar: a navy island counter with a white top, a coral band and a neon pizza slice on its front; on top a pizza
// under a glass dome with a warm heat lamp, a popcorn bucket, a jar of sweets and a glowing drinks fridge full of
// cans. 1.9 m wide and 0.9 m deep, it stands free (attach: its middle on the place).
// Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-snack-bar', name: 'Snack bar', kind: 'office', rarity: 'rare', colour: '#ff8a3d', order: 3, anchor: 'back',
  fixture: 'snack-bar', attach: { offset: [0, 0, -0.46] },
  description: 'Hot pizza, popcorn, sweets and cold drinks, all on the house. Well, on the team.',
  motion: [{ material: 'neon', prop: 'glow', wave: 'sine', amp: 0.3, freq: 2 }],
  icon: { yaw: 24, pitch: 22 },
  build(THREE, k) {
    const navy = k.mat.satin('navy', 0x1f2f5c, { roughness: 0.42 }), white = k.mat.satin('top', 0xf7f5f0, { roughness: 0.3 }), coral = k.mat.satin('coral', 0xff6a5c, { roughness: 0.4 }),
      dark = k.mat.satin('dark', 0x1d2029, { roughness: 0.45 }), glass = k.mat.glass('glass', 0xeef8ff, 0.2), crust = k.mat.satin('crust', 0xe0a050, { roughness: 0.6 }),
      cheese = k.mat.satin('cheese', 0xffd35c, { roughness: 0.45 }), pepperoni = k.mat.satin('pepperoni', 0xc7362b, { roughness: 0.45 }), teal = k.mat.gloss('fridge', 0x2bb8a8, { roughness: 0.25 }),
      mint = k.mat.gloss('can-mint', 0x5cf2b0, { roughness: 0.3 }), gold = k.mat.gloss('can-gold', 0xffc93d, { roughness: 0.3 }), glow = k.mat.glow('warm', 0xffc97a, 2.4),
      cool = k.mat.glow('cool', 0xdff4ff, 2), neon = k.mat.glow('neon', 0xff9a3c, 2.8);
    const W = 1.86, D = 0.86, TOP = 1.0;
    // the counter: navy body, dark kick, coral band, white top
    k.add(navy, k.box([W, TOP - 0.09, D], { r: 0.04, seg: 3, at: [0, 0.05 + (TOP - 0.09) / 2, D / 2] }), { crease: 40 });
    k.add(dark, k.box([W - 0.06, 0.05, D - 0.06], { at: [0, 0.025, D / 2] }));
    k.add(coral, k.box([W + 0.02, 0.06, D + 0.02], { r: 0.02, seg: 2, at: [0, TOP - 0.12, D / 2] }), { crease: 40 });
    k.add(white, k.box([W + 0.06, 0.05, D + 0.06], { r: 0.018, seg: 2, at: [0, TOP - 0.025, D / 2] }), { crease: 40 });
    // a neon pizza slice on the front: the outline, the crust line and three pepperoni rings
    const F = D + 0.012, sl = [[-0.18, 0.75], [0.18, 0.75], [0, 0.25]];
    k.add(neon, k.sweep([...sl, sl[0]].map(([x, y]) => [x, y, F]), 0.012, { seg: 60, radial: 6, curve: 'chordal', closed: true }), { crease: 70 });
    k.add(neon, k.sweep(k.arc(0, 0.75, 0.18, 0.05, 180, 0, 12).map(([x, y]) => [x, y, F]), 0.012, { seg: 24, radial: 6 }), { crease: 70 });
    for (const [x, y] of [[-0.06, 0.62], [0.06, 0.55], [-0.01, 0.42]]) k.add(neon, k.torus(0.03, 0.008, { axis: 'z', radial: 6, tubular: 20, at: [x, y, F] }));
    // a pizza under a glass dome on a stand, a heat lamp over it
    const PX = -0.52, PZ = 0.45, PY = TOP + 0.08;
    k.add(dark, k.cyl(0.04, 0.08, { seg: 16, at: [PX, TOP + 0.04, PZ] }));
    k.add(white, k.cyl(0.2, 0.012, { seg: 40, at: [PX, PY, PZ] }));
    k.add(crust, k.cyl(0.17, 0.018, { seg: 40, bevel: 0.008, phi: Math.PI * 1.7, at: [PX, PY + 0.014, PZ] }));
    k.add(cheese, k.cyl(0.152, 0.006, { seg: 40, phi: Math.PI * 1.7, at: [PX, PY + 0.024, PZ] }));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 1.6 + 0.2, r = 0.05 + (i % 3) * 0.035; k.add(pepperoni, k.cyl(0.022, 0.006, { seg: 14, at: [PX + Math.cos(a) * r, PY + 0.03, PZ - Math.sin(a) * r] })); }
    k.add(glass, k.lathe(k.round([[0.21, 0], [0.21, 0.08, 0.06], [0.12, 0.2, 0.05], [0, 0.21]], 4), { seg: 36, at: [PX, PY + 0.006, PZ] }), { crease: 60 });
    k.add(dark, k.torus(0.21, 0.006, { radial: 6, tubular: 40, at: [PX, PY + 0.01, PZ] }));
    k.add(dark, k.sphere(0.022, { w: 12, h: 8, scale: [1, 0.8, 1], at: [PX, PY + 0.232, PZ] }));
    k.add(dark, k.sweep([[PX - 0.28, TOP, PZ - 0.3], [PX - 0.28, TOP + 0.62, PZ - 0.3], [PX - 0.05, TOP + 0.66, PZ - 0.1], [PX, TOP + 0.58, PZ]], 0.012, { seg: 16, radial: 8 }), { crease: 60 });
    k.add(dark, k.lathe([[0.01, 0], [0.11, -0.08], [0.115, -0.09], [0, -0.03]], { seg: 24, at: [PX, TOP + 0.58, PZ] }), { crease: 40 });
    k.add(glow, k.cyl(0.1, 0.006, { seg: 24, at: [PX, TOP + 0.495, PZ] }));
    // a popcorn bucket and a jar of sweets
    k.add(coral, k.lathe([[0, 0], [0.07, 0], [0.1, 0.2], [0, 0.2]], { seg: 16, at: [-0.08, TOP, 0.6] }), { crease: 20 });
    for (let i = 0; i < 8; i++) k.add(white, k.box([0.012, 0.2, 0.012], { rot: [0, (i / 8) * Math.PI * 2, -0.14], at: [-0.08 + Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8) * 0.087, TOP + 0.1, 0.6 - Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8) * 0.087] }));
    const rnd = k.rng(4);
    for (let i = 0; i < 18; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 0.08; k.add(cheese, k.sphere(0.022, { w: 7, h: 5, at: [-0.08 + Math.cos(a) * r, TOP + 0.2 + rnd() * 0.05, 0.6 + Math.sin(a) * r] }), { crease: 20 }); }
    k.add(glass, k.lathe(k.round([[0, 0], [0.08, 0, 0.02], [0.085, 0.18, 0.02], [0.05, 0.2], [0, 0.2]], 3), { seg: 24, at: [0.14, TOP, 0.62] }), { crease: 60 });
    for (let i = 0; i < 16; i++) k.add([coral, mint, gold, pepperoni][i % 4], k.sphere(0.018, { w: 8, h: 6, at: [0.14 + (rnd() - 0.5) * 0.1, TOP + 0.025 + Math.floor(i / 5) * 0.03, 0.62 + (rnd() - 0.5) * 0.1] }));
    // the drinks fridge: a teal shell open at the front, a light inside, three rows of cans, a cool light, a glass door
    const FX = 0.6, FW = 0.5, FH = 0.62, FD = 0.46, FZ = 0.38, T = 0.035, FF = FZ + FD / 2; // FF: the front face
    k.add(teal, k.box([FW, FH, T], { r: 0.012, seg: 2, at: [FX, TOP + FH / 2, FZ - FD / 2 + T / 2] }), { crease: 40 });
    for (const s of [-1, 1]) k.add(teal, k.box([T, FH, FD], { r: 0.012, seg: 2, at: [FX + s * (FW / 2 - T / 2), TOP + FH / 2, FZ] }), { crease: 40 });
    for (const y of [T / 2, FH - T / 2]) k.add(teal, k.box([FW, T, FD], { r: 0.012, seg: 2, at: [FX, TOP + y, FZ] }), { crease: 40 });
    k.add(white, k.box([FW - 2 * T, FH - 2 * T, 0.006], { at: [FX, TOP + FH / 2, FZ - FD / 2 + T + 0.003] }));
    for (const y of [0.2, 0.37]) k.add(white, k.box([FW - 2 * T, 0.012, FD - T - 0.03], { at: [FX, TOP + y, FZ + T / 2 - 0.015] }));
    k.add(cool, k.box([FW - 2 * T - 0.04, 0.01, 0.03], { at: [FX, TOP + FH - T - 0.008, FF - 0.06] }));
    [T, 0.206, 0.376].forEach((sy, r) => { for (let i = 0; i < 5; i++) k.add([coral, mint, gold][(i + r) % 3], k.cyl(0.03, 0.12, { seg: 14, bevel: 0.006, at: [FX - 0.16 + i * 0.08, TOP + sy + 0.06, FF - 0.08] }), { crease: 50 }); });
    k.add(glass, k.box([FW - 0.02, FH - 0.02, 0.012], { r: 0.004, seg: 1, at: [FX, TOP + FH / 2, FF + 0.006] }), { crease: 40 });
    k.add(white, k.box([0.02, 0.24, 0.02], { r: 0.008, seg: 1, at: [FX - FW / 2 + 0.05, TOP + FH / 2, FF + 0.025] }), { crease: 40 });
  },
};
