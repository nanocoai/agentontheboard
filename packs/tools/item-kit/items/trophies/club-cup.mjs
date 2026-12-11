// SPDX-License-Identifier: Apache-2.0
// Club cup: a big polished silver cup with two tall handles, a lid with a ball on top, a red and white ribbon on one
// handle, on a black two-step plinth with a silver band.
// Shelf: the middle of its bottom; it stands on the world's trophy shelf, facing the room (+Z).
export default {
  id: 'club-cup', name: 'Club cup', kind: 'desk', place: 'shelf', rarity: 'legendary', colour: '#e6e9ee', order: 7, anchor: 'bottom', themes: ['soccer'],
  description: 'The big one. Lift it over your head.',
  build(THREE, k) {
    const silver = k.mat.chrome('silver', 0xe6e9ee, { roughness: 0.12 }), base = k.mat.gloss('plinth', 0x1d2030, { roughness: 0.25 }), red = k.mat.satin('ribbon', 0xd64541), white = k.mat.satin('ribbon2', 0xf4f1ea);
    k.add(base, k.cyl(0.11, 0.06, { seg: 36, bevel: 0.008, at: [0, 0.03, 0] }), { crease: 40 });
    k.add(base, k.cyl(0.085, 0.045, { rTop: 0.075, seg: 36, bevel: 0.006, at: [0, 0.0825, 0] }), { crease: 40 });
    k.add(silver, k.band(0.104, 0.112, 0.016, { seg: 36, bevel: 0.003, at: [0, 0.03, 0] }), { crease: 40 });
    // the cup: one turned profile from the foot up the stem, out to the bowl's rim and back in (a hollow bowl)
    k.add(silver, k.lathe(k.round([[0, 0.105], [0.06, 0.105, 0.006], [0.056, 0.115, 0.004], [0.024, 0.13, 0.012], [0.017, 0.18], [0.036, 0.195, 0.01], [0.02, 0.21, 0.01],
      [0.05, 0.235, 0.04], [0.118, 0.31, 0.06], [0.124, 0.41, 0.004], [0.116, 0.412, 0.003], [0.11, 0.33, 0.05], [0.04, 0.25, 0.02], [0, 0.245]], 2), { seg: 36 }), { crease: 45 });
    // the lid and its ball
    k.add(silver, k.lathe(k.round([[0, 0.402], [0.122, 0.402, 0.004], [0.11, 0.425, 0.02], [0.05, 0.455, 0.02], [0.02, 0.47], [0, 0.47]], 2), { seg: 36 }), { crease: 45 });
    k.add(silver, k.sphere(0.028, { w: 20, h: 14, at: [0, 0.497, 0] }));
    // the handles: tall loops from the rim down the bowl's side
    for (const s of [-1, 1]) k.add(silver, k.sweep([[s * 0.118, 0.395, 0], [s * 0.186, 0.415, 0], [s * 0.198, 0.33, 0], [s * 0.15, 0.27, 0], [s * 0.095, 0.255, 0]], 0.011, { seg: 24, radial: 8, squash: 0.55, up: [0, 0, 1] }), { crease: 60 });
    // a ribbon tied on the right handle
    k.add(red, k.sweep([[0.186, 0.405, 0.012], [0.198, 0.36, 0.03], [0.186, 0.29, 0.034]], 0.012, { seg: 12, radial: 6, squash: 0.25, up: [0, 0, 1] }), { crease: 60 });
    k.add(white, k.sweep([[0.19, 0.405, 0.004], [0.208, 0.37, 0.02], [0.206, 0.31, 0.02]], 0.011, { seg: 12, radial: 6, squash: 0.25, up: [0, 0, 1] }), { crease: 60 });
  },
};
