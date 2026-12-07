// SPDX-License-Identifier: Apache-2.0
// Court Ace (season 2, #9/10): a blue padel court under the arena lights, glass walls at the far end, the net across
// the middle, a racket in front and the ball flying past with its trail.
export default {
  id: 'card-s2-09', name: 'Court Ace', kind: 'collectible', season: 2, number: 9, of: 10, rarity: 'unique', colour: '#ff5a5a', accent: '#ff5a5a', order: 19,
  description: 'One serve, off the glass, untouchable. The office still talks about it.',
  art(g, A) {
    const { W, H } = A, far = 150, near = H + 60, fx0 = 128, fx1 = W - 128, nx0 = -110, nx1 = W + 110;
    A.sky([[0, '#091631'], [0.4, '#14306a'], [1, '#0a1a3c']]);
    A.glow(50, 20, 170, '#e8f3ff', 0.55); A.glow(W - 50, 20, 170, '#e8f3ff', 0.55);
    // a point on the court (u across 0..1, v from the far end 0 to the near end 1), in perspective: the width and the
    // height above the horizon both shrink as 1 / depth
    const zf = (nx1 - nx0) / (fx1 - fx0), K = (near - far) / (1 - 1 / zf), depth = (v) => zf + (1 - zf) * v;
    const P = (u, v) => [W / 2 + (u - 0.5) * ((nx1 - nx0) / depth(v)), near - K + K / depth(v)];
    const width = (v) => (nx1 - nx0) / depth(v);
    // glass back wall and its frame
    A.poly([[fx0 - 6, far - 74], [fx1 + 6, far - 74], [fx1 + 6, far], [fx0 - 6, far]], 'rgba(190,225,255,0.14)', 'rgba(220,240,255,0.5)', 2);
    for (let k = 1; k < 4; k++) { const x = fx0 + ((fx1 - fx0) * k) / 4; A.line([[x, far - 74], [x, far]], 'rgba(220,240,255,0.4)', 2); }
    // the floor and its lines
    A.poly([P(-0.06, 0), P(1.06, 0), P(1.06, 1), P(-0.06, 1)], '#0f3f86');
    A.poly([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], A.linear(0, far, 0, H, [[0, '#2a7be0'], [1, '#1859b8']]));
    const L = (a, b) => A.line([a, b], '#ffffff', 2.5);
    L(P(0, 0), P(1, 0)); L(P(0, 0), P(0, 1)); L(P(1, 0), P(1, 1)); L(P(0, 0.2), P(1, 0.2)); L(P(0, 0.8), P(1, 0.8)); L(P(0.5, 0.2), P(0.5, 0.8));
    // the net across the middle
    const [n0x, ny] = P(-0.04, 0.5), [n1x] = P(1.04, 0.5), nh = 0.09 * width(0.5); // a net 0.9 m high on a court 10 m wide
    g.save(); g.beginPath(); g.rect(n0x, ny - nh, n1x - n0x, nh); g.fillStyle = 'rgba(10,20,40,0.55)'; g.fill(); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; for (let x = n0x; x < n1x; x += 7) { g.beginPath(); g.moveTo(x, ny - nh); g.lineTo(x, ny); g.stroke(); } for (let y = ny - nh; y < ny; y += 7) { g.beginPath(); g.moveTo(n0x, y); g.lineTo(n1x, y); g.stroke(); }
    g.restore(); A.line([[n0x, ny - nh], [n1x, ny - nh]], '#ffffff', 4); A.line([[n0x, ny - nh - 2], [n0x, ny]], '#1b2238', 5); A.line([[n1x, ny - nh - 2], [n1x, ny]], '#1b2238', 5);
    // the ball and its trail
    const bx = 318, by = 176;
    for (let i = 8; i >= 1; i--) A.circle(bx - i * 16, by + i * 13, 13 - i * 0.7, `rgba(230,255,90,${0.42 - i * 0.045})`);
    A.glow(bx, by, 40, '#e6ff4f', 0.6); A.circle(bx, by, 15, A.radial(bx - 5, by - 5, 20, [[0, '#f8ffb0'], [1, '#c8e83a']]));
    g.beginPath(); g.arc(bx - 20, by, 17, -0.6, 0.6); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke();
    // the racket in front: a round solid head with holes, a red rim, a short handle with grip and a strap
    g.save(); g.translate(118, 360); g.rotate(-0.5);
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 16; g.shadowOffsetY = 8;
    A.rrect(-15, 52, 30, 96, 10); g.fillStyle = '#1b1f2a'; g.fill(); g.shadowColor = 'transparent';
    for (let k = 0; k < 6; k++) A.line([[-15, 66 + k * 14], [15, 74 + k * 14]], 'rgba(255,255,255,0.22)', 3);
    A.path('M -8 148 C -26 182 26 182 8 148', 0, 0, 1, null, '#ff5a5a', 4);
    g.beginPath(); g.ellipse(0, -30, 78, 92, 0, 0, Math.PI * 2); g.fillStyle = A.linear(-78, -120, 78, 60, [[0, '#2b3350'], [1, '#141a2b']]); g.fill();
    g.lineWidth = 9; g.strokeStyle = '#ff5a5a'; g.stroke();
    for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const x = c * 15 + (r % 2 ? 7.5 : 0), y = -30 + r * 15; if ((x / 64) ** 2 + ((y + 30) / 78) ** 2 < 1) A.circle(x, y, 3.2, '#0a0e1a'); }
    A.path('M -50 -80 C -30 -112 30 -112 50 -80', 0, 0, 1, null, 'rgba(255,255,255,0.25)', 5);
    g.restore();
    A.finish(0, 0.45);
  },
};
