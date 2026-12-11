// SPDX-License-Identifier: Apache-2.0
// Wristbands: soft terry sweatbands, white with a red stripe, worn just above the hand.
// Hands: the band for the hand at +X, the origin at the middle of the hand, the forearm to -X (the apps mirror it).
export default {
  id: 'wristbands', name: 'Wristbands', kind: 'wearable', slot: 'hands', rarity: 'common', colour: '#e5483f', order: 14, themes: ['soccer', 'padel'],
  description: 'Terry wristbands. Keep the sweat off your grip.',
  icon: { yaw: 40, pitch: 18, fill: 0.6 },
  build(THREE, k) {
    const terry = k.mat.fabric('terry', 0xf7f5f0, { roughness: 0.97 }), red = k.mat.satin('stripe', 0xe5483f);
    k.add(terry, k.band(0.024, 0.044, 0.058, { axis: 'x', seg: 40, bevel: 0.008, at: [-0.11, 0, 0] }), { crease: 70 });
    for (const dx of [-0.012, 0.012]) k.add(red, k.band(0.042, 0.0455, 0.009, { axis: 'x', seg: 40, bevel: 0.0015, at: [-0.11 + dx, 0, 0] }), { crease: 70 });
  },
};
