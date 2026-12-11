// SPDX-License-Identifier: Apache-2.0
// Backflip: the client's built-in celebration `backflip` (a jump and a full turn backwards). No model; this builds the
// shop emblem only: a loop arrow round a star.
export default {
  id: 'move-backflip', name: 'Backflip', kind: 'emote', slot: 'celebration', act: 'backflip', colour: '#8d5cf6', rarity: 'epic', order: 3, themes: ['soccer', 'padel'],
  description: 'The big one: a full backflip. Stick the landing.',
  icon: { yaw: 0, pitch: 0, fill: 0.8 },
  glowBlur: 14,
  build(THREE, k) {
    const glow = k.mat.glow('loop', 0x8d5cf6, 1.3), gold = k.mat.glow('star', 0xffc94d, 1.4), white = k.mat.glow('white', 0xf3ecff, 1.4);
    // the loop: most of a circle, thicker towards its head, and the arrow's head
    const R = 0.36, a0 = -0.35, a1 = Math.PI * 1.62, pts = []; for (let i = 0; i <= 40; i++) { const a = a0 + (a1 - a0) * (i / 40); pts.push([Math.cos(a) * R, Math.sin(a) * R, 0]); }
    k.add(glow, k.sweep(pts, (t) => 0.025 + 0.025 * t, { seg: 64, radial: 12, squash: 0.6 }), { crease: 60 });
    const ha = a1 + 0.02, hx = Math.cos(ha) * R, hy = Math.sin(ha) * R, dir = ha + Math.PI / 2;
    const head = k.poly([[0.14, 0], [-0.03, 0.1], [-0.03, -0.1]]);
    k.add(glow, k.extrude(head, 0.06, { bevel: 0.015, rot: [0, 0, dir], at: [hx + Math.cos(dir) * 0.04, hy + Math.sin(dir) * 0.04, 0] }), { crease: 30 });
    k.add(gold, k.extrude(k.star(5, 0.17, 0.075), 0.06, { bevel: 0.015, at: [0, -0.01, 0] }), { crease: 30 });
    for (const [x, y, r] of [[0.46, 0.3, 0.05], [-0.48, -0.28, 0.045]]) k.add(white, k.extrude(k.star(4, r, r * 0.35), r * 0.3, { bevel: r * 0.05, at: [x, y, 0.03] }), { crease: 30 });
  },
};
