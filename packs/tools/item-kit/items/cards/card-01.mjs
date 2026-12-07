// SPDX-License-Identifier: Apache-2.0
// First Light (season 1, #1/8): dawn over layered hills. A big sun rises in rays out of a violet and rose sky, the last
// stars fade at the top and two pairs of birds cross the light.
export default {
  id: 'card-01', name: 'First Light', kind: 'collectible', season: 1, number: 1, of: 8, rarity: 'unique', colour: '#ffb35c', accent: '#ffb35c', order: 1,
  description: 'The first card of the first season: the sun comes up on a new office.',
  art(g, A) {
    const { W, H } = A, sx = W * 0.5, sy = H * 0.64;
    A.sky([[0, '#1b2766'], [0.34, '#6a4ea6'], [0.6, '#ff8fa3'], [0.8, '#ffc27a'], [1, '#ffe2a0']]);
    A.stars(40, { y0: 0, y1: H * 0.28, r1: 1.8 });
    A.rays(sx, sy, 16, '#fff2c2', 0.14, 0.12);
    A.glow(sx, sy, 240, '#ffd27a', 0.9);
    A.circle(sx, sy, 80, A.radial(sx, sy - 24, 96, [[0, '#fffbe8'], [0.55, '#ffe08a'], [1, '#ffad42']]));
    A.hills(H * 0.68, 24, '#c0628e', 1.1);
    A.hills(H * 0.77, 22, '#86427e', 1.6);
    A.hills(H * 0.87, 18, '#40275c', 2.2);
    for (const [x, y, s] of [[112, 150, 1], [138, 170, 0.75], [330, 120, 0.9], [354, 138, 0.65]]) A.line([[x - 13 * s, y - 6 * s], [x, y], [x + 13 * s, y - 6 * s]], 'rgba(58,28,72,0.85)', 3.2 * s);
    A.finish(0, 0.35);
  },
};
