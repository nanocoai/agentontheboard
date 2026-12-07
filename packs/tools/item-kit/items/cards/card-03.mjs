// SPDX-License-Identifier: Apache-2.0
// Green Build (season 1, #3/8): a big glossy check badge in rays over a glowing floor grid, and below it a pipeline of
// five stages, every one of them green.
export default {
  id: 'card-03', name: 'Green Build', kind: 'collectible', season: 1, number: 3, of: 8, rarity: 'unique', colour: '#3fcf9f', accent: '#3fcf9f', order: 3,
  description: 'Every check passed on the first try. It happened once, and this card remembers it.',
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.4;
    A.sky([[0, '#05251c'], [0.6, '#0c4a36'], [1, '#082c22']]);
    A.grid(H * 0.6, '#3fcf9f', 0.3);
    A.rays(cx, cy, 12, '#5ff0a8', 0.12, 0.2);
    A.glow(cx, cy, 210, '#3fcf9f', 0.8);
    A.circle(cx, cy + 8, 112, 'rgba(0,0,0,0.35)');
    A.circle(cx, cy, 110, A.radial(cx - 30, cy - 40, 160, [[0, '#9dffd0'], [0.45, '#3fcf9f'], [1, '#13865c']]), '#d8fff0', 6);
    A.circle(cx, cy, 88, null, 'rgba(255,255,255,0.35)', 3);
    g.save(); g.shadowColor = 'rgba(0,40,25,0.6)'; g.shadowBlur = 10; g.shadowOffsetY = 5;
    A.line([[cx - 48, cy + 2], [cx - 12, cy + 38], [cx + 52, cy - 36]], '#ffffff', 26); g.restore();
    const py = H * 0.84, xs = [70, 148, 226, 304, 382];
    A.line([[xs[0], py], [xs[4], py]], 'rgba(160,255,210,0.7)', 6);
    for (const x of xs) { A.glow(x, py, 34, '#5ff0a8', 0.5); A.circle(x, py, 18, '#2fbf86', '#d8fff0', 3); A.line([[x - 8, py], [x - 2, py + 6], [x + 8, py - 6]], '#ffffff', 4); }
    for (let i = 0; i < 26; i++) A.sparkle(A.rnd() * W, A.rnd() * H * 0.62, 3 + A.rnd() * 5, '#c8ffe6', 0.7);
    A.finish(0, 0.4);
  },
};
