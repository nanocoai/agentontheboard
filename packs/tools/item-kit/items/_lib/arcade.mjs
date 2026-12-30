// SPDX-License-Identifier: Apache-2.0
// An upright arcade cabinet, shared by the desk arcade (a small replica) and the arcade corner (full size): side panels
// with the classic profile and bright edge trim, a glowing marquee, a screen with a little game on it, a control
// panel with a joystick and buttons, and a coin door. Full size is 0.72 m wide, 1.74 m tall, 0.87 m deep, facing +Z,
// its bottom middle at the origin. o: { s: scale, at: [x, z], turn, mats: { body, dark, trim, screen, sprite, marquee, red, chrome } }
// A beetle from above, 11 by 8 dots. (Our own: no figure of a game that somebody else made stands on a screen or a sign here.)
export const BEETLE = ['...#...#...', '....###....', '#..#####..#', '.####.####.', '..###.###..', '#####.#####', '..###.###..', '.#..#.#..#.'];
export function arcadeCabinet(k, THREE, o) {
  const s = o.s ?? 1, M = o.mats, parts = [];
  const add = (m, g, crease = 40) => parts.push([m, g, crease]);
  // the side profile (z forward, y up), corner by corner
  const prof = [[-0.42, 0], [0.36, 0], [0.36, 0.8], [0.45, 0.88], [0.45, 0.93], [0.3, 0.99], [0.26, 1.02], [0.16, 1.44], [0.24, 1.47], [0.24, 1.72], [-0.42, 1.72]];
  const SCREEN = Math.atan2(0.1, 0.42), PANEL = Math.atan2(0.06, 0.15);
  for (const sx of [-1, 1]) {
    const x = sx * 0.345, side = k.extrude(k.poly(prof), 0.03, { bevel: 0.006 }); side.rotateY(-Math.PI / 2); side.translate(x, 0, 0); add(M.body, side);
    // edge trim (T-molding) round the panel's edge: a tube along each edge, a ball at each corner
    prof.forEach(([z, y], i) => { const [z1, y1] = prof[(i + 1) % prof.length];
      add(M.trim, k.sweep([[x, y, z], [x, y1, z1]], 0.019, { seg: 1, radial: 8, caps: 'none' }), 50); add(M.trim, k.sphere(0.019, { w: 8, h: 5, at: [x, y, z] }), 50); });
    // a lightning stripe on the outside
    const stripe = k.extrude(k.poly([[-0.3, 0.3], [0.05, 0.62], [-0.08, 0.66], [0.22, 1.0], [-0.02, 0.7], [0.1, 0.66], [-0.2, 0.36]]), 0.006, { bevel: 0.002 });
    stripe.rotateY(-Math.PI / 2); stripe.translate(-0.345 - 0.017, 0, 0); // on the left side, facing -X
    add(M.trim, sx < 0 ? stripe : k.mirrorX(stripe));
  }
  // the body between the sides: front, kick panel, control panel, screen bezel, marquee box, top, back
  add(M.dark, k.box([0.66, 0.8, 0.03], { at: [0, 0.4, 0.345] }));
  const kick = k.box([0.66, 0.12, 0.02]); kick.rotateX(Math.atan2(0.09, 0.08)); kick.translate(0, 0.84, 0.4); add(M.dark, kick);
  const panel = k.box([0.68, 0.06, 0.2], { r: 0.015, seg: 2 }); panel.rotateX(PANEL); panel.translate(0, 0.925, 0.37); add(M.dark, panel);
  const tilt = (g, y, z, off = 0) => { g.translate(0, 0, off); g.rotateX(-SCREEN); g.translate(0, y, z); return g; };
  add(M.dark, tilt(k.box([0.66, 0.46, 0.04], { r: 0.01 }), 1.23, 0.19));
  add(M.screen, tilt(k.box([0.5, 0.36, 0.01], { r: 0.004 }), 1.23, 0.19, 0.022), 30);
  // a little game of our own on the screen: a beetle, and under it the line where one types
  const px = 0.018;
  const pixel = (m, i, j) => { const g = k.box([px * 0.9, px * 0.9, 0.006]); g.translate(i * px, j * px, 0); add(m, tilt(g, 1.23, 0.19, 0.028), 20); };
  BEETLE.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') pixel(M.sprite, i - 5, 3.5 - j); }));
  for (const [i, j] of [[-3, 0], [-2, 1], [-3, 2], [0, 2], [1, 2], [2, 2]]) pixel(M.marquee, i, -6 - j);
  add(M.marquee, k.box([0.64, 0.2, 0.04], { r: 0.01, at: [0, 1.6, 0.22] }), 30);
  add(M.dark, k.box([0.69, 0.04, 0.66], { r: 0.01, seg: 1, at: [0, 1.715, -0.09] }));
  add(M.dark, k.box([0.66, 1.7, 0.03], { at: [0, 0.86, -0.405] }));
  // controls: a joystick and six buttons on the panel
  const onPanel = (g, x, z) => { g.translate(x, 0.03, z); g.rotateX(PANEL); g.translate(0, 0.925, 0.37); return g; };
  add(M.chrome, onPanel(k.cyl(0.008, 0.07, { seg: 12, at: [0, 0.035, 0] }), -0.18, 0.0));
  add(M.red, onPanel(k.sphere(0.026, { w: 16, h: 12, at: [0, 0.075, 0] }), -0.18, 0.0));
  add(M.red, onPanel(k.cyl(0.04, 0.006, { seg: 20 }), -0.18, 0.0));
  [[0.04, -0.03], [0.1, -0.045], [0.16, -0.03], [0.04, 0.035], [0.1, 0.02], [0.16, 0.035]].forEach(([x, z], i) => add(i < 3 ? M.red : M.sprite, onPanel(k.cyl(0.02, 0.022, { bevel: 0.006, seg: 14 }), x, z)));
  // the coin door
  add(M.chrome, k.box([0.2, 0.22, 0.01], { r: 0.008, at: [0, 0.42, 0.365] }));
  for (const x of [-0.05, 0.05]) add(M.marquee, k.box([0.022, 0.05, 0.006], { at: [x, 0.45, 0.372] }), 20);
  // place it
  for (const [m, g, c] of parts) { g.scale(s, s, s); if (o.turn) g.rotateY(o.turn); if (o.at) g.translate(o.at[0], 0, o.at[1]); k.add(m, g, { crease: c }); }
}
