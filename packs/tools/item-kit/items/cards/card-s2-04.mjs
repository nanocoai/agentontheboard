// SPDX-License-Identifier: Apache-2.0
// Release Wave (season 2, #4/10): one big wave curls over in a spiral of blues, foam along its lip and spray in the
// air, with a warm morning sun behind and smaller swells in front.
export default {
  id: 'card-s2-04', name: 'Release Wave', kind: 'collectible', season: 2, number: 4, of: 10, rarity: 'unique', colour: '#3fa9f5', accent: '#3fa9f5', order: 14,
  description: 'It started as a small change. By Friday everyone was riding it.',
  art(g, A) {
    const { W, H } = A, C = [196, 214], R0 = 124, W0 = 92, sea = 300;
    A.sky([[0, '#6fbdf5'], [0.45, '#c6ebff'], [0.62, '#ffe2c4'], [1, '#ffd0a8']]);
    A.glow(372, 110, 150, '#fff2c2', 0.8); A.circle(372, 110, 38, '#fff6dc');
    for (const [x, y, s] of [[90, 70, 1], [330, 210, 0.7], [420, 46, 0.8]]) for (const [dx, dy, r] of [[0, 0, 22], [24, -8, 26], [50, 0, 20], [26, 8, 20]]) A.circle(x + dx * s, y + dy * s, r * s, 'rgba(255,255,255,0.85)');
    // the spiral: from the wave's back (left) over the top, round to the right and down, inward to the tip
    const turn = 2.2 * Math.PI, at = (t, off = 0) => { const th = Math.PI + t * turn, r = R0 * Math.exp(-1.5 * t) + off * (W0 * (1 - 0.86 * t) + 6); return [C[0] + r * Math.cos(th), C[1] + r * Math.sin(th)]; };
    const edge = (off, t0 = 0, t1 = 1, n = 90) => { const p = []; for (let i = 0; i <= n; i++) p.push(at(t0 + ((t1 - t0) * i) / n, off)); return p; };
    // the hollow inside the curl, then the wave's body down to the sea
    A.circle(C[0], C[1], R0 * 0.7, A.radial(C[0] + 10, C[1] + 10, R0 * 0.75, [[0, '#0b4f8a'], [1, '#126fb0']]));
    const back = at(0, 0.5), front = at(0, -0.5);
    g.beginPath(); g.moveTo(...back); g.lineTo(-10, sea + 10); g.lineTo(-10, H); g.lineTo(W + 10, H); g.lineTo(W + 10, sea); g.lineTo(C[0] + 60, sea);
    g.quadraticCurveTo(front[0] + 10, sea - 10, ...front); g.closePath();
    g.fillStyle = A.linear(0, 140, 0, H, [[0, '#1a8fd6'], [1, '#0b3f7a']]); g.fill();
    // the curl itself, lighter towards its lip, with stripes along it
    A.poly([...edge(0.5), ...edge(-0.5).reverse()], A.linear(C[0] - R0, C[1] + R0, C[0] + R0, C[1] - R0, [[0, '#0d5ea8'], [0.55, '#2aa6e8'], [1, '#7fe0f5']]));
    for (const off of [-0.25, 0, 0.25]) A.line(edge(off, 0.02, 0.9), 'rgba(255,255,255,0.22)', 3);
    // foam on the lip and spray above it
    for (let i = 0; i <= 26; i++) { const t = 0.18 + (i / 26) * 0.5, [x, y] = at(t, 0.5), r = 15 * (1 - t) + 4; A.circle(x, y, r, '#ffffff'); }
    for (let i = 0; i < 40; i++) { const t = 0.15 + A.rnd() * 0.45, [x, y] = at(t, 0.5 + 0.25 + A.rnd() * 0.6); A.circle(x, y, 1.5 + A.rnd() * 3.5, 'rgba(255,255,255,0.85)'); }
    // smaller swells in front
    A.wave(sea + 70, 9, 2.3, 1, '#1f86cf', 'rgba(255,255,255,0.6)');
    A.wave(sea + 130, 8, 3.1, 2.2, '#166fb4', 'rgba(255,255,255,0.5)');
    A.wave(sea + 175, 6, 3.8, 0.4, '#0e5598', 'rgba(255,255,255,0.4)');
    A.finish(0, 0.4);
  },
};
