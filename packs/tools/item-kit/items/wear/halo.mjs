// SPDX-License-Identifier: Apache-2.0
// Halo: a ring of golden light. One sees the hoop and the wire that hold it up, and the tape on the wire.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'halo', name: 'Halo', kind: 'wearable', slot: 'hat', rarity: 'epic', colour: '#ffe28a', order: 21, band: true,
  description: 'Never pushed on a Friday.',
  motion: [{ node: 'ring', prop: 'rotation.x', wave: 'sine', amp: 0.07, freq: 1.7 }, { node: 'ring', prop: 'rotation.z', wave: 'sine', amp: 0.06, freq: 2.3, phase: 1 }],
  build(THREE, k) {
    const light = k.mat.glow('light', 0xffd766, 1.5), wire = k.mat.metal('wire', 0xb9c0ca), tape = k.mat.satin('tape', 0xf0e7d2, { roughness: 0.6 });
    const ring = k.part('ring', [0, 0.14, 0]); k.add(light, k.torus(0.155, 0.021, { radial: 14, tubular: 56, at: [0, 0.15, 0] }), { crease: 80, part: ring });
    // a hoop of wire round the head, and from it the wire behind, with one bend too many
    k.add(wire, k.torus(0.18, 0.0052, { radial: 7, tubular: 48, at: [0, -0.07, 0] }), { crease: 80 }); k.add(wire, k.sweep([[0, -0.07, -0.18], [0.004, 0.0, -0.225], [-0.01, 0.06, -0.205], [0.012, 0.085, -0.225], [0, 0.13, -0.2], [0, 0.15, -0.158]], 0.0048, { seg: 40, radial: 7 }), { crease: 80 }); k.add(tape, k.cyl(0.0095, 0.05, { seg: 10, axis: 'x', at: [0, -0.07, -0.18] }), { crease: 40 });
    k.add(tape, k.cyl(0.0115, 0.03, { seg: 12, rot: [0.35, 0, 0], at: [0, 0.118, -0.211] }), { crease: 40 }); k.add(tape, k.box([0.024, 0.026, 0.003], { r: 0.001, seg: 1, rot: [0.35, 0.3, 0.1], at: [0.016, 0.119, -0.213] }), { crease: 40 });
  },
};
