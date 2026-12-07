// SPDX-License-Identifier: Apache-2.0
// The Golden One (season 2, #10/10): the shop's gold trophy (rendered in 3D) in a burst of gold rays, confetti
// falling all round and sparkles on the gold. The last card of the second season, and the dearest.
export default {
  id: 'card-s2-10', name: 'The Golden One', kind: 'collectible', season: 2, number: 10, of: 10, rarity: 'unique', colour: '#f5c451', accent: '#f5c451', order: 20,
  description: 'The last card of the second season. Only one person will ever hold it.',
  emblemItem: 'trophy', emblemView: { yaw: 18, pitch: 10, fill: 0.92 },
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.46;
    A.sky([[0, '#2b0a12'], [0.6, '#5a1320'], [1, '#1d060c']]);
    A.rays(cx, cy - 30, 20, '#ffd166', 0.2, 0.1);
    A.glow(cx, cy - 20, 250, '#ffd166', 0.8);
    const cols = ['#ffd166', '#ff6a8a', '#5ff0a8', '#59c3ff', '#b28bff', '#ffffff'];
    const confetti = (n) => { for (let i = 0; i < n; i++) { const x = A.rnd() * W, y = A.rnd() * H, w = 6 + A.rnd() * 8, h = 3 + A.rnd() * 4;
      g.save(); g.translate(x, y); g.rotate(A.rnd() * Math.PI); g.globalAlpha = 0.9; g.fillStyle = cols[i % cols.length]; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); } };
    confetti(60);
    A.put(A.emblem, cx, cy, 330);
    confetti(16);
    for (let i = 0; i < 12; i++) A.sparkle(cx + (A.rnd() - 0.5) * 220, cy + (A.rnd() - 0.5) * 260, 4 + A.rnd() * 9, '#fff1b8', 0.9);
    A.finish(0, 0.45);
  },
};
