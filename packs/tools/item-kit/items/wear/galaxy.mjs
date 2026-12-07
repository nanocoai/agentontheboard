// SPDX-License-Identifier: Apache-2.0
// Galaxy: the client turns a small starry galaxy around the wearer (fx "galaxy"). No model; this builds the shop
// emblem only: a bright core and two spiral arms of stars on a tilted disc.
export default {
  id: 'galaxy', name: 'Galaxy', kind: 'wearable', slot: 'aura', fx: 'galaxy', colour: '#b06cff', rarity: 'legendary', order: 15,
  description: 'Your own little galaxy, turning slowly around you.',
  icon: { yaw: 0, pitch: 38, fill: 0.86 },
  glowBlur: 7, glowStrength: 0.9,
  build(THREE, k) {
    const violet = k.mat.glow('arm', 0xb06cff, 2.4), pink = k.mat.glow('pink', 0xff7ad9, 2.2), white = k.mat.glow('star', 0xf4ecff, 2), core = k.mat.glow('core', 0xffe3fb, 3);
    k.add(core, k.sphere(0.06, { w: 24, h: 16, scale: [1, 0.75, 1] }));
    k.add(pink, k.sphere(0.1, { w: 24, h: 12, scale: [1, 0.22, 1] })); // the bright bulge round the core
    const rnd = k.rng(11);
    for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 64; i++) { // two spiral arms of stars, bigger and pinker inside
      const t = i / 64, a = arm * Math.PI + t * Math.PI * 2.2, r = 0.09 + t * 0.4, j = () => (rnd() - 0.5) * 0.07 * (0.4 + t);
      const s = 0.012 + (1 - t) * 0.016 * rnd() + (rnd() > 0.85 ? 0.012 : 0);
      k.add(rnd() < 0.25 ? white : t < 0.35 ? pink : violet, k.sphere(s, { w: 8, h: 6, at: [Math.cos(a) * r + j(), (rnd() - 0.5) * 0.025, Math.sin(a) * r + j()] }));
    }
    for (let i = 0; i < 24; i++) { const a = rnd() * Math.PI * 2, r = 0.15 + rnd() * 0.38; k.add(white, k.sphere(0.006 + rnd() * 0.006, { w: 6, h: 4, at: [Math.cos(a) * r, (rnd() - 0.5) * 0.06, Math.sin(a) * r] })); }
  },
};
