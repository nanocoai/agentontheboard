// SPDX-License-Identifier: Apache-2.0
// Espresso machine: a glossy red home espresso machine with a chrome cup rail, a pressure gauge, a group head with
// its portafilter, a steam wand, a drip tray and a little white cup.
export default {
  id: 'espresso', name: 'Espresso machine', kind: 'desk', place: 'desk', rarity: 'rare', colour: '#e5483f', order: 5, anchor: 'bottom',
  description: 'A shot of espresso, right at the desk.',
  motion: [{ material: 'light', prop: 'glow', wave: 'sine', amp: 0.5, freq: 2.2 }],
  build(THREE, k) {
    const red = k.mat.gloss('body', 0xe03b36, { roughness: 0.18 }), chrome = k.mat.chrome('chrome'), black = k.mat.rubber('black', 0x22252c), white = k.mat.ceramic('white', 0xf7f4ee),
      light = k.mat.glow('light', k.P.mint, 2), coffee = k.mat.satin('coffee', 0x4a2a1a, { roughness: 0.3 });
    // the body: a rounded block with an overhang at the front top; a dark base
    k.add(black, k.box([0.25, 0.02, 0.27], { r: 0.008, at: [0, 0.01, 0] }), { crease: 40 });
    k.add(red, k.box([0.24, 0.27, 0.2], { r: 0.03, seg: 3, at: [0, 0.155, -0.035] }), { crease: 50 });
    k.add(red, k.box([0.24, 0.08, 0.09], { r: 0.025, seg: 3, at: [0, 0.25, 0.1] }), { crease: 50 });
    // cup rail on top
    k.add(chrome, k.sweep([[-0.1, 0.29, -0.11], [-0.1, 0.305, -0.11], [-0.1, 0.305, 0.12], [0.1, 0.305, 0.12], [0.1, 0.305, -0.11], [0.1, 0.29, -0.11]], 0.005, { seg: 32, radial: 6, curve: 'chordal' }));
    // the gauge and two buttons on the front of the overhang
    k.add(chrome, k.torus(0.03, 0.005, { axis: 'z', radial: 8, tubular: 32, at: [-0.05, 0.25, 0.146] }));
    k.add(white, k.cyl(0.028, 0.004, { axis: 'z', seg: 32, at: [-0.05, 0.25, 0.146] }));
    k.add(red, k.box([0.003, 0.022, 0.003], { rot: [0, 0, -0.7], at: [-0.043, 0.256, 0.149] }));
    for (const x of [0.04, 0.08]) { k.add(chrome, k.cyl(0.012, 0.012, { axis: 'z', bevel: 0.003, seg: 20, at: [x, 0.25, 0.148] })); k.add(light, k.cyl(0.006, 0.004, { axis: 'z', seg: 16, at: [x, 0.25, 0.155] })); }
    // the group head and the portafilter, its handle out to the right
    k.add(chrome, k.cyl(0.035, 0.03, { bevel: 0.006, seg: 32, at: [0, 0.195, 0.095] }), { crease: 40 });
    k.add(chrome, k.cyl(0.032, 0.022, { bevel: 0.005, seg: 32, at: [0, 0.17, 0.095] }), { crease: 40 });
    k.add(black, k.sweep([[0.03, 0.17, 0.095], [0.07, 0.17, 0.11], [0.115, 0.168, 0.13]], 0.009, { seg: 10, radial: 10 }));
    // the steam wand on the left with its knob
    k.add(black, k.cyl(0.014, 0.022, { bevel: 0.005, seg: 20, at: [-0.132, 0.24, 0.03] }));
    k.add(chrome, k.sweep([[-0.132, 0.225, 0.03], [-0.135, 0.15, 0.04], [-0.13, 0.09, 0.06], [-0.125, 0.075, 0.07]], 0.0045, { seg: 16, radial: 8 }));
    // the drip tray and a cup of espresso under the group head
    k.add(chrome, k.box([0.2, 0.024, 0.11], { r: 0.006, at: [0, 0.032, 0.105] }), { crease: 40 });
    for (let i = -4; i <= 4; i++) k.add(black, k.box([0.004, 0.002, 0.08], { at: [i * 0.02, 0.045, 0.105] }));
    k.add(white, k.lathe(k.round([[0, 0.045], [0.022, 0.045, 0.004], [0.028, 0.09, 0.002], [0.025, 0.09], [0.019, 0.05], [0, 0.05]], 3), { seg: 24, at: [0, 0, 0.095] }), { crease: 50 });
    k.add(white, k.torus(0.012, 0.0035, { axis: 'z', arc: Math.PI * 1.5, radial: 6, tubular: 16, rot: [0, 0, -Math.PI * 0.75], at: [0.036, 0.068, 0.095] })); // the handle, open towards the cup
    k.add(coffee, k.cyl(0.024, 0.003, { seg: 24, at: [0, 0.084, 0.095] }));
  },
};
