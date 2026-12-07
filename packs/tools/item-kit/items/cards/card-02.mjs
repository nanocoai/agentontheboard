// SPDX-License-Identifier: Apache-2.0
// Night Shift (season 1, #2/8): a lava lamp (the shop's own, rendered in 3D) glows on a desk late at night, in front of
// a city skyline with a few windows still lit, a crescent moon and stars.
export default {
  id: 'card-02', name: 'Night Shift', kind: 'collectible', season: 1, number: 2, of: 8, rarity: 'unique', colour: '#ff7ad9', accent: '#ff7ad9', order: 2,
  description: 'For the ones who ship after dark. A lava lamp, a sleeping city and one more commit.',
  emblemItem: 'lava-lamp', emblemView: { yaw: 18, pitch: 8, fill: 0.92 },
  art(g, A) {
    const { W, H } = A, base = H * 0.8;
    A.sky([[0, '#0a0f2e'], [0.6, '#1b1e58'], [1, '#2c1a4d']]);
    A.stars(70, { y0: 0, y1: H * 0.5 });
    A.glow(358, 92, 100, '#cfe0ff', 0.45); A.circle(358, 92, 32, '#f2f5ff'); A.circle(372, 82, 28, '#11163f');
    let x = -12;
    while (x < W) {
      const w = 38 + A.rnd() * 52, h = 80 + A.rnd() * 170; g.fillStyle = A.rnd() < 0.5 ? '#161b42' : '#1b2150'; g.fillRect(x, base - h, w, h);
      for (let wy = base - h + 12; wy < base - 10; wy += 15) for (let wx = x + 7; wx < x + w - 9; wx += 12) if (A.rnd() < 0.3) { g.fillStyle = A.rnd() < 0.75 ? 'rgba(255,212,120,0.9)' : 'rgba(120,200,255,0.85)'; g.fillRect(wx, wy, 6, 8); }
      x += w + 3;
    }
    g.fillStyle = A.linear(0, base, 0, H, [[0, '#3b2b58'], [1, '#1b1430']]); g.fillRect(0, base, W, H - base);
    A.glow(W / 2, base - 70, 210, '#ff7ad9', 0.6);
    A.put(A.emblem, W / 2, base - 112, 236, { glow: '#ff9be6' });
    A.finish(0, 0.45);
  },
};
