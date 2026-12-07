// SPDX-License-Identifier: Apache-2.0
// Wizard hat: a tall violet cone with a tip that flops back, a wide wavy brim, a gold band and gold stars and a moon.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'wizard-hat', name: 'Wizard hat', kind: 'wearable', slot: 'hat', rarity: 'epic', colour: '#8d5cf6', order: 6,
  description: 'A tall star-spangled wizard hat. Spells not included.',
  icon: { yaw: 26, pitch: 14 },
  build(THREE, k) {
    const cloth = k.mat.fabric('cloth', 0x7b4fe0, { roughness: 0.82 }), under = k.mat.fabric('under', 0x4b2c9e, { roughness: 0.9 }), gold = k.mat.gold('gold', 0xf3c64f);
    const Y0 = -0.1, R0 = 0.203, HT = 0.56; // it rests where the head is 0.2 m round
    // the outside of the cone, bottom to tip: [radius, height]
    const OUT = [[R0 + 0.012, Y0], [R0 * 0.62, Y0 + HT * 0.35], [R0 * 0.28, Y0 + HT * 0.72], [0.012, Y0 + HT]];
    const coneR = (y) => { for (let i = 0; i < OUT.length - 1; i++) { const [r0, y0] = OUT[i], [r1, y1] = OUT[i + 1]; if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return 0.012; };
    // the shaping of everything on the cone: a little lumpy, then bent: the top flops back (-Z) and down a little
    const lumpy = k.noise3(3), py = Y0 + HT * 0.45;
    const shape = (x, y, z) => {
      const w = 1 + 0.05 * (lumpy(x * 12, y * 12, z * 12) - 0.5); x *= w; z *= w;
      const t = Math.max(0, (y - py) / (HT * 0.55)), a = t * t * 1.5, ly = Math.max(0, y - py);
      return [x, y > py ? py + ly * Math.cos(a) * (1 - 0.18 * t) : y, y > py ? z - ly * Math.sin(a) * 0.85 - 0.02 * t : z];
    };
    const cone = k.lathe([[OUT[0][0], Y0], ...OUT.slice(1), [0, Y0 + HT], [0, Y0 + HT - 0.02], [R0 * 0.26, Y0 + HT * 0.7], [R0 * 0.6, Y0 + HT * 0.34], [R0, Y0], [OUT[0][0], Y0]], { seg: 48 });
    k.add(cloth, k.warp(cone, shape), { crease: 70 });
    // the brim: wide and soft, its edge waving up and down; a darker underside
    const brim = k.band(R0 - 0.002, 0.43, 0.014, { bevel: 0.006, seg: 96, steps: 2 });
    k.warp(brim, (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x), u = Math.max(0, (r - R0) / (0.43 - R0));
      return [x, Y0 + 0.006 + y + u * u * (0.03 * Math.sin(a * 5 + 0.6) - 0.045), z]; });
    k.add(under, brim, { crease: 60 });
    // the gold band, stars and a crescent moon on the cone's surface
    k.add(gold, k.warp(k.band(coneR(Y0 + 0.03) - 0.004, coneR(Y0 + 0.03) + 0.006, 0.04, { bevel: 0.004, seg: 48, at: [0, Y0 + 0.03, 0] }), shape));
    const onCone = (y, ang, s, flat) => { // a flat shape on the cone at height y, turned `ang` from the front
      const y1 = y + 0.01, slope = Math.atan2(coneR(y) - coneR(y1), 0.01), g = k.extrude(flat, 0.008, { bevel: 0.0025, curveSeg: 6 });
      g.scale(s, s, 1); g.rotateX(-slope); g.translate(0, 0, coneR(y) + 0.002); g.rotateY(ang); g.translate(0, y, 0);
      return k.warp(g, shape);
    };
    const star = k.star(5, 0.036, 0.015), moon = k.poly([...k.arc(0, 0, 0.045, 0.045, 60, 300, 20), ...k.arc(0.035, 0, 0.041, 0.041, 252.2, 107.8, 16).slice(1, -1)]);
    for (const [y, a, s] of [[Y0 + 0.12, 0.12, 1], [Y0 + 0.07, 1.25, 0.8], [Y0 + 0.2, 0.95, 0.62], [Y0 + 0.08, -1.2, 0.7], [Y0 + 0.3, -0.4, 0.55], [Y0 + 0.24, 2.2, 0.6]]) k.add(gold, onCone(y, a, s, star), { crease: 30 });
    k.add(gold, onCone(Y0 + 0.17, -0.62, 0.95, moon), { crease: 30 });
  },
};
