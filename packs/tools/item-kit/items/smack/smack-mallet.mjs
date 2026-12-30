// SPDX-License-Identifier: Apache-2.0
// Inflatable mallet: a toy for the pool, blown up until it squeaks: a fat head of three pink rolls between white ends with a
// star, welded seams with folds, a valve, and a handle like a string of sausages.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-mallet', name: 'Inflatable mallet', kind: 'wearable', slot: 'smack', rarity: 'common', colour: '#ff5fa2', order: 7, stats: { weight: 1, length: 0.46 },
  hit: { word: 'FWOOMP!', debris: 'bubbles', stars: 4, sound: 'boing' },
  description: 'Ninety percent air, like most estimates.',
  build(THREE, k) {
    const pink = k.mat.gloss('pink', 0xff4f9a, { roughness: 0.12 }), white = k.mat.gloss('whites', 0xfff7f2, { roughness: 0.14 }), aqua = k.mat.gloss('mint', 0x27c9c4, { roughness: 0.14 }), sun = k.mat.gloss('orange', 0xffc527, { roughness: 0.2 });
    // a roll of air between two seams: fat in the middle, with small folds where the seams hold it
    const roll = (r0, r1, long, folds, n = 9, seg = 42) => { const line = []; for (let i = 0; i <= n; i++) { const t = i / n; line.push([r0 + (r1 - r0) * Math.pow(Math.sin(Math.PI * t), 0.55), -long / 2 + long * t]); }
      return k.warp(k.lathe(line, { seg }), (x, y, z) => { const a = Math.atan2(z, x), e = Math.pow(Math.abs(2 * y / long), 3), q = 1 - 0.055 * e * (0.5 + 0.5 * Math.cos(a * folds)); return [x * q, y, z * q]; }); };
    // the handle: five sausages, a knob at its end
    for (let i = 0; i < 5; i++) { const g = roll(0.017, 0.027, 0.076, 6, 6, 18); g.translate(0, -0.085 + i * 0.073, 0); k.add(i % 2 ? white : aqua, g, { crease: 60 }); }
    k.add(sun, k.sphere(0.03, { w: 18, h: 12, scale: [1, 0.8, 1], at: [0, -0.133, 0] }), { crease: 60 });
    // the head, across
    const Y = 0.4, put = (g, x) => { g.rotateZ(-Math.PI / 2); g.translate(x, Y, 0); return g; };
    for (const [i, x] of [-0.094, 0, 0.094].entries()) k.add(i === 1 ? white : pink, put(roll(0.098, 0.124, 0.096, 14), x), { crease: 60 });
    for (const s of [-1, 1]) {
      const cap = k.lathe(k.spline([[0.1, 0], [0.116, 0.02], [0.1, 0.048], [0.055, 0.062], [0.012, 0.056], [0, 0.05]], 10), { seg: 36 }); if (s < 0) cap.rotateZ(Math.PI); k.add(aqua, put(cap, s * 0.141), { crease: 60 });
      k.add(sun, k.extrude(k.star(5, 0.05, 0.023), 0.012, { bevel: 0.004, rot: [0, s * Math.PI / 2, 0], at: [s * 0.202, Y, 0] }), { crease: 40 });
    }
    // the valve, never quite shut
    k.add(white, k.cyl(0.009, 0.026, { seg: 12, rot: [0.5, 0, 0], at: [0, Y + 0.13, 0.02] })); k.add(sun, k.sphere(0.011, { w: 12, h: 8, scale: [1, 0.7, 1], rot: [0.5, 0, 0], at: [0, Y + 0.143, 0.027] }), { crease: 60 });
  },
};
