// SPDX-License-Identifier: Apache-2.0
// Bisect (season 2, #8/10): a cut gem split cleanly in two by a beam of light, the halves drifting apart over columns
// of faint ones and zeros.
export default {
  id: 'card-s2-08', name: 'Bisect', kind: 'collectible', season: 2, number: 8, of: 10, rarity: 'unique', colour: '#4cc3f7', accent: '#4cc3f7', order: 18,
  description: 'Half the history, then half again. Seven steps later: there it is.',
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.46;
    A.sky([[0, '#06142b'], [1, '#0b2546']]);
    for (let c = 0; c < 12; c++) for (let r = 0; r < 16; r++) if (A.rnd() < 0.55) A.text(A.rnd() < 0.5 ? '0' : '1', 22 + c * 37, 34 + r * 30, { size: 16, align: 'center', color: `rgba(76,195,247,${(0.08 + A.rnd() * 0.16).toFixed(2)})`, weight: 1.4 });
    // the gem: a table, crown facets and a pavilion down to its point
    const T = 64, G = 118, ty = cy - 84, gy = cy - 26, py = cy + 150;
    const facets = [
      [[[cx - T, ty], [cx + T, ty], [cx + T * 0.55, gy - 22], [cx - T * 0.55, gy - 22]], '#bff0ff'],
      [[[cx - T, ty], [cx - T * 0.55, gy - 22], [cx - G, gy]], '#7fd8fb'], [[[cx + T, ty], [cx + T * 0.55, gy - 22], [cx + G, gy]], '#5cc6f5'],
      [[[cx - T * 0.55, gy - 22], [cx + T * 0.55, gy - 22], [cx + G, gy], [cx - G, gy]], '#9be4fc'],
      [[[cx - G, gy], [cx - G * 0.45, gy], [cx, py]], '#2f8fd0'], [[[cx - G * 0.45, gy], [cx, gy], [cx, py]], '#47aee6'],
      [[[cx, gy], [cx + G * 0.45, gy], [cx, py]], '#2a7cc0'], [[[cx + G * 0.45, gy], [cx + G, gy], [cx, py]], '#1b5f9e'],
    ];
    const gem = () => { for (const [pts, c] of facets) A.poly(pts, c, 'rgba(230,250,255,0.55)', 1.5); };
    A.glow(cx, cy, 230, '#4cc3f7', 0.5);
    for (const [side, dx, dy, rot] of [[-1, -16, 6, -0.05], [1, 16, -6, 0.05]]) {
      g.save(); g.translate(dx, dy); g.translate(cx, cy); g.rotate(rot); g.translate(-cx, -cy);
      g.beginPath(); if (side < 0) g.rect(0, 0, cx, H); else g.rect(cx, 0, W - cx, H); g.clip(); gem(); g.restore();
    }
    // the beam through the cut
    A.glow(cx, cy, 120, '#bff0ff', 0.6);
    A.line([[cx, -10], [cx, H + 10]], 'rgba(76,195,247,0.35)', 18); A.line([[cx, -10], [cx, H + 10]], 'rgba(200,245,255,0.8)', 6); A.line([[cx, -10], [cx, H + 10]], '#ffffff', 2);
    for (const [x, y, r] of [[cx - 12, cy - 70, 12], [cx + 14, cy + 40, 9], [cx - 10, cy + 110, 7], [cx + 70, cy - 90, 8]]) A.sparkle(x, y, r, '#e8fbff');
    A.finish(0, 0.45);
  },
};
