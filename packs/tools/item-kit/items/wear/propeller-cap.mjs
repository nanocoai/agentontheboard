// SPDX-License-Identifier: Apache-2.0
// Propeller cap: a cap of eight coloured pieces with a short peak and a propeller on the top. The propeller turns (motion).
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'propeller-cap', name: 'Propeller cap', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#ffc21f', order: 23,
  description: 'Spins up in two seconds.',
  motion: [{ node: 'propeller', prop: 'rotation.y', wave: 'line', freq: 7 }],
  build(THREE, k) {
    const C = -0.25, cloth = [k.mat.fabric('red', 0xe8473c), k.mat.fabric('yellow', 0xffc928), k.mat.fabric('blue', 0x3b7cf0), k.mat.fabric('green', 0x3fbf77)], blade = k.mat.gloss('blade', 0xffd23f), other = k.mat.gloss('blade2', 0xe8473c), steel = k.mat.metal('axle', 0xc6ccd4), R = 0.262, RY = 0.272, from = -0.12, th = Math.acos((from - C) / RY);
    for (let i = 0; i < 8; i++) { k.add(cloth[i % 4], k.sphere(1, { w: 8, h: 12, phi0: (i * Math.PI) / 4, phi: Math.PI / 4, theta: th, scale: [R, RY, R], at: [0, C, 0] }), { crease: 80 }); const a = (i * Math.PI) / 4, pts = []; for (let j = 0; j <= 8; j++) { const t = (j / 8) * th; pts.push([Math.sin(t) * Math.cos(a) * (R + 0.001), C + Math.cos(t) * (RY + 0.001), Math.sin(t) * Math.sin(a) * (R + 0.001)]); } k.add(cloth[(i + 2) % 4], k.sweep(pts, 0.0036, { seg: 12, radial: 5 }), { crease: 80 }); }
    k.add(cloth[0], k.lathe([[0.222, from], [0.236, from - 0.003], [0.235, from + 0.016], [0.217, from + 0.025]], { seg: 56 }), { crease: 50 }); k.add(cloth[2], k.sphere(1, { w: 40, h: 8, theta0: 1.2, theta: th - 1.2, scale: [R - 0.012, RY - 0.012, R - 0.012], at: [0, C, 0] }), { crease: 80 });
    const plate = (m, s, o) => { for (const g of [s.front, s.back, s.edge]) k.add(m, g, o); };
    // the peak
    plate(cloth[2], k.slab((u, v) => { const a = (u - 0.5) * 1.7, r = 0.226 + v * 0.135 * Math.pow(Math.max(0, Math.cos(a * 0.92)), 0.6); return [Math.sin(a) * r, from + 0.012 - v * 0.035 - 0.02 * Math.pow(Math.abs(u - 0.5) * 2, 2), Math.cos(a) * r]; }, 22, 5, 0.013), { crease: 60 });
    k.add(steel, k.cyl(0.0075, 0.062, { seg: 10, at: [0, C + RY + 0.028, 0] }), { crease: 40 }); k.add(cloth[1], k.sphere(1, { w: 14, h: 8, scale: [0.024, 0.014, 0.024], at: [0, C + RY + 0.004, 0] }), { crease: 80 });
    const P = k.part('propeller', [0, C + RY + 0.062, 0]); for (const s of [1, -1]) plate(s > 0 ? blade : other, k.slab((u, v) => { const x = 0.008 + u * 0.135, w = 0.034 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.16 + u * 0.72)), 0.7), z = (v - 0.5) * 2 * w; return [x * s, C + RY + 0.062 + z * 0.5 * s, z]; }, 12, 5, 0.0065), { crease: 60, part: P });
    k.add(steel, k.sphere(1, { w: 14, h: 10, scale: [0.016, 0.018, 0.016], at: [0, C + RY + 0.066, 0] }), { crease: 80, part: P });
  },
};
