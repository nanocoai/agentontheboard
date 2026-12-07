// SPDX-License-Identifier: Apache-2.0
// Studio headphones: a padded headband over the top of the head, metal sliders, forks and two big ear cups with soft
// cushions and a mint ring on each cup.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'headphones', name: 'Studio headphones', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#3fcf9f', order: 3,
  description: 'Closed-back studio headphones. Deep work mode: on.',
  build(THREE, k) {
    const C = -0.25, shell = k.mat.satin('shell', 0x2b2f3a, { roughness: 0.38 }), pad = k.mat.rubber('cushion', 0x1b1e25, { roughness: 0.7 }), steel = k.mat.metal('slider', 0xd5d9e0, { roughness: 0.25 }),
      accent = k.mat.gloss('accent', k.P.mint);
    const CY = -0.265, CX = 0.305; // ear cups: centre height and distance from the middle
    // the headband: an arc over the head, wider than it is thick, and a softer pad under it
    const arc = (R, a0, a1, n = 20) => { const out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([R * Math.cos(a), C + R * Math.sin(a), 0]); } return out; };
    k.add(shell, k.sweep(arc(0.3, 22, 158), 0.0095, { seg: 28, radial: 10, squash: 2.1, up: [0, 0, 1], caps: 'round' })); // squash widens it front to back
    k.add(pad, k.sweep(arc(0.282, 40, 140), 0.009, { seg: 22, radial: 8, squash: 1.7, up: [0, 0, 1] }));
    for (const s of [-1, 1]) {
      // the slider from the band down to the fork, and the fork around the top of the cup
      const top = [s * 0.3 * Math.cos((22 * Math.PI) / 180), C + 0.3 * Math.sin((22 * Math.PI) / 180), 0];
      k.add(steel, k.sweep([top, [s * 0.302, top[1] - 0.018, 0], [s * CX, CY + 0.094, 0]], 0.0045, { seg: 8, radial: 8, squash: 2.2, up: [0, 0, 1] }));
      k.add(steel, k.torus(0.094, 0.0065, { axis: 'x', arc: Math.PI, radial: 8, tubular: 24, rot: [0, 0, 0], at: [s * CX, CY, 0] }));
      // the cup: a rounded shell, its cushion towards the head, a mint ring and a cap on the outside
      k.add(shell, k.cyl(0.085, 0.06, { axis: 'x', bevel: 0.022, seg: 32, at: [s * (CX + 0.012), CY, 0] }), { crease: 50 });
      k.add(pad, k.torus(0.06, 0.022, { axis: 'x', radial: 10, tubular: 28, at: [s * (CX - 0.03), CY, 0] }));
      k.add(pad, k.cyl(0.06, 0.012, { axis: 'x', bevel: 0.004, seg: 32, at: [s * (CX - 0.026), CY, 0] }));
      k.add(accent, k.torus(0.07, 0.007, { axis: 'x', radial: 6, tubular: 32, at: [s * (CX + 0.045), CY, 0] }));
      k.add(shell, k.cyl(0.055, 0.012, { axis: 'x', bevel: 0.005, seg: 32, at: [s * (CX + 0.046), CY, 0] }));
    }
  },
};
