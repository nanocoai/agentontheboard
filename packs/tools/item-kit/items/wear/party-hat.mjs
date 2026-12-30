// SPDX-License-Identifier: Apache-2.0
// Party hat: a paper cone with three stripes that wind up to a shaggy pompom, and dots between.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'party-hat', name: 'Party hat', kind: 'wearable', slot: 'hat', rarity: 'common', colour: '#ff4f9a', order: 22,
  description: 'Merged on the first try.',
  build(THREE, k) {
    const paper = k.mat.satin('paper', 0xff4f8f, { roughness: 0.4 }), gold = k.mat.metal('foil', 0xffcf4d, { roughness: 0.3 }), mint = k.mat.satin('mint', 0x4fe0bd, { roughness: 0.4 }), white = k.mat.satin('white', 0xfff8ec, { roughness: 0.5 }), wool = k.mat.fabric('wool', 0xffe27a);
    const Y0 = -0.035, H = 0.36, R = 0.128, at = (a, t, o = 0) => { const r = R * (1 - t) + 0.006 * t + o; return [Math.sin(a) * r, Y0 + H * t, Math.cos(a) * r]; };
    k.add(paper, k.lathe([[R - 0.006, Y0], [R, Y0], [0.006, Y0 + H]], { seg: 48 }), { crease: 40 }); k.add(paper, k.lathe([[0.002, Y0 + H - 0.02], [R - 0.006, Y0]], { seg: 32 }), { crease: 60 });
    // three stripes that wind up
    [gold, mint, white].forEach((m, i) => k.add(m, k.surface((u, v) => at(i * 2.094 + v * 5.2 + (u - 0.5) * (0.62 + v * 1.1), 0.02 + v * 0.95, 0.0016), 4, 40), { crease: 80 }));
    for (let i = 0; i < 16; i++) { const t = 0.08 + 0.7 * (i / 16), a = i * 2.4; k.add(i % 2 ? white : gold, k.sphere(1, { w: 8, h: 5, scale: [0.0085, 0.0085, 0.0022], rot: [-0.33, a, 0], order: 'YXZ', at: at(a, t, 0.0022) }), { crease: 80 }); }
    k.add(gold, k.torus(R, 0.007, { radial: 8, tubular: 48, at: [0, Y0 + 0.003, 0] }), { crease: 80 });
    // the pompom: paper that somebody cut in a hurry
    const N = 26; for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [Math.cos(a) * r, y * 0.9 + 0.12, Math.sin(a) * r], c = [0, Y0 + H + 0.012, 0]; k.add(i % 3 ? wool : i % 2 ? paper : mint, k.sweep([c, d.map((v, j) => c[j] + v * 0.034), d.map((v, j) => c[j] + v * 0.06 - (j === 1 ? 0.012 : 0))], (t) => 0.008 * (1 - 0.55 * t), { seg: 4, radial: 5 }), { crease: 80 }); }
  },
};
