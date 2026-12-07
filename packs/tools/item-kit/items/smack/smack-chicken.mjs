// SPDX-License-Identifier: Apache-2.0
// Rubber chicken: the squeaky yellow rubber chicken, held by its long orange legs: a skinny plucked body with little
// wings, a long bent neck, a red comb and wattle, an open orange beak and big surprised eyes.
// Smack anchor: the origin is the grip of the hand; the handle along +Y, the striking end up.
export default {
  id: 'smack-chicken', name: 'Rubber chicken', kind: 'wearable', slot: 'smack', rarity: 'common', colour: '#ffd23f', order: 2, stats: { weight: 1, length: 0.48 },
  hit: { word: 'SQUAWK!', debris: 'feathers', stars: 3, sound: 'squeak' },
  description: 'Squeaks on impact. Nobody can stay angry at a rubber chicken.',
  build(THREE, k) {
    const yellow = k.mat.satin('rubber', 0xffd23f, { roughness: 0.38 }), orange = k.mat.satin('beak', 0xff9a2e, { roughness: 0.4 }), red = k.mat.satin('comb', 0xe8322f, { roughness: 0.42 }),
      eye = k.mat.gloss('eyes', 0x1d2433, { roughness: 0.1 }), white = k.mat.gloss('whites', 0xfaf8f2, { roughness: 0.2 });
    // the legs from the grip up into the body, toes below the hand
    for (const s of [-1, 1]) {
      k.add(orange, k.sweep([[s * 0.008, -0.06, 0], [s * 0.01, 0.02, 0.004], [s * 0.016, 0.1, 0.006]], 0.007, { seg: 10, radial: 7 }), { crease: 60 });
      for (const a of [-0.5, 0, 0.5]) k.add(orange, k.sweep([[s * 0.008, -0.06, 0], [s * 0.008 + Math.sin(a) * 0.02, -0.085, Math.cos(a) * 0.012], [s * 0.008 + Math.sin(a) * 0.03, -0.095, Math.cos(a) * 0.028]], 0.0045, { seg: 6, radial: 6 }), { crease: 60 });
    }
    // the body: a long skinny egg, a little wing on each side, a tail tuft
    k.add(yellow, k.lathe(k.spline([[0, 0.08], [0.035, 0.095], [0.05, 0.15], [0.048, 0.22], [0.03, 0.27], [0, 0.29]], 20), { seg: 24 }), { crease: 70 });
    for (const s of [-1, 1]) { const w = k.sphere(1, { w: 14, h: 8, scale: [0.012, 0.055, 0.03] }); w.rotateZ(s * 0.25); w.translate(s * 0.047, 0.18, -0.004); k.add(yellow, w, { crease: 70 }); }
    k.add(yellow, k.sphere(1, { w: 12, h: 8, scale: [0.02, 0.03, 0.012], rot: [0.5, 0, 0], at: [0, 0.12, -0.05] }), { crease: 70 });
    // the neck bends forward, the head looks up
    k.add(yellow, k.sweep([[0, 0.26, 0.0], [0.0, 0.33, 0.02], [0.0, 0.4, 0.015], [0.0, 0.45, 0.03]], (t) => 0.022 - 0.008 * t, { seg: 16, radial: 10, caps: 'flat' }), { crease: 70 });
    const H = [0, 0.475, 0.035];
    k.add(yellow, k.sphere(0.036, { w: 20, h: 14, scale: [0.9, 1, 1], at: H }), { crease: 70 });
    // an open beak: upper and lower halves
    k.add(orange, k.cyl(0.016, 0.05, { rTop: 0.002, seg: 12, scale: [1, 1, 0.6], rot: [Math.PI / 2 - 0.2, 0, 0], at: [0, H[1] + 0.008, H[2] + 0.045] }), { crease: 50 });
    k.add(orange, k.cyl(0.013, 0.04, { rTop: 0.002, seg: 12, scale: [1, 1, 0.55], rot: [Math.PI / 2 + 0.25, 0, 0], at: [0, H[1] - 0.012, H[2] + 0.04] }), { crease: 50 });
    // the comb (three bumps) and the wattle
    [[-0.022, 0.018], [0, 0.026], [0.022, 0.018]].forEach(([z, r], i) => k.add(red, k.sphere(r, { w: 12, h: 8, scale: [0.45, 1, 1], at: [0, H[1] + 0.035 + (i === 1 ? 0.008 : 0), H[2] + z] }), { crease: 60 }));
    k.add(red, k.sphere(1, { w: 10, h: 8, scale: [0.008, 0.016, 0.01], at: [0, H[1] - 0.03, H[2] + 0.03] }), { crease: 60 });
    // big surprised eyes
    for (const s of [-1, 1]) { k.add(white, k.sphere(0.012, { w: 12, h: 8, at: [s * 0.026, H[1] + 0.01, H[2] + 0.018] })); k.add(eye, k.sphere(0.006, { w: 10, h: 6, at: [s * 0.032, H[1] + 0.011, H[2] + 0.024] })); }
  },
};
