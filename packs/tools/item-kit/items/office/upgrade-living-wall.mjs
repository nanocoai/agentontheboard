// SPDX-License-Identifier: Apache-2.0
// Living wall: a framed wall of deep green moss with cushions of bright moss, ferns fanning out, ivy trailing over a
// long white planter, little pink and white flowers, and a warm grow light along the top. 2.3 m wide and 2.3 m tall
// (under the logo board), its back against the wall (attach: the wall is 0.19 m behind the place).
// Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-living-wall', name: 'Living wall', kind: 'office', rarity: 'rare', colour: '#3f9b5a', order: 1, anchor: 'back',
  fixture: 'living-wall', attach: { offset: [0, 0, -0.19] },
  description: 'A wall of moss, ferns and ivy under a warm grow light. The office breathes easier.',
  icon: { yaw: 22, pitch: 10 },
  build(THREE, k) {
    const cream = k.mat.satin('planter', 0xefe9dd, { roughness: 0.45 }), oak = k.mat.wood('oak', 0xb98b5c, { roughness: 0.5 }), back = k.mat.satin('backing', 0x22302a, { roughness: 0.6 }),
      soil = k.mat.matte('soil', 0x3e2b20, { roughness: 0.95 }), moss = k.mat.matte('moss', 0x24552f, { roughness: 0.9 }), cushion = k.mat.matte('cushion', 0x76c255, { roughness: 0.85 }), cushion2 = k.mat.matte('cushion-deep', 0x4a9444, { roughness: 0.85 }),
      fern = k.mat.satin('fern', 0x3f9b5a, { roughness: 0.55 }), ivy = k.mat.satin('ivy', 0x2f8a4c, { roughness: 0.5 }), pink = k.mat.satin('pink', 0xff8fb1, { roughness: 0.5 }),
      white = k.mat.satin('white', 0xfaf6ec, { roughness: 0.5 }), light = k.mat.glow('grow-light', 0xffe2b0, 2.2);
    const W = 2.3, H = 2.3, x0 = -1.08, x1 = 1.08, y0 = 0.47, y1 = 2.2, rnd = k.rng(11), N = k.noise3(5);
    // the planter with an oak rim and soil, the backing panel, the oak frame, the grow light
    k.add(cream, k.box([W, 0.42, 0.34], { r: 0.03, seg: 2, at: [0, 0.21, 0.17] }), { crease: 40 });
    k.add(oak, k.box([W + 0.02, 0.03, 0.36], { r: 0.01, seg: 1, at: [0, 0.435, 0.17] }), { crease: 40 });
    k.add(soil, k.box([W - 0.08, 0.012, 0.28], { at: [0, 0.452, 0.17] }));
    k.add(back, k.box([2.24, 1.8, 0.05], { at: [0, 1.35, 0.025] }));
    k.add(oak, k.box([W, 0.08, 0.13], { r: 0.012, seg: 1, at: [0, H - 0.04, 0.065] }), { crease: 40 });
    for (const s of [-1, 1]) k.add(oak, k.box([0.07, 1.84, 0.13], { r: 0.012, seg: 1, at: [s * (W / 2 - 0.035), 1.35, 0.065] }), { crease: 40 });
    k.add(back, k.box([2.1, 0.035, 0.07], { r: 0.01, seg: 1, rot: [0.35, 0, 0], at: [0, 2.2, 0.17] }), { crease: 40 });
    k.add(light, k.box([2.04, 0.006, 0.036], { rot: [0.35, 0, 0], at: [0, 2.184, 0.17] }));
    // the moss: a lumpy blanket over the panel
    k.add(moss, k.surface((u, v) => { const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * v, e = Math.min(u, 1 - u, v, 1 - v) < 0.02 ? 0 : 1;
      return [x, y, 0.05 + e * (0.012 + 0.035 * N(x * 5, y * 5, 0.5) + 0.012 * N(x * 17, y * 17, 3))]; }, 64, 52), { crease: 80 });
    // cushions of bright moss
    for (let i = 0; i < 64; i++) { const x = x0 + 0.08 + rnd() * (x1 - x0 - 0.16), y = y0 + 0.08 + rnd() * (y1 - y0 - 0.16), r = 0.035 + rnd() * rnd() * 0.11;
      k.add(i % 3 ? cushion2 : cushion, k.sphere(1, { w: 10, h: 6, scale: [r * (1 + rnd() * 0.4), r * 0.8, r * 0.38], rot: [0, 0, rnd() * 3], at: [x, y, 0.08 + 0.035 * N(x * 5, y * 5, 0.5)] }), { crease: 80 }); }
    // ferns: clumps of toothed fronds fanning out from the wall
    const frond = (L, Wd) => { const n = 8, right = [];
      for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) * Wd; right.push([w, (t * 0.92 + 0.04) * L]); if (i < n) right.push([w * 0.4, ((i + 0.6) / n) * 0.92 * L]); }
      const pts = [[0.004, 0], ...right, [0, L], ...right.slice().reverse().map(([x, y]) => [-x, y]), [-0.004, 0]];
      return k.warp(k.extrude(k.poly(pts), 0.003, { bevel: 0 }), (x, y, z) => [x, y - 0.18 * L * (y / L) ** 2, z + 0.55 * L * (y / L) ** 2]); };
    for (const [cx, cy, L] of [[-0.82, 1.75, 0.42], [-0.3, 1.25, 0.36], [0.35, 1.85, 0.44], [0.8, 1.1, 0.38], [-0.7, 0.85, 0.34], [0.05, 0.78, 0.3], [0.62, 1.55, 0.32]]) {
      const n = 7, base = rnd() * 0.4;
      for (let i = 0; i < n; i++) { const a = -1.5 + (i / (n - 1)) * 3 + base * 0.3 + (rnd() - 0.5) * 0.25, g = frond(L * (0.8 + rnd() * 0.3), 0.06);
        g.rotateZ(a); g.translate(cx, cy, 0.08); k.add(fern, g, { crease: 60 }); }
    }
    // ivy trailing down over the planter
    const leaf = k.extrude(k.heart(0.05), 0.003, { bevel: 0, curveSeg: 3 });
    for (const [sx, len] of [[-0.95, 0.42], [-0.55, 0.3], [-0.15, 0.48], [0.25, 0.36], [0.62, 0.5], [0.98, 0.32]]) {
      const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([sx + Math.sin(t * 5 + sx * 3) * 0.03, 0.62 - t * len, 0.33 + Math.sin(t * Math.PI) * 0.04]); }
      k.add(ivy, k.sweep(pts, 0.003, { seg: 16, radial: 4 }), { crease: 70 });
      for (let i = 1; i <= 8; i++) { const p = pts[i], g = leaf.clone(); g.rotateZ(Math.PI + (i % 2 ? 0.6 : -0.6)); g.rotateX(-0.4); g.scale(0.8 + 0.3 * (i % 3) / 2, 0.8 + 0.3 * (i % 3) / 2, 1); g.translate(p[0] + (i % 2 ? 0.02 : -0.02), p[1], p[2] + 0.01); k.add(ivy, g, { crease: 60 }); }
    }
    // little flowers in the moss
    for (let i = 0; i < 30; i++) { const x = x0 + 0.1 + rnd() * (x1 - x0 - 0.2), y = y0 + 0.1 + rnd() * (y1 - y0 - 0.2);
      k.add(i % 3 ? pink : white, k.sphere(0.022, { w: 8, h: 6, scale: [1, 1, 0.6], at: [x, y, 0.1 + 0.035 * N(x * 5, y * 5, 0.5)] }), { crease: 80 }); }
  },
};
