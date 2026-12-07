// SPDX-License-Identifier: Apache-2.0
// Solo (season 2, #6/10): the shop's headphones (rendered in 3D) float in a violet glow inside rings of sound, with
// notes drifting out and an equaliser bouncing along the bottom.
export default {
  id: 'card-s2-06', name: 'Solo', kind: 'collectible', season: 2, number: 6, of: 10, rarity: 'unique', colour: '#c084fc', accent: '#c084fc', order: 16,
  description: 'Headphones on, world off. The deep work hour.',
  emblemItem: 'headphones', emblemView: { yaw: 28, pitch: 10, fill: 0.92 },
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.44;
    A.sky([[0, '#1a0b33'], [0.6, '#3b1670'], [1, '#160828']]);
    A.glow(cx, cy, 230, '#c084fc', 0.7);
    for (let i = 1; i <= 7; i++) A.circle(cx, cy, 44 + i * 30, null, `rgba(216,180,254,${0.44 - i * 0.05})`, 3);
    // notes: a head, a stem and a flag; pairs share a beam
    const note = (x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.15);
      g.beginPath(); g.ellipse(0, 0, 9, 6.5, -0.4, 0, Math.PI * 2); g.fillStyle = c; g.fill(); A.line([[8, -2], [8, -40]], c, 3.2); A.path('M 8 -40 C 14 -30 24 -28 20 -14', 0, 0, 1, null, c, 3.2); g.restore(); };
    const pair = (x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.12);
      for (const dx of [0, 26]) { g.beginPath(); g.ellipse(dx, 0, 9, 6.5, -0.4, 0, Math.PI * 2); g.fillStyle = c; g.fill(); A.line([[dx + 8, -2], [dx + 8, -38]], c, 3.2); }
      A.line([[8, -38], [34, -38]], c, 7, 'butt'); g.restore(); };
    note(70, 120, 1.2, '#ffd6ff'); pair(352, 96, 1.1, '#e9d5ff'); note(400, 250, 0.9, '#ff9be6'); pair(48, 300, 0.9, '#ff9be6'); note(170, 70, 0.8, '#e9d5ff');
    // the equaliser
    const n = 17, step = (W - 40) / n;
    for (let i = 0; i < n; i++) { const h = 18 + Math.abs(Math.sin(i * 0.9 + 0.4)) * 64 + A.rnd() * 26, x = 20 + i * step + 3, y = H - 18 - h;
      A.rrect(x, y, step - 6, h, 4); g.fillStyle = A.linear(0, y, 0, H - 18, [[0, '#ff9be6'], [1, '#7c3aed']]); g.fill(); }
    A.put(A.emblem, cx, cy, 300, { glow: '#d8b4fe', shadow: false });
    A.finish(0, 0.45);
  },
};
