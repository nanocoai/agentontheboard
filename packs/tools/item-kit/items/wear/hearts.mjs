// SPDX-License-Identifier: Apache-2.0
// Hearts: small hearts rise around the wearer (fx "hearts"). No model; this builds the shop emblem only: a big heart and two that
// have already left.
export default {
  id: 'hearts', name: 'Hearts', kind: 'wearable', slot: 'aura', fx: 'hearts', colour: '#ff5c8d', rarity: 'rare', order: 28,
  description: 'Looks good to me. You too.',
  icon: { yaw: 0, pitch: 0, fill: 0.8 },
  glowBlur: 9, glowStrength: 0.9,
  build(THREE, k) {
    const line = Array.from({ length: 40 }, (_, i) => { const t = (i / 40) * Math.PI * 2; return [Math.sin(t) ** 3 * 0.4, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 40]; }).filter(([x, y]) => y > -0.4 || Math.abs(x) < 1e-6 || Math.abs(x) > 0.02); // (the corners at its tip lie too close together for a round edge)
    const heart = (name, colour, s, x, y, a) => k.add(k.mat.glow(name, colour, 1.9), k.extrude(k.poly(line), 0.1, { bevel: 0.035, scale: [s, s, s], rot: [0, 0, a], at: [x, y, 0] }), { crease: 40 });
    heart('heart', 0xff5c8d, 0.86, -0.06, -0.1, 0.1);
    heart('rose', 0xff8fb0, 0.32, 0.36, 0.3, -0.3);
    heart('blush', 0xffb8cc, 0.2, 0.1, 0.46, 0.25);
    k.add(k.mat.glow('gleam', 0xffffff, 2.2), k.sphere(0.045, { w: 16, h: 10, scale: [1, 1.5, 0.4], rot: [0, 0, 0.7], at: [-0.24, 0.06, 0.11] }));
  },
};
