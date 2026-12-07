// SPDX-License-Identifier: Apache-2.0
// Foam hammer: a big squishy toy hammer: a soft red head with yellow end caps and a white band, on a blue handle
// with a white grip and a round end.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-hammer', name: 'Foam hammer', kind: 'wearable', slot: 'smack', rarity: 'rare', colour: '#e5483f', order: 4, stats: { weight: 2, length: 0.46 },
  hit: { word: 'BOING!', debris: 'crumbs', stars: 4, sound: 'boing' },
  description: 'Big, soft and squeaky. Hits hard, hurts nobody.',
  build(THREE, k) {
    const red = k.mat.satin('foam', 0xe5483f, { roughness: 0.62 }), yellow = k.mat.satin('caps', 0xffc93d, { roughness: 0.6 }), blue = k.mat.plastic('handle', 0x3b7cf5, { roughness: 0.32 }),
      white = k.mat.satin('grip', 0xf4f1ea, { roughness: 0.55 });
    // the handle: blue, a white grip with rings round the hand, a round end
    k.add(blue, k.cyl(0.02, 0.36, { seg: 20, at: [0, 0.17, 0] }));
    k.add(white, k.cyl(0.026, 0.13, { seg: 20, bevel: 0.008, at: [0, -0.01, 0] }), { crease: 50 });
    for (const y of [-0.05, -0.01, 0.03]) k.add(white, k.torus(0.026, 0.004, { radial: 6, tubular: 24, at: [0, y, 0] }));
    k.add(blue, k.sphere(0.03, { w: 18, h: 12, at: [0, -0.085, 0] }));
    // the head: a soft barrel across X, end caps, a band round the middle
    const L = 0.3, R = 0.085, Y = 0.4;
    k.add(red, k.lathe(k.round([[0, -L / 2], [R * 0.9, -L / 2, 0.02], [R, 0, 0.02], [R * 0.9, L / 2, 0.02], [0, L / 2]], 4), { seg: 36, axis: 'x', at: [0, Y, 0] }), { crease: 60 });
    for (const s of [-1, 1]) k.add(yellow, k.lathe(k.round([[0, 0], [R * 0.92, 0, 0.02], [R * 0.9, 0.04, 0.03], [0, 0.055]], 4), { seg: 36, axis: s > 0 ? 'x' : '-x', at: [s * (L / 2 - 0.012), Y, 0] }), { crease: 60 });
    k.add(white, k.band(R - 0.004, R + 0.006, 0.04, { seg: 36, axis: 'x', at: [0, Y, 0] }));
    k.add(blue, k.cyl(0.028, 0.03, { seg: 20, at: [0, Y - R + 0.004, 0] })); // the collar where the handle meets the head
  },
};
