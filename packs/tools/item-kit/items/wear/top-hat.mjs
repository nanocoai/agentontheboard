// SPDX-License-Identifier: Apache-2.0
// Top hat: a tall satin top hat with a slightly flared crown, a red band with a bow, and a brim curled up at the sides.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'top-hat', name: 'Top hat', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#e5483f', order: 5,
  description: 'A tall satin top hat with a red band. Very formal.',
  build(THREE, k) {
    const felt = k.mat.satin('felt', 0x1f2129, { roughness: 0.42 }), band = k.mat.satin('band', 0xd93a3a, { roughness: 0.45 }), lining = k.mat.fabric('lining', 0x5b1a24);
    // it rests where the head is 0.19 m round: 0.0875 m below the top of the head
    const Y0 = -0.0875, R0 = 0.192, T = 0.012;
    // the crown: a hollow, slightly flared drum with a soft domed top (outside up, inside down)
    const outer = k.round([[R0 + T, Y0], [R0 + T + 0.004, Y0 + 0.12], [R0 + T + 0.018, Y0 + 0.3, 0.02], [0.08, Y0 + 0.31], [0, Y0 + 0.312]], 4);
    const inner = [[0, Y0 + 0.296], [R0 + 0.012, Y0 + 0.29], [R0, Y0]];
    k.add(felt, k.lathe([...outer, ...inner, [R0 + T, Y0]], { seg: 56 }), { crease: 45 });
    // the brim: a flat ring, curled up at the left and right
    const brim = k.band(R0 - 0.002, 0.305, 0.012, { bevel: 0.005, seg: 72 });
    k.warp(brim, (x, y, z) => { const r = Math.hypot(x, z), a = Math.abs(x) / (r || 1), u = Math.max(0, (r - R0) / (0.305 - R0)); return [x, Y0 + 0.004 + y + 0.07 * u * u * a * a * a, z]; });
    k.add(felt, brim, { crease: 60 });
    k.add(lining, k.band(R0 - 0.004, R0 + 0.002, 0.03, { bevel: 0.002, seg: 56, at: [0, Y0 + 0.016, 0] })); // the inner band
    // the band and its bow on the left side
    k.add(band, k.band(R0 + T - 0.001, R0 + T + 0.006, 0.055, { bevel: 0.003, seg: 56, at: [0, Y0 + 0.042, 0] }), { crease: 50 });
    const bx = -(R0 + T + 0.008);
    k.add(band, k.sphere(1, { w: 16, h: 10, scale: [0.012, 0.022, 0.018], at: [bx - 0.004, Y0 + 0.042, 0] }));
    for (const s of [-1, 1]) k.add(band, k.sphere(1, { w: 16, h: 10, scale: [0.008, 0.024, 0.04], rot: [s * 0.5, 0, 0], at: [bx, Y0 + 0.044, s * 0.036] }));
  },
};
