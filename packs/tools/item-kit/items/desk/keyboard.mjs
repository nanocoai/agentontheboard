// SPDX-License-Identifier: Apache-2.0
// Mechanical keyboard: a compact 60% board in a light wedge case with sculpted keycaps: cream letters, blue-grey
// modifiers, a coral Escape and a mint Enter, and a soft glow under the front edge that goes round the colours (motion). Gear: it stands in place of
// the desk's own keyboard (replaces), facing the person, instead of on a desk spot.
export default {
  id: 'keyboard', name: 'Mechanical keyboard', kind: 'desk', place: 'desk', rarity: 'rare', colour: '#3fcf9f', order: 10, anchor: 'bottom', replaces: 'keyboard',
  description: 'Clicky, sculpted, satisfying. Typing feels like a reward.',
  motion: [{ material: 'underglow', prop: 'hue', wave: 'line', freq: 0.08 }],
  icon: { yaw: 18, pitch: 34 },
  build(THREE, k) {
    const caseM = k.mat.satin('case', 0xe6e3dc, { roughness: 0.4 }), alpha = k.mat.plastic('alpha', 0xf6f1e4, { roughness: 0.42 }), mod = k.mat.plastic('mod', 0x8ea2bb, { roughness: 0.42 }),
      esc = k.mat.plastic('esc', k.P.coral, { roughness: 0.4 }), enter = k.mat.plastic('enter', k.P.mint, { roughness: 0.4 }), glow = k.mat.glow('underglow', 0xb48cff, 2);
    const P = 0.0265, D = 0.152, top = (z) => 0.019 + ((D / 2 - z) / D) * 0.012; // the case top rises to the back
    const wedge = k.extrude(k.poly(k.round([[D / 2, 0], [-D / 2, 0], [-D / 2, top(-D / 2)], [D / 2, top(D / 2)]], 2)), 0.425, { bevel: 0.006 });
    wedge.rotateY(-Math.PI / 2); // profile (z forward, y up) across x
    k.add(caseM, wedge, { crease: 40 });
    k.add(glow, k.box([0.39, 0.003, 0.004], { at: [0, 0.0025, D / 2 + 0.0005] }));
    const rows = [
      [['esc', 1], ...Array(12).fill(['a', 1]), ['m', 2]],
      [['m', 1.5], ...Array(12).fill(['a', 1]), ['m', 1.5]],
      [['m', 1.75], ...Array(11).fill(['a', 1]), ['enter', 2.25]],
      [['m', 2.25], ...Array(10).fill(['a', 1]), ['m', 2.75]],
      [['m', 1.25], ['m', 1.25], ['m', 1.25], ['a', 6.25], ['m', 1.25], ['m', 1.25], ['m', 1.25], ['m', 1.25]],
    ];
    rows.forEach((row, r) => {
      const z = -2 * P + r * P; let x = -7.5 * P;
      for (const [kind, u] of row) {
        const m = kind === 'esc' ? esc : kind === 'enter' ? enter : kind === 'm' ? mod : alpha;
        k.add(m, k.keycap(u * P - 0.0036, P - 0.0036, 0.0115, { taper: 0.76, dish: 0.0012, at: [x + (u * P) / 2, top(z) - 0.0008, z] }), { crease: 35 });
        x += u * P;
      }
    });
  },
};
