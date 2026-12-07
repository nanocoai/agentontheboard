// SPDX-License-Identifier: Apache-2.0
// Neon skyline: a long dark sign on the back wall with a city skyline in pink neon (towers, domes and spires), warm
// lit windows, a cyan street line, cyan stars and a yellow neon moon. 3.4 m wide and 0.9 m tall, on short standoffs.
// attach: its middle goes on the place (the sign hangs between the whiteboard and the mezzanine), its back on the
// wall 0.08 m behind it. Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-skyline', name: 'Neon skyline', kind: 'office', rarity: 'legendary', colour: '#ff4fd8', order: 8, anchor: 'back',
  fixture: 'skyline', attach: { offset: [0, -0.45, -0.08] },
  description: 'A city skyline in neon across the back wall, its windows lit late into the night.',
  motion: [
    { material: 'neon-pink', prop: 'glow', wave: 'sine', amp: 0.25, freq: 1.7 },
    { material: 'neon-cyan', prop: 'glow', wave: 'sine', amp: 0.25, freq: 1.7, phase: 2.0944 },
    { material: 'neon-yellow', prop: 'glow', wave: 'sine', amp: 0.25, freq: 1.7, phase: 4.1888 },
    { material: 'windows', prop: 'glow', wave: 'sine', amp: 0.1, freq: 0.4 },
  ],
  icon: { yaw: 14, pitch: 8, fill: 0.92 },
  build(THREE, k) {
    const board = k.mat.satin('board', 0x141826, { roughness: 0.45 }), chrome = k.mat.chrome('standoffs'), pink = k.mat.glow('neon-pink', 0xff4fd8, 3),
      cyan = k.mat.glow('neon-cyan', 0x5ce1ff, 2.8), yellow = k.mat.glow('neon-yellow', 0xffd84d, 2.8), lit = k.mat.glow('windows', 0xffc76b, 1.8);
    const W = 3.4, H = 0.9, Z = 0.05, F = Z + 0.026; // the board's middle depth and its front
    k.add(board, k.box([W, H, 0.04], { r: 0.04, seg: 3, at: [0, H / 2, Z] }), { crease: 40 });
    for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const y of [0.15, H - 0.15]) k.add(chrome, k.cyl(0.02, 0.05, { axis: 'z', seg: 14, at: [x, y, 0.025] }));
    // the skyline: buildings [x0, x1, height, feature]
    const B = [[-1.55, -1.33, 0.3], [-1.33, -1.13, 0.46], [-1.13, -0.93, 0.36, 'dome'], [-0.93, -0.71, 0.56], [-0.71, -0.53, 0.42], [-0.53, -0.35, 0.6, 'spire'],
      [-0.35, -0.12, 0.47], [-0.12, 0.12, 0.58, 'steps'], [0.12, 0.3, 0.4], [0.3, 0.52, 0.52], [0.52, 0.7, 0.34, 'dome'], [0.7, 0.94, 0.57], [0.94, 1.12, 0.44], [1.12, 1.34, 0.5, 'spire'], [1.34, 1.55, 0.32]];
    const Y0 = 0.1, line = [[B[0][0], Y0]];
    for (const [x0, x1, h, f] of B) {
      line.push([x0, h]);
      if (f === 'spire') { const m = (x0 + x1) / 2; line.push([m - 0.03, h], [m - 0.012, h + 0.06], [m, h + 0.2], [m + 0.012, h + 0.06], [m + 0.03, h]); }
      if (f === 'dome') for (let i = 1; i < 8; i++) { const a = Math.PI - (i / 8) * Math.PI; line.push([(x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, h + Math.sin(a) * (x1 - x0) * 0.45]); }
      if (f === 'steps') { const d = (x1 - x0) / 5; line.push([x0 + d, h], [x0 + d, h + 0.05], [x0 + 2 * d, h + 0.05], [x0 + 2 * d, h + 0.1], [x1 - 2 * d, h + 0.1], [x1 - 2 * d, h + 0.05], [x1 - d, h + 0.05], [x1 - d, h]); }
      line.push([x1, h]);
    }
    line.push([B[B.length - 1][1], Y0]);
    k.add(pink, k.sweep(line.map(([x, y]) => [x, y, F + 0.004]), 0.016, { seg: line.length * 6, radial: 6, curve: 'chordal', caps: 'round', capSteps: 2 }), { crease: 70 });
    // the street line, a little wave
    const street = []; for (let i = 0; i <= 40; i++) { const x = -1.6 + (i / 40) * 3.2; street.push([x, Y0 - 0.035 + Math.sin(i * 0.9) * 0.006, F]); }
    k.add(cyan, k.sweep(street, 0.012, { seg: 80, radial: 6, caps: 'round', capSteps: 2 }), { crease: 70 });
    // lit windows
    const rnd = k.rng(21);
    for (const [x0, x1, h] of B) for (let y = Y0 + 0.07; y < h - 0.06; y += 0.062) for (let x = x0 + 0.05; x < x1 - 0.035; x += 0.055) if (rnd() < 0.6) k.add(lit, k.box([0.03, 0.036, 0.006], { at: [x, y, F - 0.008] }));
    // the moon and stars
    const moon = [...k.arc(1.25, 0.72, 0.09, 0.09, 60, 300, 20), ...k.arc(1.3, 0.72, 0.07, 0.075, 280, 80, 16).slice(1, -1)];
    k.add(yellow, k.sweep(moon.map(([x, y]) => [x, y, F]), 0.012, { seg: 80, radial: 6, closed: true, curve: 'chordal' }), { crease: 70 });
    const star = k.extrude(k.poly(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.3 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; })), 0.006, { bevel: 0.002 });
    for (const [x, y, s] of [[-1.35, 0.74, 0.03], [-0.9, 0.8, 0.022], [-0.2, 0.8, 0.026], [0.25, 0.74, 0.02], [0.78, 0.8, 0.03], [1.5, 0.8, 0.02], [-0.6, 0.72, 0.018]]) { const g = star.clone(); g.scale(s, s, 1); g.translate(x, y, F); k.add(cyan, g, { crease: 30 }); }
  },
};
