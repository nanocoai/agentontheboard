// SPDX-License-Identifier: Apache-2.0
// Egg chair: somebody sits in a broken egg. A real shell with a jagged edge, higher behind, the yolk as the cushion, all of it in a
// mint egg cup on wheels. The yolk wobbles (motion).
// Chair anchor: the origin is the middle of the seat's bottom at the floor; the front (+Z) faces the desk.
export default {
  id: 'egg-chair', name: 'Egg chair', kind: 'other', slot: 'chair', rarity: 'epic', colour: '#ffc53d', order: 6,
  description: 'Was here before the chicken.',
  motion: [{ node: 'yolk', prop: 'scale.x', wave: 'sine', amp: 0.02, freq: 2.6 }, { node: 'yolk', prop: 'scale.z', wave: 'sine', amp: 0.02, freq: 2.6, phase: 3.14 }],
  build(THREE, k) {
    const shell = k.mat.satin('shell', 0xf8efe2, { roughness: 0.45 }), inside = k.mat.satin('inside', 0xffffff, { roughness: 0.35 }), yolk = k.mat.gloss('yolk', 0xffb21f, { roughness: 0.14 }), white = k.mat.gloss('white', 0xfdfaf3, { roughness: 0.18 }), cup = k.mat.gloss('cup', 0x45cfa6, { roughness: 0.2 }), dark = k.mat.rubber('wheel', 0x2a2d35), spot = k.mat.satin('spot', 0xd9b48f);
    const Y0 = 0.17, CY = 0.76, RY = 0.6, RX = 0.55, rnd = k.rng(11), N = 26, teeth = Array.from({ length: N }, () => 0.03 + rnd() * 0.06), rim = (a) => { const b = (1 - Math.cos(a)) / 2, f = (a / (Math.PI * 2)) * N, i = Math.floor(f) % N, u = f - Math.floor(f), up = teeth[i], down = -teeth[(i + 1) % N] * 0.6; return 0.6 + 0.5 * Math.pow(b, 1.7) + (u < 0.5 ? up + (down - up) * u * 2 : down + (teeth[(i + 1) % N] - down) * (u - 0.5) * 2); };
    // the egg is narrower above
    const r = (y, o = 0) => { const q = Math.min(1, Math.max(-1, (y - CY) / RY)); return Math.max(0.001, RX * Math.sqrt(Math.max(0, 1 - q * q)) * (1 - 0.1 * q) - o); }, at = (o) => (u, v) => { const a = u * Math.PI * 2, top = rim(a), low = Y0 + o, q = 1 - (1 - v) ** 1.4, y = low + (top - low) * q; return [Math.sin(a) * r(y, o), y, Math.cos(a) * r(y, o)]; };
    k.add(shell, k.surface(at(0), N * 4, 10), { crease: 60 }); k.add(inside, k.surface(at(0.022), N * 2, 8, { flip: true }), { crease: 60 });
    // the edge between outside and inside
    k.add(inside, k.surface((u, v) => { const p = at(0)(u, 1), q = at(0.022)(u, 1); return p.map((c, i) => c + (q[i] - c) * v); }, N * 4, 1), { crease: 30 });
    for (let i = 0; i < 14; i++) { const a = rnd() * Math.PI * 2, y = 0.36 + rnd() * (rim(a) - 0.5), R = r(y); k.add(spot, k.sphere(1, { w: 6, h: 3, scale: [0.008 + rnd() * 0.009, 0.007 + rnd() * 0.008, 0.003], rot: [-(y - CY) * 1.1, a, 0], order: 'YXZ', at: [Math.sin(a) * R, y, Math.cos(a) * R] }), { crease: 80 }); }
    // the white lies in it like a cushion, the yolk on it
    const pad = k.sphere(1, { w: 28, h: 8, scale: [0.525, 0.085, 0.525], at: [0, 0.475, 0] }); k.warp(pad, (x, y, z) => { const a = Math.atan2(z, x); return [x, y + 0.012 * Math.sin(a * 5) * Math.hypot(x, z) / 0.5, z]; }); k.add(white, pad, { crease: 85 });
    const Q = k.part('yolk', [0, 0.52, 0.03]); k.add(yolk, k.sphere(1, { w: 26, h: 10, scale: [0.31, 0.105, 0.31], at: [0, 0.525, 0.03] }), { crease: 85, part: Q });
    // the cup, with its foot and four wheels
    k.add(cup, k.lathe(k.round([[0.0, 0.085], [0.3, 0.085, 0.02], [0.3, 0.12, 0.02], [0.13, 0.16, 0.04], [0.2, 0.2, 0.05], [0.43, 0.3, 0.05], [0.515, 0.44, 0.012], [0.495, 0.442, 0.01], [0.41, 0.33, 0.05], [0.2, 0.235, 0.05], [0, 0.22]], 2), { seg: 36 }), { crease: 60 });
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.24; k.add(cup, k.cyl(0.014, 0.05, { seg: 8, at: [x, 0.075, z] })); k.add(dark, k.cyl(0.038, 0.036, { seg: 14, axis: 'x', rot: [0, -a + 0.7, 0], at: [x, 0.038, z] }), { crease: 40 }); }
  },
};
