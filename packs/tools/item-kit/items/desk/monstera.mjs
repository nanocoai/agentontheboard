// SPDX-License-Identifier: Apache-2.0
// Monstera: a big split-leaf plant in a white pot with a mint band, on a little wooden stand. It stands on the floor
// beside the desk, about 1 m tall.
export default {
  id: 'monstera', name: 'Monstera', kind: 'desk', place: 'floor', rarity: 'common', colour: '#3f9b5a', order: 7, anchor: 'bottom',
  description: 'Big split leaves. Makes any corner feel like a jungle.',
  icon: { yaw: 24, pitch: 16 },
  build(THREE, k) {
    const leaf = k.mat.satin('leaf', 0x2e8a4c, { roughness: 0.5 }), stem = k.mat.satin('stem', 0x4fae66, { roughness: 0.55 }), pot = k.mat.matte('pot', 0xf1eee6, { roughness: 0.6 }),
      band = k.mat.satin('band', 0x3fcf9f), soil = k.mat.matte('soil', 0x3e2b20, { roughness: 0.95 }), wood = k.mat.wood('stand', 0xb7834f);
    // the stand: four splayed legs and a ring
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; k.add(wood, k.sweep([[Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.15, 0.13, Math.sin(a) * 0.15]], 0.013, { seg: 3, radial: 8, caps: 'flat' }), { crease: 50 }); }
    k.add(wood, k.band(0.14, 0.165, 0.02, { bevel: 0.006, seg: 32, at: [0, 0.12, 0] }));
    // the pot, a mint band, the soil
    k.add(pot, k.lathe(k.round([[0, 0.13], [0.15, 0.13, 0.02], [0.19, 0.44, 0.012], [0.178, 0.445], [0.17, 0.42], [0, 0.42]], 3), { seg: 36 }), { crease: 50 });
    k.add(band, k.band(0.172, 0.186, 0.045, { bevel: 0.004, seg: 36, at: [0, 0.37, 0] }));
    k.add(soil, k.cyl(0.172, 0.01, { seg: 32, at: [0, 0.425, 0] }));
    // a leaf: a heart shape with slits from the edge and a few holes, along +Y (length 1, width 0.9), facing +Z
    const right = k.spline([[0, -0.02], [0.17, -0.07], [0.36, -0.03], [0.46, 0.1], [0.49, 0.3], [0.45, 0.52], [0.35, 0.72], [0.19, 0.9], [0, 1]], 20);
    const leafShape = (seed) => {
      const slits = [0.18, 0.32, 0.46, 0.6, 0.73], edge = (side) => {
        const out = [], pts = side > 0 ? right : right.map(([x, y]) => [-x, y]);
        for (let i = 0; i < pts.length; i++) {
          const [x, y] = pts[i], s = slits.find((v) => Math.abs(y - v) < 0.026 && Math.abs(x) > 0.2);
          if (!s) { out.push([x, y]); continue; }
          if (out.some((p) => p.slit === s)) continue; // one notch per slit
          const g = 0.024, depth = Math.abs(x) * (0.5 + 0.1 * Math.sin(seed + s * 9)), dx = -Math.sign(x) * 0.96, dy = -0.28, ys = s + (seed % 2) * 0.01;
          const a = [x, ys - g], b = [x + dx * depth, ys - g + dy * depth], c = [x + dx * depth, ys + g + dy * depth], d = [x, ys + g];
          const notch = [a, b, c, d]; notch.forEach((p) => (p.slit = s)); out.push(...notch);
        }
        return out;
      };
      const r = edge(1), l = edge(-1).reverse(), shape = new THREE.Shape(r.concat(l.slice(1, -1)).map(([x, y]) => new THREE.Vector2(x, y)));
      for (const [hx, hy] of [[0.14, 0.27], [-0.14, 0.43], [0.12, 0.6]]) { const h = new THREE.Path(); h.absellipse(hx, hy, 0.022, 0.038, 0, Math.PI * 2, false, -Math.sign(hx) * 0.5); shape.holes.push(h); }
      return shape;
    };
    const leaves = [[0.0, 0.34, 0.82, 0.38, 0.32], [1.1, 0.4, 0.72, 0.33, 0.28], [2.2, 0.3, 0.92, 0.36, 0.22], [3.1, 0.38, 0.7, 0.31, 0.35], [4.0, 0.34, 0.86, 0.34, 0.25], [5.1, 0.42, 0.64, 0.3, 0.38], [0.6, 0.12, 1.0, 0.27, 0.12]];
    leaves.forEach(([az, out, h, L, e], i) => {
      const g = k.extrude(leafShape(i * 1.7), 0.006, { bevel: 0, curveSeg: 5 });
      g.scale(L * 0.9, L, 1);
      k.warp(g, (x, y, z) => [x, y, z - 0.9 * x * x / L - 0.35 * (y * y) / L]); // cupped across, the tip drooping
      g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); g.rotateX(-e); g.rotateY(az);
      const base = new THREE.Vector3(Math.sin(az) * out * 0.7, h, Math.cos(az) * out * 0.7);
      g.translate(base.x, base.y, base.z);
      k.add(leaf, g, { crease: 60 });
      // the stalk from the soil up to the leaf's base
      const s0 = [Math.sin(az) * 0.03, 0.42, Math.cos(az) * 0.03], mid = [Math.sin(az) * out * 0.3, 0.42 + (h - 0.42) * 0.7, Math.cos(az) * out * 0.3];
      k.add(stem, k.sweep([s0, mid, base.toArray()], (t) => 0.009 * (1 - 0.35 * t), { seg: 10, radial: 6 }), { crease: 70 });
    });
  },
};
