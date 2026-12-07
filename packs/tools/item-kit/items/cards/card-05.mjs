// SPDX-License-Identifier: Apache-2.0
// Orbit (season 1, #5/8): a ringed blue planet in deep space, two tilted orbits with little moons and satellites, soft
// violet and teal nebulas and a field of stars.
export default {
  id: 'card-05', name: 'Orbit', kind: 'collectible', season: 1, number: 5, of: 8, rarity: 'unique', colour: '#59c3ff', accent: '#59c3ff', order: 5,
  description: 'Everything at the right distance, everything in its own lane, nothing ever colliding.',
  art(g, A) {
    const { W, H } = A, cx = W / 2, cy = H * 0.48;
    A.sky([[0, '#050816'], [1, '#12183a']]);
    A.glow(110, 130, 160, '#8d5cf6', 0.35); A.glow(350, 380, 180, '#2bb8a8', 0.3); A.glow(380, 90, 90, '#ff7ad9', 0.2);
    A.stars(140, { r1: 2.4 });
    const ellipse = (rx, ry, rot, stroke, lw, from = 0, to = Math.PI * 2) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, from, to); g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); };
    ellipse(200, 70, -0.42, 'rgba(160,210,255,0.35)', 2); ellipse(168, 128, 0.5, 'rgba(255,190,240,0.3)', 2);
    ellipse(148, 38, -0.28, 'rgba(255,233,180,0.85)', 14, Math.PI, Math.PI * 2); ellipse(124, 30, -0.28, 'rgba(255,210,150,0.55)', 8, Math.PI, Math.PI * 2);
    A.glow(cx, cy, 150, '#59c3ff', 0.5);
    A.circle(cx, cy, 82, A.radial(cx - 30, cy - 34, 130, [[0, '#bfeaff'], [0.45, '#4f9dff'], [1, '#1c2a7a']]));
    g.save(); g.beginPath(); g.arc(cx, cy, 82, 0, Math.PI * 2); g.clip();
    for (const [dy, a] of [[-38, 0.18], [-8, 0.12], [26, 0.16], [52, 0.1]]) { g.beginPath(); g.ellipse(cx, cy + dy, 110, 9, -0.28, 0, Math.PI * 2); g.fillStyle = `rgba(255,255,255,${a})`; g.fill(); }
    g.restore();
    ellipse(148, 38, -0.28, 'rgba(255,233,180,0.9)', 14, 0, Math.PI); ellipse(124, 30, -0.28, 'rgba(255,210,150,0.6)', 8, 0, Math.PI);
    const on = (rx, ry, rot, t) => [cx + rx * Math.cos(t) * Math.cos(rot) - ry * Math.sin(t) * Math.sin(rot), cy + rx * Math.cos(t) * Math.sin(rot) + ry * Math.sin(t) * Math.cos(rot)];
    for (const [rx, ry, rot, t, r, c] of [[200, 70, -0.42, 2.6, 13, '#ffd27a'], [200, 70, -0.42, 5.9, 7, '#ffffff'], [168, 128, 0.5, 1.1, 10, '#ff9be6'], [168, 128, 0.5, 4.2, 6, '#9fd8ff']]) {
      const [x, y] = on(rx, ry, rot, t); A.glow(x, y, r * 4, c, 0.5); A.circle(x, y, r, A.radial(x - r * 0.4, y - r * 0.4, r * 1.6, [[0, '#ffffff'], [1, c]])); }
    A.finish(0, 0.4);
  },
};
