// SPDX-License-Identifier: Apache-2.0
// Racing chair: a black bucket seat with side bolsters and a tall back with harness slots, coral side panels, a
// coral headrest and lumbar pillow, padded arms, on a five-star aluminium base with twin-wheel casters.
// Chair anchor: the origin is the middle of the seat's bottom at the floor; the front (+Z) faces the desk.
export default {
  id: 'racing-chair', name: 'Racing chair', kind: 'other', slot: 'chair', rarity: 'epic', colour: '#ff6a5c', order: 4,
  description: 'A bucket seat with wings, harness slots and coral pillows. Built for long stand-ups.',
  icon: { yaw: 34, pitch: 16 },
  build(THREE, k) {
    const black = k.mat.satin('leather', 0x25272d, { roughness: 0.42 }), coral = k.mat.satin('coral', 0xff5f52, { roughness: 0.45 }),
      alu = k.mat.metal('alu', 0xc9cdd4, { roughness: 0.25 }), rubber = k.mat.rubber('wheels', 0x1d1f24);
    // the base: five spokes, twin-wheel casters, the gas lift
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 10, c = Math.cos(a), s = Math.sin(a);
      k.add(alu, k.sweep([[c * 0.03, 0.11, s * 0.03], [c * 0.18, 0.1, s * 0.18], [c * 0.31, 0.085, s * 0.31]], (t) => 0.026 - 0.008 * t, { seg: 6, radial: 6, caps: 'round', capSteps: 2, squash: 0.65, up: [0, 1, 0] }), { crease: 50 });
      for (const off of [-0.018, 0.018]) {
        const w = k.cyl(0.03, 0.014, { seg: 12, axis: 'x', bevel: 0.004, steps: 1 }); w.translate(off, 0.03, 0); w.rotateY(-a + Math.PI / 2); w.translate(c * 0.31, 0, s * 0.31); k.add(rubber, w, { crease: 40 });
      }
      k.add(black, k.box([0.026, 0.03, 0.05], { r: 0.008, rot: [0, -a + Math.PI / 2, 0], at: [c * 0.31, 0.06, s * 0.31] }), { crease: 40 });
    }
    k.add(alu, k.cyl(0.05, 0.05, { seg: 16, steps: 2, at: [0, 0.11, 0] }));
    k.add(black, k.cyl(0.042, 0.17, { seg: 16, steps: 2, at: [0, 0.2, 0] }));
    k.add(alu, k.cyl(0.024, 0.14, { seg: 12, steps: 1, at: [0, 0.35, 0] }));
    k.add(black, k.box([0.24, 0.05, 0.26], { r: 0.012, seg: 1, at: [0, 0.43, 0.01] }), { crease: 40 });
    // the seat: a cushion between two bolsters, a coral insert
    k.add(black, k.box([0.46, 0.085, 0.48], { r: 0.035, seg: 2, at: [0, 0.495, 0.01] }), { crease: 45 });
    for (const sx of [-1, 1]) k.add(coral, k.capsule([sx * 0.215, 0.545, -0.2], [sx * 0.215, 0.55, 0.2], 0.042, { cap: 4, radial: 12 }), { crease: 60 });
    k.add(black, k.box([0.28, 0.012, 0.38], { r: 0.005, seg: 1, at: [0, 0.54, 0.02] }), { crease: 40 });
    // the back: a racing outline with harness slots, leaning back a little, coral wings on its front
    const half = k.round([[0, 0], [0.2, 0, 0.03], [0.19, 0.2, 0.1], [0.27, 0.5, 0.08], [0.255, 0.6, 0.05], [0.16, 0.67, 0.06], [0.165, 0.8, 0.05], [0.1, 0.86, 0.05], [0, 0.865]], 4);
    const outline = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    const back = k.poly(outline);
    for (const sx of [-1, 1]) { const h = new THREE.Path(); h.absellipse(sx * 0.095, 0.62, 0.022, 0.05, 0, Math.PI * 2, false, 0); back.holes.push(h); }
    const lean = (g, dz = 0) => { g.translate(0, 0, dz); g.rotateX(-0.16); g.translate(0, 0.53, -0.22); return g; };
    k.add(black, lean(k.extrude(back, 0.1, { bevel: 0.03, bevelSeg: 2, curveSeg: 3 })), { crease: 45 });
    const wing = k.round([[0.17, 0.05], [0.185, 0.2, 0.05], [0.245, 0.5, 0.05], [0.23, 0.58], [0.17, 0.55, 0.05], [0.13, 0.2, 0.05], [0.13, 0.05]], 3);
    for (const sx of [-1, 1]) k.add(coral, lean(k.extrude(k.poly(wing.map(([x, y]) => [sx * x, y])), 0.012, { bevel: 0.004, bevelSeg: 1 }), 0.052), { crease: 40 }); // coral wings on its front
    k.add(coral, lean(k.box([0.22, 0.1, 0.07], { r: 0.034, seg: 2, at: [0, 0.76, 0.07] })), { crease: 60 }); // the headrest pillow
    k.add(coral, lean(k.box([0.3, 0.12, 0.08], { r: 0.039, seg: 2, at: [0, 0.2, 0.075] })), { crease: 60 }); // the lumbar pillow
    // padded arms on posts
    for (const sx of [-1, 1]) {
      k.add(black, k.box([0.04, 0.24, 0.06], { r: 0.012, seg: 1, at: [sx * 0.275, 0.58, -0.02] }), { crease: 40 });
      k.add(black, k.box([0.07, 0.024, 0.13], { r: 0.008, seg: 1, at: [sx * 0.2, 0.47, -0.02] }), { crease: 40 });
      k.add(black, k.box([0.085, 0.035, 0.26], { r: 0.016, seg: 2, at: [sx * 0.275, 0.715, 0.0] }), { crease: 45 });
    }
  },
};
