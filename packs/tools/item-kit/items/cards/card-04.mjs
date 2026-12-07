// SPDX-License-Identifier: Apache-2.0
// Hotfix (season 1, #4/8): a sticking plaster slapped across a fire. Layered flames rise from the bottom, sparks fly,
// and the plaster holds.
export default {
  id: 'card-04', name: 'Hotfix', kind: 'collectible', season: 1, number: 4, of: 8, rarity: 'unique', colour: '#ff6a3d', accent: '#ff6a3d', order: 4,
  description: 'Friday, five to six, production on fire. One small patch, and everybody went home.',
  art(g, A) {
    const { W, H } = A;
    A.sky([[0, '#26090f'], [0.55, '#5a1414'], [1, '#2b0a0c']]);
    const flame = (cx, base, w, h, fill, lean = 0) => { g.beginPath(); g.moveTo(cx - w / 2, base);
      g.bezierCurveTo(cx - w / 2, base - h * 0.5, cx - w * 0.12 + lean * 0.5, base - h * 0.72, cx + lean, base - h);
      g.bezierCurveTo(cx + w * 0.16 + lean * 0.5, base - h * 0.66, cx + w / 2, base - h * 0.45, cx + w / 2, base); g.closePath(); g.fillStyle = fill; g.fill(); };
    A.glow(W / 2, H * 0.78, 260, '#ff6a2a', 0.8);
    for (const [k, col, s] of [[0, '#b3261e', 1], [1, '#ff6a2a', 0.78], [2, '#ffb13b', 0.55], [3, '#fff1a8', 0.32]])
      for (let i = 0; i < 6; i++) { const cx = 40 + i * 74 + (k % 2) * 18, h = (230 + ((i * 53 + k * 31) % 90)) * s; flame(cx, H + 10, 120 * s + 30, h, col, ((i % 3) - 1) * 14); }
    for (let i = 0; i < 40; i++) { const x = A.rnd() * W, y = A.rnd() * H * 0.7; A.circle(x, y, 1 + A.rnd() * 2.4, `rgba(255,${180 + Math.floor(A.rnd() * 60)},90,${0.5 + A.rnd() * 0.5})`); }
    g.save(); g.translate(W / 2, H * 0.46); g.rotate(-0.55);
    g.shadowColor = 'rgba(40,0,0,0.6)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
    A.rrect(-150, -46, 300, 92, 46); g.fillStyle = A.linear(0, -46, 0, 46, [[0, '#ffe0bd'], [1, '#e9b88c']]); g.fill(); g.shadowColor = 'transparent';
    A.rrect(-48, -34, 96, 68, 12); g.fillStyle = '#fff3e3'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(160,100,60,0.4)'; g.stroke();
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) A.circle(sx * (80 + i * 22), -12 + j * 24, 3.2, 'rgba(150,90,50,0.45)');
    g.restore();
    A.sparkle(W / 2 + 120, H * 0.3, 16, '#fff1a8'); A.sparkle(W / 2 - 140, H * 0.24, 10, '#ffd27a');
    A.finish(0, 0.4);
  },
};
