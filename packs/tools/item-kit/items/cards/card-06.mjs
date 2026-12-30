// SPDX-License-Identifier: Apache-2.0
// Fresh Brew (season 1, #6/8): the shop's red espresso machine (rendered in 3D) on a wooden counter in front of a teal
// tiled kitchen wall, its steam curling up into code brackets.
export default {
  id: 'card-06', name: 'Fresh Brew', kind: 'collectible', season: 1, number: 6, of: 8, rarity: 'unique', colour: '#ff6a5c', accent: '#ff6a5c', order: 6,
  description: 'A pinch of tests, a splash of coffee, a fresh build served hot.',
  emblemItem: 'espresso', emblemView: { yaw: 22, pitch: 10, fill: 0.92 },
  art(g, A) {
    const { W, H } = A, top = H * 0.8;
    // subway tiles with light grout, and a warm light from above
    g.fillStyle = '#cfe9e2'; g.fillRect(0, 0, W, top);
    for (let r = 0; r * 38 < top; r++) for (let c = -1; c * 76 < W; c++) {
      const x = c * 76 + (r % 2) * 38 + 3, y = r * 38 + 3; A.rrect(x, y, 70, 32, 6); g.fillStyle = A.linear(0, y, 0, y + 32, [[0, '#2fa596'], [1, '#228a7d']]); g.fill();
    }
    A.glow(W / 2, 40, 300, '#fff1c9', 0.55);
    // the counter
    g.fillStyle = A.linear(0, top, 0, H, [[0, '#c48850'], [0.12, '#a8703f'], [1, '#7a4e2b']]); g.fillRect(0, top, W, H - top);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(0, top, W, 4);
    // steam rising from the machine and curling into { </> }
    A.glow(W / 2, 92, 150, '#ffffff', 0.25);
    for (let i = 0; i < 3; i++) A.path('M 0 60 C -14 44 14 32 0 16 C -9 6 5 -4 0 -12', W / 2 - 34 + i * 34, 140, 1.25, null, 'rgba(255,255,255,0.7)', 5);
    g.save(); g.shadowColor = 'rgba(10,60,55,0.55)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    A.path('M 10 0 Q 0 0 0 10 L 0 18 Q 0 24 -7 24 Q 0 24 0 30 L 0 38 Q 0 48 10 48', 112, 46, 1.7, null, '#ffffff', 8);
    A.path('M 0 0 Q 10 0 10 10 L 10 18 Q 10 24 17 24 Q 10 24 10 30 L 10 38 Q 10 48 0 48', 312, 46, 1.7, null, '#ffffff', 8);
    A.path('M 14 0 L 0 14 L 14 28 M 22 32 L 34 -4 M 42 0 L 56 14 L 42 28', 180, 70, 1.6, null, '#ffffff', 8);
    g.restore();
    A.put(A.emblem, W / 2, top - 98, 250);
    A.finish(0, 0.3);
  },
};
