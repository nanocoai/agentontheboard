// SPDX-License-Identifier: Apache-2.0
// Cowboy hat: brown felt with a dent along the top, a wide brim curled up at the sides, a band with a star of brass.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'cowboy-hat', name: 'Cowboy hat', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#a8683a', order: 24,
  description: 'Deploys on Fridays.',
  build(THREE, k) {
    const felt = k.mat.fabric('felt', 0xa8683a, { roughness: 0.88 }), band = k.mat.satin('band', 0x4a2a1a, { roughness: 0.5 }), brass = k.mat.gold('star', 0xe9b84a), stitch = k.mat.satin('stitch', 0xf0dcb4), lining = k.mat.fabric('lining', 0x6d3f22);
    const Y0 = -0.108, R0 = 0.2, H = 0.235;
    // the crown: narrower above, pinched in front, with a dent from the front to the back
    const crown = k.lathe(k.spline([[R0 + 0.004, Y0], [R0 + 0.002, Y0 + 0.06], [0.184, Y0 + 0.16], [0.168, Y0 + H - 0.018], [0.13, Y0 + H + 0.006], [0, Y0 + H + 0.01]], 20), { seg: 60 });
    k.warp(crown, (x, y, z) => { const h = Math.min(1, Math.max(0, (y - Y0) / H)), dent = Math.exp(-((x / 0.05) ** 2)) * Math.pow(h, 5) * 0.07, pinch = 1 - 0.3 * h * h * Math.exp(-(((z - 0.16) / 0.09) ** 2)); return [x * pinch * (1 - 0.06 * h), y - dent + 0.02 * h * (z / 0.17) ** 2 * h, z * (1 + 0.05 * h)]; });
    k.add(felt, crown, { crease: 85 }); k.add(lining, k.lathe([[0, Y0 + 0.12], [R0 - 0.02, Y0 + 0.11], [R0 - 0.004, Y0]], { seg: 32 }), { crease: 60 });
    // the brim, curled up left and right, a little down before and behind
    const roll = (x, y, z) => { const r = Math.hypot(x, z) || 1, u = Math.max(0, (r - R0) / 0.17), a = Math.abs(x) / r, side = a * a; return [x * (1 - 0.16 * u * u * side), y + 0.135 * u * u * side - 0.03 * u * (1 - side), z]; };
    const brim = k.band(R0 - 0.003, 0.37, 0.013, { bevel: 0.005, seg: 84, at: [0, Y0 + 0.006, 0] }); k.warp(brim, roll); k.add(felt, brim, { crease: 70 });
    const edge = []; for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2; edge.push(roll(Math.cos(a) * 0.362, Y0 + 0.014, Math.sin(a) * 0.362)); } k.add(stitch, k.sweep(edge, 0.0028, { seg: 90, radial: 5, caps: 'flat' }), { crease: 80 });
    k.add(band, k.lathe(k.round([[R0 + 0.004, Y0 + 0.008], [R0 + 0.011, Y0 + 0.01, 0.003], [R0 + 0.008, Y0 + 0.052, 0.003], [R0, Y0 + 0.054]], 2), { seg: 56 }), { crease: 50 });
    k.add(brass, k.extrude(k.star(5, 0.036, 0.0155), 0.008, { bevel: 0.0025, at: [0, Y0 + 0.032, R0 + 0.012] }), { crease: 30 }); k.add(brass, k.sphere(1, { w: 10, h: 6, scale: [0.008, 0.008, 0.004], at: [0, Y0 + 0.032, R0 + 0.019] }), { crease: 80 });
  },
};
