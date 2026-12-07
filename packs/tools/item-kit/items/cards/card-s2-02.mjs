// SPDX-License-Identifier: Apache-2.0
// Conflict Resolver (season 2, #2/10): two branches, one blue and one pink, climb a dark grid with their commits and
// meet in one glowing merge; a single clean line goes on up from there.
export default {
  id: 'card-s2-02', name: 'Conflict Resolver', kind: 'collectible', season: 2, number: 2, of: 10, rarity: 'unique', colour: '#59c3ff', accent: '#59c3ff', order: 12,
  description: 'Two branches, one file, no shouting. Merged clean.',
  art(g, A) {
    const { W, H } = A, mx = W / 2, my = H * 0.42;
    A.sky([[0, '#0b1433'], [1, '#170f36']]);
    g.strokeStyle = 'rgba(120,160,255,0.08)'; g.lineWidth = 1;
    for (let x = 14; x <= W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 14; y <= H; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const bez = (p, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
    const curve = (p) => { const pts = []; for (let i = 0; i <= 40; i++) pts.push(bez(p, i / 40)); return pts; };
    const blue = [[64, H + 10], [64, 330], [mx - 20, my + 140], [mx, my]], pink = [[W - 64, H + 10], [W - 64, 330], [mx + 20, my + 140], [mx, my]];
    // the main line going on up
    A.line([[mx, my], [mx, -10]], 'rgba(159,243,224,0.25)', 22); A.line([[mx, my], [mx, -10]], '#9ff3e0', 8);
    for (const [p, c] of [[blue, '#59c3ff'], [pink, '#ff7ad9']]) { A.line(curve(p), A.hex(c, 0.22), 24); A.line(curve(p), c, 8); }
    for (const [p, c] of [[blue, '#59c3ff'], [pink, '#ff7ad9']]) for (const t of [0.18, 0.42, 0.66]) { const [x, y] = bez(p, t); A.circle(x, y, 12, '#10173a', c, 5); }
    for (const y of [my - 90, my - 170]) A.circle(mx, y, 12, '#10173a', '#9ff3e0', 5);
    // little conflict marks melting away near the merge
    for (const [x, y] of [[mx - 62, my + 92], [mx + 58, my + 104], [mx - 30, my + 150]]) { A.line([[x - 7, y - 7], [x + 7, y + 7]], 'rgba(255,106,92,0.55)', 4); A.line([[x + 7, y - 7], [x - 7, y + 7]], 'rgba(255,106,92,0.55)', 4); }
    // the merge
    A.rays(mx, my, 14, '#9ff3e0', 0.1, 0.1, 260);
    A.glow(mx, my, 170, '#59c3ff', 0.8);
    A.circle(mx, my, 34, A.radial(mx - 10, my - 10, 46, [[0, '#ffffff'], [0.5, '#bdf6ff'], [1, '#3fa9f5']]), '#ffffff', 4);
    A.line([[mx - 15, my + 1], [mx - 4, my + 12], [mx + 16, my - 11]], '#0d3b66', 7);
    for (let i = 0; i < 14; i++) { const a = A.rnd() * Math.PI * 2, r = 50 + A.rnd() * 90; A.sparkle(mx + Math.cos(a) * r, my + Math.sin(a) * r, 3 + A.rnd() * 6, '#dffbff', 0.8); }
    A.finish(0, 0.45);
  },
};
