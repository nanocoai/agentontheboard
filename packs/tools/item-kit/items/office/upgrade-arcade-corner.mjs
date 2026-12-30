// SPDX-License-Identifier: Apache-2.0
// Arcade corner: two full upright arcade cabinets side by side, violet with mint trim and blue with gold trim, each
// with a glowing marquee, a little game on its screen, a joystick and buttons; above them on the wall a neon sign of
// three small pictures made of dots. 1.24 m wide, 2 m tall, its back against the wall (attach: the wall is 0.67 m behind the place).
// Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
import { arcadeCabinet, BEETLE } from '../_lib/arcade.mjs';

export default {
  id: 'upgrade-arcade-corner', name: 'Arcade corner', kind: 'office', rarity: 'epic', colour: '#8d5cf6', order: 6, anchor: 'back',
  fixture: 'arcade-corner', attach: { offset: [0, 0, -0.67] },
  description: 'Two glowing arcade cabinets and a neon sign. High scores go on the leaderboard.',
  motion: [
    { material: 'marquee', prop: 'glow', wave: 'sine', amp: 0.25, freq: 1.8 },
    { material: 'sprite', prop: 'glow', wave: 'sine', amp: 0.35, freq: 3.2 },
    { material: 'neon-cyan', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.4 },
    { material: 'neon-magenta', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.4, phase: 2.0944 },
    { material: 'neon-yellow', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.4, phase: 4.1888 },
  ],
  icon: { yaw: 30, pitch: 10 },
  build(THREE, k) {
    const shared = { dark: k.mat.satin('dark', 0x1f2230, { roughness: 0.4 }), screen: k.mat.glow('screen', 0x16224a, 0.8), sprite: k.mat.glow('sprite', 0x5cf2b0, 2.2),
      marquee: k.mat.glow('marquee', 0xff9ad5, 2), red: k.mat.gloss('red', 0xef3b46, { roughness: 0.2 }), chrome: k.mat.chrome('chrome') };
    const S = 0.84, X = 0.31;
    arcadeCabinet(k, THREE, { s: S, at: [-X, 0], mats: { ...shared, body: k.mat.gloss('violet', 0x7b4fe0, { roughness: 0.25 }), trim: k.mat.gloss('mint', 0x3fcf9f, { roughness: 0.2 }) } });
    arcadeCabinet(k, THREE, { s: S, at: [X, 0], mats: { ...shared, body: k.mat.gloss('blue', 0x2f6df0, { roughness: 0.25 }), trim: k.mat.gloss('gold', 0xffc93d, { roughness: 0.2 }) } });
    // the neon sign on the wall above: a dark board, a cyan neon border, a beetle, a rubber duck and a star of dots
    const cyan = k.mat.glow('neon-cyan', 0x5ce1ff, 2.6), magenta = k.mat.glow('neon-magenta', 0xff4fd8, 2.6), yellow = k.mat.glow('neon-yellow', 0xffd84d, 2.6);
    const B = { y: 1.74, z: -0.31, w: 1.16, h: 0.5 }; // the board's middle: on the cabinets, against the wall
    k.add(shared.dark, k.box([B.w, B.h, 0.04], { r: 0.03, seg: 3, at: [0, B.y, B.z] }), { crease: 40 });
    const border = k.round([[-B.w / 2 + 0.04, B.y - B.h / 2 + 0.04], [B.w / 2 - 0.04, B.y - B.h / 2 + 0.04, 0.05], [B.w / 2 - 0.04, B.y + B.h / 2 - 0.04, 0.05], [-B.w / 2 + 0.04, B.y + B.h / 2 - 0.04, 0.05], [-B.w / 2 + 0.04, B.y - B.h / 2 + 0.04, 0.05], [B.w / 2 - 0.04, B.y - B.h / 2 + 0.04]], 4).slice(1, -1);
    k.add(cyan, k.sweep(border.map(([x, y]) => [x, y, B.z + 0.03]), 0.009, { seg: 120, radial: 6, curve: 'chordal', closed: true }), { crease: 70 });
    const px = 0.026, sprite = (rows, m, cx) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') k.add(m, k.box([px * 0.86, px * 0.86, 0.012], { at: [cx + (i - (row.length - 1) / 2) * px, B.y + ((rows.length - 1) / 2 - j) * px, B.z + 0.028] }), { crease: 30 }); }));
    sprite(BEETLE, magenta, -0.34);
    sprite(['..####.....', '.##.###....', '#######....', '..####....#', '..########.', '.####..####', '.##########', '..########.'], yellow, 0); // a rubber duck
    sprite(['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], cyan, 0.34); // a star
  },
};
