// SPDX-License-Identifier: Apache-2.0
// VR headset: a white shell over the eyes with a dark glass, and on the glass two glowing eyes that smile (motion: they get brighter and darker).
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
// The straps go round the head at the height of the eyes, 0.22 m below the anchor.
export default {
  id: 'vr-headset', name: 'VR headset', kind: 'wearable', slot: 'hat', rarity: 'epic', colour: '#5fe6d2', order: 26, band: true,
  description: 'In the office, technically.',
  motion: [{ material: 'eyes', prop: 'glow', wave: 'sine', amp: 0.25, freq: 2.1 }],
  build(THREE, k) {
    const shell = k.mat.gloss('shell', 0xf3f5f8), glass = k.mat.gloss('glass', 0x10131d, { roughness: 0.06 }), eyes = k.mat.glow('eyes', 0x5ff5d8, 1.9), strap = k.mat.fabric('strap', 0x2b2f3a), pad = k.mat.fabric('pad', 0x3d424f), lamp = k.mat.glow('lamp', 0xff5a8a, 1.6), Y = -0.22, R = 0.252;
    // the front is bent round the face
    const bend = (g) => k.warp(g, (x, y, z) => [x, y, z - 1.05 * x * x]), Z = 0.328;
    const body = k.box([0.36, 0.185, 0.1], { r: 0.042, seg: 5, at: [0, Y, Z] }); k.add(shell, bend(body), { crease: 80 }); k.add(pad, bend(k.box([0.335, 0.17, 0.05], { r: 0.024, seg: 2, at: [0, Y, Z - 0.062] })), { crease: 70 });
    const front = k.extrude(k.rrect(0.316, 0.138, 0.05), 0.012, { bevel: 0.004, curveSeg: 8, at: [0, Y, Z + 0.048] }); k.add(glass, bend(front), { crease: 60 });
    for (const s of [-1, 1]) { const pts = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [s * 0.076 + (t - 0.5) * 0.074, Y - 0.018 + 0.05 * Math.sin(t * Math.PI), Z + 0.0655]; }); k.add(eyes, bend(k.sweep(pts, 0.0088, { seg: 20, radial: 7, squash: 1 })), { crease: 80 }); }
    k.add(lamp, bend(k.sphere(1, { w: 8, h: 6, scale: [0.005, 0.005, 0.003], at: [0.13, Y + 0.054, Z + 0.062] })), { crease: 80 });
    // straps: round the head, and one over it
    k.add(strap, k.lathe(k.round([[R, Y - 0.026], [R + 0.011, Y - 0.024, 0.004], [R + 0.011, Y + 0.024, 0.004], [R, Y + 0.026]], 2), { seg: 48, phi0: 0.62, phi: Math.PI * 2 - 1.24 }), { crease: 50 });
    const over = Array.from({ length: 19 }, (_, i) => { const a = 0.32 + (i / 18) * (Math.PI - 0.32); return [0, -0.25 + 0.03 * Math.sin(a) + Math.sin(a) * 0.236, Math.cos(a) * 0.256]; }); for (const g of Object.values(k.slab((u, v) => { const f = v * 18, i = Math.min(17, Math.floor(f)), t = f - i, p = over[i], q = over[i + 1]; return [(u - 0.5) * 0.046, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; }, 2, 24, 0.009))) k.add(strap, g, { crease: 60 });
    for (const s of [-1, 1]) k.add(shell, k.box([0.03, 0.062, 0.12], { r: 0.012, seg: 2, rot: [0, s * 0.36, 0], at: [s * 0.226, Y, 0.182] }), { crease: 60 });
    k.add(shell, k.cyl(0.036, 0.024, { seg: 24, axis: 'z', at: [0, Y, -0.263] }), { crease: 40 });
  },
};
