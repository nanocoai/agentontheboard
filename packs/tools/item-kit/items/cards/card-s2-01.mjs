// SPDX-License-Identifier: Apache-2.0
// Fire Watch (season 2, #1/10): a night forest. A fire lookout tower stands on the ridge with one lit window, a
// campfire burns in the clearing and sends sparks up, and fireflies drift between the pines.
export default {
  id: 'card-s2-01', name: 'Fire Watch', kind: 'collectible', season: 2, number: 1, of: 10, rarity: 'unique', colour: '#ff9a3c', accent: '#ff9a3c', order: 11,
  description: 'The first card of the second season: someone is always on watch, so the rest can sleep.',
  art(g, A) {
    const { W, H } = A, ridge = H * 0.64;
    A.sky([[0, '#0b1030'], [0.5, '#211f4c'], [0.78, '#4a2846'], [1, '#2a1424']]);
    A.stars(80, { y0: 0, y1: H * 0.5 });
    A.hills(ridge, 16, '#1c1836', 1.3);
    // a pine: three stacked tiers and a trunk
    const pine = (x, base, h, w, fill) => {
      g.fillStyle = fill; g.fillRect(x - w * 0.05, base - h * 0.14, w * 0.1, h * 0.14);
      for (let k = 0; k < 3; k++) { const y = base - h * (0.12 + 0.27 * k), half = (w / 2) * (1 - 0.25 * k); A.poly([[x - half, y], [x, y - h * 0.44], [x + half, y]], fill); }
    };
    // the lookout tower on the ridge: four legs with cross braces, a cabin with a lit window, a roof
    const tx = 336, tb = ridge + 4, top = tb - 170, ink = '#120e24';
    for (const [x0, x1] of [[296, 322], [376, 350]]) A.line([[x0, tb], [x1, top]], ink, 6);
    for (let k = 0; k < 4; k++) { const y0 = tb - k * 42, y1 = y0 - 42, l = (y) => 296 + ((tb - y) / 170) * 26, r = (y) => 376 - ((tb - y) / 170) * 26;
      A.line([[l(y0), y0], [r(y1), y1]], ink, 3); A.line([[r(y0), y0], [l(y1), y1]], ink, 3); A.line([[l(y1), y1], [r(y1), y1]], ink, 3); }
    A.glow(tx, top - 24, 90, '#ffb35c', 0.55);
    g.fillStyle = ink; g.fillRect(tx - 34, top - 46, 68, 48);
    g.fillStyle = '#ffcf6b'; g.fillRect(tx - 24, top - 38, 48, 20);
    A.line([[tx, top - 38], [tx, top - 18]], ink, 3);
    A.poly([[tx - 42, top - 46], [tx, top - 72], [tx + 42, top - 46]], ink);
    A.line([[tx - 40, top + 2], [tx + 40, top + 2]], ink, 4);
    // two rows of pines, the ground
    for (let i = 0; i < 9; i++) pine(i * 56 - 10 + A.rnd() * 20, ridge + 50, 90 + A.rnd() * 40, 60 + A.rnd() * 16, '#17132e');
    g.fillStyle = '#0c0a1c'; g.fillRect(0, H * 0.84, W, H);
    for (const [x, h] of [[18, 190], [74, 150], [400, 200], [446, 160], [262, 120]]) pine(x, H * 0.88, h, h * 0.52, '#0c0a1c');
    // the campfire: crossed logs, layered flames, a warm light and sparks
    const fx = 152, fy = H * 0.89;
    A.glow(fx, fy - 40, 230, '#ff8a3d', 0.75);
    const flame = (cx, base, w, h, fill, lean) => { g.beginPath(); g.moveTo(cx - w / 2, base);
      g.bezierCurveTo(cx - w / 2, base - h * 0.5, cx - w * 0.1 + lean * 0.5, base - h * 0.7, cx + lean, base - h);
      g.bezierCurveTo(cx + w * 0.15 + lean * 0.5, base - h * 0.62, cx + w / 2, base - h * 0.42, cx + w / 2, base); g.closePath(); g.fillStyle = fill; g.fill(); };
    for (const [w, h, c, l] of [[78, 110, '#d9381e', -6], [60, 86, '#ff8a3d', 6], [40, 60, '#ffd166', -3], [20, 30, '#fff4c2', 2]]) flame(fx, fy, w, h, c, l);
    A.line([[fx - 46, fy + 10], [fx + 40, fy - 4]], '#5a321c', 12); A.line([[fx + 46, fy + 10], [fx - 40, fy - 4]], '#6b3d22', 12);
    for (let i = 0; i < 26; i++) { const t = A.rnd(), x = fx + (A.rnd() - 0.5) * 60 + t * 40 * (A.rnd() - 0.3), y = fy - 70 - t * 230; A.circle(x, y, 1.2 + (1 - t) * 1.8, `rgba(255,${170 + Math.floor(A.rnd() * 70)},80,${0.9 - t * 0.6})`); }
    // fireflies
    for (let i = 0; i < 16; i++) { const x = 30 + A.rnd() * (W - 60), y = H * 0.55 + A.rnd() * H * 0.3; A.glow(x, y, 14, '#d8ff6b', 0.6); A.circle(x, y, 2, '#f4ffc2'); }
    A.finish(0, 0.5);
  },
};
