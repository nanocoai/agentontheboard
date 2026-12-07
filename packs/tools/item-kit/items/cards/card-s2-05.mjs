// SPDX-License-Identifier: Apache-2.0
// Bug Hunter (season 2, #5/10): the shop's rubber duck (rendered in 3D) watches a big magnifying glass close in on a
// beetle, with more bugs scattering over faint lines of code.
export default {
  id: 'card-s2-05', name: 'Bug Hunter', kind: 'collectible', season: 2, number: 5, of: 10, rarity: 'unique', colour: '#ffd23f', accent: '#ffd23f', order: 15,
  description: 'Explain it to the duck. The duck always knows.',
  emblemItem: 'rubber-duck', emblemView: { yaw: -35, pitch: 12, fill: 0.9 },
  art(g, A) {
    const { W, H } = A, lx = 292, ly = 196, lr = 92;
    A.sky([[0, '#16233f'], [1, '#0b1226']]);
    const code = ['#3b4f7a', '#5a3f7a', '#2f6a5f', '#7a5a2f'];
    for (let r = 0; r < 18; r++) { let x = 22 + (r % 5) * 16; const y = 24 + r * 26;
      while (x < W - 30) { const w = 18 + A.rnd() * 70; if (x + w > W - 22) break; A.rrect(x, y, w, 8, 4); g.fillStyle = code[Math.floor(A.rnd() * code.length)]; g.fill(); x += w + 12; } }
    A.glow(lx, ly, 220, '#ffd23f', 0.32);
    // a beetle: legs, shell with a split and spots, head, feelers
    const bug = (x, y, s, rot, shell) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
      for (const sd of [-1, 1]) for (const k of [-1, 0, 1]) A.line([[0, k * 6], [sd * 13, k * 7 - 2], [sd * 17, k * 9 + 3]], '#1b1f2a', 2.4);
      A.line([[0, -12], [-6, -21], [-9, -23]], '#1b1f2a', 2); A.line([[0, -12], [6, -21], [9, -23]], '#1b1f2a', 2);
      A.circle(0, -11, 5.5, '#1b1f2a');
      g.beginPath(); g.ellipse(0, 2, 9.5, 12, 0, 0, Math.PI * 2); g.fillStyle = shell; g.fill();
      A.line([[0, -9], [0, 14]], 'rgba(0,0,0,0.5)', 1.4);
      for (const [sx, sy] of [[-4.5, -1], [4.5, -1], [-4, 7], [4, 7]]) A.circle(sx, sy, 1.9, 'rgba(0,0,0,0.6)');
      A.circle(-3.5, -4, 2.2, 'rgba(255,255,255,0.45)'); g.restore();
    };
    for (const [x, y, s, r, c] of [[70, 60, 1.1, 0.6, '#ff5a5a'], [400, 70, 1, -0.4, '#3fcf9f'], [420, 300, 1.2, 2.6, '#ff9a3c'], [200, 300, 0.9, 1.9, '#59c3ff'], [130, 170, 1, -1.1, '#c084fc'], [380, 420, 0.9, 3.6, '#ff5a5a']]) bug(x, y, s, r, c);
    // the magnifying glass: a handle, a rim, and the lens with the big bug inside
    A.line([[lx + lr * 0.7, ly + lr * 0.7], [lx + lr * 1.55, ly + lr * 1.55]], '#3a2a1a', 26); A.line([[lx + lr * 0.95, ly + lr * 0.95], [lx + lr * 1.5, ly + lr * 1.5]], '#8a5a32', 18);
    g.save(); g.beginPath(); g.arc(lx, ly, lr, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(255,240,190,0.22)'; g.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    bug(lx + 6, ly + 8, 3.6, 0.35, '#ff5a5a');
    g.beginPath(); g.ellipse(lx - 34, ly - 40, 34, 14, -0.7, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fill(); g.restore();
    A.circle(lx, ly, lr + 6, null, '#d9a73e', 14); A.circle(lx, ly, lr + 12, null, 'rgba(0,0,0,0.35)', 2); A.circle(lx, ly, lr, null, '#fff1b8', 2);
    A.put(A.emblem, 112, 384, 210);
    A.finish(0, 0.45);
  },
};
