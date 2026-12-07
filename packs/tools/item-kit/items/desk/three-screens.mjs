// SPDX-License-Identifier: Apache-2.0
// Three screens: a triple monitor arm on one pole, the side screens turned in towards the person, every screen showing
// a dark editor with coloured lines of code. Gear: it stands in place of the desk's own monitor (replaces), facing
// the person, instead of on a desk spot. About 0.98 m wide.
export default {
  id: 'three-screens', name: 'Three screens', kind: 'desk', place: 'desk', rarity: 'epic', colour: '#4cc3f7', order: 11, anchor: 'bottom', replaces: 'monitor',
  description: 'One for code, one for the logs, one for the build. All green.',
  motion: [
    { material: 'mint', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.5 },
    { material: 'sky', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.5, phase: 1.6 },
    { material: 'coral', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.5, phase: 3.2 },
    { material: 'gold', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.5, phase: 4.8 },
  ],
  icon: { yaw: 0, pitch: 16, fill: 0.9 },
  build(THREE, k) {
    const bezel = k.mat.satin('bezel', 0x1e2230, { roughness: 0.35 }), chrome = k.mat.metal('stand', 0xc4c9d1, { roughness: 0.25 }), face = k.mat.glow('screen', 0x16203c, 0.9);
    const code = [k.mat.glow('mint', 0x5cf2b0, 1.5), k.mat.glow('sky', 0x6cc8ff, 1.5), k.mat.glow('coral', 0xff8a7a, 1.5), k.mat.glow('gold', 0xffd166, 1.5)];
    const W = 0.34, H = 0.215, Y = 0.31, rnd = k.rng(42);
    k.add(chrome, k.box([0.25, 0.012, 0.17], { r: 0.006, at: [0, 0.006, -0.04] }), { crease: 40 });
    k.add(chrome, k.cyl(0.016, 0.33, { seg: 20, at: [0, 0.177, -0.07] }));
    k.add(chrome, k.box([0.62, 0.03, 0.025], { r: 0.008, at: [0, Y, -0.07] }), { crease: 40 });
    const monitor = (turn, cx, cz) => {
      const parts = [];
      parts.push([bezel, k.box([W, H, 0.016], { r: 0.008 })], [bezel, k.box([W * 0.7, H * 0.6, 0.03], { r: 0.012, at: [0, 0, -0.016] })], [chrome, k.box([0.05, 0.05, 0.04], { r: 0.006, at: [0, 0, -0.04] })]);
      parts.push([face, k.box([W - 0.018, H - 0.018, 0.002], { at: [0, 0, 0.0085] })]);
      // code: a tab bar, then indented lines of coloured tokens
      parts.push([code[1], k.box([0.07, 0.008, 0.002], { at: [-W / 2 + 0.05, H / 2 - 0.02, 0.0095] })]);
      let indent = 0;
      for (let i = 0; i < 12; i++) {
        const y = H / 2 - 0.038 - i * 0.0135; if (rnd() < 0.12) { indent = Math.max(0, indent - 1); continue; }
        let x = -W / 2 + 0.02 + indent * 0.016; const n = 1 + Math.floor(rnd() * 3);
        for (let t = 0; t < n; t++) { const w = 0.015 + rnd() * 0.05; if (x + w > W / 2 - 0.02) break; parts.push([code[Math.floor(rnd() * 4)], k.box([w, 0.0065, 0.002], { at: [x + w / 2, y, 0.0095] })]); x += w + 0.008; }
        if (rnd() < 0.3) indent = Math.min(3, indent + 1);
      }
      for (const [m, g] of parts) { g.rotateY(turn); g.translate(cx, Y, cz); k.add(m, g, { crease: 40 }); }
    };
    const a = (25 * Math.PI) / 180, sx = W / 2 + (W / 2) * Math.cos(a) + 0.006, sz = -0.02 + (W / 2) * Math.sin(a);
    monitor(0, 0, -0.02); monitor(-a, sx, sz); monitor(a, -sx, sz);
    // short arms from the bar to the side screens
    for (const s of [-1, 1]) k.add(chrome, k.sweep([[s * 0.3, Y, -0.07], [s * 0.4, Y, -0.045], [s * (sx - 0.03), Y, sz - 0.05]], 0.009, { seg: 12, radial: 8 }));
  },
};
