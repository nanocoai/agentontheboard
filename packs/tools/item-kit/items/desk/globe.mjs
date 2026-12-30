// SPDX-License-Identifier: Apache-2.0
// Globe: a small world in a brass ring on a walnut foot. It turns, and a red pin says where the office is.
export default {
  id: 'globe', name: 'Globe', kind: 'desk', place: 'desk', rarity: 'common', colour: '#3f8fd0', order: 13, anchor: 'bottom',
  description: 'Somewhere on it, it is always Friday, 5 p.m.',
  motion: [{ node: 'world', prop: 'rotation.y', wave: 'line', freq: 0.35 }],
  build(THREE, k) {
    const sea = k.mat.gloss('sea', 0x2f7fc4, { roughness: 0.16 }), land = k.mat.satin('land', 0x6fb458, { roughness: 0.5 }), ice = k.mat.satin('ice', 0xf4f7fa, { roughness: 0.4 }), brass = k.mat.gold('brass', 0xe2b65e, { roughness: 0.24 }), wood = k.mat.wood('walnut', 0x7a4a2a, { roughness: 0.42 }), pin = k.mat.gloss('pin-red', 0xe8402f, { roughness: 0.2 });
    const Y = 0.192, R = 0.106, W = k.part('world', [0, Y, 0]), n = k.noise3(17);
    k.add(sea, k.sphere(R, { w: 28, h: 18, at: [0, Y, 0] }), { crease: 80, part: W });
    // land: a second ball, as high as a noise says: where it is higher than the sea there is land
    const high = (x, y, z) => n(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.66 + n(x * 4.6, y * 4.6 + 3, z * 4.6) * 0.34;
    k.add(land, k.warp(k.sphere(1, { w: 50, h: 32 }), (x, y, z) => { const h = high(x, y, z), r = R * (0.955 + 0.085 * Math.min(1, Math.max(0, (h - 0.47) / 0.12))); return [x * r, Y + y * r, z * r]; }), { crease: 60, part: W });
    for (const s of [-1, 1]) k.add(ice, k.warp(k.sphere(1, { w: 20, h: 6, theta: 0.42 }), (x, y, z) => { const r = R * (1.028 - 0.1 * Math.max(0, Math.hypot(x, z) - 0.3) * (0.6 + n(x * 6, 2, z * 6))); return [x * r, Y + s * y * r, z * r * s]; }), { crease: 80, part: W });
    { const d = new THREE.Vector3(0.45, 0.5, 0.75).normalize(), at = (r) => [d.x * r, Y + d.y * r, d.z * r]; k.add(brass, k.sweep([at(R), at(R + 0.026)], 0.0018, { seg: 2, radial: 6 }), { part: W }); k.add(pin, k.sphere(0.0092, { w: 12, h: 8, at: at(R + 0.03) }), { crease: 80, part: W }); }
    // the ring that holds the poles, leaning like the earth does, and the turned foot
    const arc = []; for (let i = 0; i <= 26; i++) { const a = -Math.PI / 2 - 0.0 + Math.PI * i / 26; arc.push([-Math.cos(a) * (R + 0.017), Y + Math.sin(a) * (R + 0.017), 0]); } k.add(brass, k.sweep(arc, 0.0042, { seg: 26, radial: 6, squash: 1.7, up: [0, 0, 1] }), { crease: 70 });
    for (const s of [-1, 1]) { k.add(brass, k.sphere(0.0085, { w: 12, h: 8, at: [0, Y + s * (R + 0.02), 0] }), { crease: 80 }); k.add(brass, k.cyl(0.003, 0.03, { seg: 8, at: [0, Y + s * (R + 0.006), 0] })); }
    k.add(brass, k.lathe(k.round([[0, 0.03], [0.013, 0.03], [0.0075, 0.05, 0.006], [0.0115, 0.064, 0.004], [0, 0.068]], 3), { seg: 20 }), { crease: 60 });
    k.add(wood, k.lathe(k.round([[0, 0], [0.074, 0, 0.004], [0.076, 0.012, 0.006], [0.05, 0.019, 0.006], [0.026, 0.034, 0.008], [0, 0.036]], 4), { seg: 28 }), { crease: 50 }); k.add(brass, k.torus(0.0755, 0.0024, { radial: 6, tubular: 28, at: [0, 0.0075, 0] }), { crease: 70 });
  },
};
