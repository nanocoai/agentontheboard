// SPDX-License-Identifier: Apache-2.0
// Viking helmet: a dome of iron with brass bands and rivets, a rim of fur, and two horns that no real one ever had.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'viking-helmet', name: 'Viking helmet', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#b8a07a', order: 25,
  description: 'Raids the backlog.',
  build(THREE, k) {
    const C = -0.25, iron = k.mat.metal('iron', 0x8f99a6, { roughness: 0.42 }), brass = k.mat.gold('brass', 0xd9a441, { roughness: 0.32 }), horn = k.mat.satin('horn', 0xf3e8cf, { roughness: 0.42 }), tip = k.mat.satin('tip', 0x6a4b32, { roughness: 0.45 }), fur = k.mat.fabric('fur', 0x9a6a42), R = 0.258, RY = 0.285, from = -0.125, th = Math.acos((from - C) / RY);
    const dome = k.lathe([...Array.from({ length: 11 }, (_, i) => { const t = th * (1 - i / 10); return [Math.sin(t) * R, C + Math.cos(t) * RY]; }), ...Array.from({ length: 5 }, (_, i) => { const t = (th * i) / 4; return [Math.sin(t) * (R - 0.014), C + Math.cos(t) * (RY - 0.014)]; })], { seg: 48 }); k.add(iron, dome, { crease: 70 });
    // bands over the top and round the edge
    for (const a of [0, Math.PI / 2]) { const pts = Array.from({ length: 17 }, (_, i) => { const t = -th + (2 * th * i) / 16; return [Math.sin(t) * (R + 0.002) * Math.cos(a), C + Math.cos(t) * (RY + 0.002), Math.sin(t) * (R + 0.002) * Math.sin(a)]; }); k.add(brass, k.sweep(pts, 0.018, { seg: 28, radial: 8, squash: 0.3 }), { crease: 60 }); }
    k.add(brass, k.lathe(k.round([[R - 0.004, from - 0.012], [R + 0.013, from - 0.012, 0.004], [R + 0.011, from + 0.03, 0.004], [R - 0.004, from + 0.032]], 2), { seg: 56 }), { crease: 50 }); k.add(brass, k.sphere(1, { w: 14, h: 8, scale: [0.03, 0.022, 0.03], at: [0, C + RY + 0.006, 0] }), { crease: 80 });
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2; k.add(iron, k.sphere(0.0075, { w: 6, h: 4, at: [Math.sin(a) * (R + 0.012), from + 0.01, Math.cos(a) * (R + 0.012)] }), { crease: 80 }); }
    // a roll of fur below the edge
    const roll = k.torus(0.253, 0.024, { radial: 8, tubular: 52, at: [0, from - 0.012, 0] }), n3 = k.noise3(4); k.warp(roll, (x, y, z) => { const f = 0.93 + 0.13 * n3(x * 42 + 9, y * 42 + 9, z * 42 + 9); return [x * f, from - 0.012 + (y - from + 0.012) * (0.7 + 0.7 * n3(x * 55, 3, z * 55 + 20)), z * f]; }); k.add(fur, roll, { crease: 88 });
    for (const s of [-1, 1]) {
      const line = [[s * 0.215, -0.055, 0], [s * 0.3, -0.03, 0.006], [s * 0.37, 0.05, 0.012], [s * 0.375, 0.15, 0.03], [s * 0.335, 0.225, 0.055]], curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), part = (a, b) => Array.from({ length: 8 }, (_, i) => curve.getPointAt(a + ((b - a) * i) / 7).toArray()), r = (t) => 0.052 * (1 - Math.pow(t, 1.3)) + 0.003;
      k.add(horn, k.sweep(part(0, 0.76), (t) => r(t * 0.76) * (1 + 0.025 * Math.sin(t * 34)), { seg: 26, radial: 12 }), { crease: 80 }); k.add(tip, k.sweep(part(0.755, 1), (t) => r(0.755 + t * 0.245) * 1.01, { seg: 9, radial: 12 }), { crease: 80 });
      k.add(brass, k.torus(0.053, 0.0095, { radial: 8, tubular: 26, axis: 'x', rot: [0, 0, s * 0.3], at: [s * 0.246, -0.047, 0.002] }), { crease: 80 });
    }
  },
};
