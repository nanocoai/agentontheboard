// SPDX-License-Identifier: Apache-2.0
// Arcade cabinet: a two-thirds size upright arcade cabinet that stands on the floor beside the desk, 1.15 m tall:
// violet sides with mint edge trim and a lightning stripe, a glowing marquee, a little game on the screen, a joystick
// and buttons. It faces the person (+Z). The marquee and the game glow brighter and softer (motion).
import { arcadeCabinet } from '../_lib/arcade.mjs';

export default {
  id: 'arcade', name: 'Arcade cabinet', kind: 'desk', place: 'floor', rarity: 'epic', colour: '#8d5cf6', order: 9, anchor: 'bottom',
  description: 'A real arcade cabinet right beside your desk. Insert coin to procrastinate.',
  motion: [
    { material: 'marquee', prop: 'glow', wave: 'sine', amp: 0.25, freq: 1.8 },
    { material: 'sprite', prop: 'glow', wave: 'sine', amp: 0.35, freq: 3.2 },
  ],
  build(THREE, k) {
    const mats = { body: k.mat.gloss('body', 0x7b4fe0, { roughness: 0.25 }), dark: k.mat.satin('dark', 0x1f2230, { roughness: 0.4 }), trim: k.mat.gloss('trim', 0x3fcf9f, { roughness: 0.2 }),
      screen: k.mat.glow('screen', 0x16224a, 0.8), sprite: k.mat.glow('sprite', 0x5cf2b0, 2.2), marquee: k.mat.glow('marquee', 0xff9ad5, 2), red: k.mat.gloss('red', 0xef3b46, { roughness: 0.2 }), chrome: k.mat.chrome('chrome') };
    arcadeCabinet(k, THREE, { s: 0.66, mats });
  },
};
