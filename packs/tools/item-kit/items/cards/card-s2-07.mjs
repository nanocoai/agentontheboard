// SPDX-License-Identifier: Apache-2.0
// Velocity (season 2, #7/10): the shop's jetpack (rendered in 3D, from behind) blasts up through the sky on two
// flames, past speed streaks, leaving a trail of cloud puffs.
export default {
  id: 'card-s2-07', name: 'Velocity', kind: 'collectible', season: 2, number: 7, of: 10, rarity: 'unique', colour: '#ff8a3d', accent: '#ff8a3d', order: 17,
  description: 'Story points per sprint went up and to the right. Then it took off.',
  emblemItem: 'jetpack', emblemView: { yaw: 160, pitch: 6, fill: 0.9 },
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.34, ew = 240;
    A.sky([[0, '#0b2a6b'], [0.55, '#2f7fd6'], [1, '#a8dcff']]);
    A.stars(24, { y0: 0, y1: H * 0.25, r1: 1.4 });
    for (let i = 0; i < 34; i++) { const x = A.rnd() * W, y = A.rnd() * H, l = 40 + A.rnd() * 130; if (Math.abs(x - cx) < 70 && y > cy) continue; A.line([[x, y], [x, y + l]], `rgba(255,255,255,${0.12 + A.rnd() * 0.3})`, 1.5 + A.rnd() * 2.5); }
    // two flames down from the nozzles, and cloud puffs in their trail
    const ny = cy - ew / 2 + ew * 0.86;
    const flame = (x, y, w, h, fill) => { g.beginPath(); g.moveTo(x - w / 2, y); g.bezierCurveTo(x - w / 2, y + h * 0.4, x - w * 0.12, y + h * 0.75, x, y + h); g.bezierCurveTo(x + w * 0.12, y + h * 0.75, x + w / 2, y + h * 0.4, x + w / 2, y); g.closePath(); g.fillStyle = fill; g.fill(); };
    for (let i = 0; i < 14; i++) { const t = i / 13, y = ny + 150 + t * 190, s = 26 + t * 34; for (const dx of [-1, 1]) A.circle(cx + dx * (30 + t * 40) + (A.rnd() - 0.5) * 20, y, s, `rgba(255,255,255,${0.75 - t * 0.35})`); }
    for (const nx of [cx - ew * 0.12, cx + ew * 0.13]) {
      A.glow(nx, ny + 60, 120, '#ff8a3d', 0.75);
      flame(nx, ny - 4, 46, 190, 'rgba(255,90,40,0.85)'); flame(nx, ny - 4, 34, 140, '#ffb13b'); flame(nx, ny - 4, 18, 80, '#fff4c2');
    }
    A.put(A.emblem, cx, cy, ew, { shadow: false });
    A.finish(0, 0.35);
  },
};
