// SPDX-License-Identifier: Apache-2.0
// Crown: a gold crown with six points tipped with pearls, gems around the band, a red velvet cushion and two arches
// crossing over it to a small orb and cross.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'crown', name: 'Crown', kind: 'wearable', slot: 'hat', rarity: 'legendary', colour: '#f5c451', order: 7,
  description: 'Solid gold, six points, real velvet. For the one who ships.',
  build(THREE, k) {
    const gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.2 }), velvet = k.mat.fabric('velvet', 0xb3172b, { roughness: 0.75 }), pearl = k.mat.gloss('pearl', 0xfaf3e6, { roughness: 0.18 }),
      ruby = k.mat.gloss('ruby', 0xe0193f, { roughness: 0.06, metalness: 0.2 }), sapphire = k.mat.gloss('sapphire', 0x2457e8, { roughness: 0.06, metalness: 0.2 }), emerald = k.mat.gloss('emerald', 0x14b86a, { roughness: 0.06, metalness: 0.2 });
    const Y0 = -0.0875, N = 6; // the band rests where the head is 0.19 m round
    const peak = (th) => /* the band's top: a point every 60 degrees, the first at the front */ { const f = (((th / (Math.PI * 2)) * N) % 1 + 1) % 1, d = Math.min(f, 1 - f) * 2; return Y0 + 0.078 + 0.088 * Math.pow(1 - d, 1.7); };
    const Ro = (v) => 0.203 + 0.014 * v, Ri = (v) => Ro(v) - 0.011;
    const at = (R, th, y) => [R * Math.sin(th), y, R * Math.cos(th)];
    const out = (u, v) => { const th = u * Math.PI * 2; return at(Ro(v), th, Y0 + v * (peak(th) - Y0)); };
    const inn = (u, v) => { const th = u * Math.PI * 2; return at(Ri(v), th, Y0 + v * (peak(th) - 0.004 - Y0)); };
    const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
    k.add(gold, k.surface(out, 96, 4), { crease: 55 });
    k.add(gold, k.surface(inn, 96, 4, { flip: true }), { crease: 55 });
    k.add(gold, k.surface((u, v) => lerp(out(u, 1), inn(u, 1), v), 96, 1), { crease: 55 });
    k.add(gold, k.surface((u, v) => lerp(out(u, 0), inn(u, 0), v), 96, 1, { flip: true }), { crease: 55 });
    // a raised rim along the bottom of the band
    k.add(gold, k.torus(Ro(0) + 0.002, 0.006, { radial: 6, tubular: 72, at: [0, Y0 + 0.006, 0] }));
    // pearls on the points, gems on the band (a big ruby at the front)
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      k.add(pearl, k.sphere(0.014, { w: 14, h: 10, at: at(Ro(1) - 0.005, th, peak(th) + 0.008) }));
      const g2 = i % 3 === 0 ? ruby : i % 3 === 1 ? sapphire : emerald, tg = th + Math.PI / N;
      const gem = k.gem(0.017, 0.022, { facets: 8 }); gem.rotateX(Math.PI / 2); gem.rotateY(tg); gem.translate(...at(Ro(0.3) + 0.003, tg, Y0 + 0.04));
      k.add(g2, gem, { crease: 20 });
    }
    const big = k.gem(0.026, 0.03, { facets: 10 }); big.rotateX(Math.PI / 2); big.translate(...at(Ro(0.35) + 0.004, 0, Y0 + 0.045));
    k.add(ruby, big, { crease: 20 });
    // the velvet cushion and the arches over it, crossing at a small orb with a cross
    k.add(velvet, k.lathe(k.round([[0, 0.004], [0.19, 0.004, 0.01], [0.192, 0.02, 0.02], [0.12, 0.075, 0.05], [0, 0.088]], 4), { seg: 40 }), { crease: 70 });
    for (const a0 of [Math.PI / 6, (5 * Math.PI) / 6]) { // between the points
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, ph = Math.PI * t, R = Ro(0.9) - 0.006; pts.push([R * Math.cos(ph) * Math.sin(a0), Y0 + 0.07 + 0.165 * Math.sin(ph) ** 0.8, R * Math.cos(ph) * Math.cos(a0)]); }
      k.add(gold, k.sweep(pts, 0.008, { seg: 24, radial: 8, squash: 1.6 }));
    }
    k.add(gold, k.sphere(0.022, { w: 20, h: 14, at: [0, Y0 + 0.255, 0] }));
    k.add(gold, k.box([0.01, 0.045, 0.01], { r: 0.003, at: [0, Y0 + 0.3, 0] }));
    k.add(gold, k.box([0.032, 0.01, 0.01], { r: 0.003, at: [0, Y0 + 0.305, 0] }));
  },
};
