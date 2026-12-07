// SPDX-License-Identifier: Apache-2.0
// The Crown (season 1, #8/8): the shop's gold crown (rendered in 3D) on a violet cushion with gold tassels, in golden
// rays on royal purple, with sparkles all round. The last card of the first season.
export default {
  id: 'card-08', name: 'The Crown', kind: 'collectible', season: 1, number: 8, of: 8, rarity: 'unique', colour: '#f5c451', accent: '#f5c451', order: 8,
  description: 'The last card of the first season. Heavy is the head, but it looks great.',
  emblemItem: 'crown', emblemView: { yaw: 18, pitch: 16, fill: 0.92 },
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.44;
    A.sky([[0, '#2a0f45'], [0.6, '#56207a'], [1, '#1f0838']]);
    A.rays(cx, cy, 18, '#ffd166', 0.15, 0.05);
    A.glow(cx, cy, 230, '#ffd166', 0.7);
    const py = H * 0.7;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 16; g.shadowOffsetY = 8;
    g.beginPath(); g.ellipse(cx, py, 150, 44, 0, 0, Math.PI * 2); g.fillStyle = A.radial(cx - 40, py - 20, 190, [[0, '#a35ad6'], [0.6, '#6d2b9e'], [1, '#3e1460']]); g.fill(); g.restore();
    g.beginPath(); g.ellipse(cx, py - 6, 130, 30, 0, Math.PI * 1.05, Math.PI * 1.95); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; g.stroke();
    for (const s of [-1, 1]) { const tx = cx + s * 142; A.line([[tx, py], [tx + s * 6, py + 30]], '#f5c451', 4); A.circle(tx + s * 6, py + 38, 9, A.radial(tx + s * 4, py + 34, 12, [[0, '#fff1b8'], [1, '#d99a26']])); }
    A.put(A.emblem, cx, cy, 300, { shadow: false });
    for (let i = 0; i < 18; i++) A.sparkle(30 + A.rnd() * (W - 60), 30 + A.rnd() * (H - 60), 4 + A.rnd() * 9, i % 3 ? '#fff1b8' : '#ffffff', 0.8);
    A.finish(0, 0.42);
  },
};
