// SPDX-License-Identifier: Apache-2.0
// A knitted football scarf (slot neck): a band round the body at the origin's height, a little lower at the front, a
// knot at the wearer's left and two fringed ends hanging down the front. Made round a body 0.66 m across (the apps fit
// it to the wearer's body under the face). `blocks` says which colour each stretch is, along the band and the ends.
const R = 0.352, HB = 0.088, TH = 0.03;
// the band: u round it (0 the front), v across it (0 bottom, 1 top)
const band = (u0, u1) => (u, v) => { const a = (u0 + (u1 - u0) * u) * Math.PI * 2, r = R + 0.012 * Math.sin(v * Math.PI), y = (v - 0.5) * HB - 0.028 * (1 + Math.cos(a)) / 2; return [Math.sin(a) * r, y, Math.cos(a) * r * 1.02]; };

export function buildScarf(THREE, k, { colours, blocks, ends, fringe }) {
  const mats = colours.map((c, i) => k.mat.fabric('knit' + i, c, { roughness: 0.96 })), fr = k.mat.fabric('fringe', fringe, { roughness: 0.96 });
  const add = (s, m) => { k.add(m, s.front, { crease: 75 }); k.add(m, s.back, { crease: 75 }); k.add(m, s.edge, { crease: 75 }); };
  // the band round the body, in stretches of colour
  const n = blocks.length;
  for (let i = 0; i < n; i++) add(k.slab(band(i / n, (i + 1) / n), 6, 4, TH), mats[blocks[i]]);
  // the knot at the wearer's left, at the front
  const ka = 0.42, kx = Math.sin(ka) * (R + 0.03), kz = Math.cos(ka) * (R + 0.03) * 1.02;
  k.add(mats[ends[0]], k.sphere(0.05, { w: 18, h: 12, scale: [1.15, 0.9, 0.7], at: [kx, -0.035, kz] }), { crease: 70 });
  // the two ends: hanging from the knot down the front, a little apart, each in stretches of colour
  for (const [dx, tilt, len] of [[-0.03, 0.08, 0.42], [0.045, -0.1, 0.36]]) {
    const top = [kx + dx, -0.05, kz + 0.02], m = ends.length;
    for (let i = 0; i < m; i++) {
      const v0 = i / m, v1 = (i + 1) / m;
      const fn = (u, v) => { const t = v0 + (v1 - v0) * v, y = top[1] - len * t, x = top[0] + (u - 0.5) * 0.1 + tilt * len * t; return [x, y, top[2] + 0.03 * t + 0.008 * Math.sin(u * Math.PI)]; };
      add(k.slab(fn, 4, 3, 0.022), mats[ends[i]]);
    }
    // the fringe
    for (let j = 0; j < 7; j++) { const x = top[0] - 0.045 + j * 0.015 + tilt * len, y = top[1] - len - 0.024; k.add(fr, k.box([0.007, 0.05, 0.007], { r: 0.0025, seg: 1, at: [x, y, top[2] + 0.032] })); }
  }
}
