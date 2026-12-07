// SPDX-License-Identifier: Apache-2.0
// Donor wall: a walnut cabinet with a lit glass showcase of three gold cups, under a navy name board in a gold frame
// with a star and laurel crest. The client lists who gave on the board (board: its middle and size in this frame).
// 1.12 m wide and 2.28 m tall (under the logo board), its back against the wall (attach: the wall is 0.32 m behind
// the place). Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-donor-wall', name: 'Donor wall', kind: 'office', rarity: 'legendary', colour: '#f5c451', order: 9, anchor: 'back',
  fixture: 'donor-wall', attach: { offset: [0, 0, -0.32] },
  board: { position: [0, 1.765, 0.066], size: [0.94, 0.68], title: 'Thank you!', lines: 8, colour: '#ffd98a' },
  description: 'A lit showcase of gold cups under a board with the name of everyone who gave.',
  icon: { yaw: 24, pitch: 10 },
  build(THREE, k) {
    const walnut = k.mat.wood('walnut', 0x6e4128, { roughness: 0.45 }), dark = k.mat.satin('dark', 0x23262d, { roughness: 0.5 }), gold = k.mat.gold('gold', 0xf2c14e, { roughness: 0.22 }),
      glass = k.mat.glass('glass', 0xe8f6ff, 0.16), felt = k.mat.fabric('felt', 0x1f5b4a, { roughness: 0.9 }), navy = k.mat.satin('board', 0x1c2a4a, { roughness: 0.55 }), light = k.mat.glow('light', 0xfff1c9, 2.4);
    const W = 1.12, D = 0.45;
    // the cabinet: a body on a dark plinth, two doors with gold knobs
    k.add(walnut, k.box([W, 0.78, D], { r: 0.02, seg: 2, at: [0, 0.06 + 0.39, D / 2] }), { crease: 40 });
    k.add(dark, k.box([W - 0.06, 0.06, D - 0.04], { at: [0, 0.03, D / 2 - 0.01] }));
    for (const s of [-1, 1]) {
      k.add(walnut, k.box([0.52, 0.64, 0.02], { r: 0.008, seg: 1, at: [s * 0.272, 0.45, D + 0.009] }), { crease: 40 });
      k.add(gold, k.sphere(0.016, { w: 12, h: 8, at: [s * 0.05, 0.47, D + 0.03] }));
    }
    // the showcase: felt floor, gold corner posts, glass, a light along the top, three cups on little plinths
    const Y0 = 0.84, H = 0.46, SD = 0.4;
    k.add(felt, k.box([W - 0.04, 0.02, SD - 0.02], { at: [0, Y0 + 0.01, SD / 2] }));
    for (const sx of [-1, 1]) for (const z of [0.012, SD - 0.012]) k.add(gold, k.box([0.024, H, 0.024], { r: 0.006, seg: 1, at: [sx * (W / 2 - 0.012), Y0 + H / 2, z] }), { crease: 40 });
    k.add(gold, k.box([W, 0.03, SD], { r: 0.008, seg: 1, at: [0, Y0 + H + 0.015, SD / 2] }), { crease: 40 });
    k.add(glass, k.box([W - 0.04, H - 0.01, 0.006], { at: [0, Y0 + H / 2, SD - 0.012] }));
    for (const sx of [-1, 1]) k.add(glass, k.box([0.006, H - 0.01, SD - 0.04], { at: [sx * (W / 2 - 0.012), Y0 + H / 2, SD / 2] }));
    k.add(light, k.box([W - 0.1, 0.008, 0.03], { at: [0, Y0 + H - 0.006, SD - 0.06] }));
    const cup = (x, s) => {
      k.add(dark, k.box([0.12 * s, 0.05 * s, 0.12 * s], { r: 0.01 * s, seg: 1, at: [x, Y0 + 0.02 + 0.025 * s, 0.2] }), { crease: 40 });
      k.add(gold, k.lathe(k.round([[0, 0], [0.04, 0, 0.008], [0.036, 0.012], [0.012, 0.03, 0.01], [0.01, 0.09], [0.02, 0.105, 0.01], [0.06, 0.15, 0.03], [0.068, 0.22, 0.006], [0.062, 0.222], [0.055, 0.17, 0.02], [0, 0.13]], 3), { seg: 32, scale: s, at: [x, Y0 + 0.02 + 0.05 * s, 0.2] }), { crease: 50 });
      for (const hx of [-1, 1]) k.add(gold, k.sweep([[x + hx * 0.06 * s, Y0 + 0.02 + 0.05 * s + 0.2 * s, 0.2], [x + hx * 0.1 * s, Y0 + 0.02 + 0.05 * s + 0.17 * s, 0.2], [x + hx * 0.055 * s, Y0 + 0.02 + 0.05 * s + 0.13 * s, 0.2]], 0.008 * s, { seg: 10, radial: 6 }), { crease: 60 });
    };
    cup(-0.33, 0.8); cup(0, 1.12); cup(0.33, 0.8);
    k.add(gold, k.extrude(k.star(5, 0.035, 0.016), 0.012, { bevel: 0.003, at: [0, Y0 + 0.02 + 0.056 + 0.25 * 1.12 + 0.04, 0.2] }), { crease: 35 });
    // the name board above: a navy panel in a gold frame
    const BY = 1.765, BW = 1.02, BH = 0.76;
    k.add(navy, k.box([BW, BH, 0.05], { at: [0, BY, 0.035] }));
    for (const s of [-1, 1]) {
      k.add(gold, k.box([BW + 0.08, 0.04, 0.07], { r: 0.01, seg: 1, at: [0, BY + s * (BH / 2 + 0.02), 0.035] }), { crease: 40 });
      k.add(gold, k.box([0.04, BH + 0.08, 0.07], { r: 0.01, seg: 1, at: [s * (BW / 2 + 0.02), BY, 0.035] }), { crease: 40 });
    }
    // a title and lines of names on the plaque (the client draws the real list over it)
    k.add(gold, k.box([0.46, 0.05, 0.006], { r: 0.002, at: [0, BY + BH / 2 - 0.09, 0.063] }));
    [0.62, 0.5, 0.56, 0.44, 0.52, 0.38].forEach((w, i) => k.add(light, k.box([w, 0.022, 0.004], { at: [0, BY + BH / 2 - 0.19 - i * 0.075, 0.062] })));
    // the crest: a star between two laurel branches
    const CY = BY + BH / 2 + 0.1;
    k.add(gold, k.extrude(k.star(5, 0.075, 0.034), 0.02, { bevel: 0.005, at: [0, CY, 0.04] }), { crease: 35 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const t = i / 5, a = Math.PI * (0.9 - 0.75 * t), r = 0.14, x = s * Math.cos(a) * r * 1.3, y = CY - 0.06 + Math.sin(a) * r * 0.55;
      const l = k.sphere(1, { w: 10, h: 6, scale: [0.012, 0.03, 0.006] }); l.rotateZ(s * (a - Math.PI / 2) + s * 0.5); l.translate(x, y, 0.045); k.add(gold, l, { crease: 60 });
    }
  },
};
