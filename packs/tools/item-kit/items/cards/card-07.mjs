// SPDX-License-Identifier: Apache-2.0
// Root Access (season 1, #7/8): a glowing tree on a dark ground; under it the roots run out as circuit traces to bright
// nodes, and a gold key hangs where trunk and roots meet.
export default {
  id: 'card-07', name: 'Root Access', kind: 'collectible', season: 1, number: 7, of: 8, rarity: 'unique', colour: '#5ff0a8', accent: '#5ff0a8', order: 7,
  description: 'All the way down to the roots. Use it wisely.',
  art(g, A) {
    const { W, H } = A, gx = W / 2, gy = H * 0.56;
    A.sky([[0, '#071a1f'], [0.56, '#0b2b2c'], [1, '#04100f']]);
    A.stars(50, { y0: 0, y1: H * 0.4, color: '#bfffe6', r1: 1.6 });
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, gy, W, H - gy); A.line([[0, gy], [W, gy]], 'rgba(95,240,168,0.6)', 2);
    // branches: a little tree grown with the card's own random
    const branch = (x, y, len, ang, w, d) => { const x2 = x + Math.cos(ang) * len, y2 = y - Math.sin(ang) * len;
      A.line([[x, y], [x2, y2]], `rgba(${120 + d * 20},255,${190 + d * 10},${0.55 + 0.1 * d})`, w);
      if (d >= 4) { A.glow(x2, y2, 26, '#5ff0a8', 0.45); A.circle(x2, y2, 4, '#d8fff0'); return; }
      for (const s of [-1, 1]) branch(x2, y2, len * (0.7 + A.rnd() * 0.12), ang + s * (0.35 + A.rnd() * 0.25), w * 0.68, d + 1); };
    A.glow(gx, gy - 140, 180, '#2bd38a', 0.4);
    branch(gx, gy, 92, Math.PI / 2, 16, 0);
    // roots: right-angled traces to nodes
    const roots = [[-1, 40, 60, 150], [-1, 20, 120, 80], [1, 30, 70, 160], [1, 12, 140, 70], [-1, 70, 30, 190], [1, 80, 40, 175], [0, 0, 150, 0]];
    for (const [s, dx, dy, ox] of roots) { const p = [[gx + s * 6, gy], [gx + s * dx, gy + dy * 0.45], [gx + s * dx, gy + dy], [gx + s * (dx + ox), gy + dy]];
      A.line(p, 'rgba(95,240,168,0.85)', 4); const [ex, ey] = p[3]; A.glow(ex, ey, 22, '#5ff0a8', 0.6); A.circle(ex, ey, 7, '#04100f', '#9dffd0', 3); }
    // the key
    g.save(); g.translate(gx, gy + 18); g.shadowColor = 'rgba(255,200,80,0.8)'; g.shadowBlur = 16;
    A.circle(0, 0, 26, null, '#ffd166', 10); A.line([[0, 26], [0, 96]], '#ffd166', 10, 'butt'); A.line([[0, 74], [18, 74]], '#ffd166', 9, 'butt'); A.line([[0, 92], [14, 92]], '#ffd166', 9, 'butt');
    g.restore();
    A.finish(0, 0.45);
  },
};
