// SPDX-License-Identifier: Apache-2.0
// Beanie: a ribbed knit beanie with a folded cuff and a fluffy pompom.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'beanie', name: 'Beanie', kind: 'wearable', slot: 'hat', rarity: 'common', colour: '#ff6a5c', order: 2,
  description: 'A warm ribbed beanie with a pompom on top.',
  build(THREE, k) {
    const C = -0.25, knit = k.mat.fabric('knit', 0xf2604f, { roughness: 0.95 }), cuff = k.mat.fabric('cuff', 0xd9483c, { roughness: 0.95 }), pom = k.mat.fabric('pompom', 0xf4efe4, { roughness: 1 });
    const ribs = (g, n, depth) => k.warp(g, (x, y, z) => { const a = Math.atan2(z, x), s = 1 + depth * (0.5 + 0.5 * Math.cos(a * n)); return [x * s, y, z * s]; });
    // the crown: a knit dome a little taller than the head, open below
    const YB = -0.12, RX = 0.262, RY = 0.33, sb = Math.asin((YB - C) / RY), prof = (r, ry, n) => { const out = []; for (let i = 0; i <= n; i++) { const s = sb + ((Math.PI / 2 - sb) * i) / n; out.push([r * Math.cos(s), C + ry * Math.sin(s)]); } return out; };
    const outer = prof(RX, RY, 12), inner = prof(RX - 0.016, RY - 0.016, 12).reverse();
    k.add(knit, ribs(k.lathe([...outer, ...inner, outer[0]], { seg: 72 }), 18, 0.014), { crease: 75 });
    // the folded cuff: a thick ribbed band at the bottom
    k.add(cuff, ribs(k.band(0.241, 0.272, 0.08, { bevel: 0.013, seg: 72, at: [0, -0.135, 0] }), 18, 0.02), { crease: 75 });
    // the pompom: a fluffy ball of soft lumps
    const ball = k.sphere(0.07, { w: 24, h: 16 }), n3 = k.noise3(7);
    k.warp(ball, (x, y, z) => { const l = Math.hypot(x, y, z) || 1, f = 0.86 + 0.28 * n3(x * 60 + 3, y * 60 + 1, z * 60 + 5); return [(x / l) * 0.07 * f, (y / l) * 0.07 * f, (z / l) * 0.07 * f]; });
    k.place(ball, { at: [0, C + RY + 0.045, 0] });
    k.add(pom, ball, { crease: 85 });
  },
};
