// SPDX-License-Identifier: Apache-2.0
// Ball chair: a big mint exercise ball resting in a white ring frame on four rolling casters, with a small padded
// backrest. The top of the ball is at seat height (about 0.55 m, like the standard chair). The ball rocks a little in its
// ring (motion).
// Chair anchor: the origin is the middle of the seat's bottom at the floor; the front (+Z) faces the desk.
export default {
  id: 'ball-chair', name: 'Ball chair', kind: 'other', slot: 'chair', rarity: 'common', colour: '#3fcf9f', order: 3,
  description: 'A bouncy ball in a rolling frame, with a little backrest. Good for your back, fun to wobble on.',
  motion: [
    { node: 'ball', prop: 'rotation.z', wave: 'sine', amp: 0.04, freq: 1.7 },
    { node: 'ball', prop: 'rotation.x', wave: 'sine', amp: 0.03, freq: 1.3, phase: 1 },
  ],
  build(THREE, k) {
    const ball = k.mat.gloss('ball', 0x3fcf9f, { roughness: 0.2 }), frame = k.mat.gloss('frame', 0xf3f1ec, { roughness: 0.3 }), dark = k.mat.rubber('caster', 0x2a2d35),
      pad = k.mat.fabric('pad', 0xf0e6d2, { roughness: 0.85 });
    const RING = 0.215, RY = 0.12, R = 0.27, by = RY + Math.sqrt(R * R - RING * RING);
    const rocks = k.part('ball', [0, RY, 0]); // the ball and its valve rock about the middle of the ring
    k.add(ball, k.sphere(R, { w: 40, h: 28, at: [0, by, 0] }), { crease: 80, part: rocks });
    k.add(frame, k.cyl(0.012, 0.014, { seg: 12, axis: 'z', at: [0.2, by + 0.06, Math.sqrt(R * R - 0.04 - 0.0036) - 0.004] }), { part: rocks }); // the valve
    k.add(frame, k.torus(RING, 0.02, { radial: 10, tubular: 48, at: [0, RY, 0] }));
    // four legs out to the casters
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      k.add(frame, k.sweep([[c * RING, RY, s * RING], [c * 0.27, 0.09, s * 0.27], [c * 0.3, 0.075, s * 0.3]], 0.016, { seg: 8, radial: 8, caps: 'flat' }), { crease: 50 });
      // the caster: a hood and a wheel
      k.add(frame, k.sphere(0.03, { w: 12, h: 6, theta: Math.PI / 2, at: [c * 0.3, 0.05, s * 0.3] }), { crease: 50 });
      k.add(dark, k.cyl(0.032, 0.028, { seg: 18, axis: 'x', rot: [0, -a, 0], at: [c * 0.3, 0.032, s * 0.3] }), { crease: 40 });
    }
    // the backrest: a post up from the back of the ring and a curved pad
    k.add(frame, k.sweep([[0, RY, -RING], [0, 0.3, -0.3], [0, 0.55, -0.33], [0, 0.68, -0.33]], 0.016, { seg: 16, radial: 8, caps: 'flat' }), { crease: 50 });
    const cushion = k.box([0.36, 0.15, 0.07], { r: 0.032, seg: 3 });
    k.warp(cushion, (x, y, z) => [x, y, z + 1.1 * x * x]); // curved round the back
    cushion.rotateX(-0.12); cushion.translate(0, 0.72, -0.31);
    k.add(pad, cushion, { crease: 60 });
  },
};
