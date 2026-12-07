// SPDX-License-Identifier: Apache-2.0
// Wall aquarium: a long reef tank on a walnut cabinet: blue water behind glass, a lit hood, sand, rocks, coral (branching,
// round and tube coral, a sea fan), swaying kelp, a little treasure chest, rising bubbles and a dozen fish in three
// kinds. 1.94 m wide and 1.86 m tall, its back against the wall (attach: the wall is 0.37 m behind the place). The fish
// drift in two schools, the bubbles rise and the hood's light shimmers (motion).
// Office anchor: the origin is the middle of the bottom of its back face; the rest goes to +Z.
export default {
  id: 'upgrade-aquarium', name: 'Wall aquarium', kind: 'office', rarity: 'epic', colour: '#4cc3f7', order: 7, anchor: 'back',
  fixture: 'aquarium', attach: { offset: [0, 0, -0.37] },
  description: 'A long reef tank full of fish, coral and bubbles. Very calming during incidents.',
  motion: [
    { node: 'school_a', prop: 'position.x', wave: 'sine', amp: 0.06, freq: 0.35 },
    { node: 'school_a', prop: 'position.y', wave: 'sine', amp: 0.015, freq: 1.1 },
    { node: 'school_b', prop: 'position.x', wave: 'sine', amp: 0.06, freq: 0.3, phase: 3.1416 },
    { node: 'school_b', prop: 'position.y', wave: 'sine', amp: 0.012, freq: 0.9, phase: 1 },
    // the bubbles go up two places a cycle and start again, so the column looks the same: two new bubbles at the
    // bubbler, two gone at the water's surface
    { node: 'bubbles', prop: 'position.y', wave: 'saw', amp: 0.1025, freq: 5 },
    { material: 'light', prop: 'glow', wave: 'sine', amp: 0.06, freq: 1.7 },
  ],
  icon: { yaw: 18, pitch: 8 },
  build(THREE, k) {
    const walnut = k.mat.wood('walnut', 0x6e4128, { roughness: 0.45 }), dark = k.mat.satin('dark', 0x1d2029, { roughness: 0.4 }), gold = k.mat.gold('brass', 0xe2b65e, { roughness: 0.26 }),
      glass = k.mat.glass('glass', 0xe8f8ff, 0.12), water = k.mat.glass('water', 0x3fb6e8, 0.2, { roughness: 0.1 }), backdrop = k.mat.satin('backdrop', 0x1f5fa8, { roughness: 0.6 }),
      sand = k.mat.matte('sand', 0xe8d3a2, { roughness: 0.9 }), rock = k.mat.matte('rock', 0x8a8478, { roughness: 0.85 }), coral = k.mat.satin('coral', 0xff6a5c, { roughness: 0.55 }),
      violet = k.mat.satin('coral-violet', 0xb06cff, { roughness: 0.55 }), kelp = k.mat.satin('kelp', 0x3fae5a, { roughness: 0.55 }), orange = k.mat.gloss('fish-orange', 0xff8a3d, { roughness: 0.25 }),
      blue = k.mat.gloss('fish-blue', 0x2f6df0, { roughness: 0.25 }), yellow = k.mat.gloss('fish-yellow', 0xffd23f, { roughness: 0.25 }), white = k.mat.gloss('white', 0xfafcff, { roughness: 0.2 }),
      light = k.mat.glow('light', 0xdff4ff, 2.4);
    const W = 1.94, D = 0.58, C = 0.72, T0 = C + 0.04, T1 = 1.74, rnd = k.rng(8), N = k.noise3(2);
    // the cabinet: three doors with knobs, a dark plinth
    k.add(walnut, k.box([W, C - 0.04, D], { r: 0.02, seg: 2, at: [0, 0.04 + (C - 0.04) / 2, D / 2] }), { crease: 40 });
    k.add(dark, k.box([W - 0.06, 0.04, D - 0.04], { at: [0, 0.02, D / 2 - 0.01] }));
    for (const i of [-1, 0, 1]) { k.add(walnut, k.box([0.61, 0.56, 0.02], { r: 0.008, seg: 1, at: [i * 0.633, 0.4, D + 0.009] }), { crease: 40 }); k.add(gold, k.sphere(0.014, { w: 10, h: 8, at: [i * 0.633 + 0.24, 0.42, D + 0.028] })); }
    // the tank: dark rims and posts, glass in front and at the sides, a blue backdrop, the water, a lit hood
    k.add(dark, k.box([W, 0.04, D], { r: 0.008, seg: 1, at: [0, C + 0.02, D / 2] }), { crease: 40 });
    k.add(dark, k.box([W, 0.12, D + 0.02], { r: 0.02, seg: 2, at: [0, T1 + 0.06, D / 2 + 0.01] }), { crease: 40 });
    for (const sx of [-1, 1]) for (const z of [0.012, D - 0.012]) k.add(dark, k.box([0.024, T1 - T0, 0.024], { at: [sx * (W / 2 - 0.012), (T0 + T1) / 2, z] }));
    k.add(glass, k.box([W - 0.03, T1 - T0, 0.008], { at: [0, (T0 + T1) / 2, D - 0.01] }));
    for (const sx of [-1, 1]) k.add(glass, k.box([0.008, T1 - T0, D - 0.03], { at: [sx * (W / 2 - 0.01), (T0 + T1) / 2, D / 2] }));
    k.add(backdrop, k.box([W - 0.03, T1 - T0, 0.01], { at: [0, (T0 + T1) / 2, 0.012] }));
    k.add(water, k.box([W - 0.05, T1 - T0 - 0.1, D - 0.06], { at: [0, T0 + (T1 - T0 - 0.1) / 2, D / 2] }));
    k.add(light, k.box([W - 0.16, 0.008, 0.05], { at: [0, T1 - 0.006, D / 2] }));
    // sand, rocks, a treasure chest
    k.add(sand, k.surface((u, v) => { const x = -W / 2 + 0.02 + (W - 0.04) * u, z = 0.025 + (D - 0.05) * v; return [x, T0 + 0.03 + 0.04 * N(x * 3, z * 3, 1) + 0.03 * (1 - v), z]; }, 40, 10, { flip: true }), { crease: 80 });
    for (const [x, z, s] of [[-0.72, 0.18, 0.12], [-0.55, 0.3, 0.08], [0.18, 0.15, 0.14], [0.36, 0.22, 0.09], [0.78, 0.2, 0.11], [-0.1, 0.4, 0.06]])
      k.add(rock, k.sphere(s, { w: 7, h: 5, scale: [1.2, 0.8, 0.9], rot: [rnd(), rnd() * 3, rnd()], at: [x, T0 + 0.05 + s * 0.4, z] }), { crease: 25 });
    k.add(walnut, k.box([0.12, 0.07, 0.08], { r: 0.01, seg: 1, rot: [0, 0.4, 0], at: [-0.32, T0 + 0.1, 0.42] }), { crease: 40 });
    k.add(gold, k.cyl(0.04, 0.12, { axis: 'x', seg: 12, phi: Math.PI, scale: [1, 1, 1], rot: [0, 0.4, 0], at: [-0.32, T0 + 0.135, 0.42] }));
    // coral: branching, round and tube coral and a sea fan
    const branch = (x, z, h, m) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + rnd(), lean = 0.3 + rnd() * 0.4;
      k.add(m, k.sweep([[x, T0 + 0.06, z], [x + Math.cos(a) * 0.03, T0 + 0.06 + h * 0.5, z + Math.sin(a) * 0.03], [x + Math.cos(a) * lean * 0.15, T0 + 0.06 + h * (0.8 + rnd() * 0.3), z + Math.sin(a) * lean * 0.1]], (t) => 0.016 - 0.008 * t, { seg: 8, radial: 6 }), { crease: 60 }); } };
    branch(-0.45, 0.3, 0.28, coral); branch(0.55, 0.36, 0.24, coral); branch(0.02, 0.28, 0.22, violet);
    for (const [x, z, r] of [[-0.82, 0.38, 0.07], [0.3, 0.42, 0.06], [0.88, 0.4, 0.05]]) k.add(violet, k.sphere(r, { w: 14, h: 10, scale: [1, 0.75, 1], at: [x, T0 + 0.06 + r * 0.5, z] }), { crease: 70 });
    for (let i = 0; i < 6; i++) { const x = 0.7 + (i % 3) * 0.04, z = 0.14 + Math.floor(i / 3) * 0.05, h = 0.1 + rnd() * 0.12; k.add(coral, k.cyl(0.014, h, { seg: 10, at: [x, T0 + 0.06 + h / 2, z] })); }
    const fan = k.extrude(k.poly(k.spline([[0, 0], [-0.14, 0.12], [-0.1, 0.26], [0, 0.3], [0.1, 0.26], [0.14, 0.12], [0, 0]], 24)), 0.006, { bevel: 0 });
    fan.rotateY(0.3); fan.translate(-0.62, T0 + 0.06, 0.12); k.add(violet, fan, { crease: 40 });
    // kelp: tall wavy ribbons
    for (const [x, z, h] of [[-0.86, 0.1, 0.72], [-0.8, 0.16, 0.6], [-0.2, 0.08, 0.66], [-0.14, 0.12, 0.5], [0.42, 0.08, 0.7], [0.86, 0.12, 0.62], [0.8, 0.07, 0.5]]) {
      const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([x + Math.sin(t * 6 + x * 5) * 0.03, T0 + 0.05 + t * h, z + Math.cos(t * 5 + x) * 0.015]); }
      k.add(kelp, k.sweep(pts, (t) => 0.022 * (1 - 0.6 * t), { seg: 16, radial: 6, squash: 0.25, up: [0, 0, 1] }), { crease: 70 });
    }
    // fish: body, tail, fin and eyes; three kinds
    const fish = (x, y, z, s, kind, turn) => {
      const body = kind === 'yellow' ? yellow : kind === 'blue' ? blue : orange, tail = kind === 'blue' ? yellow : body, parts = [];
      parts.push([body, k.sphere(1, { w: 14, h: 10, scale: kind === 'yellow' ? [0.06, 0.055, 0.018] : [0.07, 0.035, 0.022] })]);
      parts.push([tail, k.extrude(k.poly([[-0.06, 0], [-0.1, 0.03], [-0.095, 0], [-0.1, -0.03]]), 0.006, { bevel: 0.002 })]);
      parts.push([tail, k.extrude(k.poly([[-0.02, 0.025], [0.02, 0.03], [0.0, 0.05]]), 0.004, { bevel: 0.001 })]);
      if (kind === 'orange') for (const sx of [0.025, -0.02]) parts.push([white, k.sphere(1, { w: 10, h: 8, scale: [0.007, 0.036, 0.023], at: [sx, 0, 0] })]);
      for (const sz of [-1, 1]) parts.push([dark, k.sphere(0.006, { w: 8, h: 6, at: [0.045, 0.008, sz * 0.016] })]);
      // a fish that faces +X (turn near 0) swims with school a, one that faces -X with school b
      const school = Math.cos(turn) > 0 ? 'school_a' : 'school_b';
      for (const [m, g] of parts) { g.scale(s, s, s); g.rotateY(turn); g.translate(x, y, z); k.add(m, g, { crease: 60, part: school }); }
    };
    k.part('school_a', [0, 1.3, 0.3]); k.part('school_b', [0, 1.3, 0.3]);
    [[-0.6, 1.25, 0.3, 1, 'orange', 0.2], [-0.4, 1.12, 0.38, 0.9, 'orange', -0.1], [0.05, 1.42, 0.3, 1.1, 'blue', Math.PI + 0.2], [0.3, 1.3, 0.4, 1, 'blue', Math.PI - 0.1],
      [0.65, 1.15, 0.32, 1.2, 'yellow', 0.3], [-0.15, 1.05, 0.42, 1, 'yellow', Math.PI], [0.75, 1.5, 0.26, 0.9, 'orange', Math.PI + 0.3], [-0.75, 1.52, 0.36, 1, 'blue', 0.1],
      [0.42, 1.6, 0.34, 0.8, 'yellow', -0.2], [-0.32, 1.58, 0.26, 0.9, 'orange', Math.PI], [0.12, 1.18, 0.24, 0.8, 'orange', 0.4], [-0.85, 1.0, 0.3, 0.9, 'yellow', 0.2]].forEach((f) => fish(...f));
    // bubbles rising from an airstone at the back left
    k.add(dark, k.cyl(0.03, 0.02, { seg: 14, at: [-0.66, T0 + 0.08, 0.08] }));
    // a column that repeats every two bubbles, so it can rise by two places and start again unseen (motion)
    const bubbles = k.part('bubbles', [-0.66, T0 + 0.12, 0.08]);
    for (let i = 0; i < 14; i++) { const odd = i % 2; k.add(white, k.sphere(odd ? 0.012 : 0.009, { w: 8, h: 6, at: [-0.66 + (odd ? 0.008 : -0.008), T0 + 0.12 + i * 0.05125, 0.08 + (odd ? 0.006 : -0.006)] }), { crease: 80, part: bubbles }); }
  },
};
