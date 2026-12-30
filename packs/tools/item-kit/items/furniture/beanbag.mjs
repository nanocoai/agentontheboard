// SPDX-License-Identifier: Apache-2.0
// Beanbag: a big slumped bag in eight pieces with piping between them, higher behind, with a loop to carry it and a label.
// Chair anchor: the origin is the middle of the seat's bottom at the floor; the front (+Z) faces the desk.
export default {
  id: 'beanbag', name: 'Beanbag', kind: 'other', slot: 'chair', rarity: 'common', colour: '#ff8a5c', order: 5,
  description: 'Lie-down meeting.',
  build(THREE, k) {
    const cloth = k.mat.fabric('cloth', 0xff8552, { roughness: 0.88 }), other = k.mat.fabric('cloth2', 0xf2643f, { roughness: 0.88 }), pipe = k.mat.satin('piping', 0xffe3b8, { roughness: 0.6 }), label = k.mat.satin('label', 0x24304a);
    const N = 8, line = k.spline([[0.02, 0], [0.4, 0.004], [0.53, 0.09], [0.55, 0.22], [0.47, 0.38], [0.3, 0.485], [0.12, 0.52], [0, 0.525]], 40), n3 = k.noise3(8);
    // a place on the bag: the way round (0: the front), from the ground (0) to the top (1)
    const at = (a, t, o = 0) => {
      const f = t * 40, i = Math.min(39, Math.floor(f)), u = f - i, r0 = line[i][0] + (line[i + 1][0] - line[i][0]) * u, y0 = line[i][1] + (line[i + 1][1] - line[i][1]) * u, up = y0 / 0.525;
      const puff = 1 + 0.035 * Math.abs(Math.sin((a * N) / 2)) * Math.sin(Math.PI * Math.min(1, t * 1.05)), x = Math.sin(a) * (r0 * puff + o), z = Math.cos(a) * (r0 * puff + o), back = Math.max(0, Math.min(1, (0.1 - z) / 0.5)), b = back * back * (3 - 2 * back);
      const dent = 0.075 * Math.exp(-((x * x + (z - 0.12) ** 2) / 0.045)) * up, w = (n3(x * 9 + 4, y0 * 11 + 4, z * 9 + 4) - 0.5) * 0.03 * Math.min(1, y0 * 9);
      return [x * (1 - 0.1 * b * up), Math.max(0, y0 * (1 + 0.72 * b * up) - dent + w * 0.6 + o * 0.6 * up), z - 0.06 * b * up + w * 0.5];
    };
    for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2; k.add(i % 2 ? other : cloth, k.surface((u, v) => at(a0 + (u * Math.PI * 2) / N, v), 7, 22), { crease: 85 }); k.add(pipe, k.sweep(Array.from({ length: 20 }, (_, j) => at(a0, 0.2 + (j / 19) * 0.79, 0.003)), 0.0075, { seg: 34, radial: 6 }), { crease: 80 }); }
    const T = at(Math.PI, 0.8); k.add(pipe, k.sweep([[-0.07, T[1] - 0.01, T[2]], [-0.05, T[1] + 0.075, T[2] - 0.02], [0.05, T[1] + 0.075, T[2] - 0.02], [0.07, T[1] - 0.01, T[2]]], 0.012, { seg: 16, radial: 7 }), { crease: 80 });
    const P = at(0.55, 0.42, 0.012); k.add(label, k.box([0.075, 0.045, 0.008], { r: 0.003, seg: 1, rot: [-0.2, 0.55, 0.05], order: 'YXZ', at: P }), { crease: 50 });
  },
};
