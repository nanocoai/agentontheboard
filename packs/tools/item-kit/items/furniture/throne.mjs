// SPDX-License-Identifier: Apache-2.0
// Throne: a gold chair with cabriole legs on ball feet, a deep red velvet seat, a tall arched back with gold-buttoned
// velvet, scrolled arms with velvet pads, finials, and a crown crest with a blue gem on top. Seat at 0.56 m like the
// standard chair; about 1.65 m tall. The blue gems glow and pulse slowly (motion).
// Chair anchor: the origin is the middle of the seat's bottom at the floor; the front (+Z) faces the desk.
export default {
  id: 'throne', name: 'Throne', kind: 'other', slot: 'chair', rarity: 'legendary', colour: '#f2c14e', order: 5,
  description: 'Gold, red velvet and a crown on top. For whoever closed the most tickets.',
  motion: [{ material: 'gem', prop: 'glow', wave: 'sine', amp: 0.6, freq: 2.5 }],
  icon: { yaw: 26, pitch: 12 },
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf2c14e, { roughness: 0.24 }), velvet = k.mat.fabric('velvet', 0x9a1426, { roughness: 0.74 }), gem = k.mat.gloss('gem', 0x2f6df5, { roughness: 0.04, metalness: 0.1, emissive: 0x2f6df5, emissiveIntensity: 0.6 });
    // the seat: a gold frame, a velvet cushion, a garland under the front
    k.add(gold, k.box([0.66, 0.1, 0.58], { r: 0.03, seg: 2, at: [0, 0.41, 0] }), { crease: 40 });
    k.add(velvet, k.box([0.6, 0.1, 0.52], { r: 0.045, seg: 3, at: [0, 0.51, 0.01] }), { crease: 50 });
    k.add(gold, k.sweep([[-0.3, 0.355, 0.292], [-0.15, 0.325, 0.296], [0, 0.305, 0.298], [0.15, 0.325, 0.296], [0.3, 0.355, 0.292]], 0.012, { seg: 24, radial: 6 }), { crease: 50 });
    k.add(gem, k.gem(0.026, 0.03, { facets: 8, rot: [Math.PI / 2, 0, 0], at: [0, 0.31, 0.31] }), { crease: 10 });
    // cabriole legs on ball feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * 0.28, z = sz * 0.24;
      k.add(gold, k.sweep([[x, 0.37, z], [x * 1.1, 0.27, z * 1.12], [x * 1.0, 0.14, z * 1.0], [x * 1.06, 0.06, z * 1.08]], (t) => 0.038 - 0.016 * t, { seg: 10, radial: 8, caps: 'flat' }), { crease: 60 });
      k.add(gold, k.sphere(0.034, { w: 12, h: 8, at: [x * 1.06, 0.034, z * 1.08] }), { crease: 60 });
    }
    // the back: an arched gold frame round a buttoned velvet panel, leaning back a little
    const half = (i) => [[0.34 - i, i], [0.34 - i, 0.78 - i * 0.6], ...k.spline([[0.3 - i, 0.8 - i * 0.5], [0.24 - i * 0.8, 0.9 - i], [0.12, 0.99 - i], [0, 1.02 - i]], 10)]; // inset by i
    const outline = (inset) => { const h = half(inset); return [...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; };
    const frameShape = k.poly(outline(0)); frameShape.holes.push(new THREE.Path(outline(0.06).map(([x, y]) => new THREE.Vector2(x, y))));
    const lean = (g) => { g.rotateX(-0.1); g.translate(0, 0.46, -0.27); return g; };
    k.add(gold, lean(k.extrude(frameShape, 0.07, { bevel: 0.018, bevelSeg: 2, curveSeg: 4 })), { crease: 45 });
    k.add(velvet, lean(k.extrude(k.poly(outline(0.045)), 0.05, { bevel: 0.012, bevelSeg: 2, at: [0, 0, -0.008] })), { crease: 50 });
    for (const [x, y] of [[-0.14, 0.2], [0, 0.2], [0.14, 0.2], [-0.07, 0.36], [0.07, 0.36], [-0.14, 0.52], [0, 0.52], [0.14, 0.52], [-0.07, 0.68], [0.07, 0.68], [0, 0.84]])
      k.add(gold, lean(k.sphere(0.012, { w: 8, h: 6, scale: [1, 1, 0.6], at: [x, y, 0.022] })), { crease: 60 });
    // finials on the posts, and a crown crest with a gem on top
    for (const sx of [-1, 1]) { k.add(gold, lean(k.sphere(0.034, { w: 12, h: 8, at: [sx * 0.31, 0.83, 0] })), { crease: 60 }); k.add(gold, lean(k.cyl(0.012, 0.05, { rTop: 0.002, seg: 10, at: [sx * 0.31, 0.88, 0] }))); }
    const crown = k.poly([[-0.13, 0], [0.13, 0], [0.15, 0.13], [0.075, 0.07], [0, 0.16], [-0.075, 0.07], [-0.15, 0.13]]);
    k.add(gold, lean(k.extrude(crown, 0.04, { bevel: 0.008, at: [0, 1.0, 0] })), { crease: 35 });
    for (const [x, y] of [[-0.15, 0.13], [0, 0.16], [0.15, 0.13]]) k.add(gold, lean(k.sphere(0.016, { w: 10, h: 6, at: [x, 1.0 + y + 0.01, 0] })), { crease: 60 });
    k.add(gem, lean(k.gem(0.034, 0.04, { facets: 8, rot: [Math.PI / 2, 0, 0], at: [0, 1.05, 0.028] })), { crease: 10 });
    // scrolled arms with velvet pads and a gem at each end
    for (const sx of [-1, 1]) {
      const x = sx * 0.335;
      k.add(gold, k.sweep([[x, 0.75, -0.24], [x, 0.76, 0.0], [x * 1.01, 0.74, 0.2], [x * 1.03, 0.69, 0.27], [x * 1.03, 0.6, 0.26], [x, 0.47, 0.25]], 0.022, { seg: 30, radial: 8 }), { crease: 60 });
      k.add(velvet, k.capsule([x, 0.79, -0.18], [x, 0.79, 0.14], 0.03, { cap: 4, radial: 10 }), { crease: 60 });
      k.add(gold, k.sphere(0.03, { w: 12, h: 8, at: [x * 1.03, 0.715, 0.275] }), { crease: 60 });
      k.add(gem, k.gem(0.016, 0.02, { facets: 6, rot: [Math.PI / 2, 0, 0], at: [x * 1.03, 0.715, 0.302] }), { crease: 10 });
    }
  },
};
