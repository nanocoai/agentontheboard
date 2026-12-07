// SPDX-License-Identifier: Apache-2.0
// Silent Ship (season 2, #3/10): a sailing ship slips across a calm sea under a full moon, one warm lantern lit,
// the moon's path broken into light on the water.
export default {
  id: 'card-s2-03', name: 'Silent Ship', kind: 'collectible', season: 2, number: 3, of: 10, rarity: 'unique', colour: '#9fd8ff', accent: '#9fd8ff', order: 13,
  description: 'No announcement, no drama. It was simply there in the morning.',
  art(g, A) {
    const { W, H } = A, hz = H * 0.6, mx = 150, my = 128;
    A.sky([[0, '#060b24'], [0.66, '#1b2d5e'], [1, '#3a5a8c']]);
    A.stars(90, { y0: 0, y1: hz - 30 });
    A.glow(mx, my, 200, '#bfe0ff', 0.55);
    A.circle(mx, my, 46, A.radial(mx - 14, my - 14, 64, [[0, '#ffffff'], [0.7, '#e6f1ff'], [1, '#b9d3f5']]));
    for (const [x, y, r] of [[-14, -10, 9], [12, 8, 7], [-4, 20, 5], [18, -16, 4]]) A.circle(mx + x, my + y, r, 'rgba(150,180,220,0.25)');
    // the sea, the moon's path on it, and small swells
    g.fillStyle = A.linear(0, hz, 0, H, [[0, '#1d4274'], [1, '#07142e']]); g.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 46; i++) { const t = i / 46, y = hz + 4 + t * t * (H - hz - 10), w = 8 + t * 60 * A.rnd() + 6, x = mx + (A.rnd() - 0.5) * (10 + t * 100);
      A.line([[x - w / 2, y], [x + w / 2, y]], `rgba(225,238,255,${0.8 - t * 0.5})`, 1.5 + t * 3); }
    for (let i = 0; i < 26; i++) { const x = A.rnd() * W, y = hz + 12 + A.rnd() * (H - hz - 20), w = 14 + A.rnd() * 30; g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x, y - 4, x + w / 2, y); g.strokeStyle = 'rgba(140,180,230,0.22)'; g.lineWidth = 2; g.stroke(); }
    // the ship: hull, two masts, three sails lit on the moon's side, a lantern
    const sx = 300, ink = '#0a1330';
    A.poly([[sx - 62, hz - 8], [sx + 66, hz - 8], [sx + 50, hz + 10], [sx - 50, hz + 10]], ink);
    A.line([[sx - 66, hz - 8], [sx + 70, hz - 8]], 'rgba(170,200,240,0.6)', 2);
    A.line([[sx - 12, hz - 8], [sx - 12, hz - 150]], ink, 4); A.line([[sx + 30, hz - 8], [sx + 30, hz - 118]], ink, 4);
    A.line([[sx - 12, hz - 150], [sx - 84, hz - 14]], ink, 2);
    for (const pts of [[[sx - 8, hz - 144], [sx - 8, hz - 18], [sx + 26, hz - 18]], [[sx - 16, hz - 138], [sx - 16, hz - 20], [sx - 76, hz - 20]], [[sx + 34, hz - 112], [sx + 34, hz - 18], [sx + 64, hz - 18]]]) {
      A.poly(pts, '#17264f'); A.line([pts[0], pts[2]], 'rgba(190,215,255,0.55)', 2); }
    A.poly([[sx - 12, hz - 150], [sx - 12, hz - 162], [sx + 10, hz - 156]], '#ff9a3c');
    const lx = sx + 56, ly = hz - 24;
    A.line([[lx, hz - 8], [lx, ly]], ink, 3); A.glow(lx, ly, 40, '#ffcf6b', 0.8); A.circle(lx, ly, 4, '#fff1c2');
    for (let i = 0; i < 6; i++) A.line([[lx - 6 - i * 2, hz + 16 + i * 9], [lx + 6 + i * 2, hz + 16 + i * 9]], `rgba(255,200,110,${0.5 - i * 0.07})`, 2);
    // its faint reflection
    g.save(); g.globalAlpha = 0.25; A.poly([[sx - 50, hz + 12], [sx + 50, hz + 12], [sx + 30, hz + 60], [sx - 30, hz + 60]], '#050b1e'); g.restore();
    A.finish(0, 0.5);
  },
};
