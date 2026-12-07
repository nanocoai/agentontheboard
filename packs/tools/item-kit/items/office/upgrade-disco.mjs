// SPDX-License-Identifier: Apache-2.0
// Disco ceiling: a faceted mirror ball with bright glints on a chrome rod, and round it a hanging ring truss with
// eight coloured spotlights aimed at the ball. It hangs in the air: its origin is the ball's middle, the point the
// layout names (hangs); the rod goes up 1.35 m to a small ceiling plate. The ball turns and the spotlights go round
// the colours (motion).
export default {
  id: 'upgrade-disco', name: 'Disco ceiling', kind: 'office', rarity: 'epic', colour: '#c084fc', order: 5,
  fixture: 'disco', hangs: true,
  description: 'A mirror ball and a ring of coloured spotlights. Fridays will never be the same.',
  motion: [
    { node: 'ball', prop: 'rotation.y', wave: 'line', freq: 0.6 },
    { material: 'magenta', prop: 'hue', wave: 'line', freq: 0.1 },
    { material: 'cyan', prop: 'hue', wave: 'line', freq: 0.1 },
    { material: 'yellow', prop: 'hue', wave: 'line', freq: 0.1 },
    { material: 'green', prop: 'hue', wave: 'line', freq: 0.1 },
  ],
  icon: { yaw: 20, pitch: 16 },
  build(THREE, k) {
    const mirror = k.mat.chrome('mirror', 0xf2f4f8, { roughness: 0.05 }), chrome = k.mat.chrome('chrome'), truss = k.mat.metal('truss', 0xb9bec7, { roughness: 0.3 }),
      can = k.mat.satin('can', 0x1d2029, { roughness: 0.4 }), glint = k.mat.glow('glint', 0xffffff, 3);
    const lens = [k.mat.glow('magenta', 0xff4fd8, 3), k.mat.glow('cyan', 0x5ce1ff, 3), k.mat.glow('yellow', 0xffd84d, 3), k.mat.glow('green', 0x5cf2b0, 3)];
    const R = 0.3;
    // the mirror ball: flat facets, a few glints; it turns (a part about its middle, the origin)
    const ball = k.part('ball', [0, 0, 0]);
    k.add(mirror, k.sphere(R, { w: 28, h: 18 }), { crease: 1, part: ball });
    const star = k.extrude(k.poly(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, r = i % 4 === 0 ? 1 : i % 2 ? 0.22 : 0.3; return [Math.cos(a) * r, Math.sin(a) * r]; })), 0.002, { bevel: 0 });
    const rnd = k.rng(3);
    for (let i = 0; i < 14; i++) { const th = Math.acos(1 - 2 * ((i + 0.5) / 14)), ph = i * 2.39996, n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      const g = star.clone(); const s = 0.035 + rnd() * 0.035; g.scale(s, s, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)); g.translate(n.x * (R + 0.004), n.y * (R + 0.004), n.z * (R + 0.004)); k.add(glint, g, { crease: 30, part: ball }); }
    // the motor cap, the rod and the ceiling plate
    k.add(chrome, k.cyl(0.05, 0.06, { seg: 24, at: [0, R + 0.02, 0] }));
    k.add(chrome, k.cyl(0.011, 1.0, { seg: 12, at: [0, R + 0.55, 0] }));
    k.add(chrome, k.cyl(0.1, 0.03, { seg: 32, bevel: 0.01, at: [0, 1.35 - 0.015, 0] }));
    // the ring truss: two rings joined by zigzag struts, hung from the rod on four cables
    const T = 0.82, ya = 0.62, yb = 0.7;
    for (const y of [ya, yb]) k.add(truss, k.torus(T, 0.016, { radial: 8, tubular: 72, at: [0, y, 0] }));
    for (let i = 0; i < 32; i++) { const a0 = (i / 32) * Math.PI * 2, a1 = ((i + 1) / 32) * Math.PI * 2, [y0, y1] = i % 2 ? [ya, yb] : [yb, ya];
      k.add(truss, k.sweep([[Math.cos(a0) * T, y0, Math.sin(a0) * T], [Math.cos(a1) * T, y1, Math.sin(a1) * T]], 0.007, { seg: 1, radial: 5, caps: 'none' })); }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i / 4) * Math.PI * 2; k.add(truss, k.sweep([[Math.cos(a) * T, yb, Math.sin(a) * T], [Math.cos(a) * 0.03, 1.3, Math.sin(a) * 0.03]], 0.004, { seg: 1, radial: 4, caps: 'none' })); }
    // eight spotlights on the ring, aimed at the ball
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, p = new THREE.Vector3(Math.cos(a) * T, ya - 0.1, Math.sin(a) * T), dir = p.clone().negate().normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const put = (g) => { g.applyQuaternion(q); g.translate(p.x, p.y, p.z); return g; };
      k.add(can, put(k.lathe(k.round([[0, -0.08], [0.05, -0.08, 0.015], [0.058, 0.07, 0.006], [0.062, 0.08], [0.05, 0.08], [0.05, 0.075], [0, 0.075]], 3), { seg: 20 })), { crease: 45 });
      k.add(lens[i % 4], put(k.cyl(0.05, 0.004, { seg: 20, at: [0, 0.077, 0] })));
      k.add(can, k.sweep([[p.x, ya, p.z], [p.x, ya - 0.04, p.z]], 0.008, { seg: 1, radial: 6 }));
    }
  },
};
