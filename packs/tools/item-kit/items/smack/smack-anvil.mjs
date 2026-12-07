// SPDX-License-Identifier: Apache-2.0
// Anvil: a cartoon blacksmith's anvil on a stout oak handle: a dark iron body with a polished steel face, a pointed
// horn, a waist and a wide foot, a gold band round the handle and a gold star on its side. Very heavy.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-anvil', name: 'Anvil', kind: 'wearable', slot: 'smack', rarity: 'legendary', colour: '#f5c451', order: 5, stats: { weight: 5, length: 0.33 },
  hit: { word: 'KA-CLANK!', debris: 'sparks', stars: 8, sound: 'thud' },
  description: 'The heaviest argument in the office. Legendary.',
  build(THREE, k) {
    const iron = k.mat.satin('iron', 0x3b3f48, { roughness: 0.45, metalness: 0.6 }), face = k.mat.metal('face', 0xd5dae1, { roughness: 0.18 }), oak = k.mat.wood('handle', 0xa8743f, { roughness: 0.5 }),
      gold = k.mat.gold('gold', 0xf5c451, { roughness: 0.22 });
    // the handle with a gold band, a cap at the end
    k.add(oak, k.lathe(k.round([[0, 0], [0.022, 0, 0.008], [0.024, 0.18, 0.04], [0.02, 0.33], [0, 0.33]], 3), { seg: 20, at: [0, -0.11, 0] }), { crease: 50 });
    k.add(gold, k.band(0.021, 0.029, 0.03, { seg: 24, at: [0, 0.16, 0] }));
    k.add(gold, k.sphere(0.026, { w: 16, h: 10, scale: [1, 0.6, 1], at: [0, -0.112, 0] }));
    // the anvil: its side profile (x along, y up) extruded across Z, the horn a cone to +X
    const Y = 0.21, prof = k.poly(k.round([[-0.13, 0], [0.13, 0], [0.1, 0.035, 0.01], [0.055, 0.05, 0.02], [0.055, 0.09, 0.02], [0.12, 0.115, 0.01], [0.12, 0.16, 0.006], [-0.15, 0.16, 0.006], [-0.15, 0.13, 0.006], [-0.07, 0.11, 0.02], [-0.06, 0.05, 0.02], [-0.1, 0.035, 0.01]], 3));
    k.add(iron, k.extrude(prof, 0.11, { bevel: 0.008, at: [0, Y, 0] }), { crease: 40 });
    k.add(face, k.box([0.262, 0.008, 0.1], { r: 0.003, at: [-0.015, Y + 0.163, 0] }), { crease: 40 });
    k.add(iron, k.lathe(k.round([[0, 0], [0.045, 0, 0.01], [0.004, 0.17], [0, 0.17]], 3), { seg: 24, scale: [1, 1, 0.9], rot: [0, 0, -Math.PI / 2], at: [0.12, Y + 0.135, 0] }), { crease: 50 });
    k.add(iron, k.box([0.028, 0.028, 0.115], { r: 0.004, at: [-0.11, Y + 0.12, 0] })); // the heel's square hole block
    // a gold star on each side
    for (const s of [-1, 1]) k.add(gold, k.extrude(k.star(5, 0.028, 0.012), 0.008, { bevel: 0.002, rot: [0, s > 0 ? 0 : Math.PI, 0], at: [-0.005, Y + 0.075, s * 0.058] }), { crease: 35 });
  },
};
