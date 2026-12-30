// SPDX-License-Identifier: Apache-2.0
// Banhammer: the hammer of a very strict moderator: a head of dark violet stone between golden rings, both faces glow red and
// carry the sign for "no", golden studs, a long handle bound in gold.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the head across at the top (it lands with an end of it).
export default {
  id: 'smack-ban', name: 'Banhammer', kind: 'wearable', slot: 'smack', rarity: 'legendary', colour: '#ff3d5a', order: 13, stats: { weight: 5, length: 0.52 },
  hit: { word: 'BANNED!', debris: 'sparks', stars: 8, sound: 'thud' },
  description: 'This discussion is now closed.',
  build(THREE, k) {
    const stone = k.mat.satin('stone-dark', 0x33254c, { roughness: 0.34 }), gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.2 }), glow = k.mat.glow('ember', 0xff2f4d, 2.4), wood = k.mat.satin('grip-dark', 0x221833, { roughness: 0.5 }), white = k.mat.glow('sign', 0xfff1e0, 1.6);
    k.add(wood, k.lathe(k.round([[0, -0.13], [0.02, -0.13, 0.006], [0.0235, 0.03, 0.05], [0.019, 0.4], [0, 0.4]], 3), { seg: 18 }), { crease: 50 }); k.add(gold, k.gem(0.03, 0.05, { facets: 8, at: [0, -0.142, 0] }), { crease: 10 });
    for (const y of [-0.115, 0.075, 0.2, 0.31]) k.add(gold, k.band(0.017, 0.0295, 0.016, { seg: 18, steps: 1, at: [0, y, 0] })); for (let i = 0; i < 7; i++) k.add(gold, k.torus(0.0225, 0.0026, { radial: 5, tubular: 14, rot: [0.35, 0, 0], at: [0, -0.085 + i * 0.022, 0] }), { crease: 70 });
    // the head: eight sides, two thick rings, glowing ends
    const Y = 0.46, R = 0.118, L = 0.34, X = (g) => { g.rotateX(Math.PI / 8); g.translate(0, Y, 0); return g; }, along = (pts, seg = 8) => X(k.lathe(pts, { seg, axis: 'x' }));
    k.add(stone, along([[0, -L / 2], [R * 0.9, -L / 2], [R, -L / 2 + 0.02], [R, -0.052], [R * 0.86, -0.03], [R * 0.86, 0.03], [R, 0.052], [R, L / 2 - 0.02], [R * 0.9, L / 2], [0, L / 2]]), { crease: 25 });
    for (const x of [-0.118, -0.052, 0.052, 0.118]) k.add(gold, along([[R - 0.006, x - 0.009], [R + 0.0085, x - 0.006], [R + 0.0085, x + 0.006], [R - 0.006, x + 0.009]]), { crease: 25 });
    for (const x of [-0.085, 0.085]) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2 + Math.PI / 8, r = R * Math.cos(Math.PI / 8); k.add(gold, k.sphere(0.0085, { w: 8, h: 5, at: [x, Y + Math.cos(a) * r, Math.sin(a) * r] }), { crease: 70 }); }
    k.add(glow, k.band(R * 0.8, R * 0.87, 0.052, { seg: 8, axis: 'x', rot: [Math.PI / 8, 0, 0], at: [0, Y, 0] }), { crease: 25 });
    for (const s of [-1, 1]) {
      const x = s * (L / 2 + 0.001); k.add(glow, k.cyl(R * 0.82, 0.008, { seg: 30, steps: 1, axis: 'x', bevel: 0.002, at: [x, Y, 0] })); k.add(gold, k.torus(R * 0.86, 0.0085, { axis: 'x', radial: 7, tubular: 30, at: [x, Y, 0] }), { crease: 70 });
      k.add(white, k.torus(R * 0.54, 0.0095, { axis: 'x', radial: 7, tubular: 26, at: [x + s * 0.005, Y, 0] }), { crease: 70 }); k.add(white, k.box([0.012, R * 1.02, 0.018], { r: 0.004, seg: 1, rot: [s * 0.785, 0, 0], at: [x + s * 0.005, Y, 0] }));
    }
    k.add(gold, k.lathe(k.round([[0, 0], [0.044, 0, 0.004], [0.034, 0.03, 0.01], [0.021, 0.045], [0, 0.045]], 3), { seg: 20, rot: [Math.PI, 0, 0], at: [0, Y - R * 0.83, 0] }), { crease: 45 });
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62; k.add(gold, k.cyl(0.0125, 0.038, { rTop: 0.001, seg: 8, rot: [a, 0, 0], at: [0, Y + Math.cos(a) * (R * 0.86 + 0.014), Math.sin(a) * (R * 0.86 + 0.014)] }), { crease: 40 }); } // a small crown on top
  },
};
