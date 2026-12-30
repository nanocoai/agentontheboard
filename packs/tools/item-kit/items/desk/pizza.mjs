// SPDX-License-Identifier: Apache-2.0
// Pizza: an open box with a red slice printed on its lid, in it a pizza with salami and basil. One slice is gone, one is
// pulled out and its cheese still holds on.
export default {
  id: 'pizza', name: 'Pizza', kind: 'desk', place: 'desk', rarity: 'common', colour: '#f2b134', order: 12, anchor: 'bottom',
  description: 'For two teams, or for one developer.',
  icon: { yaw: 24, pitch: 34 },
  build(THREE, k) {
    const box = k.mat.matte('bag-box', 0xe7d3b1), crust = k.mat.satin('crust', 0xc9803a, { roughness: 0.6 }), cheese = k.mat.gloss('cheese', 0xffc845, { roughness: 0.28 }), red = k.mat.satin('salami', 0xc8372c, { roughness: 0.4 }), dark = k.mat.satin('salami-dark', 0x8f2320, { roughness: 0.5 }), leaf = k.mat.satin('leaf', 0x3f9b4a, { roughness: 0.5 });
    const W = 0.31, H = 0.034, T = 0.004, R = 0.134, rnd = k.rng(8);
    k.add(box, k.box([W, T, W], { at: [0, T / 2, 0] })); for (const s of [-1, 1]) { k.add(box, k.box([T, H, W], { at: [s * (W / 2 - T / 2), H / 2, 0] })); k.add(box, k.box([W, H, T], { at: [0, H / 2, s * (W / 2 - T / 2)] })); }
    // the lid leans back; on it a slice in red
    const lid = (g) => { g.rotateX(-0.32); g.translate(0, H, -W / 2); return g; }; k.add(box, lid(k.box([W, W, T], { at: [0, W / 2, 0] }))); for (const s of [-1, 1]) k.add(box, lid(k.extrude(k.poly([[0, 0.004], [0.03, 0.02], [0.03, W - 0.02], [0, W - 0.004]]), T, { rot: [0, Math.PI / 2, 0], at: [s * (W / 2 - T / 2), 0, 0.03] })));
    const print = (m, pts, z, r = 0) => k.add(m, lid(k.extrude(r ? k.circle(r, pts[0], pts[1]) : k.poly(k.round(pts, 4)), 0.0016, { at: [0, 0, z] })));
    print(red, [[-0.058, 0.2, 0.02], [0.058, 0.2, 0.02], [0, 0.075, 0.012], [-0.058, 0.2]], 0.0026); print(cheese, [[-0.044, 0.188, 0.012], [0.044, 0.188, 0.012], [0, 0.094, 0.01], [-0.044, 0.188]], 0.0036); for (const p of [[-0.017, 0.168], [0.02, 0.171], [0.001, 0.138]]) print(red, p, 0.0046, 0.0085);
    // eight slices: the third is gone, the first is on its way out
    const n = 8, wide = Math.PI * 2 / n; for (let i = 0; i < n; i++) {
      if (i === 2) continue; const a0 = i * wide + 0.02, out = i === 1 ? 0.045 : 0, m = a0 + wide / 2 - 0.02, put = (g) => { g.translate(Math.cos(m) * out, T + (i === 1 ? 0.006 : 0), 0.004 + Math.sin(m) * out); return g; }, turn = -a0 + Math.PI / 2;
      k.add(cheese, put(k.lathe([[0, 0], [R - 0.012, 0], [R - 0.01, 0.012], [0, 0.0125]], { seg: 6, phi0: turn - wide + 0.04, phi: wide - 0.04 })), { crease: 50 });
      k.add(crust, put(k.sweep(Array.from({ length: 7 }, (_, j) => { const a = a0 + (wide - 0.04) * j / 6; return [Math.cos(a) * (R - 0.007), 0.0105, Math.sin(a) * (R - 0.007)]; }), (t) => 0.0128 + 0.0014 * Math.sin(t * 9 + i), { seg: 8, radial: 9 })), { crease: 70 });
      for (const [r, q] of [[0.052, -0.05], [0.096, i % 2 ? 0.17 : -0.2]]) { const a = m + q + (rnd() - 0.5) * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r; k.add(red, put(k.cyl(0.0165, 0.0045, { seg: 16, steps: 1, at: [x, 0.0142, z] }))); k.add(dark, put(k.torus(0.0155, 0.0014, { radial: 5, tubular: 16, at: [x, 0.0162, z] }))); }
      if (i % 2 === 0) { const a = m + 0.02, x = Math.cos(a) * 0.076, z = Math.sin(a) * 0.076; for (const s of [-1, 1]) k.add(leaf, put(k.sphere(1, { w: 10, h: 6, scale: [0.0145, 0.0022, 0.007], rot: [0, a * 2 + s * 0.5, s * 0.25], at: [x + s * 0.007, 0.0165, z] })), { crease: 70 }); }
    }
    // cheese between the slice that leaves and the ones that stay
    for (const [a, r] of [[wide * 1.02, 0.05], [wide * 1.0, 0.09], [wide * 0.98, 0.112]]) { const m = 1.5 * wide; k.add(cheese, k.sweep([[Math.cos(a) * r, 0.014, Math.sin(a) * r + 0.004], [Math.cos(a) * r + Math.cos(m) * 0.022, 0.01, Math.sin(a) * r + Math.sin(m) * 0.022 + 0.004], [Math.cos(a) * r + Math.cos(m) * 0.044, 0.019, Math.sin(a) * r + Math.sin(m) * 0.044 + 0.004]], (t) => 0.0035 - 0.0052 * t * (1 - t), { seg: 10, radial: 6 }), { crease: 70 }); }
  },
};
